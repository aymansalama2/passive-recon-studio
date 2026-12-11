import unittest

from app import _is_loopback_bind, _payload_bool


class RequestValidationTests(unittest.TestCase):
    def test_payload_bool_rejects_truthy_strings(self):
        self.assertTrue(_payload_bool({"authorized": True}, "authorized", default=False))
        self.assertFalse(_payload_bool({}, "authorized", default=False))
        with self.assertRaises(ValueError):
            _payload_bool({"authorized": "false"}, "authorized", default=False)
        with self.assertRaises(ValueError):
            _payload_bool({"authorized": 1}, "authorized", default=False)

    def test_remote_bind_requires_explicit_opt_in(self):
        self.assertTrue(_is_loopback_bind("127.0.0.1"))
        self.assertTrue(_is_loopback_bind("::1"))
        self.assertTrue(_is_loopback_bind("localhost"))
        self.assertFalse(_is_loopback_bind("0.0.0.0"))


if __name__ == "__main__":
    unittest.main()
