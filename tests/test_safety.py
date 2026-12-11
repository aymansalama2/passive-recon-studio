import unittest

from recon.safety import TargetError, normalize_target, require_authorization


class SafetyTests(unittest.TestCase):
    def test_normalizes_scheme_and_trailing_dot(self):
        self.assertEqual(normalize_target("HTTPS://Example.COM."), "example.com")

    def test_accepts_idna_domain(self):
        self.assertEqual(normalize_target("münich.fr"), "xn--mnich-kva.fr")

    def test_rejects_ip(self):
        with self.assertRaises(TargetError):
            normalize_target("192.0.2.10")

    def test_rejects_local_suffix(self):
        with self.assertRaises(TargetError):
            normalize_target("service.internal")

    def test_requires_authorization(self):
        with self.assertRaises(TargetError):
            require_authorization(False)

    def test_requires_a_real_boolean_authorization(self):
        for value in ("false", 1, [], {"authorized": True}):
            with self.subTest(value=value), self.assertRaises(TargetError):
                require_authorization(value)


if __name__ == "__main__":
    unittest.main()
