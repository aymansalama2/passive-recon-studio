from __future__ import annotations

import json
import os
from dataclasses import dataclass
from html import unescape
from typing import Any, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .models import Evidence


class SourceError(RuntimeError):
    """Erreur de collecte sur une source publique."""


class SourceSkipped(SourceError):
    """La source est volontairement ignorée faute de configuration."""


_REDIRECT_SUFFIXES = (
    ".rdap.org",
    ".verisign.com",
    ".verisign-grs.com",
    ".arin.net",
    ".apnic.net",
    ".lacnic.net",
    ".afrinic.net",
    ".ripe.net",
    ".nominet.uk",
    ".nic.ch",
    ".nic.fr",
    ".registro.br",
)
_BASE_ALLOWED_HOSTS = {
    "crt.sh",
    "web.archive.org",
    "urlscan.io",
    "index.commoncrawl.org",
    "rdap.org",
    "cloudflare-dns.com",
    "api.securitytrails.com",
    "www.virustotal.com",
    "otx.alienvault.com",
}


class _SafeRedirectHandler(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        host = (urlsplit(newurl).hostname or "").lower()
        if host not in _BASE_ALLOWED_HOSTS and not any(host.endswith(suffix) for suffix in _REDIRECT_SUFFIXES):
            raise HTTPError(req.full_url, code, "Redirection vers une source non autorisée", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = build_opener(_SafeRedirectHandler())


@dataclass(frozen=True, slots=True)
class SourceSpec:
    source_id: str
    name: str
    method: str
    description: str
    collector: Callable[..., tuple[list[Evidence], str]]
    requires_key: str | None = None
    optional: bool = False


def _request_json(
    url: str,
    *,
    headers: dict[str, str] | None = None,
    timeout: int = 18,
    max_bytes: int = 3_000_000,
) -> Any:
    parsed = urlsplit(url)
    if parsed.scheme != "https":
        raise SourceError("La source n'utilise pas HTTPS.")
    request_headers = {
        "User-Agent": "PassiveReconStudio/1.0 (authorized-public-research)",
        "Accept": "application/json, text/plain;q=0.8, */*;q=0.1",
    }
    request_headers.update(headers or {})
    request = Request(url, headers=request_headers, method="GET")
    try:
        with _OPENER.open(request, timeout=timeout) as response:
            final_host = (urlsplit(response.geturl()).hostname or "").lower()
            if final_host not in _BASE_ALLOWED_HOSTS and not any(
                final_host.endswith(suffix) for suffix in _REDIRECT_SUFFIXES
            ):
                raise SourceError("La source a redirigé vers un hôte non autorisé.")
            payload = response.read(max_bytes + 1)
            if len(payload) > max_bytes:
                raise SourceError("La réponse de la source est trop volumineuse.")
            content_type = response.headers.get("Content-Type", "")
    except HTTPError as exc:
        if exc.code in {401, 403, 429}:
            raise SourceError(f"Source indisponible ({exc.code}).") from exc
        raise SourceError(f"Source HTTP {exc.code}.") from exc
    except (URLError, TimeoutError, OSError) as exc:
        raise SourceError("Source inaccessible ou délai dépassé.") from exc

    text = payload.decode("utf-8", errors="replace")
    if "json" in content_type.lower() or text.lstrip().startswith(("{", "[")):
        try:
            return json.loads(text)
        except json.JSONDecodeError as exc:
            raise SourceError("Réponse JSON illisible.") from exc
    return text


def _in_scope(host: str, target: str) -> bool:
    value = (host or "").lower().rstrip(".")
    return value == target or value.endswith(f".{target}")


def _clean_host(value: str) -> str:
    return value.strip().lower().lstrip("*.").rstrip(".")


def _redact_url(value: str) -> str:
    try:
        parsed = urlsplit(value)
        if not parsed.netloc:
            return value
        return urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", "", ""))
    except ValueError:
        return value.split("?", 1)[0]


def _evidence(
    category: str,
    value: str,
    label: str,
    source: str,
    source_url: str,
    *,
    confidence: str = "medium",
    tags: list[str] | None = None,
    details: dict[str, Any] | None = None,
) -> Evidence:
    return Evidence(
        category=category,
        value=str(value),
        label=label,
        source=source,
        source_url=source_url,
        confidence=confidence,
        tags=tags or [],
        details=details or {},
    )


def collect_crtsh(target: str, max_results: int = 150) -> tuple[list[Evidence], str]:
    source_url = f"https://crt.sh/?q=%25.{target}&output=json"
    payload = _request_json(source_url)
    if not isinstance(payload, list):
        raise SourceError("Format crt.sh inattendu.")
    evidence: list[Evidence] = []
    seen_hosts: set[str] = set()
    seen_certs: set[str] = set()
    for item in payload:
        if not isinstance(item, dict):
            continue
        cert_id = str(item.get("id", "")).strip()
        names = str(item.get("name_value", ""))
        valid_names: list[str] = []
        for raw_name in names.splitlines():
            host = _clean_host(raw_name)
            if host and _in_scope(host, target):
                valid_names.append(host)
                if host not in seen_hosts and len(seen_hosts) < max_results:
                    seen_hosts.add(host)
                    evidence.append(
                        _evidence(
                            "subdomain",
                            host,
                            "Nom observé dans un certificat",
                            "crt.sh",
                            source_url,
                            confidence="high",
                            tags=["certificate-transparency", "passive"],
                            details={"certificate_id": cert_id},
                        )
                    )
        if cert_id and valid_names and cert_id not in seen_certs:
            seen_certs.add(cert_id)
            evidence.append(
                _evidence(
                    "certificate",
                    f"crt-{cert_id}",
                    "Certificat public",
                    "crt.sh",
                    f"https://crt.sh/?id={quote(cert_id)}",
                    confidence="high",
                    tags=["certificate-transparency", "passive"],
                    details={
                        "names": valid_names[:30],
                        "issuer_ca_id": item.get("issuer_ca_id"),
                        "not_before": item.get("not_before"),
                        "not_after": item.get("not_after"),
                    },
                )
            )
    return evidence, f"{len(seen_hosts)} noms distincts extraits de la Certificate Transparency."


def collect_wayback(target: str, max_results: int = 120) -> tuple[list[Evidence], str]:
    params = urlencode(
        {
            "url": f"*.{target}/*",
            "output": "json",
            "fl": "timestamp,original,statuscode,mimetype",
            "filter": "statuscode:200",
            "collapse": "urlkey",
            "limit": str(max_results),
        }
    )
    source_url = f"https://web.archive.org/cdx/search/cdx?{params}"
    payload = _request_json(source_url)
    if not isinstance(payload, list) or not payload:
        return [], "Aucune capture exploitable dans l'archive publique."
    header = payload[0] if isinstance(payload[0], list) else []
    rows = payload[1:] if header else payload
    index = {str(name): i for i, name in enumerate(header)}
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for row in rows:
        if isinstance(row, dict):
            original = str(row.get("original", ""))
            timestamp = str(row.get("timestamp", ""))
            mimetype = str(row.get("mimetype", ""))
        elif isinstance(row, list) and header:
            original = str(row[index.get("original", 1)] if len(row) > index.get("original", 1) else "")
            timestamp = str(row[index.get("timestamp", 0)] if len(row) > index.get("timestamp", 0) else "")
            mimetype = str(row[index.get("mimetype", 3)] if len(row) > index.get("mimetype", 3) else "")
        else:
            continue
        if not original:
            continue
        clean_url = _redact_url(original)
        host = (urlsplit(clean_url).hostname or "").lower()
        if not _in_scope(host, target) or clean_url in seen:
            continue
        seen.add(clean_url)
        evidence.append(
            _evidence(
                "archived_url",
                clean_url,
                "URL publique archivée",
                "Wayback Machine",
                source_url,
                confidence="high",
                tags=["web-archive", "passive"],
                details={"capture": timestamp, "mime_type": mimetype},
            )
        )
        if host != target and host not in seen:
            evidence.append(
                _evidence(
                    "subdomain",
                    host,
                    "Hôte observé dans une archive",
                    "Wayback Machine",
                    source_url,
                    confidence="medium",
                    tags=["web-archive", "passive"],
                )
            )
    return evidence, f"{len(seen)} URLs publiques distinctes, paramètres retirés des preuves."


def collect_urlscan(target: str, max_results: int = 80) -> tuple[list[Evidence], str]:
    source_url = f"https://urlscan.io/api/v1/search/?q=domain:{quote(target)}&size={max_results}"
    payload = _request_json(source_url)
    if not isinstance(payload, dict):
        raise SourceError("Format URLScan inattendu.")
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for item in payload.get("results", []):
        if not isinstance(item, dict):
            continue
        result_id = str(item.get("_id", "")).strip()
        page = item.get("page") or {}
        page_url = _redact_url(str(page.get("url", "")))
        host = _clean_host(str(page.get("domain", "")))
        key = result_id or page_url
        if not key or key in seen:
            continue
        seen.add(key)
        if host and not _in_scope(host, target):
            continue
        evidence.append(
            _evidence(
                "observation",
                result_id or page_url,
                "Capture URLScan publique",
                "URLScan",
                f"https://urlscan.io/result/{quote(result_id)}/" if result_id else source_url,
                confidence="medium",
                tags=["urlscan", "passive"],
                details={
                    "url": page_url,
                    "domain": host,
                    "ip": page.get("ip"),
                    "server": page.get("server"),
                    "time": item.get("task", {}).get("time"),
                },
            )
        )
        if host and host != target:
            evidence.append(
                _evidence(
                    "subdomain",
                    host,
                    "Hôte observé dans URLScan",
                    "URLScan",
                    source_url,
                    confidence="medium",
                    tags=["urlscan", "passive"],
                )
            )
    return evidence, f"{len(seen)} captures publiques analysées."


def collect_commoncrawl(target: str, max_results: int = 120) -> tuple[list[Evidence], str]:
    collections_url = "https://index.commoncrawl.org/collinfo.json"
    collections = _request_json(collections_url)
    if not isinstance(collections, list) or not collections:
        raise SourceError("Index Common Crawl indisponible.")
    latest = next((item for item in collections if isinstance(item, dict) and item.get("cdx-api")), None)
    if not latest:
        raise SourceError("Aucun index Common Crawl utilisable.")
    api_url = str(latest["cdx-api"])
    query = urlencode(
        {
            "url": f"*.{target}/*",
            "output": "json",
            "filter": "status:200",
            "collapse": "urlkey",
            "pageSize": str(max_results),
        }
    )
    source_url = f"{api_url}?{query}"
    payload = _request_json(source_url)
    if not isinstance(payload, str):
        return [], "Aucune URL Common Crawl exploitable."
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for line in payload.splitlines():
        try:
            item = json.loads(line)
        except json.JSONDecodeError:
            continue
        original = _redact_url(str(item.get("url", ""))) if isinstance(item, dict) else ""
        host = (urlsplit(original).hostname or "").lower()
        if not original or not _in_scope(host, target) or original in seen:
            continue
        seen.add(original)
        evidence.append(
            _evidence(
                "archived_url",
                original,
                "URL indexée dans Common Crawl",
                "Common Crawl",
                source_url,
                confidence="medium",
                tags=["common-crawl", "passive"],
                details={"timestamp": item.get("timestamp"), "mime": item.get("mime")},
            )
        )
    return evidence, f"{len(seen)} URLs distinctes issues de {latest.get('name', 'l’index courant')}."


def collect_rdap(target: str, max_results: int = 50) -> tuple[list[Evidence], str]:
    del max_results
    source_url = f"https://rdap.org/domain/{quote(target)}"
    payload = _request_json(source_url)
    if not isinstance(payload, dict):
        raise SourceError("Format RDAP inattendu.")
    evidence: list[Evidence] = []
    for nameserver in payload.get("nameservers", []) or []:
        if not isinstance(nameserver, dict):
            continue
        host = _clean_host(str(nameserver.get("ldhName", "")))
        if host:
            evidence.append(
                _evidence(
                    "dns_record",
                    host,
                    "Serveur DNS déclaré par RDAP",
                    "RDAP",
                    source_url,
                    confidence="high",
                    tags=["rdap", "nameserver", "passive"],
                    details={"record_type": "NS"},
                )
            )
    for event in payload.get("events", []) or []:
        if not isinstance(event, dict):
            continue
        action = str(event.get("eventAction", "")).strip().lower()
        date = str(event.get("eventDate", "")).strip()
        if action and date:
            evidence.append(
                _evidence(
                    "registration",
                    f"{action}:{date}",
                    "Événement d'enregistrement",
                    "RDAP",
                    source_url,
                    confidence="high",
                    tags=["rdap", "passive"],
                    details={"event": action, "date": date},
                )
            )
    registrar_seen: set[str] = set()
    for entity in payload.get("entities", []) or []:
        if not isinstance(entity, dict) or "registrar" not in [str(role).lower() for role in entity.get("roles", [])]:
            continue
        vcard = entity.get("vcardArray")
        organization = ""
        if isinstance(vcard, list) and len(vcard) > 1 and isinstance(vcard[1], list):
            for field in vcard[1]:
                if isinstance(field, list) and field and field[0] == "org" and len(field) > 3:
                    organization = str(field[3]).strip()
                    break
        if organization and organization not in registrar_seen:
            registrar_seen.add(organization)
            evidence.append(
                _evidence(
                    "observation",
                    organization,
                    "Registrar public",
                    "RDAP",
                    source_url,
                    confidence="medium",
                    tags=["rdap", "passive"],
                )
            )
    return evidence, "Métadonnées RDAP récupérées; les données personnelles ne sont pas reprises."


def _cloudflare_dns(name: str, record_type: str) -> tuple[list[dict[str, Any]], str]:
    source_url = f"https://cloudflare-dns.com/dns-query?{urlencode({'name': name, 'type': record_type})}"
    payload = _request_json(source_url, headers={"Accept": "application/dns-json"})
    if not isinstance(payload, dict):
        return [], source_url
    return [item for item in payload.get("Answer", []) if isinstance(item, dict)], source_url


def collect_public_dns(target: str, max_results: int = 50) -> tuple[list[Evidence], str]:
    del max_results
    evidence: list[Evidence] = []
    counts: dict[str, int] = {}
    for name, record_type in [
        (target, "A"),
        (target, "AAAA"),
        (target, "MX"),
        (target, "NS"),
        (target, "CNAME"),
        (target, "CAA"),
        (target, "TXT"),
        (f"_dmarc.{target}", "TXT"),
    ]:
        answers, source_url = _cloudflare_dns(name, record_type)
        for answer in answers:
            value = unescape(str(answer.get("data", "")).strip().strip('"'))
            if not value:
                continue
            counts[record_type] = counts.get(record_type, 0) + 1
            evidence.append(
                _evidence(
                    "dns_record",
                    f"{name} {record_type} {value}",
                    f"Enregistrement DNS {record_type}",
                    "Cloudflare DNS over HTTPS",
                    source_url,
                    confidence="high",
                    tags=["dns", "public-lookup"],
                    details={"name": name, "record_type": record_type, "ttl": answer.get("TTL")},
                )
            )
            if record_type == "TXT" and value.lower().startswith("v=spf1"):
                evidence.append(
                    _evidence(
                        "observation",
                        "SPF observé",
                        "Politique SPF visible",
                        "Cloudflare DNS over HTTPS",
                        source_url,
                        confidence="high",
                        tags=["dns", "email", "public-lookup"],
                    )
                )
            if name.startswith("_dmarc.") and record_type == "TXT" and value.lower().startswith("v=dmarc1"):
                evidence.append(
                    _evidence(
                        "observation",
                        "DMARC observé",
                        "Politique DMARC visible",
                        "Cloudflare DNS over HTTPS",
                        source_url,
                        confidence="high",
                        tags=["dns", "email", "public-lookup"],
                    )
                )
    return evidence, "Requête DNS publique optionnelle; elle n'effectue aucun scan de ports ni connexion à la cible."


def collect_securitytrails(target: str, max_results: int = 120) -> tuple[list[Evidence], str]:
    api_key = os.getenv("SECURITYTRAILS_API_KEY", "").strip()
    if not api_key:
        raise SourceSkipped("Clé SECURITYTRAILS_API_KEY absente.")
    source_url = f"https://api.securitytrails.com/v1/domain/{quote(target)}/subdomains"
    payload = _request_json(source_url, headers={"APIKEY": api_key})
    if not isinstance(payload, dict):
        raise SourceError("Format SecurityTrails inattendu.")
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for raw in payload.get("subdomains", []) or []:
        host = _clean_host(f"{raw}.{target}")
        if host and host not in seen and _in_scope(host, target) and len(seen) < max_results:
            seen.add(host)
            evidence.append(
                _evidence(
                    "subdomain",
                    host,
                    "Sous-domaine historique",
                    "SecurityTrails",
                    source_url,
                    confidence="medium",
                    tags=["passive-dns", "api"],
                )
            )
    return evidence, f"{len(seen)} sous-domaines issus de l'historique DNS public."


def collect_virustotal(target: str, max_results: int = 80) -> tuple[list[Evidence], str]:
    api_key = os.getenv("VIRUSTOTAL_API_KEY", "").strip()
    if not api_key:
        raise SourceSkipped("Clé VIRUSTOTAL_API_KEY absente.")
    source_url = f"https://www.virustotal.com/api/v3/domains/{quote(target)}/subdomains?limit={max_results}"
    payload = _request_json(source_url, headers={"x-apikey": api_key})
    if not isinstance(payload, dict):
        raise SourceError("Format VirusTotal inattendu.")
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for item in payload.get("data", []) or []:
        host = _clean_host(str(item.get("id", ""))) if isinstance(item, dict) else ""
        if host and host not in seen and _in_scope(host, target):
            seen.add(host)
            evidence.append(
                _evidence(
                    "subdomain",
                    host,
                    "Sous-domaine référencé par VirusTotal",
                    "VirusTotal",
                    source_url,
                    confidence="medium",
                    tags=["passive", "api"],
                )
            )
    return evidence, f"{len(seen)} sous-domaines renvoyés par l'API VirusTotal."


def collect_otx(target: str, max_results: int = 120) -> tuple[list[Evidence], str]:
    source_url = f"https://otx.alienvault.com/api/v1/indicators/domain/{quote(target)}/passive_dns"
    payload = _request_json(source_url)
    if not isinstance(payload, dict):
        raise SourceError("Format OTX inattendu.")
    evidence: list[Evidence] = []
    seen: set[str] = set()
    for item in payload.get("passive_dns", []) or []:
        if not isinstance(item, dict):
            continue
        host = _clean_host(str(item.get("hostname", "")))
        if host and host not in seen and _in_scope(host, target) and len(seen) < max_results:
            seen.add(host)
            evidence.append(
                _evidence(
                    "subdomain",
                    host,
                    "Hôte issu du Passive DNS OTX",
                    "AlienVault OTX",
                    source_url,
                    confidence="medium",
                    tags=["passive-dns", "passive"],
                    details={
                        "record_type": item.get("record_type"),
                        "address": item.get("address"),
                        "first": item.get("first"),
                        "last": item.get("last"),
                    },
                )
            )
    return evidence, f"{len(seen)} hôtes issus du Passive DNS OTX."


SOURCE_SPECS = [
    SourceSpec(
        "crtsh",
        "Certificate Transparency",
        "Certificats publics",
        "Recherche des noms associés aux certificats publiés.",
        collect_crtsh,
    ),
    SourceSpec(
        "wayback",
        "Wayback Machine",
        "Archives web",
        "Repère des URLs historiques sans contacter le site cible.",
        collect_wayback,
    ),
    SourceSpec(
        "urlscan",
        "URLScan",
        "Captures publiques",
        "Exploite les captures déjà présentes dans l'index public.",
        collect_urlscan,
    ),
    SourceSpec(
        "commoncrawl",
        "Common Crawl",
        "Index web massif",
        "Complète les archives avec un index public indépendant.",
        collect_commoncrawl,
    ),
    SourceSpec(
        "rdap",
        "RDAP",
        "Enregistrement domaine",
        "Collecte l'état public du domaine et ses événements déclarés.",
        collect_rdap,
    ),
    SourceSpec(
        "otx",
        "AlienVault OTX",
        "Passive DNS",
        "Ajoute les observations historiques de Passive DNS publiques.",
        collect_otx,
        optional=True,
    ),
    SourceSpec(
        "securitytrails",
        "SecurityTrails",
        "Passive DNS enrichi",
        "Source premium optionnelle pour l'historique des sous-domaines.",
        collect_securitytrails,
        requires_key="SECURITYTRAILS_API_KEY",
        optional=True,
    ),
    SourceSpec(
        "virustotal",
        "VirusTotal",
        "Sous-domaines référencés",
        "Source API optionnelle pour enrichir la surface déjà observée.",
        collect_virustotal,
        requires_key="VIRUSTOTAL_API_KEY",
        optional=True,
    ),
    SourceSpec(
        "public_dns",
        "DNS over HTTPS",
        "Enrichissement public",
        "Résout des types DNS précis via un résolveur public; désactivé par défaut.",
        collect_public_dns,
        optional=True,
    ),
]
