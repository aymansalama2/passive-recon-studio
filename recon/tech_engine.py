from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from uuid import uuid4

from .models import utc_now
from .safety import TargetError, normalize_public_url, require_authorization
from .security import assess_dns_posture, assess_public_posture, demo_security_profile, merge_dns_posture
from .surface import discover_surface
from .technology import (
    TechnologyFetchError,
    TechnologyEvidence,
    TechnologyNode,
    TechnologyReport,
    TechnologySensorResult,
    TechnologyTargetMap,
    TECHNOLOGY_KINDS,
    detect_technologies,
    fetch_page,
    fetch_public_artifacts,
    fetch_same_origin_assets,
    summarize_stack_recovery,
)


TECH_SENSOR_CATALOG = [
    {
        "source_id": "page",
        "name": "Page publique",
        "method": "HTML + HTTP",
        "description": "Récupère la réponse publique et ses en-têtes, sans cookies ni authentification.",
    },
    {
        "source_id": "markup",
        "name": "Markup & meta",
        "method": "Balises + générateurs",
        "description": "Inspecte meta generator, attributs, commentaires et marqueurs du document.",
    },
    {
        "source_id": "assets",
        "name": "Ressources same-origin",
        "method": "Scripts + styles",
        "description": "Analyse au maximum 18 ressources publiques du même domaine, sur option.",
    },
    {
        "source_id": "signatures",
        "name": "Catalogue de signatures",
        "method": "Version + confiance",
        "description": "Compare les signaux à un catalogue A→Z avec références officielles.",
    },
    {
        "source_id": "map",
        "name": "Carte par couches",
        "method": "Frontend → données",
        "description": "Regroupe les technologies et explique les limites de visibilité publique.",
    },
    {
        "source_id": "subdomains",
        "name": "Sous-domaines passifs",
        "method": "Certificate Transparency",
        "description": "Cherche les noms de certificats publics, sans brute-force ni scan de ports.",
    },
    {
        "source_id": "dns",
        "name": "DNS public",
        "method": "DNS-over-HTTPS",
        "description": "Collecte les enregistrements publics A, AAAA, CNAME, MX, NS, TXT, CAA, DMARC, SOA et PTR.",
    },
    {
        "source_id": "security",
        "name": "Posture défensive",
        "method": "HTTP + TLS + DNS",
        "description": "Contrôles publics de sécurité: headers, cookies, TLS, CORS, fichiers well-known et hygiène DNS.",
    },
    {
        "source_id": "target-maps",
        "name": "Cartes par URL",
        "method": "Même moteur par cible",
        "description": "Construit une carte identique pour l'URL racine et chaque sous-domaine retenu.",
    },
    {
        "source_id": "public-artifacts",
        "name": "Indices stack masquée",
        "method": "Manifestes + source maps",
        "description": "Recoupe des artefacts same-origin publics, workers et métadonnées de source maps, sans brute-force ni contenu source conservé.",
    },
]


