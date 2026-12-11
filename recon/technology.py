from __future__ import annotations

import ipaddress
import json
import re
import socket
from dataclasses import asdict, dataclass, field
from datetime import datetime, timezone
from html.parser import HTMLParser
from typing import Any, Iterable
from urllib.error import HTTPError, URLError
from urllib.parse import urljoin, urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .models import utc_now
from .safety import TargetError, normalize_public_url


class TechnologyFetchError(RuntimeError):
    """Erreur lors de la récupération contrôlée d'une page publique."""


@dataclass(frozen=True, slots=True)
class TechnologySignature:
    tech_id: str
    name: str
    layer: str
    description: str
    release_year: int | None
    reference_url: str
    patterns: tuple[str, ...]
    version_patterns: tuple[str, ...] = ()
    kind: str = "technology"


@dataclass(slots=True)
class TechnologyEvidence:
    technology_id: str
    technology: str
    layer: str
    value: str
    label: str
    source: str
    source_url: str
    confidence: str
    observed_at: str = field(default_factory=utc_now)
    details: dict[str, Any] = field(default_factory=dict)
    kind: str = "technology"
    version_status: str = "not_exposed"
    version_source: str = ""
    target_url: str = ""

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(slots=True)
class TechnologyNode:
    technology_id: str
    name: str
    layer: str
    version: str
    release_year: int | None
    confidence: str
    description: str
    reference_url: str
    evidence_count: int = 0
    kind: str = "technology"
    version_status: str = "not_exposed"
    version_source: str = ""
    target_url: str = ""

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(slots=True)
class TechnologySensorResult:
    source_id: str
    name: str
    method: str
    description: str
    status: str = "pending"
    count: int = 0
    note: str = ""
    error: str = ""
    started_at: str | None = None
    finished_at: str | None = None

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass(slots=True)
class TechnologyTargetMap:
    target_url: str
    target_host: str
    status: str = "queued"
    http_status: int | None = None
    technologies: list[TechnologyNode] = field(default_factory=list)
    evidence: list[TechnologyEvidence] = field(default_factory=list)
    findings: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    security: dict[str, Any] = field(default_factory=dict)
    recovery: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "target_url": self.target_url,
            "target_host": self.target_host,
            "status": self.status,
            "http_status": self.http_status,
            "technologies": [item.as_dict() for item in self.technologies],
            "evidence": [item.as_dict() for item in self.evidence],
            "findings": self.findings,
            "warnings": self.warnings,
            "security": self.security,
            "recovery": self.recovery,
        }


@dataclass(slots=True)
class TechnologyReport:
    job_id: str
    target_url: str
    target_host: str
    created_at: str
    mode: str
    status: str = "queued"
    progress: int = 0
    completed_at: str | None = None
    sensors: list[TechnologySensorResult] = field(default_factory=list)
    technologies: list[TechnologyNode] = field(default_factory=list)
    evidence: list[TechnologyEvidence] = field(default_factory=list)
    findings: list[dict[str, Any]] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    targets: list[TechnologyTargetMap] = field(default_factory=list)
    subdomains: list[str] = field(default_factory=list)
    related_domains: list[dict[str, str]] = field(default_factory=list)
    dns_records: list[dict[str, str]] = field(default_factory=list)
    passive_sources: list[dict[str, str]] = field(default_factory=list)

    def stats(self) -> dict[str, Any]:
        layer_counts: dict[str, int] = {}
        maps = self.targets or [TechnologyTargetMap(self.target_url, self.target_host, self.status, technologies=self.technologies, evidence=self.evidence)]
        nodes = [node for target in maps for node in target.technologies]
        evidence = [item for target in maps for item in target.evidence]
        security_profiles = [target.security for target in maps if target.security]
        security_findings = [
            finding
            for profile in security_profiles
            for finding in profile.get("findings", [])
            if finding.get("severity") in {"high", "medium", "low"}
        ]
        root_security = maps[0].security if maps and maps[0].security else {}
        for node in nodes:
            layer_counts[node.layer] = layer_counts.get(node.layer, 0) + 1
        return {
            "total_evidence": len(evidence),
            "technologies": len(nodes),
            "versions": sum(1 for node in nodes if node.version_status == "exact" or node.version != "non exposée"),
            "exact_versions": sum(1 for node in nodes if node.version_status == "exact"),
            "libraries": sum(1 for node in nodes if node.kind == "library"),
            "templates": sum(1 for node in nodes if node.kind == "template"),
            "layers_covered": len(layer_counts),
            "assets": sum(1 for sensor in self.sensors if sensor.source_id == "assets" for _ in range(sensor.count)),
            "alerts": sum(1 for item in self.findings if item.get("level") == "warning") + len(security_findings),
            "security_findings": len(security_findings),
            "security_score": root_security.get("score"),
            "security_grade": root_security.get("grade"),
            "layers": layer_counts,
            "target_maps": len(self.targets),
            "subdomains_found": len(self.subdomains),
            "related_domains": len(self.related_domains),
            "dns_records": len(self.dns_records),
        }

    def as_dict(self) -> dict[str, Any]:
        return {
            "job_id": self.job_id,
            "target_url": self.target_url,
            "target_host": self.target_host,
            "created_at": self.created_at,
            "completed_at": self.completed_at,
            "mode": self.mode,
            "status": self.status,
            "progress": self.progress,
            "sensors": [item.as_dict() for item in self.sensors],
            "technologies": [item.as_dict() for item in self.technologies],
            "evidence": [item.as_dict() for item in self.evidence],
            "findings": self.findings,
            "warnings": self.warnings,
            "stats": self.stats(),
            "targets": [item.as_dict() for item in self.targets],
            "subdomains": self.subdomains,
            "related_domains": self.related_domains,
            "dns_records": self.dns_records,
            "passive_sources": self.passive_sources,
        }


