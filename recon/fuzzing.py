from __future__ import annotations

import ipaddress
import socket
import time
from collections.abc import Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from recon.safety import TargetError, normalize_public_url, require_authorization


MAX_CASES = 40
TIMEOUT_SECONDS = 2.5
MAX_RESPONSE_BYTES = 64_000
DEFAULT_PATHS = (
    "/robots.txt",
    "/sitemap.xml",
    "/security.txt",
    "/.well-known/security.txt",
    "/manifest.json",
    "/openapi.json",
    "/swagger.json",
    "/api/openapi.json",
    "/api/health",
    "/api/status",
    "/health",
    "/status",
    "/login",
    "/admin",
    "/graphql",
    "/docs",
)


class _NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # noqa: N802
        return None


def _public_dns(host: str) -> None:
    try:
        addresses = {item[4][0] for item in socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)}
    except OSError as exc:
        raise TargetError("La cible ne possède pas de résolution DNS exploitable.") from exc
    if not addresses or any(
        (address := ipaddress.ip_address(value)).is_private
        or address.is_loopback
        or address.is_link_local
        or address.is_reserved
        or address.is_multicast
        for value in addresses
    ):
        raise TargetError("Les cibles locales, privées ou réservées sont refusées.")


def _safe_path(value: object) -> str | None:
    raw = str(value or "").strip()
    if not raw or len(raw) > 160 or "\\" in raw or any(ord(char) < 32 or ord(char) == 127 for char in raw):
        return None
    path = raw if raw.startswith("/") else f"/{raw}"
    if "//" in path or ".." in path or "?" in path or "#" in path:
        return None
    return path


def _request(url: str) -> dict:
    started = time.perf_counter()
    request = Request(
        url,
        method="GET",
        headers={
            "Accept": "text/html,application/json,text/plain;q=0.9,*/*;q=0.1",
            "User-Agent": "Vigilis-Safe-Fuzzer/1.0 authorized-discovery",
        },
    )
    try:
        response = build_opener(_NoRedirect()).open(request, timeout=TIMEOUT_SECONDS)
        content_length = int(response.headers.get("Content-Length", "0") or 0)
        body = response.read(MAX_RESPONSE_BYTES + 1) if content_length <= MAX_RESPONSE_BYTES else b""
        return {
            "status": response.status,
            "content_type": response.headers.get("Content-Type", ""),
            "content_length": content_length or len(body),
            "location": response.headers.get("Location"),
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        }
    except HTTPError as exc:
        return {
            "status": exc.code,
            "content_type": exc.headers.get("Content-Type", "") if exc.headers else "",
            "content_length": int(exc.headers.get("Content-Length", "0") or 0) if exc.headers else None,
            "location": exc.headers.get("Location") if exc.headers else None,
            "duration_ms": round((time.perf_counter() - started) * 1000, 1),
        }
    except (OSError, URLError, TimeoutError) as exc:
        return {"status": None, "state": "unreachable", "error": str(exc), "duration_ms": round((time.perf_counter() - started) * 1000, 1)}


def run_safe_content_fuzzing(target_url: str, requested_paths: Iterable[object] | None = None) -> dict:
    normalized = normalize_public_url(target_url)
    parsed = urlsplit(normalized)
    _public_dns(parsed.hostname or "")
    origin = urlunsplit((parsed.scheme, parsed.netloc, "/", "", ""))
    values = list(requested_paths or DEFAULT_PATHS)
    paths = list(dict.fromkeys(path for path in (_safe_path(value) for value in values) if path))[:MAX_CASES]
    started = time.perf_counter()
    baseline = _request(origin)
    cases = []
    for path in paths:
        result = _request(urljoin(origin, path.lstrip("/")))
        status = result.get("status")
        if status is None:
            state = "unreachable"
        elif 200 <= status < 300:
            state = "found"
        elif status in {401, 403}:
            state = "protected"
        elif 300 <= status < 400:
            state = "redirect"
        else:
            state = "not_found_or_error"
        size_delta = 0
        if baseline.get("content_length") is not None and result.get("content_length") is not None:
            size_delta = abs(int(result["content_length"]) - int(baseline["content_length"]))
        baseline_diff = bool(
            baseline.get("status") is not None
            and status != 404
            and (status != baseline.get("status") or result.get("content_type") != baseline.get("content_type") or size_delta > 1024)
        )
        cases.append({
            "path": path,
            "url": urljoin(origin, path.lstrip("/")),
            **result,
            "state": state,
            "anomaly": state in {"found", "protected", "redirect"} or bool(status and status >= 500) or baseline_diff,
            "comparison": {"baseline_status": baseline.get("status"), "size_delta": size_delta},
        })
    anomalies = [case for case in cases if case.get("anomaly")]
    return {
        "mode": "Fuzzing de contenu borné · GET uniquement",
        "target_url": origin,
        "authorization": "Périmètre auto-déclaré; sans identifiants, payloads d’injection ni modification de données.",
        "baseline": {key: baseline.get(key) for key in ("status", "content_type", "content_length")},
        "limits": {"max_cases": MAX_CASES, "timeout_seconds": TIMEOUT_SECONDS, "max_response_bytes": MAX_RESPONSE_BYTES, "method": "GET", "concurrency": 1},
        "cases": cases,
        "summary": {"tested": len(cases), "found": sum(case["state"] == "found" for case in cases), "protected": sum(case["state"] == "protected" for case in cases), "anomalies": len(anomalies)},
        "recommendations": ["Examiner manuellement les chemins marqués anomaly.", "Vérifier les contrôles d’accès des réponses 2xx, 401 et 403."] if anomalies else ["Aucun chemin atypique détecté."],
        "duration_ms": round((time.perf_counter() - started) * 1000, 1),
    }
