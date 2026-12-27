from __future__ import annotations

import ipaddress
import json
from concurrent.futures import ThreadPoolExecutor
from dataclasses import asdict, dataclass, field
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen


MAX_RESPONSE_BYTES = 4_000_000
MAX_RELATED_DOMAINS = 500
USER_AGENT = "BlackTracerTechnologyMap/2.1 (authorized-passive-surface)"
DNS_TYPES = ("A", "AAAA", "CNAME", "MX", "NS", "TXT", "CAA", "SOA")
INFRASTRUCTURE_CORRELATION_LIMIT = 50


@dataclass(slots=True)
class PassiveSurface:
    root_host: str
    subdomains: list[str] = field(default_factory=list)
    related_domains: list[dict[str, str]] = field(default_factory=list)
    dns_records: list[dict[str, str]] = field(default_factory=list)
    sources: list[dict[str, str]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def _get_json(url: str, *, timeout: float = 15.0) -> object:
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urlopen(request, timeout=timeout) as response:  # nosec B310 - URLs are fixed public OSINT providers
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
    return host != root_host and host.endswith("." + root_host)


def _certificate_queries(root_host: str) -> list[str]:
    encoded = quote(root_host, safe="")
    # The broad query captures SANs; the wildcard query is a fallback for
    # providers that index wildcard certificates differently.
    return [
        "https://crt.sh/?q=" + encoded + "&output=json",
        "https://crt.sh/?q=%25." + encoded + "&output=json",
    ]


def _certificate_spotter_query(root_host: str) -> str:
    return "https://api.certspotter.com/v1/issuances?domain=" + quote(root_host, safe="") + "&include_subdomains=true&expand=dns_names"


def _certificate_names(root_host: str) -> tuple[set[str], str, str | None]:
    errors: list[str] = []
    for query in _certificate_queries(root_host):
        try:
            payload = _get_json(query)
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
            errors.append(type(exc).__name__)
            continue
        if not isinstance(payload, list):
            errors.append("FormatInattendu")
            continue
        names: set[str] = set()
        for item in payload:
            if not isinstance(item, dict):
                continue
            for raw_name in str(item.get("name_value", "")).splitlines():
                host = _normalise_hostname(raw_name)
                if host and _is_subdomain(host, root_host):
                    names.add(host)
        if names:
            return names, query, None
    # Cert Spotter is a second public CT index. It is used only when crt.sh
    # is empty/unavailable, preventing a transient provider response from
    # being displayed as an empty attack surface.
    fallback_query = _certificate_spotter_query(root_host)
    try:
        payload = _get_json(fallback_query)
    except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
        errors.append(type(exc).__name__)
    else:
        if isinstance(payload, list):
            names: set[str] = set()
            for item in payload:
                if not isinstance(item, dict):
                    continue
                raw_names = item.get("dns_names", [])
                if not isinstance(raw_names, list):
                    continue
                for raw_name in raw_names:
                    host = _normalise_hostname(str(raw_name))
                    if host and _is_subdomain(host, root_host):
                        names.add(host)
            if names:
                return names, fallback_query, None
        else:
            errors.append("FormatInattendu")
    warning = "Certificate Transparency indisponible"
    if errors:
        warning += ": " + ", ".join(errors) + "."
    else:
        warning += ": aucun nom de sous-domaine retourné."
    return set(), "", warning


def discover_certificate_subdomains(root_host: str) -> tuple[list[str], str | None]:
    """Read all in-scope certificate names; no request is made to the target."""
    names, _, warning = _certificate_names(root_host)
    return sorted(names, key=lambda value: (value.count("."), value)), warning


def _query_dns_types(host: str, record_types: tuple[str, ...]) -> tuple[list[dict[str, str]], list[str]]:
    records: list[dict[str, str]] = []
    warnings: list[str] = []
    for record_type in record_types:
        query = "https://dns.google/resolve?name=" + quote(host, safe="") + "&type=" + record_type
        try:
            payload = _get_json(query)
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
            warnings.append("DNS " + record_type + " indisponible: " + type(exc).__name__ + ".")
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
                    "host": host,
                    "type": record_type,
                    "value": str(answer["data"]),
                    "source": "Google Public DNS",
                    "source_url": query,
                }
            )
    return records, warnings


