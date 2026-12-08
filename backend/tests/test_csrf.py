import asyncio
import unittest

from starlette.requests import Request
from starlette.responses import Response

from app.middleware.csrf import CSRFMiddleware


ALLOWED_ORIGINS = {"https://store.example.com"}


def make_request(method, headers=None):
    raw_headers = [
        (name.lower().encode("latin-1"), value.encode("latin-1"))
        for name, value in (headers or {}).items()
    ]
    return Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": method,
            "scheme": "https",
            "path": "/api/test",
            "raw_path": b"/api/test",
            "query_string": b"",
            "headers": raw_headers,
            "server": ("api.example.com", 443),
            "client": ("127.0.0.1", 12345),
        }
    )


async def continue_request(request):
    return Response(status_code=200)


class CSRFMiddlewareTests(unittest.TestCase):
    def setUp(self):
        self.middleware = CSRFMiddleware(lambda scope, receive, send: None, ALLOWED_ORIGINS)

    def dispatch(self, method, headers=None):
        return asyncio.run(self.middleware.dispatch(make_request(method, headers), continue_request))

    def test_allows_mutation_from_trusted_origin(self):
        response = self.dispatch("POST", {"origin": "https://store.example.com"})
        self.assertEqual(response.status_code, 200)

    def test_allows_cross_site_mutation_from_trusted_origin(self):
        response = self.dispatch(
            "POST",
            {
                "origin": "https://store.example.com",
                "sec-fetch-site": "cross-site",
            },
        )
        self.assertEqual(response.status_code, 200)

    def test_allows_mutation_with_trusted_referer(self):
        response = self.dispatch("POST", {"referer": "https://store.example.com/checkout"})
        self.assertEqual(response.status_code, 200)

    def test_rejects_mutation_from_untrusted_origin(self):
        response = self.dispatch("POST", {"origin": "https://attacker.example"})
        self.assertEqual(response.status_code, 403)

    def test_rejects_origin_with_path(self):
        response = self.dispatch("POST", {"origin": "https://store.example.com/checkout"})
        self.assertEqual(response.status_code, 403)

    def test_rejects_cross_site_fetch_metadata_from_untrusted_origin(self):
        response = self.dispatch(
            "PUT",
            {
                "origin": "https://attacker.example",
                "sec-fetch-site": "cross-site",
            },
        )
        self.assertEqual(response.status_code, 403)

    def test_rejects_cookie_request_without_origin(self):
        response = self.dispatch("POST", {"cookie": "session=abc"})
        self.assertEqual(response.status_code, 403)

    def test_allows_bearer_api_client_without_cookie_or_origin(self):
        response = self.dispatch("POST", {"authorization": "Bearer token"})
        self.assertEqual(response.status_code, 200)

    def test_does_not_block_safe_reads(self):
        response = self.dispatch("GET", {"origin": "https://attacker.example"})
        self.assertEqual(response.status_code, 200)
