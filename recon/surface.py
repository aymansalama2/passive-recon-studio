from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


MAX_RESPONSE_BYTES = 4_000_000
USER_AGENT = "VigilisTechnologyMap/2.0 (authorized-passive-surface)"
DNS_TYPES = ("A", "AAAA", "CNAME", "MX", "NS", "TXT")


@dataclass(slots=True)
class PassiveSurface:
    root_host: str
    subdomains: list[str] = field(default_factory=list)
    dns_records: list[dict[str, str]] = field(default_factory=list)
    sources: list[dict[str, str]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def _get_json(url: str, *, timeout: float = 15.0) -> object:
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:  # nosec B310 - URL is a fixed public OSINT provider
        payload = response.read(MAX_RESPONSE_BYTES + 1)
    if len(payload) > MAX_RESPONSE_BYTES:
        raise ValueError("Réponse de source passive trop volumineuse.")
    return json.loads(payload.decode("utf-8", errors="replace"))


def _normalise_hostname(value: str) -> str | None:
    candidate = value.strip().lower().rstrip(".")
    if candidate.startswith("*."):
        candidate = candidate[2:]
    if not candidate:
        return None
    try:
        return candidate.encode("idna").decode("ascii")
    except UnicodeError:
        return None


def _is_subdomain(host: str, root_host: str) -> bool:
    return host != root_host and host.endswith(f".{root_host}")


def discover_certificate_subdomains(root_host: str) -> tuple[list[str], str | None]:
    """Read certificate names from crt.sh; no request is made to the target."""
    query = f"https://crt.sh/?q=%25.{quote(root_host, safe='')}&output=json"
    try:
        payload = _get_json(query)
    except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        return [], f"Certificate Transparency indisponible: {type(exc).__name__}."

    names: set[str] = set()
    if isinstance(payload, list):
        for item in payload:
            if not isinstance(item, dict):
                continue
            for raw_name in str(item.get("name_value", "")).splitlines():
                host = _normalise_hostname(raw_name)
                if host and _is_subdomain(host, root_host):
                    names.add(host)
    return sorted(names, key=lambda value: (value.count("."), value)), None


def query_public_dns(root_host: str) -> tuple[list[dict[str, str]], list[str]]:
    """Query public DNS-over-HTTPS for records of the root domain only."""
    records: list[dict[str, str]] = []
    warnings: list[str] = []
    for record_type in DNS_TYPES:
        query = f"https://dns.google/resolve?name={quote(root_host, safe='')}&type={record_type}"
        try:
            payload = _get_json(query)
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
            warnings.append(f"DNS {record_type} indisponible: {type(exc).__name__}.")
            continue
        if not isinstance(payload, dict):
            continue
        answers = payload.get("Answer", [])
        if not isinstance(answers, list):
            continue
        for answer in answers:
            if not isinstance(answer, dict) or not answer.get("data"):
                continue
            records.append(
                {
                    "host": root_host,
                    "type": record_type,
                    "value": str(answer["data"]),
                    "source": "Google Public DNS",
                    "source_url": query,
                }
            )
    return records, warnings


def discover_surface(root_host: str, *, limit: int = 12, include_dns: bool = True) -> PassiveSurface:
    limit = max(1, min(int(limit), 50))
    subdomains, certificate_warning = discover_certificate_subdomains(root_host)
    surface = PassiveSurface(
        root_host=root_host,
        subdomains=subdomains[:limit],
        sources=[
            {
                "id": "crt-sh",
                "name": "Certificate Transparency",
                "method": "crt.sh",
                "description": "Noms de certificats publics; aucun sondage du serveur cible.",
            }
        ],
    )
    if certificate_warning:
        surface.warnings.append(certificate_warning)
    if include_dns:
        records, warnings = query_public_dns(root_host)
        surface.dns_records = records
        surface.warnings.extend(warnings)
        surface.sources.append(
            {
                "id": "dns-google",
                "name": "DNS public",
                "method": "DNS-over-HTTPS",
                "description": "Enregistrements publics A, AAAA, CNAME, MX, NS et TXT du domaine racine.",
            }
        )
    if len(subdomains) > limit:
        surface.warnings.append(f"{len(subdomains) - limit} sous-domaines supplémentaires ont été trouvés mais ne sont pas cartographiés dans cette passe.")
    return surface