def query_public_dns(root_host: str) -> tuple[list[dict[str, str]], list[str]]:
    """Query public DNS-over-HTTPS for root, mail-policy and issuance records."""
    records, warnings = _query_dns_types(root_host, DNS_TYPES)
    dmarc_records, dmarc_warnings = _query_dns_types(f"_dmarc.{root_host}", ("TXT",))
    return records + dmarc_records, warnings + dmarc_warnings


def query_reverse_dns(records: list[dict[str, str]]) -> tuple[list[dict[str, str]], list[str]]:
    """Resolve PTR names for public A/AAAA answers without probing the host."""
    reverse_records: list[dict[str, str]] = []
    warnings: list[str] = []
    seen_ips: set[str] = set()
    for record in records:
        if record.get("type") not in {"A", "AAAA"}:
            continue
        value = record.get("value", "").strip()
        try:
            address = ipaddress.ip_address(value)
        except ValueError:
            continue
        if address.is_private or address.is_loopback or address.is_reserved or value in seen_ips:
            continue
        seen_ips.add(value)
        query = "https://dns.google/resolve?name=" + quote(address.reverse_pointer, safe="") + "&type=PTR"
        try:
            payload = _get_json(query)
        except (HTTPError, URLError, TimeoutError, OSError, ValueError, json.JSONDecodeError) as exc:
            warnings.append("Reverse DNS " + value + " indisponible: " + type(exc).__name__ + ".")
            continue
        if not isinstance(payload, dict):
            continue
        answers = payload.get("Answer", [])
        if not isinstance(answers, list):
            continue
        for answer in answers:
            if not isinstance(answer, dict) or not answer.get("data"):
                continue
            reverse_records.append(
                {
                    "host": value,
                    "type": "PTR",
                    "value": str(answer["data"]),
                    "source": "Google Public DNS",
                    "source_url": query,
                }
            )
    return reverse_records, warnings


def _related_entry(host: str, relation: str, source: str, source_url: str, detail: str) -> dict[str, str]:
    return {
        "host": host,
        "relation": relation,
        "source": source,
        "source_url": source_url,
        "detail": detail,
    }


def correlate_public_infrastructure(
    root_host: str,
    root_records: list[dict[str, str]],
    candidate_hosts: list[str],
) -> tuple[list[dict[str, str]], list[dict[str, str]], list[str]]:
    """Compare public A/AAAA/CNAME answers for in-scope CT names.

    This is deliberately bounded and uses only public DNS-over-HTTPS. It does
    not probe the returned IPs, enumerate ports, or claim that a shared CDN/IP
    proves ownership or an exclusive server relationship.
    """
    root_ips = {
        record.get("value", "").strip()
        for record in root_records
        if record.get("type") in {"A", "AAAA"} and record.get("value")
    }
    hosts = [host for host in candidate_hosts if host != root_host][:INFRASTRUCTURE_CORRELATION_LIMIT]
    if not hosts:
        return [], [], []
    related: list[dict[str, str]] = []
    records: list[dict[str, str]] = []
    warnings: list[str] = []

    def query(host: str) -> tuple[str, list[dict[str, str]], list[str]]:
        dns_records, dns_warnings = _query_dns_types(host, ("A", "AAAA", "CNAME"))
        return host, dns_records, dns_warnings

    # Four bounded public-source requests at a time keeps the local scan
    # responsive without creating a burst against the DNS provider.
    with ThreadPoolExecutor(max_workers=4, thread_name_prefix="dns-correlation") as pool:
        for host, host_records, host_warnings in pool.map(query, hosts):
            records.extend(host_records)
            for warning in host_warnings:
                if len(warnings) < 3:
                    warnings.append(f"Corrélation DNS de {host} indisponible: {warning}")
            matched_ips = sorted({record.get("value", "") for record in host_records if record.get("type") in {"A", "AAAA"} and record.get("value", "") in root_ips})
            if matched_ips:
                related.append(
                    _related_entry(
                        host,
                        "shared-public-ip",
                        "Google Public DNS",
                        next((record.get("source_url", "") for record in host_records if record.get("source_url")), ""),
                        "Même réponse A/AAAA publique que la cible racine (" + ", ".join(matched_ips) + "); cela ne prouve ni une propriété commune ni un serveur exclusif.",
                    )
                )
            for record in host_records:
                if record.get("type") == "CNAME" and record.get("value"):
                    related.append(
                        _related_entry(
                            host,
                            "subdomain-cname",
                            "Google Public DNS",
                            record.get("source_url", ""),
                            "CNAME public du nom découvert vers " + record.get("value", "") + "; la cible peut appartenir à un fournisseur.",
                        )
                    )
    return records, related, warnings


