from __future__ import annotations

import csv
import io
import json
from html import escape
from typing import Any

from .models import ReconReport


def json_bytes(report: ReconReport) -> bytes:
    return json.dumps(report.as_dict(), ensure_ascii=False, indent=2).encode("utf-8")


def csv_bytes(report: ReconReport) -> bytes:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "category",
            "value",
            "label",
            "source",
            "source_url",
            "confidence",
            "observed_at",
            "tags",
        ]
    )
    for item in report.evidence:
        writer.writerow(
            [
                item.category,
                item.value,
                item.label,
                item.source,
                item.source_url,
                item.confidence,
                item.observed_at,
                ", ".join(item.tags),
            ]
        )
    return output.getvalue().encode("utf-8-sig")


def html_bytes(report: ReconReport) -> bytes:
    stats = report.stats()
    source_rows = "".join(
        f"<tr><td>{escape(item.name)}</td><td>{escape(item.method)}</td>"
        f"<td><span class='status {escape(item.status)}'>{escape(item.status)}</span></td>"
        f"<td>{item.count}</td><td>{escape(item.note or item.error)}</td></tr>"
        for item in report.source_results
    )
    evidence_rows = "".join(
        f"<tr><td>{escape(item.category)}</td><td class='mono'>{escape(item.value)}</td>"
        f"<td>{escape(item.label)}</td><td>{escape(item.source)}</td>"
        f"<td>{escape(item.confidence)}</td></tr>"
        for item in report.evidence[:500]
    )
    finding_rows = "".join(
        f"<li><strong>{escape(item.get('title', 'Observation'))}</strong> — "
        f"{escape(item.get('detail', ''))}</li>"
        for item in report.findings
    ) or "<li>Aucune observation complémentaire.</li>"
    document = f"""<!doctype html>
<html lang='fr'><head><meta charset='utf-8'><title>Rapport — {escape(report.target)}</title>
<style>
body{{font-family:Inter,Segoe UI,Arial,sans-serif;color:#182334;background:#f3f7fb;margin:0;padding:36px}}
main{{max-width:1180px;margin:auto;background:white;padding:38px;border-radius:20px;box-shadow:0 12px 40px #18324a16}}
h1{{font-size:32px;margin:0 0 6px}} h2{{margin-top:34px;color:#1a5575}} p{{color:#5e6d7e}}
.grid{{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:24px 0}}
.metric{{background:#edf8f7;padding:16px;border-radius:14px}} .metric b{{display:block;font-size:25px;color:#0c766c}}
table{{border-collapse:collapse;width:100%;font-size:13px}} th,td{{text-align:left;padding:10px;border-bottom:1px solid #e7edf2;vertical-align:top}} th{{color:#536678;background:#f7fafc}}
.mono{{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all}}
.status{{font-size:11px;padding:4px 8px;border-radius:999px;background:#edf2f5}} .status.complete{{background:#dcf7ea;color:#177148}} .status.error{{background:#ffe7e7;color:#a53333}}
footer{{margin-top:34px;font-size:12px;color:#7d8b99}}
</style></head><body><main>
<p style='letter-spacing:.14em;text-transform:uppercase;font-size:11px;color:#0e8b80;font-weight:700'>Passive Recon Studio · rapport vérifiable</p>
<h1>Surface publique de {escape(report.target)}</h1>
<p>Collecte en lecture seule · {escape(report.created_at)} · mode {escape(report.mode)}</p>
<div class='grid'>
<div class='metric'><b>{stats['total_evidence']}</b>preuves</div>
<div class='metric'><b>{stats['subdomains']}</b>sous-domaines</div>
<div class='metric'><b>{stats['certificates']}</b>certificats</div>
<div class='metric'><b>{stats['archived_urls']}</b>URLs archivées</div>
<div class='metric'><b>{stats['dns_records']}</b>enregistrements DNS</div>
</div>
<h2>Observations</h2><ul>{finding_rows}</ul>
<h2>Sources et méthodes</h2><table><thead><tr><th>Source</th><th>Méthode</th><th>État</th><th>Preuves</th><th>Note</th></tr></thead><tbody>{source_rows}</tbody></table>
<h2>Preuves collectées</h2><table><thead><tr><th>Catégorie</th><th>Valeur</th><th>Libellé</th><th>Source</th><th>Confiance</th></tr></thead><tbody>{evidence_rows}</tbody></table>
<footer>Les observations sont des éléments OSINT publics, pas un verdict de vulnérabilité. Vérifiez chaque point dans son contexte et restez dans un périmètre autorisé.</footer>
</main></body></html>"""
    return document.encode("utf-8")
