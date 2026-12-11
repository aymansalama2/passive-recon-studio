from __future__ import annotations

import ipaddress
import os
import re
import socket
import ssl
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from typing import Callable
from urllib.parse import urlsplit
from uuid import uuid4

from .models import utc_now
from .safety import TargetError, require_authorization


BALANCED_PORTS = (
    21,
    22,
    25,
    53,
    80,
    110,
    143,
    443,
    445,
    465,
    587,
    993,
    995,
    1433,
    1521,
    2049,
    2375,
    3000,
    3306,
    3389,
    5000,
    5432,
    5900,
    6379,
    8000,
    8080,
    8443,
    9200,
    27017,
)

HTTP_PORTS = {80, 81, 3000, 5000, 8000, 8008, 8080, 8081, 8888, 9000}
HTTPS_PORTS = {443, 4443, 8443, 9443}
SERVICE_NAMES = {
    21: "ftp",
    22: "ssh",
    23: "telnet",
    25: "smtp",
    53: "dns",
    80: "http",
    110: "pop3",
    143: "imap",
    443: "https",
    445: "smb",
    465: "smtps",
    587: "submission",
    993: "imaps",
    995: "pop3s",
    1433: "mssql",
    1521: "oracle",
    2049: "nfs",
    2375: "docker",
    3000: "http-alt",
    3306: "mysql",
    3389: "rdp",
    5000: "http-alt",
    5432: "postgresql",
    5900: "vnc",
    6379: "redis",
    8000: "http-alt",
    8080: "http-proxy",
    8443: "https-alt",
    9200: "elasticsearch",
    27017: "mongodb",
}

PROFILE_DEFAULTS = {
    "balanced": {
        "ports": BALANCED_PORTS,
        "timeout": 1.5,
        "concurrency": 8,
    },
    "aggressive": {
        "ports": tuple(range(1, 1025)),
        "timeout": 0.7,
        "concurrency": 32,
    },
}

_LABEL_RE = re.compile(r"^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$")