def discover_surface(root_host: str, *, limit: int = 12, include_dns: bool = True) -> PassiveSurface:
    limit = max(1, min(int(limit), 50))
    names, certificate_source, certificate_warning = _certificate_names(root_host)
    ordered_names = sorted(names, key=lambda value: (value.count("."), value))
    related_domains = [
        _related_entry(
            host,
            "certificate-name",
            "Certificate Transparency",
            certificate_source,
            "Nom public observé dans un certificat; il n'est pas forcément un serveur actif.",
        )
        for host in ordered_names[:MAX_RELATED_DOMAINS]
    ]
    surface = PassiveSurface(
        root_host=root_host,
        subdomains=ordered_names[:limit],
        related_domains=related_domains,
        sources=[
            {
                "id": "certificate-transparency",
                "name": "Certificate Transparency",
                "method": "crt.sh + Cert Spotter",
                "description": "Noms SAN de certificats publics avec fallback d'index; aucun sondage du serveur cible.",
            }
        ],
    )
    if certificate_warning:
        surface.warnings.append(certificate_warning)
    if len(ordered_names) > limit:
        surface.warnings.append(str(len(ordered_names) - limit) + " sous-domaines supplémentaires sont visibles dans la liste liée mais ne sont pas cartographiés dans cette passe.")
    if len(ordered_names) > MAX_RELATED_DOMAINS:
        surface.warnings.append("La liste des domaines liés est limitée à " + str(MAX_RELATED_DOMAINS) + " noms passifs.")

    if include_dns:
        records, warnings = query_public_dns(root_host)
        reverse_records, reverse_warnings = query_reverse_dns(records)
        surface.dns_records = records + reverse_records
        surface.warnings.extend(warnings)
        surface.warnings.extend(reverse_warnings)
        correlated_records, correlated_related, correlation_warnings = correlate_public_infrastructure(root_host, records, ordered_names)
        surface.dns_records.extend(correlated_records)
        surface.related_domains.extend(correlated_related)
        surface.warnings.extend(correlation_warnings)
        if len(ordered_names) > INFRASTRUCTURE_CORRELATION_LIMIT:
            surface.warnings.append(f"La corrélation A/AAAA/CNAME est limitée aux {INFRASTRUCTURE_CORRELATION_LIMIT} premiers noms CT pour préserver la charge des sources publiques.")
        for record in records:
            record_type = record.get("type", "")
            if record_type == "CNAME":
                host = _normalise_hostname(record.get("value", ""))
                if host:
                    surface.related_domains.append(
                        _related_entry(
                            host,
                            "cname-target",
                            record.get("source", "DNS public"),
                            record.get("source_url", ""),
                            "Cible CNAME publiée par le domaine racine; elle peut appartenir à un fournisseur d'hébergement.",
                        )
                    )
        for record in reverse_records:
            host = _normalise_hostname(record.get("value", ""))
            if host:
                surface.related_domains.append(
                    _related_entry(
                        host,
                        "reverse-dns",
                        record.get("source", "DNS public"),
                        record.get("source_url", ""),
                        "Nom PTR associé à une IP publique observée pour la cible.",
                    )
                )
        surface.sources.append(
            {
                "id": "dns-google",
                "name": "DNS public",
                "method": "DNS-over-HTTPS",
                "description": "Enregistrements publics A, AAAA, CNAME, MX, NS, TXT, CAA, SOA, DMARC et PTR des IP observées.",
            }
        )
        surface.sources.append(
            {
                "id": "dns-correlation",
                "name": "Corrélation d'infrastructure",
                "method": "A/AAAA/CNAME publics",
                "description": f"Compare jusqu'à {INFRASTRUCTURE_CORRELATION_LIMIT} noms CT aux réponses publiques de la cible racine; aucune connexion aux IP n'est effectuée.",
            }
        )
    deduped: dict[tuple[str, str], dict[str, str]] = {}
    for item in surface.related_domains:
        key = (item.get("host", ""), item.get("relation", ""))
        if key[0] and key not in deduped:
            deduped[key] = item
    surface.related_domains = list(deduped.values())[:MAX_RELATED_DOMAINS]
    return surface
