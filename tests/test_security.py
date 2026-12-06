import unittest

from recon.security import assess_dns_posture, assess_public_posture
from recon.technology import FetchedPage


class SecurityTests(unittest.TestCase):
    def test_flags_public_header_and_cookie_gaps_without_tls_network(self):
        page = FetchedPage(
            url="https://example.com/",
            status=200,
            content_type="text/html",
            headers={
                "server": "Apache/2.4.1",
                "set-cookie": "session=redacted; Path=/",
                "access-control-allow-origin": "*",
            },
            body="<html><body>public</body></html>",
            resource_urls=[],
            meta=[],
        )

        profile = assess_public_posture(page, include_tls=False)
        finding_ids = {item["id"] for item in profile["findings"]}

        self.assertIn("missing-strict-transport-security", finding_ids)
        self.assertIn("cookie-secure-session", finding_ids)
        self.assertIn("cookie-httponly-session", finding_ids)
        self.assertIn("cors-wildcard", finding_ids)
        self.assertLess(profile["score"], 100)

    def test_assesses_mail_dns_hygiene(self):
        profile = assess_dns_posture(
            "example.com",
            [
                {"host": "example.com", "type": "MX", "value": "10 mail.example.com.", "source_url": "https://dns.google/resolve"},
            ],
        )
        finding_ids = {item["id"] for item in profile["findings"]}

        self.assertIn("dns-missing-spf", finding_ids)
        self.assertIn("dns-missing-dmarc", finding_ids)
        self.assertIn("dns-missing-caa", finding_ids)


if __name__ == "__main__":
    unittest.main()