def _env_flag(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes", "on"}


def _max_ports() -> int:
    try:
        value = int(os.getenv("PASSIVE_RECON_ACTIVE_MAX_PORTS", "1024"))
    except ValueError:
        value = 1024
    return max(1, min(value, 4096))


def active_scan_capabilities() -> dict[str, object]:
    """Expose safe capability metadata without returning the configured scope."""
    scope_configured = bool(os.getenv("PASSIVE_RECON_ACTIVE_SCOPE", "").strip())
    return {
        "enabled": _env_flag("PASSIVE_RECON_ENABLE_ACTIVE") and scope_configured,
        "scope_configured": scope_configured,
        "profiles": ["balanced", "aggressive"],
        "max_ports": _max_ports(),
        "scope_variable": "PASSIVE_RECON_ACTIVE_SCOPE",
        "mode": "TCP connect + HTTP HEAD + TLS metadata",
        "limitations": [
            "Aucun exploit, brute-force, UDP, SYN raw ou déni de service.",
            "La cible doit figurer dans l'allowlist de l'environnement.",
        ],
    }


def normalize_active_target(raw: str) -> str:
    """Normalize a lab host without accepting a path, credentials, or port."""
    value = (raw or "").strip()
    if not value:
        raise TargetError("Indiquez un nom d'hôte ou une adresse IP de lab.")
    candidate = value if "://" in value else f"//{value}"
    try:
        parsed = urlsplit(candidate)
        host = (parsed.hostname or "").rstrip(".").lower()
        port = parsed.port
    except ValueError as exc:
        raise TargetError("La cible active est invalide.") from exc
    if not host or parsed.username or parsed.password or port:
        raise TargetError("La cible active doit être un hôte ou une IP sans port.")
    if parsed.path not in {"", "/"} or parsed.query or parsed.fragment:
        raise TargetError("La cible active ne doit pas contenir de chemin ou de requête.")
    try:
        return str(ipaddress.ip_address(host))
    except ValueError:
        pass
    try:
        host = host.encode("idna").decode("ascii")
    except UnicodeError as exc:
        raise TargetError("Le nom d'hôte internationalisé est invalide.") from exc
    labels = host.split(".")
    if len(host) > 253 or any(not _LABEL_RE.fullmatch(label) for label in labels):
        raise TargetError("Le nom d'hôte contient un label invalide.")
    return host


def parse_port_spec(raw: str, profile: str, *, max_ports: int | None = None) -> tuple[int, ...]:
    """Parse a bounded comma-separated port/range list."""
    selected_profile = profile.strip().lower() if isinstance(profile, str) else ""
    if selected_profile not in PROFILE_DEFAULTS:
        raise TargetError("Le profil actif doit être balanced ou aggressive.")
    limit = _max_ports() if max_ports is None else max(1, int(max_ports))
    value = (raw or "").strip()
    if not value:
        ports = set(PROFILE_DEFAULTS[selected_profile]["ports"])
    else:
        ports: set[int] = set()
        for token in value.split(","):
            part = token.strip()
            if not part:
                continue
            if "-" in part:
                start_text, end_text = part.split("-", 1)
                try:
                    start, end = int(start_text), int(end_text)
                except ValueError as exc:
                    raise TargetError(f"Plage de ports invalide: {part}.") from exc
                if start > end:
                    start, end = end, start
                if end - start + 1 > limit:
                    raise TargetError(f"La plage dépasse la limite de {limit} ports.")
                ports.update(range(start, end + 1))
            else:
                try:
                    ports.add(int(part))
                except ValueError as exc:
                    raise TargetError(f"Port invalide: {part}.") from exc
    if not ports or any(port < 1 or port > 65535 for port in ports):
        raise TargetError("Les ports doivent être compris entre 1 et 65535.")
    if len(ports) > limit:
        raise TargetError(f"La collecte active est limitée à {limit} ports.")
    return tuple(sorted(ports))


def _scope_entries() -> list[tuple[str, object]]:
    entries: list[tuple[str, object]] = []
    for raw_entry in os.getenv("PASSIVE_RECON_ACTIVE_SCOPE", "").split(","):
        entry = raw_entry.strip().lower()
        if not entry:
            continue
        try:
            if "/" in entry or re.fullmatch(r"\d+(?:\.\d+){3}", entry):
                entries.append(("network", ipaddress.ip_network(entry, strict=False)))
                continue
        except ValueError as exc:
            raise TargetError(f"Entrée d'allowlist invalide: {entry}.") from exc
        if entry.startswith("*."):
            entry = entry[1:]
        entries.append(("host", entry.rstrip(".")))
    if not entries:
        raise TargetError(
            "Le mode actif est désactivé: définissez PASSIVE_RECON_ACTIVE_SCOPE."
        )
    return entries


def _resolve_addresses(host: str) -> list[str]:
    try:
        values = {
            str(item[4][0])
            for item in socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)
        }
    except socket.gaierror as exc:
        raise TargetError("La cible active ne se résout pas.") from exc
    return sorted(values)


def require_active_scope(host: str) -> list[str]:
    """Require an explicit host or network allowlist before any connection."""
    entries = _scope_entries()
    try:
        host_ip = ipaddress.ip_address(host)
    except ValueError:
        host_ip = None
    addresses = [str(host_ip)] if host_ip else _resolve_addresses(host)
    for kind, value in entries:
        if kind == "host":
            expected = str(value)
            if host == expected or host.endswith(f".{expected.lstrip('.')}"):
                return addresses
        else:
            network = value
            if all(ipaddress.ip_address(address) in network for address in addresses):
                return addresses
    raise TargetError("La cible active ne figure pas dans PASSIVE_RECON_ACTIVE_SCOPE.")


def _safe_header(value: object, limit: int = 220) -> str:
    return " ".join(str(value or "").split())[:limit]


def _socket_endpoint(address: str, port: int) -> tuple[object, ...]:
    return (address, port, 0, 0) if ":" in address else (address, port)


