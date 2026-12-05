import unittest

from recon.safety import TargetError, normalize_public_url
from recon.tech_engine import TechnologyJobManager
from recon.technology import FetchedPage, detect_technologies


class TechnologyTests(unittest.TestCase):
    def test_normalizes_public_url(self):
        self.assertEqual(normalize_public_url("https://Example.com/app?demo=1#section"), "https://example.com/app?demo=1")

    def test_rejects_local_url(self):
        with self.assertRaises(TargetError):
            normalize_public_url("http://127.0.0.1:8000/")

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
        self.assertTrue(evidence)
        self.assertTrue(findings)

    def test_demo_has_a_complete_map(self):
        manager = TechnologyJobManager()
        try:
            report = manager.demo()
            self.assertEqual(report.status, "complete")
            self.assertGreaterEqual(report.stats()["technologies"], 10)
            self.assertGreaterEqual(report.stats()["layers_covered"], 5)
        finally:
            manager.shutdown()


if __name__ == "__main__":
    unittest.main()
