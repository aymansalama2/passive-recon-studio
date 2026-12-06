import unittest
from unittest.mock import patch

from recon.surface import _certificate_names, discover_surface


class SurfaceTests(unittest.TestCase):
    @patch("recon.surface._get_json")
    def test_certspotter_fallback_recovers_ct_names(self, get_json):
        def fake_json(url):
            if "crt.sh" in url:
                return []
            if "certspotter.com" in url:
                return [{"dns_names": ["api.example.com", "*.www.example.com"]}]
            return []

        get_json.side_effect = fake_json
        names, source, warning = _certificate_names("example.com")

        self.assertEqual(names, {"api.example.com", "www.example.com"})
        self.assertIn("certspotter.com", source)
        self.assertIsNone(warning)

    @patch("recon.surface._get_json")
    def test_collects_certificate_subdomains_and_dns_records(self, get_json):
        def fake_json(url):
            if "crt.sh" in url:
                return [
                    {"name_value": "example.com\n*.www.example.com\napi.example.com"},
                    {"name_value": "outside.invalid"},
                ]
            record_type = url.rsplit("type=", 1)[-1]
            return {"Answer": [{"data": "203.0.113.10" if record_type == "A" else "mail.example.com."}]}

        get_json.side_effect = fake_json
        surface = discover_surface("example.com", limit=5, include_dns=True)

        self.assertEqual(surface.subdomains, ["api.example.com", "www.example.com"])
        self.assertTrue(any(item["host"] == "api.example.com" and item["relation"] == "certificate-name" for item in surface.related_domains))
        self.assertGreaterEqual(len(surface.dns_records), 6)
        self.assertEqual(surface.root_host, "example.com")
        self.assertGreaterEqual(get_json.call_count, 7)
        self.assertTrue(any(item["relation"] == "shared-public-ip" for item in surface.related_domains))

    @patch("recon.surface._get_json")
    def test_missing_reverse_dns_answer_does_not_abort_surface(self, get_json):
        def fake_json(url):
            if "crt.sh" in url:
                return []
            if "type=PTR" in url:
                return {"Status": 3}
            record_type = url.rsplit("type=", 1)[-1]
            return {"Answer": [{"data": "8.8.8.8" if record_type == "A" else "mail.example.com."}]}

        get_json.side_effect = fake_json
        surface = discover_surface("example.com", limit=5, include_dns=True)

        self.assertEqual(surface.subdomains, [])
        self.assertTrue(surface.dns_records)
        self.assertFalse(any(record["type"] == "PTR" for record in surface.dns_records))


if __name__ == "__main__":
    unittest.main()