def _service_name(port: int) -> str:
    if port in SERVICE_NAMES:
        return SERVICE_NAMES[port]
    try:
        return socket.getservbyport(port, "tcp")
    except (OSError, ValueError):
        return "unknown"


def _tls_certificate(tls_socket: ssl.SSLSocket) -> dict[str, object]:
    certificate = tls_socket.getpeercert()
    not_after = str(certificate.get("notAfter", ""))
    expires_at = ""
    if not_after:
        try:
            expires_at = datetime.fromtimestamp(
                ssl.cert_time_to_seconds(not_after), tz=timezone.utc
            ).isoformat()
        except (TypeError, ValueError, OverflowError):
            expires_at = ""
    return {
        "subject": _safe_header(certificate.get("subject")),
        "issuer": _safe_header(certificate.get("issuer")),
        "expires_at": expires_at,
        "san_count": len(certificate.get("subjectAltName", ())),
    }


def _http_head(
    address: str,
    host: str,
    port: int,
    timeout: float,
    *,
    use_tls: bool,
) -> tuple[dict[str, object], dict[str, object]]:
    """Send one bounded HEAD request on an already-open, in-scope endpoint."""
    raw_socket: socket.socket | None = None
    connection: socket.socket | None = None
    tls_details: dict[str, object] = {}
    try:
        raw_socket = socket.create_connection(_socket_endpoint(address, port), timeout=timeout)
        connection = raw_socket
        if use_tls:
            context = ssl.create_default_context()
            try:
                server_name = None if ipaddress.ip_address(host) else host
            except ValueError:
                server_name = host
            connection = context.wrap_socket(raw_socket, server_hostname=server_name)
            tls_socket = connection
            tls_details = {
                "status": "verified",
                "protocol": tls_socket.version() or "unknown",
                "cipher": (tls_socket.cipher() or ("unknown", "", 0))[0],
                "certificate": _tls_certificate(tls_socket),
            }
        else:
            tls_details = {"status": "not_applicable"}

        connection.settimeout(timeout)
        request = (
            f"HEAD / HTTP/1.1\r\nHost: {host}\r\n"
            "User-Agent: PassiveReconStudio-ActiveLab/1.0\r\n"
            "Accept: */*\r\nConnection: close\r\n\r\n"
        ).encode("ascii", errors="strict")
        connection.sendall(request)
        response = connection.recv(16_384)
        header_block = response.split(b"\r\n\r\n", 1)[0].decode("iso-8859-1", errors="replace")
        lines = header_block.splitlines()
        status_line = lines[0] if lines else ""
        match = re.match(r"HTTP/[^ ]+\s+(\d{3})\s*(.*)", status_line)
        headers: dict[str, str] = {}
        for line in lines[1:80]:
            if ":" not in line:
                continue
            key, value = line.split(":", 1)
            headers[key.strip().lower()] = _safe_header(value)
        return (
            {
                "status": int(match.group(1)) if match else None,
                "reason": _safe_header(match.group(2)) if match else "",
                "server": headers.get("server", ""),
                "content_type": headers.get("content-type", ""),
                "location": headers.get("location", ""),
            },
            tls_details,
        )
    except ssl.SSLCertVerificationError:
        return ({"status": None, "error_type": "SSLCertVerificationError"}, {"status": "verification_error"})
    except (ssl.SSLError, OSError, UnicodeError) as exc:
        return ({"status": None, "error_type": type(exc).__name__}, tls_details or {"status": "unavailable"})
    finally:
        if connection is not None:
            try:
                connection.close()
            except OSError:
                pass
        elif raw_socket is not None:
            try:
                raw_socket.close()
            except OSError:
                pass


@dataclass(slots=True)
class ActivePortObservation:
    port: int
    status: str
    service: str
    latency_ms: int | None = None
    http: dict[str, object] = field(default_factory=dict)
    tls: dict[str, object] = field(default_factory=dict)
    error_type: str = ""

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


