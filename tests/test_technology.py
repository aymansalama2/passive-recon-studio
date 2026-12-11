import unittest
from unittest.mock import patch

from recon.safety import TargetError, normalize_public_url
from recon.tech_engine import TechnologyJobManager
from recon.tech_report import csv_bytes, html_bytes
from recon.technology import FetchedPage, TechnologyFetchError, _resolve_public_addresses, detect_technologies


class TechnologyTests(unittest.TestCase):
    def test_normalizes_public_url(self):
        self.assertEqual(normalize_public_url("https://Example.com/app?demo=1#section"), "https://example.com/app?demo=1")

    def test_rejects_local_url(self):
        with self.assertRaises(TargetError):
            normalize_public_url("http://127.0.0.1:8000/")

    @patch("recon.technology.socket.getaddrinfo")
    def test_rejects_non_global_dns_addresses(self, getaddrinfo):
        getaddrinfo.return_value = [(2, 1, 6, "", ("100.64.0.1", 443))]
        with self.assertRaises(TechnologyFetchError):
            _resolve_public_addresses("example.com")

    def test_detects_layers_and_versions_from_public_signals(self):
        page = FetchedPage(
            url="https://example.com/",
            status=200,
            content_type="text/html",
            headers={
                "server": "cloudflare",
                "x-powered-by": "Express",
                "set-cookie": "laravel_session=redacted",
            },
            body='<div data-reactroot></div><script src="/_next/static/react@18.3.1.js"></script><link href="/bootstrap-5.3.3.min.css">/graphql</link><script src="https://www.googletagmanager.com/gtag.js"></script>',
            resource_urls=["/_next/static/react@18.3.1.js", "/bootstrap-5.3.3.min.css", "/graphql"],
            meta=[("generator", "WordPress 6.5.4")],
        )
        nodes, evidence, findings = detect_technologies(page)
        names = {node.name for node in nodes}
        self.assertIn("React", names)
        self.assertIn("Cloudflare", names)
        self.assertIn("Express", names)
        self.assertIn("WordPress", names)
        self.assertTrue(any(node.version == "6.5.4" for node in nodes if node.name == "WordPress"))
        self.assertTrue(any(node.version_status == "exact" for node in nodes if node.name == "WordPress"))
        self.assertTrue(evidence)
        self.assertTrue(findings)

    def test_detects_public_template_and_library_kind(self):
        page = FetchedPage(
            url="https://example.com/",
            status=200,
            content_type="text/html",
            headers={},
            body='<link href="/wp-content/themes/atlas/style.css"><script src="/assets/lodash-4.17.21.min.js"></script>',
            resource_urls=["/wp-content/themes/atlas/style.css", "/assets/lodash-4.17.21.min.js"],
            meta=[],
        )
        theme = FetchedPage(
            url="https://example.com/wp-content/themes/atlas/style.css",
            status=200,
            content_type="text/css",
            headers={},
            body="Theme Name: Atlas\nVersion: 2.4.1",
            resource_urls=[],
            meta=[],
        )
        nodes, evidence, _ = detect_technologies(page, [theme])
        self.assertTrue(any(node.kind == "template" and node.version == "2.4.1" for node in nodes))
        self.assertTrue(any(node.name == "Lodash" and node.kind == "library" for node in nodes))
        self.assertTrue(any(item.kind == "template" for item in evidence))

    def test_recovers_masked_stack_from_public_source_map_metadata(self):
        page = FetchedPage(
            url="https://example.com/",
            status=200,
            content_type="text/html",
            headers={},
            body='<script src="/assets/app.js"></script>',
            resource_urls=["/assets/app.js"],
            meta=[],
        )
        source_map = FetchedPage(
            url="https://example.com/assets/app.js.map",
            status=200,
            content_type="application/json",
            headers={},
            body='{"version":3,"sources":["webpack://app/node_modules/react@18.3.1/index.js"]}',
            resource_urls=[],
            meta=[],
            artifact_type="source-map",
        )
        nodes, evidence, findings = detect_technologies(page, public_artifacts=[source_map])
        react = next(node for node in nodes if node.name == "React")
        self.assertEqual(react.version, "18.3.1")
        self.assertEqual(react.version_status, "exact")
        self.assertTrue(any(item.source == "source-map" for item in evidence))
        self.assertTrue(any("masquée" in item["title"] for item in findings))

    def test_demo_has_a_complete_map(self):
        manager = TechnologyJobManager()
        try:
            report = manager.demo()
            self.assertEqual(report.status, "complete")
            self.assertGreaterEqual(report.stats()["technologies"], 10)
            self.assertGreaterEqual(report.stats()["layers_covered"], 5)
            self.assertEqual(report.stats()["target_maps"], 3)
            self.assertEqual(report.stats()["subdomains_found"], 2)
            self.assertGreaterEqual(report.stats()["related_domains"], 4)
            self.assertGreaterEqual(report.stats()["exact_versions"], 10)
            self.assertGreaterEqual(report.stats()["libraries"], 5)
            self.assertIn("api.demo.orbit-labs.example", html_bytes(report).decode("utf-8"))
            self.assertIn("cdn.demo.orbit-labs.example", csv_bytes(report).decode("utf-8-sig"))
            self.assertIn("Contrôles de posture défensive", html_bytes(report).decode("utf-8"))
            self.assertIn("security-finding", csv_bytes(report).decode("utf-8-sig"))
        finally:
            manager.shutdown()


if __name__ == "__main__":
    unittest.main()
