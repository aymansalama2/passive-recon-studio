import os
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest.mock import patch

from recon.active import (
    ActiveScanManager,
    normalize_active_target,
    parse_port_spec,
    scan_target,
)
from recon.safety import TargetError


class _HeadHandler(BaseHTTPRequestHandler):
    def do_HEAD(self):  # noqa: N802
        self.send_response(200)
        self.send_header("Server", "LabHTTP/1.0")
        self.send_header("Content-Type", "text/plain")
        self.end_headers()

    def log_message(self, *_args):
        return


class ActiveScanTests(unittest.TestCase):
    def test_normalizes_host_but_rejects_custom_port_in_host_field(self):
        self.assertEqual(normalize_active_target("HTTPS://Example.COM/"), "example.com")
        self.assertEqual(normalize_active_target("127.0.0.1"), "127.0.0.1")
        with self.assertRaises(TargetError):
            normalize_active_target("127.0.0.1:8080")

    def test_parses_bounded_ranges(self):
        self.assertEqual(parse_port_spec("80,443,8000-8002", "balanced"), (80, 443, 8000, 8001, 8002))
        with self.assertRaises(TargetError):
            parse_port_spec("1-10", "balanced", max_ports=5)
        with self.assertRaises(TargetError):
            parse_port_spec("0", "balanced")

    def test_active_manager_requires_explicit_scope_and_ack(self):
        manager = ActiveScanManager()
        try:
            with patch.dict(os.environ, {"PASSIVE_RECON_ENABLE_ACTIVE": "true"}, clear=False):
                with self.assertRaises(TargetError):
                    manager.create("127.0.0.1", authorized=True, lab_ack=True, port_spec="1")
            with patch.dict(
                os.environ,
                {
                    "PASSIVE_RECON_ENABLE_ACTIVE": "true",
                    "PASSIVE_RECON_ACTIVE_SCOPE": "127.0.0.1",
                },
                clear=False,
            ):
                with self.assertRaises(TargetError):
                    manager.create("127.0.0.1", authorized=True, lab_ack=False, port_spec="1")
        finally:
            manager.shutdown()

    def test_scans_local_http_service_with_read_only_head(self):
        server = ThreadingHTTPServer(("127.0.0.1", 0), _HeadHandler)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            with patch.dict(
                os.environ,
                {
                    "PASSIVE_RECON_ENABLE_ACTIVE": "true",
                    "PASSIVE_RECON_ACTIVE_SCOPE": "127.0.0.1",
                },
                clear=False,
            ):
                with patch("recon.active.HTTP_PORTS", {server.server_port}):
                    result = scan_target(
                        "127.0.0.1",
                        "balanced",
                        (server.server_port,),
                        cancel_event=threading.Event(),
                    )
            observation = result["observations"][0]
            self.assertEqual(observation.status, "open")
            self.assertEqual(observation.http["status"], 200)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=2)


if __name__ == "__main__":
    unittest.main()
