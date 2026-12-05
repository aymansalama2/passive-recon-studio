from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit
from uuid import uuid4

from .models import utc_now
from .safety import TargetError, normalize_public_url, require_authorization
from .technology import (
    TechnologyFetchError,
    TechnologyEvidence,
    TechnologyNode,
    TechnologyReport,
    TechnologySensorResult,
    detect_technologies,
    fetch_page,
    fetch_same_origin_assets,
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
]


class TechnologyJobManager:
    """Jobs locaux de cartographie technologique, sans persistance ni authentification."""

    def __init__(self) -> None:
        self._jobs: dict[str, TechnologyReport] = {}
        self._cancel_events: dict[str, threading.Event] = {}
        self._lock = threading.RLock()
        self._runner = ThreadPoolExecutor(max_workers=3, thread_name_prefix="tech-job")

    def create(self, raw_url: str, *, authorized: bool, include_assets: bool = True) -> TechnologyReport:
        require_authorization(authorized)
        target_url = normalize_public_url(raw_url)
        job_id = f"tech-{uuid4().hex[:10]}"
        report = TechnologyReport(
            job_id=job_id,
            target_url=target_url,
            target_host=(urlsplit(target_url).hostname or "").lower(),
            created_at=utc_now(),
            mode="URL publique + ressources same-origin" if include_assets else "URL publique uniquement",
            sensors=[TechnologySensorResult(**item) for item in TECH_SENSOR_CATALOG],
        )
        with self._lock:
            self._jobs[job_id] = report
            self._cancel_events[job_id] = threading.Event()
        self._runner.submit(self._run, report, include_assets, self._cancel_events[job_id])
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
            report.technologies.append(
                TechnologyNode(
                    technology_id=item[0], name=item[1], layer=item[2], version=item[3], release_year=item[4], confidence=item[5], description=item[6], reference_url=item[7], evidence_count=1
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
            report.evidence.append(
                TechnologyEvidence(
                    technology_id=technology.lower().replace(" ", "-"), technology=technology, layer=layer, value=f"{technology} · {version}", label=f"{technology} détecté ({source})", source=source, source_url=report.target_url, confidence=confidence, details={"matched": matched, "version": version, "release_year": next((node.release_year for node in report.technologies if node.name == technology), None), "reference_url": next((node.reference_url for node in report.technologies if node.name == technology), "")}
                )
            )
        report.findings = [
            {"level": "info", "title": "Carte A→Z construite", "detail": "14 technologies réparties du frontend aux données, à l'infrastructure, la sécurité et l'outillage."},
            {"level": "note", "title": "Versions avec preuve", "detail": "Les versions exposées proviennent d'un chemin d'asset, d'un header ou d'un marqueur public; les autres restent non exposées."},
            {"level": "warning", "title": "Base interne non prouvée", "detail": "Une page publique ne permet pas de déduire fiablement PostgreSQL, MySQL ou MongoDB sans fuite explicite."},
        ]
        with self._lock:
            self._jobs[report.job_id] = report
        return report

    def _run(self, report: TechnologyReport, include_assets: bool, cancel_event: threading.Event) -> None:
        try:
            self._set_sensor(report, "page", status="running", started_at=utc_now())
            page = fetch_page(report.target_url)
            self._set_sensor(report, "page", status="complete", count=1, note=f"HTTP {page.status} · {page.content_type or 'type non déclaré'}", finished_at=utc_now())
            report.progress = 25
            self._set_sensor(report, "markup", status="complete", count=len(page.meta) + 1, note=f"{len(page.resource_urls)} ressources référencées.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 40
            assets = []
            failures = 0
            if include_assets:
                self._set_sensor(report, "assets", status="running", started_at=utc_now())
                assets, failures = fetch_same_origin_assets(page)
                self._set_sensor(report, "assets", status="complete", count=len(assets), note=f"{len(assets)} ressource(s) lue(s) · {failures} ignorée(s).", finished_at=utc_now())
            else:
                self._set_sensor(report, "assets", status="skipped", note="Option désactivée par l'utilisateur.", started_at=utc_now(), finished_at=utc_now())
            report.progress = 65
            self._set_sensor(report, "signatures", status="running", started_at=utc_now())
            nodes, evidence, findings = detect_technologies(page, assets)
            report.technologies = nodes
            report.evidence = evidence
            report.findings = findings
            self._set_sensor(report, "signatures", status="complete", count=len(nodes), note=f"{len(nodes)} technologies reconnue(s).", finished_at=utc_now())
            report.progress = 85
            self._set_sensor(report, "map", status="complete", count=len(nodes), note=f"{len({node.layer for node in nodes})} couches couvertes.", started_at=utc_now(), finished_at=utc_now())
            if failures:
                report.warnings.append(f"{failures} ressource(s) same-origin n'ont pas pu être lues.")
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
        except Exception:  # pragma: no cover - filet de sécurité réseau
            report.status = "error"
            report.completed_at = utc_now()
            report.warnings.append("Erreur inattendue pendant la cartographie technologique.")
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