@dataclass(slots=True)
class FetchedPage:
    url: str
    status: int
    content_type: str
    headers: dict[str, str]
    body: str
    resource_urls: list[str]
    meta: list[tuple[str, str]]
    artifact_type: str = ""


class _PageParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.resource_urls: list[str] = []
        self.meta: list[tuple[str, str]] = []
        self._context: str | None = None
        self._context_chunks: list[str] = []
        self.inline_scripts: list[str] = []
        self.inline_styles: list[str] = []
        self.comments: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {key.lower(): value or "" for key, value in attrs}
        tag_name = tag.lower()
        if tag_name in {"script", "link", "img", "source", "iframe", "form"}:
            for key in ("src", "href", "action"):
                if attributes.get(key):
                    self.resource_urls.append(attributes[key])
        if tag_name == "meta":
            name = (attributes.get("name") or attributes.get("property") or "").strip().lower()
            content = (attributes.get("content") or "").strip()
            if name and content:
                self.meta.append((name, content))
        if tag_name in {"script", "style"}:
            self._context = tag_name
            self._context_chunks = []

    def handle_endtag(self, tag: str) -> None:
        tag_name = tag.lower()
        if tag_name == self._context:
            text = "".join(self._context_chunks)
            if tag_name == "script":
                self.inline_scripts.append(text)
            elif tag_name == "style":
                self.inline_styles.append(text)
            self._context = None
            self._context_chunks = []

    def handle_data(self, data: str) -> None:
        if self._context:
            self._context_chunks.append(data)

    def handle_comment(self, data: str) -> None:
        self.comments.append(data)


def _safe_reference(value: str) -> str:
    try:
        parsed = urlsplit(value)
        return urlunsplit((parsed.scheme, parsed.netloc, parsed.path or "/", "", ""))
    except ValueError:
        return value.split("?", 1)[0]


def _resolve_public_addresses(host: str) -> None:
    try:
        addresses = {
            str(item[4][0])
            for item in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
        }
    except socket.gaierror as exc:
        raise TechnologyFetchError("Le domaine ne se résout pas publiquement.") from exc
    if not addresses:
        raise TechnologyFetchError("Aucune adresse publique n'a été trouvée.")
    for address in addresses:
        try:
            parsed = ipaddress.ip_address(address)
        except ValueError:
            continue
        if not parsed.is_global:
            raise TechnologyFetchError("La cible résout vers une adresse non publique; collecte bloquée.")