@dataclass(slots=True)
class ActiveScanReport:
    job_id: str
    target: str
    profile: str
    created_at: str
    mode: str
    status: str = "queued"
    progress: int = 0
    completed_at: str | None = None
    resolved_addresses: list[str] = field(default_factory=list)
    ports_requested: list[int] = field(default_factory=list)
    observations: list[ActivePortObservation] = field(default_factory=list)
    findings: list[dict[str, object]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        payload = asdict(self)
        payload["observations"] = [item.as_dict() for item in self.observations]
        payload["stats"] = {
            "ports_requested": len(self.ports_requested),
            "ports_scanned": len(self.observations),
            "open_ports": sum(1 for item in self.observations if item.status == "open"),
            "http_services": sum(1 for item in self.observations if item.http),
            "tls_services": sum(1 for item in self.observations if item.tls.get("status") == "verified"),
        }
        return payload


def _scan_port(address: str, host: str, port: int, timeout: float) -> ActivePortObservation:
    started = time.perf_counter()
    try:
        with socket.create_connection(_socket_endpoint(address, port), timeout=timeout):
            pass
    except ConnectionRefusedError as exc:
        elapsed = int((time.perf_counter() - started) * 1000)
        return ActivePortObservation(port, "closed", _service_name(port), elapsed, error_type=type(exc).__name__)
    except TimeoutError as exc:
        elapsed = int((time.perf_counter() - started) * 1000)
        return ActivePortObservation(port, "filtered", _service_name(port), elapsed, error_type=type(exc).__name__)
    except OSError as exc:
        elapsed = int((time.perf_counter() - started) * 1000)
        status = "closed" if getattr(exc, "errno", None) in {10061, 111} else "filtered"
        return ActivePortObservation(port, status, _service_name(port), elapsed, error_type=type(exc).__name__)

    elapsed = int((time.perf_counter() - started) * 1000)
    http_details: dict[str, object] = {}
    tls_details: dict[str, object] = {}
    if port in HTTP_PORTS:
        http_details, tls_details = _http_head(address, host, port, timeout, use_tls=False)
    elif port in HTTPS_PORTS:
        http_details, tls_details = _http_head(address, host, port, timeout, use_tls=True)
    return ActivePortObservation(port, "open", _service_name(port), elapsed, http_details, tls_details)


def scan_target(
    target: str,
    profile: str,
    ports: tuple[int, ...],
    *,
    cancel_event: threading.Event,
    addresses: list[str] | None = None,
    progress: Callable[[int, int], None] | None = None,
) -> dict[str, object]:
    resolved_addresses = list(addresses or require_active_scope(target))
    address = resolved_addresses[0]
    settings = PROFILE_DEFAULTS[profile]
    observations: list[ActivePortObservation] = []
    completed = 0
    with ThreadPoolExecutor(max_workers=int(settings["concurrency"]), thread_name_prefix="active-port") as pool:
        futures = {pool.submit(_scan_port, address, target, port, float(settings["timeout"])): port for port in ports}
        for future in as_completed(futures):
            if cancel_event.is_set():
                for pending in futures:
                    pending.cancel()
                break
            observations.append(future.result())
            completed += 1
            if progress:
                progress(completed, len(ports))
    observations.sort(key=lambda item: item.port)
    findings: list[dict[str, object]] = []
    open_ports = [item for item in observations if item.status == "open"]
    if open_ports:
        findings.append(
            {
                "level": "info",
                "title": "Ports TCP accessibles",
                "detail": ", ".join(f"{item.port}/{item.service}" for item in open_ports),
                "recommendation": "Vérifier que chaque service est prévu dans le périmètre du lab et protégé selon son rôle.",
            }
        )
    tls_errors = [item for item in open_ports if item.tls.get("status") == "verification_error"]
    if tls_errors:
        findings.append(
            {
                "level": "warning",
                "title": "Validation TLS à examiner",
                "detail": f"{len(tls_errors)} service(s) TLS n'ont pas pu être validés par le magasin de confiance local.",
                "recommendation": "Vérifier le nom, l'expiration et la chaîne du certificat dans le lab.",
            }
        )
    return {
        "resolved_addresses": resolved_addresses,
        "observations": observations,
        "findings": findings,
        "cancelled": bool(cancel_event.is_set()),
    }


class ActiveScanManager:
    """Active lab scans with explicit environment scope and bounded TCP probes."""

    def __init__(self) -> None:
        self._jobs: dict[str, ActiveScanReport] = {}
        self._cancel_events: dict[str, threading.Event] = {}
        self._lock = threading.RLock()
        self._runner = ThreadPoolExecutor(max_workers=2, thread_name_prefix="active-job")

    def create(
        self,
        raw_target: str,
        *,
        authorized: bool,
        lab_ack: bool,
        profile: str = "balanced",
        port_spec: str = "",
    ) -> ActiveScanReport:
        require_authorization(authorized)
        if lab_ack is not True:
            raise TargetError("Confirmez le mode lab actif et ses règles d'engagement.")
        capabilities = active_scan_capabilities()
        if not capabilities["enabled"]:
            raise TargetError(
                "Le mode actif est désactivé. Définissez PASSIVE_RECON_ENABLE_ACTIVE=true et PASSIVE_RECON_ACTIVE_SCOPE."
            )
        target = normalize_active_target(raw_target)
        addresses = require_active_scope(target)
        selected_profile = profile.strip().lower() if isinstance(profile, str) else ""
        ports = parse_port_spec(port_spec, selected_profile)
        job_id = f"active-{uuid4().hex[:10]}"
        report = ActiveScanReport(
            job_id=job_id,
            target=target,
            profile=selected_profile,
            created_at=utc_now(),
            mode=f"lab actif · {selected_profile}",
            resolved_addresses=list(addresses),
            ports_requested=list(ports),
            warnings=[
                "Sonde TCP connect bornée; aucun exploit, identifiant ou contenu applicatif n'est envoyé.",
                "Le premier résultat DNS résolu est utilisé pour éviter une dérive de cible pendant la passe.",
            ],
        )
        with self._lock:
            self._jobs[job_id] = report
            self._cancel_events[job_id] = threading.Event()
        self._runner.submit(self._run, report, ports, self._cancel_events[job_id])
        return report

    def get(self, job_id: str) -> ActiveScanReport | None:
        with self._lock:
            return self._jobs.get(job_id)

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            report = self._jobs.get(job_id)
            event = self._cancel_events.get(job_id)
            if not report or not event or report.status in {"complete", "error", "cancelled"}:
                return False
            event.set()
            report.status = "cancelling"
            return True

    def _run(self, report: ActiveScanReport, ports: tuple[int, ...], cancel_event: threading.Event) -> None:
        with self._lock:
            report.status = "running"
            report.progress = 5

        def update_progress(done: int, total: int) -> None:
            with self._lock:
                report.progress = 5 + int((done / max(total, 1)) * 90)

        try:
            result = scan_target(
                report.target,
                report.profile,
                ports,
                cancel_event=cancel_event,
                addresses=report.resolved_addresses,
                progress=update_progress,
            )
            with self._lock:
                report.resolved_addresses = list(result["resolved_addresses"])
                report.observations = list(result["observations"])
                report.findings = list(result["findings"])
                report.completed_at = utc_now()
                report.status = "cancelled" if result["cancelled"] else "complete"
                report.progress = 100 if report.status == "complete" else report.progress
        except TargetError as exc:
            with self._lock:
                report.status = "error"
                report.completed_at = utc_now()
                report.warnings.append(str(exc))
        except Exception as exc:  # pragma: no cover - filet de sécurité réseau
            with self._lock:
                report.status = "error"
                report.completed_at = utc_now()
                report.warnings.append(f"Erreur de sonde active: {type(exc).__name__}.")

    def shutdown(self) -> None:
        self._runner.shutdown(wait=False, cancel_futures=True)
