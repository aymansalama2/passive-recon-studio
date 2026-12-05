import unittest

from recon.models import ReconReport, SourceResult
from recon.report import csv_bytes, html_bytes, json_bytes
from recon.sources import _in_scope, _redact_url


class SourceHelperTests(unittest.TestCase):
    def test_scope_is_exact_or_subdomain(self):
        self.assertTrue(_in_scope("api.example.com", "example.com"))
        self.assertTrue(_in_scope("example.com", "example.com"))
        self.assertFalse(_in_scope("example.com.evil.test", "example.com"))

    def test_redacts_query_and_fragment(self):
        self.assertEqual(_redact_url("https://example.com/path?token=secret#top"), "https://example.com/path")

    def test_exports_keep_report_content(self):
        report = ReconReport("test", "example.com", "2026-01-01T00:00:00Z", "test", status="complete", progress=100)
        report.source_results.append(SourceResult("demo", "Demo", "Test", "Demo", status="complete", count=1))
        json_payload = json_bytes(report).decode("utf-8")
        csv_payload = csv_bytes(report).decode("utf-8-sig")
        html_payload = html_bytes(report).decode("utf-8")
        self.assertIn('"target": "example.com"', json_payload)
        self.assertIn("category", csv_payload)
        self.assertIn("example.com", html_payload)


if __name__ == "__main__":
    unittest.main()