class _SameHostRedirectHandler(HTTPRedirectHandler):
    def __init__(self, allowed_hosts: set[str]) -> None:
        super().__init__()
        self.allowed_hosts = allowed_hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        redirected = urlsplit(newurl)
        host = (redirected.hostname or "").lower()
        if host not in self.allowed_hosts:
            raise HTTPError(req.full_url, code, "Redirection hors du périmètre de l'URL", headers, fp)
        if urlsplit(req.full_url).scheme == "https" and redirected.scheme != "https":
            raise HTTPError(req.full_url, code, "Redirection HTTPS vers HTTP refusée", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_page(
    url: str,
    *,
    max_bytes: int = 4_000_000,
    timeout: float = 18.0,
    artifact_type: str = "",
) -> FetchedPage:
    normalized = normalize_public_url(url)
    host = (urlsplit(normalized).hostname or "").lower()
    _resolve_public_addresses(host)
    opener = build_opener(_SameHostRedirectHandler({host}))
    request = Request(
        normalized,
        headers={
            "User-Agent": "PassiveReconStudio-TechMap/1.0 (authorized-public-analysis)",
            "Accept": "text/html,application/xhtml+xml;q=0.9,text/plain;q=0.5,*/*;q=0.1",
            "Accept-Language": "fr,en;q=0.5",
        },
        method="GET",
    )
    try:
        with opener.open(request, timeout=timeout) as response:
            final_url = response.geturl()
            final_parsed = urlsplit(final_url)
            final_host = (final_parsed.hostname or "").lower()
            if final_host != host or (urlsplit(normalized).scheme == "https" and final_parsed.scheme != "https"):
                raise TechnologyFetchError("La redirection finale sort du domaine demandé.")
            payload = response.read(max_bytes + 1)
            if len(payload) > max_bytes:
                raise TechnologyFetchError("La page dépasse la taille maximale autorisée.")
            headers: dict[str, str] = {}
            for key, value in response.headers.items():
                lowered = str(key).lower()
                text_value = str(value)
                if lowered == "set-cookie" and lowered in headers:
                    headers[lowered] += "\n" + text_value
                else:
                    headers[lowered] = text_value
            content_type = headers.get("content-type", "")
            charset_match = re.search(r"charset=([^;\s]+)", content_type, re.I)
            encoding = charset_match.group(1).strip('"') if charset_match else "utf-8"
            try:
                body = payload.decode(encoding, errors="replace")
            except LookupError:
                body = payload.decode("utf-8", errors="replace")
            parser = _PageParser()
            try:
                parser.feed(body[:1_500_000])
            except Exception:
                parser = _PageParser()
            return FetchedPage(
                url=_safe_reference(final_url),
                status=int(response.status),
                content_type=content_type,
                headers=headers,
                body=body,
                resource_urls=parser.resource_urls,
                meta=parser.meta,
                artifact_type=artifact_type,
            )
    except TechnologyFetchError:
        raise
    except HTTPError as exc:
        if exc.code in {401, 403, 429}:
            raise TechnologyFetchError(f"La page a refusé la collecte ({exc.code}).") from exc
        raise TechnologyFetchError(f"Réponse HTTP {exc.code}.") from exc
    except (URLError, TimeoutError, OSError) as exc:
        raise TechnologyFetchError("Page inaccessible ou délai dépassé.") from exc


def fetch_same_origin_assets(page: FetchedPage, *, limit: int = 18) -> tuple[list[FetchedPage], int]:
    parsed_page = urlsplit(page.url)
    host = (parsed_page.hostname or "").lower()
    assets: list[FetchedPage] = []
    candidates: list[str] = []
    seen: set[str] = set()
    for raw in page.resource_urls:
        absolute = urljoin(page.url, raw)
        parsed = urlsplit(absolute)
        if parsed.scheme not in {"http", "https"} or (parsed.hostname or "").lower() != host:
            continue
        clean = _safe_reference(absolute)
        if clean in seen or clean == page.url:
            continue
        seen.add(clean)
        candidates.append(clean)
        if len(candidates) >= limit:
            break
    failures = 0
    for candidate in candidates:
        try:
            assets.append(fetch_page(candidate, max_bytes=1_600_000))
        except TechnologyFetchError:
            failures += 1
    return assets, failures


PUBLIC_STACK_ARTIFACTS: tuple[tuple[str, str], ...] = (
    ("/manifest.json", "manifest"),
    ("/site.webmanifest", "manifest"),
    ("/asset-manifest.json", "asset-manifest"),
    ("/build-manifest.json", "build-manifest"),
    ("/service-worker.js", "service-worker"),
    ("/sw.js", "service-worker"),
)


def _source_map_metadata(body: str) -> str:
    """Keep only public source-map metadata; never retain sourcesContent."""
    try:
        start = body.find("{")
        payload = json.loads(body[start:] if start >= 0 else body)
    except (TypeError, ValueError, json.JSONDecodeError):
        return ""
    if not isinstance(payload, dict):
        return ""
    metadata: dict[str, Any] = {}
    for key in ("version", "file", "sourceRoot"):
        value = payload.get(key)
        if value is not None and value != "":
            metadata[key] = str(value)[:240]
    for key in ("sources", "names"):
        values = payload.get(key)
        if isinstance(values, list):
            metadata[key] = [str(value)[:240] for value in values[:120]]
    return json.dumps(metadata, ensure_ascii=False)


def fetch_public_artifacts(
    page: FetchedPage,
    assets: Iterable[FetchedPage] = (),
    *,
    limit: int = 8,
) -> tuple[list[FetchedPage], int]:
    """Read a small allowlist of public build artifacts and source-map metadata.

    This is a bounded GET-only fallback for sites that remove server banners.
    It never brute-forces paths, follows redirects outside the target host, or
    stores source-map ``sourcesContent``.
    """
    host = (urlsplit(page.url).hostname or "").lower()
    candidates: list[tuple[str, str]] = []
    seen: set[str] = {page.url}
    for path, artifact_type in PUBLIC_STACK_ARTIFACTS:
        candidate = _safe_reference(urljoin(page.url, path))
        if candidate not in seen:
            seen.add(candidate)
            candidates.append((candidate, artifact_type))

    map_candidates = 0
    for asset in assets:
        parsed = urlsplit(asset.url)
        if (parsed.hostname or "").lower() != host or not parsed.path.lower().endswith(".js"):
            continue
        paths = (f"{parsed.path}.map", f"{parsed.path[:-3]}.map")
        for path in paths:
            candidate = urlunsplit((parsed.scheme, parsed.netloc, path, "", ""))
            if candidate in seen:
                continue
            seen.add(candidate)
            candidates.append((candidate, "source-map"))
            map_candidates += 1
            if map_candidates >= 4:
                break
        if map_candidates >= 4:
            break

    bounded_limit = max(1, min(int(limit), 12))
    artifacts: list[FetchedPage] = []
    failures = 0
    for candidate, artifact_type in candidates[:bounded_limit]:
        try:
            resource = fetch_page(
                candidate,
                max_bytes=650_000 if artifact_type != "source-map" else 350_000,
                timeout=10.0,
                artifact_type=artifact_type,
            )
        except (TechnologyFetchError, OSError, ValueError):
            failures += 1
            continue
        if not 200 <= resource.status < 300 or not resource.body.strip():
            continue
        if artifact_type == "source-map":
            metadata = _source_map_metadata(resource.body)
            if not metadata:
                continue
            resource.body = metadata
        artifacts.append(resource)
    return artifacts, failures


def summarize_stack_recovery(
    page: FetchedPage,
    artifacts: list[FetchedPage],
    evidence: list[TechnologyEvidence],
    *,
    enabled: bool,
) -> dict[str, Any]:
    """Describe how much public evidence survived deliberate banner masking."""
    artifact_evidence = [
        item for item in evidence if item.source in {"public-artifact", "source-map"}
    ]
    direct_evidence = [
        item for item in evidence if item.source in {"header", "meta", "cookie"}
    ]
    inventory = [
        {
            "type": artifact.artifact_type or "public-artifact",
            "path": urlsplit(artifact.url).path or "/",
            "url": artifact.url,
            "status": artifact.status,
            "content_type": artifact.content_type,
            "bytes": len(artifact.body.encode("utf-8", errors="ignore")),
        }
        for artifact in artifacts
    ]
    stack_masked = not direct_evidence
    if not enabled:
        status = "disabled"
        note = "La récupération d’artefacts publics a été désactivée pour cette carte."
    elif artifact_evidence:
        status = "recovered"
        note = "Des indices publics ont été recoupés malgré l’absence de bannière serveur directe."
    elif artifacts:
        status = "limited"
        note = "Des artefacts publics sont accessibles, mais aucun indice de stack suffisamment fiable n’a été reconnu."
    else:
        status = "unavailable"
        note = "Aucun artefact de build public exploitable n’a été observé; la stack interne ne peut pas être déduite proprement."
    return {
        "status": status,
        "stack_masked": stack_masked,
        "artifacts_checked": len(inventory),
        "artifacts": inventory,
        "signals_recovered": len(artifact_evidence),
        "source_maps": sum(1 for artifact in artifacts if artifact.artifact_type == "source-map"),
        "confidence": "medium" if len(artifact_evidence) >= 2 else "low" if artifact_evidence else "—",
        "target_url": page.url,
        "method": "GET bornés sur manifestes, workers et métadonnées de source maps same-origin; aucune brute-force ni sourceContent conservé.",
        "note": note,
    }


def _signature(
    tech_id: str,
    name: str,
    layer: str,
    description: str,
    release_year: int | None,
    reference_url: str,
    patterns: Iterable[str],
    version_patterns: Iterable[str] = (),
    *,
    kind: str = "technology",
) -> TechnologySignature:
    return TechnologySignature(
        tech_id=tech_id,
        name=name,
        layer=layer,
        description=description,
        release_year=release_year,
        reference_url=reference_url,
        patterns=tuple(patterns),
        version_patterns=tuple(version_patterns),
        kind=kind,
    )


TECHNOLOGY_CATALOG: tuple[TechnologySignature, ...] = (
    _signature("wordpress", "WordPress", "content", "CMS détecté depuis ses marqueurs publics.", 2003, "https://wordpress.org/documentation/", [r"wp-content/", r"wp-includes/", r"<meta[^>]+generator[^>]+wordpress", r"wordpress"], [r"wordpress[ /-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("shopify", "Shopify", "content", "Plateforme e-commerce détectée dans les ressources publiques.", 2006, "https://shopify.dev/docs", [r"cdn\.shopify\.com", r"shopify\.com/s/", r"shopify"], [r"shopify[ /-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("react", "React", "frontend", "Bibliothèque d'interface déclarée ou embarquée.", 2013, "https://react.dev/", [r"data-reactroot", r"react(?:-dom)?(?:\.production)?(?:\.min)?\.js", r"\breact(?:dom)?\b"], [r"react(?:-dom)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("nextjs", "Next.js", "frontend", "Framework React identifié par ses marqueurs de build.", 2016, "https://nextjs.org/docs", [r"/_next/", r"__next", r"x-nextjs-cache", r"next\.js"], [r"next(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("vue", "Vue.js", "frontend", "Framework frontend identifié dans le document ou ses assets.", 2014, "https://vuejs.org/guide/", [r"data-v-[0-9a-f]{6,}", r"vue(?:\.runtime)?(?:\.global)?(?:\.min)?\.js", r"\bvue\.js\b"], [r"vue(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("nuxt", "Nuxt", "frontend", "Framework Vue détecté dans les assets publics.", 2016, "https://nuxt.com/docs", [r"/_nuxt/", r"__nuxt", r"nuxt\.js"], [r"nuxt[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("angular", "Angular", "frontend", "Framework frontend identifié par ses attributs publics.", 2016, "https://angular.dev/overview", [r"ng-version\s*=", r"angular(?:\.min)?\.js", r"_ngcontent-"], [r"angular[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("sveltekit", "SvelteKit", "frontend", "Framework Svelte identifié dans le chemin de build.", 2021, "https://svelte.dev/docs/kit", [r"/_app/immutable/", r"sveltekit", r"svelte\.js"], [r"svelte(?:kit)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("jquery", "jQuery", "frontend", "Bibliothèque JavaScript détectée dans une ressource publique.", 2006, "https://api.jquery.com/", [r"jquery(?:[-_./]|\.min\.js)", r"\bjQuery\b"], [r"jquery[-_.]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("bootstrap", "Bootstrap", "frontend", "Système de composants CSS/JS détecté.", 2011, "https://getbootstrap.com/docs/", [r"bootstrap(?:\.min)?\.(?:css|js)", r"\bbootstrap\b"], [r"bootstrap[-_.]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("tailwind", "Tailwind CSS", "frontend", "Utility framework signalé dans les assets ou le markup.", 2017, "https://tailwindcss.com/docs", [r"tailwind(?:css)?", r"tailwindcss"], [r"tailwind(?:css)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("php", "PHP", "backend", "Runtime exposé par un en-tête ou un marqueur public.", 1995, "https://www.php.net/docs.php", [r"x-powered-by\s*:\s*php(?:[/ ]\d)", r"\bphp[/ ]\d+\.\d+"], [r"php[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("nodejs", "Node.js", "backend", "Runtime JavaScript côté serveur signalé publiquement.", 2009, "https://nodejs.org/docs/latest/api/", [r"node\.js", r"x-powered-by\s*:\s*express"], [r"node\.js[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("express", "Express", "backend", "Framework HTTP Node.js signalé par l'en-tête standard.", 2010, "https://expressjs.com/", [r"x-powered-by\s*:\s*express", r"express(?:\.js)?"], [r"express(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("django", "Django", "backend", "Framework Python détecté par ses marqueurs publics.", 2005, "https://docs.djangoproject.com/", [r"csrfmiddlewaretoken", r"django", r"wsgi"], [r"django[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("flask", "Flask", "backend", "Framework Python identifié lorsqu'il est exposé.", 2010, "https://flask.palletsprojects.com/", [r"werkzeug", r"flask[/ ]\d", r"x-powered-by\s*:\s*flask"], [r"flask[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("laravel", "Laravel", "backend", "Framework PHP identifié par cookie ou asset public.", 2011, "https://laravel.com/docs", [r"laravel_session", r"laravel", r"mix-manifest\.json"], [r"laravel[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("aspnet", "ASP.NET", "backend", "Plateforme Microsoft signalée par les headers ou extensions.", 2002, "https://learn.microsoft.com/aspnet/", [r"x-powered-by\s*:\s*asp\.net", r"\.aspx", r"aspnetcore"], [r"asp\.net[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("spring", "Spring", "backend", "Écosystème Java signalé par les marqueurs accessibles.", 2002, "https://spring.io/projects", [r"jsessionid", r"spring-framework", r"spring boot"], [r"spring(?:-framework)?[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("nginx", "Nginx", "infrastructure", "Serveur web indiqué par l'en-tête Server.", 2004, "https://nginx.org/en/docs/", [r"server\s*:\s*nginx"], [r"nginx[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("apache", "Apache HTTP Server", "infrastructure", "Serveur web indiqué par l'en-tête Server.", 1995, "https://httpd.apache.org/docs/", [r"server\s*:\s*apache", r"apache[/ ]http"], [r"apache[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("cloudflare", "Cloudflare", "infrastructure", "CDN/proxy signalé par les headers publics.", 2010, "https://developers.cloudflare.com/", [r"server\s*:\s*cloudflare", r"cf-ray", r"cloudflare"], [r"cloudflare[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("fastly", "Fastly", "infrastructure", "CDN signalé par les headers de cache.", 2011, "https://www.fastly.com/documentation/", [r"via\s*:[^\n]*fastly", r"x-served-by\s*:[^\n]*cache-", r"fastly"], [r"fastly[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("vercel", "Vercel", "infrastructure", "Plateforme de déploiement signalée par ses headers.", 2015, "https://vercel.com/docs", [r"x-vercel-id", r"vercel\.app", r"server\s*:\s*vercel"], [r"vercel[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("netlify", "Netlify", "infrastructure", "Plateforme de déploiement signalée par ses headers.", 2014, "https://docs.netlify.com/", [r"x-nf-request-id", r"netlify", r"server\s*:\s*netlify"], [r"netlify[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("aws-cloudfront", "AWS CloudFront", "infrastructure", "CDN AWS signalé par ses headers ou domaines.", 2008, "https://docs.aws.amazon.com/cloudfront/", [r"x-amz-cf-", r"cloudfront\.net"], [r"cloudfront[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("firebase", "Firebase", "data", "Backend-as-a-service signalé par les domaines publics.", 2012, "https://firebase.google.com/docs", [r"firebaseio\.com", r"firebaseapp\.com", r"firebase-app\.js", r"firebase"], [r"firebase[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("supabase", "Supabase", "data", "Plateforme de données publique détectée dans les assets.", 2020, "https://supabase.com/docs", [r"supabase\.co", r"supabase-js", r"supabase"], [r"supabase(?:-js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("graphql", "GraphQL", "data", "Interface de données publique signalée dans les routes ou scripts.", 2015, "https://graphql.org/learn/", [r"/graphql(?:[/?\"']|$)", r"graphql(?:\.min)?\.js", r"\bgraphql\b"], [r"graphql[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("vite", "Vite", "tooling", "Outil de build détecté dans les assets ou marqueurs de développement.", 2020, "https://vite.dev/guide/", [r"/@vite/client", r"vite\.svg", r"vite(?:\.config)?\.js"], [r"vite[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("webpack", "Webpack", "tooling", "Bundler détecté dans les bundles ou marqueurs de runtime.", 2012, "https://webpack.js.org/concepts/", [r"webpackJsonp", r"webpack-runtime", r"webpack(?:\.min)?\.js"], [r"webpack[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("google-analytics", "Google Analytics", "analytics", "Mesure d'audience signalée par les scripts publics.", 2005, "https://developers.google.com/analytics", [r"googletagmanager\.com", r"google-analytics\.com", r"gtag\s*\("], [r"analytics[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("matomo", "Matomo", "analytics", "Mesure d'audience open source signalée par ses scripts.", 2010, "https://matomo.org/docs/", [r"matomo", r"piwik"], [r"matomo[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("sentry", "Sentry", "observability", "Observabilité et suivi d'erreurs signalés par les assets publics.", 2011, "https://docs.sentry.io/", [r"sentry\.io", r"@sentry", r"sentry-browser"], [r"sentry(?:-browser)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("stripe", "Stripe", "security", "Paiement Stripe signalé par le script public.", 2011, "https://docs.stripe.com/js", [r"js\.stripe\.com", r"stripe\.js", r"stripe"], [r"stripe[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("auth0", "Auth0", "security", "Fournisseur d'identité signalé par ses domaines publics.", 2013, "https://auth0.com/docs", [r"auth0\.com", r"auth0"], [r"auth0[@/_-]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("recaptcha", "Google reCAPTCHA", "security", "Protection anti-abus signalée par les scripts publics.", 2007, "https://developers.google.com/recaptcha", [r"google\.com/recaptcha", r"grecaptcha"], [r"recaptcha[/ ]v?(\d+\.\d+(?:\.\d+)?)"]),
    _signature("lodash", "Lodash", "tooling", "Bibliothèque JavaScript détectée dans les assets publics.", 2012, "https://lodash.com/docs/", [r"lodash(?:\.min)?\.js", r"\blodash\b"], [r"lodash[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("axios", "Axios", "tooling", "Bibliothèque HTTP JavaScript détectée dans les assets publics.", 2016, "https://axios-http.com/docs/intro", [r"axios(?:\.min)?\.js", r"\baxios\b"], [r"axios[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("alpinejs", "Alpine.js", "frontend", "Bibliothèque d'interactions frontend détectée dans les assets publics.", 2019, "https://alpinejs.dev/", [r"alpine(?:\.min)?\.js", r"alpinejs"], [r"alpine(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("htmx", "htmx", "frontend", "Bibliothèque HTML dynamique détectée dans les assets publics.", 2020, "https://htmx.org/docs/", [r"htmx(?:\.min)?\.js", r"htmx\.org"], [r"htmx[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("moment", "Moment.js", "tooling", "Bibliothèque de dates détectée dans les assets publics.", 2011, "https://momentjs.com/docs/", [r"moment(?:\.min)?\.js", r"momentjs"], [r"moment[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("fontawesome", "Font Awesome", "frontend", "Bibliothèque d'icônes détectée dans les assets publics.", 2012, "https://fontawesome.com/docs", [r"font-?awesome", r"all(?:\.min)?\.css"], [r"font-?awesome[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("swiper", "Swiper", "frontend", "Bibliothèque de carrousels détectée dans les assets publics.", 2014, "https://swiperjs.com/", [r"swiper(?:-bundle)?(?:\.min)?\.js", r"swiper(?:-bundle)?(?:\.min)?\.css"], [r"swiper[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("threejs", "Three.js", "frontend", "Bibliothèque 3D détectée dans les assets publics.", 2010, "https://threejs.org/docs/", [r"three(?:\.module)?(?:\.min)?\.js", r"threejs"], [r"three(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="library"),
    _signature("astro", "Astro", "frontend", "Framework web détecté par ses islands et chemins de build publics.", 2021, "https://docs.astro.build/", [r"/_astro/", r"astro-island", r"<meta[^>]+generator[^>]+astro"], [r"astro[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="framework"),
    _signature("remix", "Remix", "frontend", "Framework web détecté par son contexte public et son bundle de build.", 2021, "https://remix.run/docs", [r"__remixContext", r"@remix-run/", r"remix-run"], [r"remix(?:-run)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="framework"),
    _signature("gatsby", "Gatsby", "frontend", "Framework React détecté par ses marqueurs de runtime publics.", 2015, "https://www.gatsbyjs.com/docs/", [r"___gatsby", r"gatsby-chunk", r"<meta[^>]+generator[^>]+gatsby"], [r"gatsby[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="framework"),
    _signature("svelte", "Svelte", "frontend", "Framework ou runtime Svelte détecté par ses marqueurs compilés publics.", 2016, "https://svelte.dev/docs/svelte/overview", [r"svelte-[0-9a-z]{4,}", r"svelte(?:\.component)?(?:\.min)?\.js", r"<meta[^>]+generator[^>]+svelte"], [r"svelte(?:\.js)?[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="framework"),
    _signature("hugo", "Hugo", "content", "Générateur de site statique déclaré dans les métadonnées publiques.", 2013, "https://gohugo.io/documentation/", [r"<meta[^>]+generator[^>]+hugo", r"powered by hugo"], [r"hugo[/ ]v?(\d+\.\d+(?:\.\d+)?)"], kind="cms"),
    _signature("drupal", "Drupal", "content", "CMS détecté par ses chemins et marqueurs publics.", 2001, "https://www.drupal.org/docs", [r"drupalSettings", r"/sites/default/files/", r"x-generator\s*:\s*drupal"], [r"drupal[/ ]v?(\d+\.\d+(?:\.\d+)?)"], kind="cms"),
    _signature("joomla", "Joomla", "content", "CMS détecté par ses assets et métadonnées publiques.", 2005, "https://docs.joomla.org/", [r"/media/system/js/", r"<meta[^>]+generator[^>]+joomla", r"joomla!"], [r"joomla[! /-]v?(\d+\.\d+(?:\.\d+)?)"], kind="cms"),
    _signature("magento", "Magento", "content", "Plateforme e-commerce détectée par ses marqueurs frontend publics.", 2008, "https://developer.adobe.com/commerce/", [r"Magento_Ui", r"mage-init", r"magento"], [r"magento[/ _-]v?(\d+\.\d+(?:\.\d+)?)"], kind="platform"),
    _signature("prestashop", "PrestaShop", "content", "Plateforme e-commerce détectée par ses chemins et variables publiques.", 2007, "https://devdocs.prestashop-project.org/", [r"prestashop", r"/modules/", r"presta-"], [r"prestashop[/ _-]v?(\d+\.\d+(?:\.\d+)?)"], kind="platform"),
    _signature("strapi", "Strapi", "data", "CMS headless détecté par ses marqueurs publics ou ses assets d'administration.", 2019, "https://docs.strapi.io/", [r"strapi", r"/admin/src/", r"__strapi"], [r"strapi[@/_-]v?(\d+\.\d+(?:\.\d+)?)"], kind="platform"),
)


TECHNOLOGY_KINDS: dict[str, str] = {
    "wordpress": "cms", "shopify": "platform", "react": "library", "nextjs": "framework",
    "vue": "framework", "nuxt": "framework", "angular": "framework", "sveltekit": "framework",
    "jquery": "library", "bootstrap": "library", "tailwind": "library", "php": "runtime",
    "nodejs": "runtime", "express": "framework", "django": "framework", "flask": "framework",
    "laravel": "framework", "aspnet": "framework", "spring": "framework", "nginx": "server",
    "apache": "server", "cloudflare": "cdn", "fastly": "cdn", "vercel": "hosting",
    "netlify": "hosting", "aws-cloudfront": "cdn", "firebase": "platform", "supabase": "platform",
    "graphql": "library", "vite": "build_tool", "webpack": "build_tool", "google-analytics": "analytics",
    "matomo": "analytics", "sentry": "library", "stripe": "service", "auth0": "service",
    "recaptcha": "security", "lodash": "library", "axios": "library", "alpinejs": "library",
    "htmx": "library", "moment": "library", "fontawesome": "library", "swiper": "library", "threejs": "library",
    "astro": "framework", "remix": "framework", "gatsby": "framework", "svelte": "framework",
    "hugo": "cms", "drupal": "cms", "joomla": "cms", "magento": "platform", "prestashop": "platform", "strapi": "platform",
}


def _confidence_for(kind: str) -> str:
    if kind in {"header", "meta"}:
        return "high"
    if kind in {"public-artifact", "source-map"}:
        return "medium"
    if kind in {"asset-url", "cookie"}:
        return "medium"
    return "low"


def _confidence_max(current: str, candidate: str) -> str:
    order = {"low": 0, "medium": 1, "high": 2}
    return candidate if order.get(candidate, 0) > order.get(current, 0) else current


def _version_from_text(signature: TechnologySignature, text: str) -> str | None:
    for pattern in signature.version_patterns:
        match = re.search(pattern, text, re.I)
        if match and match.groups():
            value = match.group(1).strip()
            if re.fullmatch(r"\d+(?:\.\d+){1,3}", value):
                return value
    tokens = [signature.tech_id, signature.name]
    token_pattern = "(?:" + "|".join(re.escape(token) for token in tokens if token) + ")"
    generic_patterns = (
        rf"{token_pattern}[^\r\n]{{0,90}}?(?:@|[/_ -]v?)((?:\d+\.){{1,3}}\d+)",
        rf"{token_pattern}[^\r\n]{{0,40}}?(?:version|ver)\s*[:=]?\s*v?((?:\d+\.){{1,3}}\d+)",
    )
    for pattern in generic_patterns:
        match = re.search(pattern, text, re.I)
        if match and match.groups():
            value = match.group(1).strip()
            if re.fullmatch(r"\d+(?:\.\d+){1,3}", value):
                return value
    return None


def _template_detections(
    page: FetchedPage,
    assets: list[FetchedPage],
) -> tuple[list[TechnologyNode], list[TechnologyEvidence]]:
    nodes: list[TechnologyNode] = []
    evidence: list[TechnologyEvidence] = []
    seen: set[tuple[str, str]] = set()
    # CSS metadata is more precise for themes, so inspect fetched assets first.
    sources = [*assets, page]
    for source in sources:
        corpus = source.body
        theme_name: str | None = None
        theme_version: str | None = None
        theme_match = re.search(r"wp-content/themes/([a-z0-9_-]+)", corpus, re.I)
        if theme_match:
            theme_name = theme_match.group(1)
        css_name = re.search(r"^\s*Theme Name:\s*(.+?)\s*$", corpus, re.I | re.M)
        css_version = re.search(r"^\s*Version:\s*([0-9]+(?:\.[0-9]+){1,3})\s*$", corpus, re.I | re.M)
        if css_name:
            theme_name = css_name.group(1).strip()
        if css_version:
            theme_version = css_version.group(1)
        if theme_name:
            key = ("wordpress-theme", theme_name.lower())
            if key not in seen:
                seen.add(key)
                version = theme_version or "non exposée"
                version_status = "exact" if theme_version else "not_exposed"
                node = TechnologyNode(
                    technology_id=f"wordpress-theme-{re.sub(r'[^a-z0-9]+', '-', theme_name.lower()).strip('-')}",
                    name=f"Thème WordPress · {theme_name}",
                    layer="content",
                    version=version,
                    release_year=None,
                    confidence="high" if css_name else "medium",
                    description="Thème ou template public identifié par un chemin WordPress ou son en-tête CSS.",
                    reference_url="https://developer.wordpress.org/themes/",
                    evidence_count=1,
                    kind="template",
                    version_status=version_status,
                    version_source="theme-css" if theme_version else "asset-url",
                    target_url=source.url,
                )
                nodes.append(node)
                evidence.append(
                    TechnologyEvidence(
                        technology_id=node.technology_id,
                        technology=node.name,
                        layer=node.layer,
                        value=f"{node.name} · {version}",
                        label="Template WordPress détecté",
                        source="theme-css" if css_name else "asset-url",
                        source_url=source.url,
                        confidence=node.confidence,
                        details={
                            "matched": theme_name,
                            "version": version,
                            "version_status": version_status,
                            "reference_url": node.reference_url,
                        },
                        kind="template",
                        version_status=version_status,
                        version_source=node.version_source,
                        target_url=source.url,
                    )
                )
        for match in re.finditer(r"(?:data-template|template-name)\s*=\s*[\"']([^\"']+)", corpus, re.I):
            template_name = match.group(1).strip()
            if not template_name or len(template_name) > 120:
                continue
            key = ("markup-template", template_name.lower())
            if key in seen:
                continue
            seen.add(key)
            node = TechnologyNode(
                technology_id=f"template-{re.sub(r'[^a-z0-9]+', '-', template_name.lower()).strip('-')}",
                name=f"Template · {template_name}",
                layer="content",
                version="non exposée",
                release_year=None,
                confidence="medium",
                description="Nom de template explicitement exposé dans le markup public.",
                reference_url=source.url,
                evidence_count=1,
                kind="template",
                target_url=source.url,
            )
            nodes.append(node)
            evidence.append(
                TechnologyEvidence(
                    technology_id=node.technology_id,
                    technology=node.name,
                    layer=node.layer,
                    value=node.name,
                    label="Template déclaré dans le markup",
                    source="markup-template",
                    source_url=source.url,
                    confidence="medium",
                    details={"matched": template_name, "version": "non exposée", "reference_url": source.url},
                    kind="template",
                    target_url=source.url,
                )
            )
    return nodes, evidence


def detect_technologies(
    page: FetchedPage,
    assets: list[FetchedPage] | None = None,
    public_artifacts: list[FetchedPage] | None = None,
) -> tuple[list[TechnologyNode], list[TechnologyEvidence], list[dict[str, Any]]]:
    assets = assets or []
    public_artifacts = public_artifacts or []
    signals: list[tuple[str, str, str, str]] = []
    for key in ("server", "x-powered-by", "x-generator", "via", "x-vercel-id", "x-nf-request-id", "cf-ray", "x-amz-cf-id", "x-cache"):
        if page.headers.get(key):
            signals.append(("header", f"{key}: {page.headers[key]}", page.url, _confidence_for("header")))
    set_cookie = page.headers.get("set-cookie", "")
    cookie_names = re.findall(r"(?:^|,\s*)([^=;,\s]+)=", set_cookie)
    if cookie_names:
        signals.append(("cookie", " ".join(cookie_names), page.url, _confidence_for("cookie")))
    for name, content in page.meta:
        signals.append(("meta", f"{name}: {content}", page.url, _confidence_for("meta")))
    signals.append(("markup", page.body[:1_200_000], page.url, _confidence_for("markup")))
    signals.append(("asset-url", "\n".join(page.resource_urls), page.url, _confidence_for("asset-url")))
    for asset in assets:
        signals.append(("asset", asset.body[:900_000], asset.url, _confidence_for("asset")))
        signals.append(("asset-url", asset.url, asset.url, _confidence_for("asset-url")))
    for artifact in public_artifacts:
        signal_kind = "source-map" if artifact.artifact_type == "source-map" else "public-artifact"
        signals.append((signal_kind, artifact.body[:500_000], artifact.url, _confidence_for(signal_kind)))

    nodes: list[TechnologyNode] = []
    evidence: list[TechnologyEvidence] = []
    for signature in TECHNOLOGY_CATALOG:
        matched: list[tuple[str, str, str, str, str]] = []
        for kind, text, source_url, base_confidence in signals:
            for pattern in signature.patterns:
                match = re.search(pattern, text, re.I)
                if match:
                    matched.append((kind, match.group(0)[:180], source_url, base_confidence, text))
                    break
        if not matched:
            continue
        best_confidence = "low"
        detected_version: str | None = None
        best_match = matched[0]
        for item in matched:
            best_confidence = _confidence_max(best_confidence, item[3])
            version = _version_from_text(signature, item[4])
            if version and not detected_version:
                detected_version = version
                best_match = item
        if not detected_version:
            for _, _, _, _, text in matched:
                detected_version = _version_from_text(signature, text)
                if detected_version:
                    break
        version_text = detected_version or "non exposée"
        version_status = "exact" if detected_version else "not_exposed"
        version_source = best_match[0] if detected_version else ""
        kind = signature.kind if signature.kind != "technology" else TECHNOLOGY_KINDS.get(signature.tech_id, "technology")
        node = TechnologyNode(
            technology_id=signature.tech_id,
            name=signature.name,
            layer=signature.layer,
            version=version_text,
            release_year=signature.release_year,
            confidence=best_confidence,
            description=signature.description,
            reference_url=signature.reference_url,
            evidence_count=len(matched),
            kind=kind,
            version_status=version_status,
            version_source=version_source,
            target_url=page.url,
        )
        nodes.append(node)
        evidence_key: set[tuple[str, str, str]] = set()
        for kind, matched_text, source_url, confidence, _ in matched[:6]:
            key = (kind, source_url, matched_text)
            if key in evidence_key:
                continue
            evidence_key.add(key)
            evidence.append(
                TechnologyEvidence(
                    technology_id=signature.tech_id,
                    technology=signature.name,
                    layer=signature.layer,
                    value=f"{signature.name} · {version_text}",
                    label=f"{signature.name} détecté ({kind})",
                    source=kind,
                    source_url=source_url,
                    confidence=confidence,
                    details={
                        "matched": matched_text,
                        "version": version_text,
                        "version_status": version_status,
                        "version_source": version_source,
                        "release_year": signature.release_year,
                        "reference_url": signature.reference_url,
                    },
                    kind=kind,
                    version_status=version_status,
                    version_source=version_source,
                    target_url=page.url,
                )
            )
    template_nodes, template_evidence = _template_detections(page, assets)
    nodes.extend(template_nodes)
    evidence.extend(template_evidence)
    findings: list[dict[str, Any]] = []
    layers = {node.layer for node in nodes}
    if nodes:
        findings.append({"level": "info", "title": "Carte technologique construite", "detail": f"{len(nodes)} technologies regroupées sur {len(layers)} couches à partir de signaux publics."})
    version_count = sum(1 for node in nodes if node.version != "non exposée")
    if nodes and not version_count:
        findings.append({"level": "note", "title": "Versions non exposées", "detail": "La page indique des technologies, mais aucune version fiable n'est visible publiquement."})
    if "data" not in layers:
        findings.append({"level": "note", "title": "Base de données non observable", "detail": "Le moteur ne devine pas PostgreSQL, MySQL ou MongoDB depuis le navigateur; il ne signale que les plateformes de données réellement exposées."})
    if not nodes:
        findings.append({"level": "warning", "title": "Aucun signal reconnu", "detail": "La page est accessible mais ne contient pas de marqueur correspondant au catalogue local."})
    artifact_evidence = [item for item in evidence if item.source in {"public-artifact", "source-map"}]
    direct_evidence = [item for item in evidence if item.source in {"header", "meta", "cookie"}]
    if artifact_evidence and not direct_evidence:
        findings.append({
            "level": "info",
            "title": "Stack masquée partiellement recoupée",
            "detail": f"{len(artifact_evidence)} signal(s) proviennent de manifestes, workers ou métadonnées de source maps publics; aucune bannière serveur directe n'a été nécessaire.",
            "method": "Récupération publique bornée et analyse multi-signaux",
        })
    elif not direct_evidence and public_artifacts:
        findings.append({
            "level": "note",
            "title": "Stack volontairement peu exposée",
            "detail": "Les headers et meta ne révèlent pas directement la plateforme; les artefacts publics ont été vérifiés sans contourner de contrôle.",
            "method": "Récupération publique bornée",
        })
    findings.append({"level": "note", "title": "Références vérifiables", "detail": "Chaque technologie est reliée à la documentation officielle et à l'URL publique qui a produit le signal."})
    return nodes, evidence, findings
