from __future__ import annotations

import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from .models import Evidence, ReconReport, SourceResult, utc_now
from .safety import normalize_target, require_authorization
from .sources import SOURCE_SPECS, SourceError, SourceSkipped, SourceSpec


class JobManager:
    """Gestionnaire de jobs en mémoire pour une instance locale mono-utilisateur."""

    def __init__(self) -> None:
        self._jobs: dict[str, ReconReport] = {}
        self._cancel_events: dict[str, threading.Event] = {}
        self._lock = threading.RLock()
        self._runner = ThreadPoolExecutor(max_workers=4, thread_name_prefix="recon-job")

    def create(
        self,
        raw_target: str,
        *,
        authorized: bool,
        include_public_dns: bool = False,
    ) -> ReconReport:
        require_authorization(authorized)
        target = normalize_target(raw_target)
        selected = [spec for spec in SOURCE_SPECS if spec.source_id != "public_dns" or include_public_dns]
        job_id = uuid4().hex[:12]
        report = ReconReport(
            job_id=job_id,
            target=target,
            created_at=utc_now(),
            mode="passive + DNS public" if include_public_dns else "strict passive",
            source_results=[
                SourceResult(
                    source_id=spec.source_id,
                    name=spec.name,
                    method=spec.method,
                    description=spec.description,
                )
                for spec in selected
            ],
        )
        with self._lock:
            self._jobs[job_id] = report
            self._cancel_events[job_id] = threading.Event()
        self._runner.submit(self._run, report, selected, self._cancel_events[job_id])
        return report

    def get(self, job_id: str) -> ReconReport | None:
        with self._lock:
            return self._jobs.get(job_id)

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            event = self._cancel_events.get(job_id)
            report = self._jobs.get(job_id)
            if not event or not report or report.status in {"complete", "error", "cancelled"}:
                return False
            event.set()
            report.status = "cancelling"
            return True

    def demo(self) -> ReconReport:
        job_id = f"demo-{uuid4().hex[:8]}"
        report = ReconReport(
            job_id=job_id,
            target="example.com",
            created_at=utc_now(),
            completed_at=utc_now(),
            mode="démo locale",
            status="complete",
            progress=100,
        )
        demo_sources = [
            ("crtsh", "Certificate Transparency", "Certificats publics", "complete", 6, "6 noms distincts observés."),
            ("wayback", "Wayback Machine", "Archives web", "complete", 14, "14 URLs historiques nettoyées."),
            ("urlscan", "URLScan", "Captures publiques", "complete", 4, "4 captures publiques."),
            ("commoncrawl", "Common Crawl", "Index web massif", "complete", 8, "Index courant interrogé."),
            ("rdap", "RDAP", "Enregistrement domaine", "complete", 5, "Événements et NS publics."),
            ("otx", "AlienVault OTX", "Passive DNS", "skipped", 0, "Disponible en mode réel."),
            ("securitytrails", "SecurityTrails", "Passive DNS enrichi", "skipped", 0, "Clé API non configurée."),
            ("virustotal", "VirusTotal", "Sous-domaines référencés", "skipped", 0, "Clé API non configurée."),
        ]
        for source_id, name, method, status, count, note in demo_sources:
            report.source_results.append(
                SourceResult(
                    source_id=source_id,
                    name=name,
                    method=method,
                    description="Source de démonstration",
                    status=status,
                    count=count,
                    note=note,
                    started_at=report.created_at,
                    finished_at=report.completed_at,
                )
            )
        demo_items = [
            ("subdomain", "www.example.com", "Nom observé dans un certificat", "crt.sh", "high", ["certificate-transparency", "passive"]),
            ("subdomain", "api.example.com", "Nom observé dans un certificat", "crt.sh", "high", ["certificate-transparency", "passive"]),
            ("subdomain", "status.example.com", "Hôte observé dans URLScan", "URLScan", "medium", ["urlscan", "passive"]),
            ("subdomain", "docs.example.com", "URL archivée", "Wayback Machine", "high", ["web-archive", "passive"]),
            ("subdomain", "cdn.example.com", "Hôte issu du Passive DNS OTX", "AlienVault OTX", "medium", ["passive-dns", "passive"]),
            ("certificate", "crt-123456", "Certificat public", "crt.sh", "high", ["certificate-transparency", "passive"]),
            ("archived_url", "https://www.example.com/about", "URL publique archivée", "Wayback Machine", "high", ["web-archive", "passive"]),
            ("archived_url", "https://docs.example.com/guide", "URL indexée dans Common Crawl", "Common Crawl", "medium", ["common-crawl", "passive"]),
            ("dns_record", "ns1.example.net", "Serveur DNS déclaré par RDAP", "RDAP", "high", ["rdap", "nameserver", "passive"]),
            ("registration", "registration:2020-01-15T00:00:00Z", "Événement d'enregistrement", "RDAP", "high", ["rdap", "passive"]),
            ("observation", "Registrar public", "Registrar public", "RDAP", "medium", ["rdap", "passive"]),
            ("observation", "HTTPS capture observed", "Capture URLScan publique", "URLScan", "medium", ["urlscan", "passive"]),
        ]
        for category, value, label, source, confidence, tags in demo_items:
            item = Evidence(
                category=category,
                value=value,
                label=label,
                source=source,
                source_url=f"https://{source.lower().replace(' ', '')}.example/",
                confidence=confidence,
                tags=tags,
            )
            report.evidence.append(item)
        report.findings = [
            {
                "level": "info",
                "title": "Surface publique visible",
                "detail": "La démo combine certificats, archives, captures publiques, index web et RDAP.",
            },
            {
                "level": "note",
                "title": "À vérifier dans le réel",
                "detail": "Les résultats de sources optionnelles dépendent de leurs clés API et de leurs limites de quota.",
            },
        ]
        with self._lock:
            self._jobs[job_id] = report
        return report

    def _run(self, report: ReconReport, specs: list[SourceSpec], cancel_event: threading.Event) -> None:
        with self._lock:
            report.status = "running"

        completed = 0
        try:
            with ThreadPoolExecutor(max_workers=min(5, len(specs)), thread_name_prefix="recon-source") as pool:
                future_map = {
                    pool.submit(self._collect_one, report.target, spec): spec for spec in specs
                }
                for future in as_completed(future_map):
                    spec = future_map[future]
                    if cancel_event.is_set():
                        for pending in future_map:
                            pending.cancel()
                        break
                    try:
                        source_id, evidence, note, status, error = future.result()
                    except Exception:  # pragma: no cover - filet de sécurité du serveur
                        source_id, evidence, note, status, error = (
                            spec.source_id,
                            [],
                            "",
                            "error",
                            "Erreur interne de source.",
                        )
                    self._apply_result(report, source_id, evidence, note, status, error)
                    completed += 1
                    with self._lock:
                        report.progress = int(completed * 100 / len(specs))

            with self._lock:
                if cancel_event.is_set():
                    report.status = "cancelled"
                    report.warnings.append("Collecte interrompue à la demande de l'utilisateur.")
                else:
                    report.status = "complete" if any(item.status == "complete" for item in report.source_results) else "error"
                report.completed_at = utc_now()
                if report.status == "complete":
                    report.findings = self._build_findings(report)
        except Exception:  # pragma: no cover - filet de sécurité du serveur
            with self._lock:
                report.status = "error"
                report.completed_at = utc_now()
                report.warnings.append("Le moteur a rencontré une erreur inattendue.")

    @staticmethod
    def _collect_one(target: str, spec: SourceSpec) -> tuple[str, list[Evidence], str, str, str]:
        try:
            evidence, note = spec.collector(target)
            return spec.source_id, evidence, note, "complete", ""
        except SourceSkipped as exc:
            return spec.source_id, [], str(exc), "skipped", ""
        except SourceError as exc:
            return spec.source_id, [], "", "error", str(exc)
        except Exception as exc:  # pragma: no cover - protection réseau
            return spec.source_id, [], "", "error", f"Erreur source: {type(exc).__name__}."

    def _apply_result(
        self,
        report: ReconReport,
        source_id: str,
        evidence: list[Evidence],
        note: str,
        status: str,
        error: str,
    ) -> None:
        with self._lock:
            result = next((item for item in report.source_results if item.source_id == source_id), None)
            if not result:
                return
            result.status = status
            result.count = len(evidence)
            result.note = note
            result.error = error
            result.started_at = result.started_at or utc_now()
            result.finished_at = utc_now()
            result.evidence = evidence
            known = {(item.category, item.value, item.source) for item in report.evidence}
            for item in evidence:
                key = (item.category, item.value, item.source)
                if key not in known:
                    known.add(key)
                    report.evidence.append(item)

    @staticmethod
    def _build_findings(report: ReconReport) -> list[dict[str, Any]]:
        findings: list[dict[str, Any]] = []
        stats = report.stats()
        skipped = [item.name for item in report.source_results if item.status == "skipped"]
        errors = [item.name for item in report.source_results if item.status == "error"]
        if stats["subdomains"]:
            findings.append(
                {
                    "level": "info",
                    "title": "Surface de noms observée",
                    "detail": f"{stats['subdomains']} hôtes distincts apparaissent dans les sources consultées.",
                }
            )
        if stats["archived_urls"]:
            findings.append(
                {
                    "level": "info",
                    "title": "Empreinte historique disponible",
                    "detail": f"{stats['archived_urls']} URLs publiques ont été retrouvées dans des archives ou index web.",
                }
            )
        if skipped:
            findings.append(
                {
                    "level": "note",
                    "title": "Sources optionnelles non activées",
                    "detail": ", ".join(skipped) + ". Configurez uniquement les clés nécessaires si vous en avez l'autorisation.",
                }
            )
        if errors:
            findings.append(
                {
                    "level": "warning",
                    "title": "Couverture partielle",
                    "detail": "Sources en erreur: " + ", ".join(errors) + ". Les résultats restent exploitables mais incomplets.",
                }
            )
        findings.append(
            {
                "level": "note",
                "title": "Lecture des résultats",
                "detail": "Une observation publique n'est pas une vulnérabilité. Vérifiez fraîcheur, propriété et contexte avant toute décision.",
            }
        )
        return findings

    def shutdown(self) -> None:
        self._runner.shutdown(wait=False, cancel_futures=True)