class TechnologyJobManager:
    """Jobs locaux de cartographie technologique, sans persistance ni authentification."""

    def __init__(self) -> None:
        self._jobs: dict[str, TechnologyReport] = {}
        self._cancel_events: dict[str, threading.Event] = {}
        self._lock = threading.RLock()
        self._runner = ThreadPoolExecutor(max_workers=3, thread_name_prefix="tech-job")

    def create(
        self,
        raw_url: str,
        *,
        authorized: bool,
        include_assets: bool = True,
        include_subdomains: bool = True,
        include_dns: bool = True,
        include_public_artifacts: bool = True,
        subdomain_limit: int = 12,
    ) -> TechnologyReport:
        require_authorization(authorized)
        target_url = normalize_public_url(raw_url)
        job_id = f"tech-{uuid4().hex[:10]}"
        report = TechnologyReport(
            job_id=job_id,
            target_url=target_url,
            target_host=(urlsplit(target_url).hostname or "").lower(),
            created_at=utc_now(),
            mode="URL + assets + sous-domaines passifs" if include_subdomains and include_assets else "URL publique + sous-domaines passifs" if include_subdomains else "URL publique + ressources same-origin" if include_assets else "URL publique uniquement",
            sensors=[TechnologySensorResult(**item) for item in TECH_SENSOR_CATALOG],
        )
        with self._lock:
            self._jobs[job_id] = report
            self._cancel_events[job_id] = threading.Event()
        self._runner.submit(self._run, report, include_assets, include_subdomains, include_dns, include_public_artifacts, subdomain_limit, self._cancel_events[job_id])
        return report

    def get(self, job_id: str) -> TechnologyReport | None:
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

    def demo(self) -> TechnologyReport:
        report = TechnologyReport(
            job_id=f"tech-demo-{uuid4().hex[:8]}",
            target_url="https://demo.orbit-labs.example/",
            target_host="demo.orbit-labs.example",
            created_at=utc_now(),
            completed_at=utc_now(),
            mode="démo locale",
            status="complete",
            progress=100,
            sensors=[
                TechnologySensorResult(**item, status="complete", count=count, note=note, started_at=utc_now(), finished_at=utc_now())
                for item, count, note in [
                    (TECH_SENSOR_CATALOG[0], 5, "HTTP, headers et document public."),
                    (TECH_SENSOR_CATALOG[1], 9, "Meta, markup et générateurs."),
                    (TECH_SENSOR_CATALOG[2], 8, "Ressources same-origin analysées."),
                    (TECH_SENSOR_CATALOG[3], 14, "14 signatures comparées."),
                    (TECH_SENSOR_CATALOG[4], 14, "Carte technologique prête."),
                    (TECH_SENSOR_CATALOG[5], 4, "4 noms de certificats publics."),
                    (TECH_SENSOR_CATALOG[6], 6, "A, AAAA, MX, NS et TXT observés."),
                    (TECH_SENSOR_CATALOG[7], 6, "Headers, cookies, TLS et DNS vérifiés en lecture seule."),
                    (TECH_SENSOR_CATALOG[8], 3, "3 cartes identiques illustrées pour la racine et deux sous-domaines."),
                    (TECH_SENSOR_CATALOG[9], 5, "Manifestes et métadonnées de source maps publiques recoupés."),
                ]
            ],
        )
        demo_nodes = [
            ("nextjs", "Next.js", "frontend", "14.2.3", 2016, "high", "Framework React identifié par ses marqueurs de build.", "https://nextjs.org/docs"),
            ("react", "React", "frontend", "18.3.1", 2013, "high", "Bibliothèque d'interface déclarée ou embarquée.", "https://react.dev/"),
            ("tailwind", "Tailwind CSS", "frontend", "3.4.7", 2017, "medium", "Utility framework signalé dans les assets ou le markup.", "https://tailwindcss.com/docs"),
            ("nodejs", "Node.js", "backend", "non exposée", 2009, "medium", "Runtime JavaScript côté serveur signalé publiquement.", "https://nodejs.org/docs/latest/api/"),
            ("express", "Express", "backend", "4.19.2", 2010, "high", "Framework HTTP Node.js signalé par l'en-tête standard.", "https://expressjs.com/"),
            ("cloudflare", "Cloudflare", "infrastructure", "non exposée", 2010, "high", "CDN/proxy signalé par les headers publics.", "https://developers.cloudflare.com/"),
            ("vercel", "Vercel", "infrastructure", "non exposée", 2015, "high", "Plateforme de déploiement signalée par ses headers.", "https://vercel.com/docs"),
            ("supabase", "Supabase", "data", "2.45.4", 2020, "medium", "Plateforme de données publique détectée dans les assets.", "https://supabase.com/docs"),
            ("graphql", "GraphQL", "data", "non exposée", 2015, "medium", "Interface de données publique signalée dans les routes ou scripts.", "https://graphql.org/learn/"),
            ("google-analytics", "Google Analytics", "analytics", "GA4", 2005, "high", "Mesure d'audience signalée par les scripts publics.", "https://developers.google.com/analytics"),
            ("sentry", "Sentry", "observability", "8.20.0", 2011, "medium", "Observabilité et suivi d'erreurs signalés par les assets publics.", "https://docs.sentry.io/"),
            ("stripe", "Stripe", "security", "non exposée", 2011, "high", "Paiement Stripe signalé par le script public.", "https://docs.stripe.com/js"),
            ("vite", "Vite", "tooling", "5.4.2", 2020, "medium", "Outil de build détecté dans les assets ou marqueurs de développement.", "https://vite.dev/guide/"),
            ("webpack", "Webpack", "tooling", "5.94.0", 2012, "medium", "Bundler détecté dans les bundles ou marqueurs de runtime.", "https://webpack.js.org/concepts/"),
        ]
        for item in demo_nodes:
            version_status = "exact" if item[3] != "non exposée" else "not_exposed"
            report.technologies.append(
                TechnologyNode(
                    technology_id=item[0], name=item[1], layer=item[2], version=item[3], release_year=item[4], confidence=item[5], description=item[6], reference_url=item[7], evidence_count=1,
                    kind=TECHNOLOGY_KINDS.get(item[0], "technology"), version_status=version_status, version_source="demo-evidence" if version_status == "exact" else "", target_url=report.target_url,
                )
            )
        evidence_specs = [
            ("Next.js", "frontend", "14.2.3", "asset-url", "/_next/static/chunks/app.js", "high"),
            ("React", "frontend", "18.3.1", "markup", "data-reactroot", "high"),
            ("Tailwind CSS", "frontend", "3.4.7", "asset", "tailwindcss", "medium"),
            ("Node.js", "backend", "non exposée", "header", "x-powered-by: Express", "medium"),
            ("Express", "backend", "4.19.2", "header", "x-powered-by: Express", "high"),
            ("Cloudflare", "infrastructure", "non exposée", "header", "server: cloudflare", "high"),
            ("Vercel", "infrastructure", "non exposée", "header", "x-vercel-id", "high"),
            ("Supabase", "data", "2.45.4", "asset-url", "https://project.supabase.co", "medium"),
            ("GraphQL", "data", "non exposée", "markup", "/graphql", "medium"),
            ("Google Analytics", "analytics", "GA4", "asset-url", "googletagmanager.com", "high"),
            ("Sentry", "observability", "8.20.0", "asset", "@sentry/browser", "medium"),
            ("Stripe", "security", "non exposée", "asset-url", "js.stripe.com", "high"),
            ("Vite", "tooling", "5.4.2", "asset-url", "/@vite/client", "medium"),
            ("Webpack", "tooling", "5.94.0", "asset", "webpack-runtime", "medium"),
        ]
        for technology, layer, version, source, matched, confidence in evidence_specs:
            version_status = "exact" if version != "non exposée" else "not_exposed"
            report.evidence.append(
                TechnologyEvidence(
                    technology_id=technology.lower().replace(" ", "-"), technology=technology, layer=layer, value=f"{technology} · {version}", label=f"{technology} détecté ({source})", source=source, source_url=report.target_url, confidence=confidence,
                    details={"matched": matched, "version": version, "version_status": version_status, "release_year": next((node.release_year for node in report.technologies if node.name == technology), None), "reference_url": next((node.reference_url for node in report.technologies if node.name == technology), "")},
                    kind=TECHNOLOGY_KINDS.get(technology.lower().replace(" ", "-"), "technology"), version_status=version_status, version_source=source if version_status == "exact" else "", target_url=report.target_url,
                )
            )
        report.findings = [
            {"level": "info", "title": "Carte A→Z construite", "detail": "14 technologies réparties du frontend aux données, à l'infrastructure, la sécurité et l'outillage."},
            {"level": "note", "title": "Versions avec preuve", "detail": "Les versions exposées proviennent d'un chemin d'asset, d'un header ou d'un marqueur public; les autres restent non exposées."},
            {"level": "warning", "title": "Base interne non prouvée", "detail": "Une page publique ne permet pas de déduire fiablement PostgreSQL, MySQL ou MongoDB sans fuite explicite."},
        ]
        def demo_map(target_url: str, nodes: list[TechnologyNode], evidence: list[TechnologyEvidence], findings: list[dict[str, str]]) -> TechnologyTargetMap:
            cloned_nodes = [TechnologyNode(**{**node.as_dict(), "target_url": target_url}) for node in nodes]
            cloned_evidence = [TechnologyEvidence(**{**item.as_dict(), "target_url": target_url, "source_url": target_url}) for item in evidence]
            return TechnologyTargetMap(
                target_url=target_url,
                target_host=urlsplit(target_url).hostname or "",
                status="complete",
                http_status=200,
                technologies=cloned_nodes,
                evidence=cloned_evidence,
                findings=findings,
                security=demo_security_profile(target_url),
                recovery={
                    "status": "recovered",
                    "stack_masked": True,
                    "artifacts_checked": 5,
                    "signals_recovered": 5,
                    "source_maps": 2,
                    "confidence": "medium",
                    "method": "Démo locale de récupération publique bornée.",
                    "note": "Des indices publics recoupés illustrent le cas d'une stack dont les headers sont masqués.",
                    "artifacts": [
                        {"type": "manifest", "path": "/manifest.json", "status": 200},
                        {"type": "source-map", "path": "/_next/static/app.js.map", "status": 200},
                    ],
                },
            )

        report.targets = [
            demo_map(report.target_url, report.technologies, report.evidence, list(report.findings)),
            demo_map("https://api.demo.orbit-labs.example/", report.technologies[:6], report.evidence[:6], [{"level": "info", "title": "Carte API identique", "detail": "La même logique de détection est appliquée à cette URL publique découverte passivement."}]),
            demo_map("https://cdn.demo.orbit-labs.example/", [node for node in report.technologies if node.kind in {"library", "framework", "cdn", "hosting"}], [item for item in report.evidence if item.kind in {"library", "framework", "cdn", "hosting"}], [{"level": "info", "title": "Carte CDN identique", "detail": "La cible secondaire est affichée séparément avec ses propres signaux et son statut."}]),
        ]
        report.subdomains = ["api.demo.orbit-labs.example", "cdn.demo.orbit-labs.example"]
        report.related_domains = [
            {"host": "api.demo.orbit-labs.example", "relation": "certificate-name", "source": "Certificate Transparency", "source_url": "https://crt.sh/?q=demo.orbit-labs.example&output=json", "detail": "Nom SAN public illustré en mode démo."},
            {"host": "cdn.demo.orbit-labs.example", "relation": "certificate-name", "source": "Certificate Transparency", "source_url": "https://crt.sh/?q=demo.orbit-labs.example&output=json", "detail": "Nom SAN public illustré en mode démo."},
            {"host": "edge.provider.example", "relation": "cname-target", "source": "DNS public", "source_url": "https://dns.google/resolve?name=demo.orbit-labs.example&type=CNAME", "detail": "Cible CNAME illustrée; elle n'est pas automatiquement cartographiée comme une cible autorisée."},
            {"host": "edge-203-0-113-10.provider.example", "relation": "reverse-dns", "source": "DNS public", "source_url": "https://dns.google/resolve?name=10.113.0.203.in-addr.arpa&type=PTR", "detail": "Nom PTR illustré pour l'IP publique du site."},
        ]
        report.dns_records = [
            {"host": report.target_host, "type": "A", "value": "203.0.113.10", "source": "Démo DNS public", "source_url": "https://dns.google/resolve?name=demo.orbit-labs.example&type=A"},
            {"host": report.target_host, "type": "MX", "value": "10 mail.demo.orbit-labs.example.", "source": "Démo DNS public", "source_url": "https://dns.google/resolve?name=demo.orbit-labs.example&type=MX"},
            {"host": report.target_host, "type": "TXT", "value": "v=demo1", "source": "Démo DNS public", "source_url": "https://dns.google/resolve?name=demo.orbit-labs.example&type=TXT"},
        ]
        report.passive_sources = [
            {"id": "crt-sh", "name": "Certificate Transparency", "method": "crt.sh", "description": "Noms de certificats publics illustrés en mode démo."},
            {"id": "dns-google", "name": "DNS public", "method": "DNS-over-HTTPS", "description": "Enregistrements publics illustrés en mode démo."},
        ]
        report.findings.append({"level": "info", "title": "Surface passive illustrée", "detail": "Deux sous-domaines et trois enregistrements DNS sont affichés dans la démo; une analyse réelle ne conserve que les observations publiques."})
        with self._lock:
            self._jobs[report.job_id] = report
        return report

    def _scan_target(
        self,
        target_url: str,
        include_assets: bool,
        *,
        inspect_public_files: bool = False,
        include_public_artifacts: bool = False,
    ) -> TechnologyTargetMap:
        target_host = (urlsplit(target_url).hostname or "").lower()
        try:
            page = fetch_page(target_url)
            assets = []
            failures = 0
            if include_assets:
                assets, failures = fetch_same_origin_assets(page)
            public_artifacts = []
            artifact_failures = 0
            if include_public_artifacts:
                public_artifacts, artifact_failures = fetch_public_artifacts(page, assets)
            nodes, evidence, findings = detect_technologies(page, assets, public_artifacts)
            warnings = [f"{failures} ressource(s) same-origin ignorée(s)."] if failures else []
            if artifact_failures:
                warnings.append(f"{artifact_failures} artefact(s) public(s) non lisible(s).")
            recovery = summarize_stack_recovery(page, public_artifacts, evidence, enabled=include_public_artifacts)
            try:
                security = assess_public_posture(page, inspect_public_files=inspect_public_files, include_tls=True)
            except Exception as exc:  # pragma: no cover - filet de sécurité pour une pile TLS locale
                security = {
                    "score": None,
                    "grade": "—",
                    "findings": [],
                    "checks": [],
                    "tls": {"status": "unavailable", "error_type": type(exc).__name__},
                    "endpoints": [],
                    "method": "Contrôles de posture indisponibles; la cartographie technologique reste disponible.",
                }
                warnings.append("Contrôles de posture défensive indisponibles pour cette URL.")
            return TechnologyTargetMap(
                target_url=page.url,
                target_host=target_host,
                status="complete",
                http_status=page.status,
                technologies=nodes,
                evidence=evidence,
                findings=findings,
                warnings=warnings,
                security=security,
                recovery=recovery,
            )
        except (TechnologyFetchError, TargetError) as exc:
            return TechnologyTargetMap(target_url=target_url, target_host=target_host, status="error", warnings=[str(exc)])
        except Exception:
            return TechnologyTargetMap(target_url=target_url, target_host=target_host, status="error", warnings=["Erreur inattendue pendant la lecture de cette URL."])

    def _run(
        self,
        report: TechnologyReport,
        include_assets: bool,
        include_subdomains: bool,
        include_dns: bool,
        include_public_artifacts: bool,
        subdomain_limit: int,
        cancel_event: threading.Event,
    ) -> None:
        try:
            self._set_sensor(report, "page", status="running", started_at=utc_now())
            if include_public_artifacts:
                self._set_sensor(report, "public-artifacts", status="running", started_at=utc_now())
            else:
                self._set_sensor(report, "public-artifacts", status="skipped", note="Option désactivée par l'utilisateur.", started_at=utc_now(), finished_at=utc_now())
            root_map = self._scan_target(
                report.target_url,
                include_assets,
                inspect_public_files=True,
                include_public_artifacts=include_public_artifacts,
            )
            if root_map.status != "complete":
                raise TechnologyFetchError(root_map.warnings[0] if root_map.warnings else "La cible racine n'a pas pu être lue.")
            report.technologies = root_map.technologies
            report.evidence = root_map.evidence
            report.findings = list(root_map.findings)
            report.targets = [root_map]
            self._set_sensor(report, "page", status="complete", count=1, note=f"HTTP {root_map.http_status or '—'} · cible racine.", finished_at=utc_now())
            report.progress = 25
            self._set_sensor(report, "markup", status="complete", count=len(root_map.evidence), note="Markup, meta, headers et signatures préparés.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 35
            if include_assets:
                assets_count = sum(1 for item in root_map.evidence if item.source in {"asset", "asset-url"})
                self._set_sensor(report, "assets", status="complete", count=assets_count, note=f"{assets_count} signal(s) issu(s) des ressources same-origin.", started_at=utc_now(), finished_at=utc_now())
            else:
                self._set_sensor(report, "assets", status="skipped", note="Option désactivée par l'utilisateur.", started_at=utc_now(), finished_at=utc_now())
            recovered_count = sum(1 for item in root_map.evidence if item.source in {"public-artifact", "source-map"})
            if include_public_artifacts:
                self._set_sensor(
                    report,
                    "public-artifacts",
                    status="complete",
                    count=root_map.recovery.get("artifacts_checked", 0),
                    note=f"{recovered_count} signal(s) recoupé(s) malgré le masquage éventuel des bannières.",
                    finished_at=utc_now(),
                )
            self._set_sensor(report, "signatures", status="complete", count=len(root_map.technologies), note=f"{len(root_map.technologies)} technologies, bibliothèques ou templates sur la racine.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 45
            self._set_sensor(report, "security", status="complete", count=len(root_map.security.get("checks", [])), note=f"Posture {root_map.security.get('grade', '—')} · {len(root_map.security.get('findings', []))} observation(s) à examiner.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 50

            if include_subdomains:
                self._set_sensor(report, "subdomains", status="running", started_at=utc_now())
                surface = discover_surface(report.target_host, limit=subdomain_limit, include_dns=include_dns)
                report.subdomains = surface.subdomains
                report.related_domains = surface.related_domains
                report.dns_records = surface.dns_records
                report.passive_sources = surface.sources
                report.warnings.extend(surface.warnings)
                if include_dns:
                    root_map.security = merge_dns_posture(root_map.security, assess_dns_posture(report.target_host, surface.dns_records))
                self._set_sensor(report, "subdomains", status="complete", count=len(surface.subdomains), note=f"{len(surface.subdomains)} sous-domaine(s) cartographiables · {len(surface.related_domains)} domaine(s) lié(s) public(s).", finished_at=utc_now())
                if include_dns:
                    self._set_sensor(report, "dns", status="complete", count=len(surface.dns_records), note=f"{len(surface.dns_records)} enregistrement(s) DNS public(s).", started_at=utc_now(), finished_at=utc_now())
                else:
                    self._set_sensor(report, "dns", status="skipped", note="Option DNS désactivée.", started_at=utc_now(), finished_at=utc_now())
                report.progress = 55

                scheme = urlsplit(report.target_url).scheme or "https"
                target_urls = [f"{scheme}://{host}/" for host in surface.subdomains]
                subdomain_maps: list[TechnologyTargetMap] = []
                if target_urls and not cancel_event.is_set():
                    with ThreadPoolExecutor(max_workers=3, thread_name_prefix="subdomain-map") as pool:
                        futures = [pool.submit(self._scan_target, target_url, include_assets, inspect_public_files=False, include_public_artifacts=False) for target_url in target_urls]
                        total = len(futures)
                        for index, future in enumerate(futures, start=1):
                            if cancel_event.is_set():
                                break
                            subdomain_maps.append(future.result())
                            report.progress = 55 + int((index / total) * 35)
                report.targets.extend(subdomain_maps)
                self._set_sensor(report, "target-maps", status="complete", count=len(report.targets), note=f"{len(report.targets)} URL(s) cartographiée(s) avec le même moteur.", started_at=utc_now(), finished_at=utc_now())
                aggregate_nodes = sum((len(item.technologies) for item in report.targets), 0)
                self._set_sensor(report, "signatures", count=aggregate_nodes, note=f"{aggregate_nodes} détection(s) sur toutes les cartes.")
                if surface.subdomains:
                    report.findings.append({"level": "info", "title": "Sous-domaines passifs cartographiés", "detail": f"{len(surface.subdomains)} nom(s) trouvé(s) via Certificate Transparency; chaque URL a reçu la même carte technologique."})
                if surface.related_domains:
                    report.findings.append({"level": "info", "title": "Domaines liés publiquement", "detail": f"{len(surface.related_domains)} nom(s) associé(s) par certificat, CNAME ou reverse DNS; ces relations ne prouvent pas une propriété commune ni un serveur exclusif."})
                if surface.dns_records:
                    report.findings.append({"level": "info", "title": "DNS public ajouté à la surface", "detail": f"{len(surface.dns_records)} enregistrement(s) racine sont disponibles dans la trace du rapport."})
            else:
                report.subdomains = []
                report.related_domains = []
                self._set_sensor(report, "subdomains", status="skipped", note="Option désactivée par l'utilisateur.", started_at=utc_now(), finished_at=utc_now())
                self._set_sensor(report, "dns", status="skipped", note="Dépend de la découverte passive des sous-domaines.", started_at=utc_now(), finished_at=utc_now())
                self._set_sensor(report, "target-maps", status="complete", count=1, note="Carte de l'URL racine uniquement.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 95
            self._set_sensor(report, "map", status="complete", count=len(report.targets), note=f"{len(report.targets)} carte(s) · {report.stats()['layers_covered']} couche(s) couvertes.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 100
            report.status = "complete"
            report.completed_at = utc_now()
        except (TechnologyFetchError, TargetError) as exc:
            report.status = "error"
            report.completed_at = utc_now()
            report.warnings.append(str(exc))
            for sensor in report.sensors:
                if sensor.status in {"pending", "running"}:
                    sensor.status = "error"
                    sensor.error = str(exc)
                    sensor.finished_at = utc_now()
        except Exception as exc:  # pragma: no cover - filet de sécurité réseau
            report.status = "error"
            report.completed_at = utc_now()
            report.warnings.append("La cartographie s'est arrêtée sur une erreur de collecte; la carte racine reste disponible.")
            for sensor in report.sensors:
                if sensor.status in {"pending", "running"}:
                    sensor.status = "error"
                    sensor.error = type(exc).__name__
                    sensor.finished_at = utc_now()
        if cancel_event.is_set() and report.status not in {"complete", "error"}:
            report.status = "cancelled"
            report.completed_at = utc_now()

    def _set_sensor(self, report: TechnologyReport, source_id: str, **values: object) -> None:
        with self._lock:
            sensor = next((item for item in report.sensors if item.source_id == source_id), None)
            if sensor:
                for key, value in values.items():
                    setattr(sensor, key, value)

    def shutdown(self) -> None:
        self._runner.shutdown(wait=False, cancel_futures=True)
