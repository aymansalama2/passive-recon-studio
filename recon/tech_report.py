import csv
import io
import json
from html import escape

from .technology import TechnologyReport, TechnologyTargetMap


def _target_maps(report: TechnologyReport) -> list[TechnologyTargetMap]:
    if report.targets:
        return report.targets
    return [TechnologyTargetMap(report.target_url, report.target_host, report.status, technologies=report.technologies, evidence=report.evidence, findings=report.findings)]


def _node_rows(report: TechnologyReport):
    for target in _target_maps(report):
        for node in target.technologies:
            yield target, node


def _evidence_rows(report: TechnologyReport):
    for target in _target_maps(report):
        for item in target.evidence:
            yield target, item


def json_bytes(report: TechnologyReport) -> bytes:
    return json.dumps(report.as_dict(), ensure_ascii=False, indent=2).encode("utf-8")


def csv_bytes(report: TechnologyReport) -> bytes:
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["record_type", "target_url", "technology", "kind", "layer", "value", "source", "source_url", "confidence", "version_status", "version_source", "release_year", "reference_url", "security_severity", "security_status", "security_title", "security_detail", "security_recommendation", "security_evidence", "observed_at"])
    for target, item in _evidence_rows(report):
        target_url = item.target_url or target.target_url or report.target_url
        writer.writerow([
            "technology-evidence",
            target_url,
            item.technology,
            item.kind,
            item.layer,
            item.value,
            item.source,
            item.source_url,
            item.confidence,
            item.version_status,
            item.version_source,
            item.details.get("release_year", ""),
            item.details.get("reference_url", ""),
            "", "", "", "", "", "",
            item.observed_at,
        ])
    for target in _target_maps(report):
        for finding in target.security.get("findings", []):
            writer.writerow([
                "security-finding", target.target_url, "", "security", "security", "",
                finding.get("method", ""), finding.get("source_url", ""), "", "", "", "", "",
                finding.get("severity", ""), finding.get("status", ""), finding.get("title", ""),
                finding.get("detail", ""), finding.get("recommendation", ""), finding.get("evidence", ""),
                finding.get("observed_at", ""),
            ])
    return output.getvalue().encode("utf-8-sig")


def html_bytes(report: TechnologyReport) -> bytes:
    stats = report.stats()
    target_maps = _target_maps(report)
    tech_rows = "".join(
        f"<tr><td><a href='{escape(target.target_url)}'>{escape(target.target_host)}</a></td><td><strong>{escape(node.name)}</strong></td><td>{escape(node.kind)}</td><td>{escape(node.layer)}</td>"
        f"<td class='mono'>{escape(node.version)}</td><td>{escape(node.version_status)}</td><td>{node.release_year or '—'}</td>"
        f"<td><span class='confidence {escape(node.confidence)}'>{escape(node.confidence)}</span></td>"
        f"<td><a href='{escape(node.reference_url)}'>{escape(node.reference_url)}</a></td></tr>"
        for target, node in _node_rows(report)
    ) or "<tr><td colspan='9'>Aucune technologie reconnue.</td></tr>"
    finding_rows = "".join(
        f"<li><strong>{escape(item.get('title', 'Observation'))}</strong> — {escape(item.get('detail', ''))}</li>"
        for item in report.findings
    ) or "<li>Aucune observation complémentaire.</li>"
    evidence_rows = "".join(
        f"<tr><td>{escape(item.target_url or target.target_url)}</td><td>{escape(item.technology)}</td><td>{escape(item.kind)}</td><td>{escape(item.layer)}</td><td class='mono'>{escape(item.value)}</td>"
        f"<td>{escape(item.source)}</td><td>{escape(item.version_status)}</td><td>{escape(item.confidence)}</td><td><a href='{escape(item.source_url)}'>preuve ↗</a></td></tr>"
        for target, item in list(_evidence_rows(report))[:1200]
    )
    target_rows = "".join(
        f"<tr><td><strong>{escape(target.target_host)}</strong></td><td><a href='{escape(target.target_url)}'>{escape(target.target_url)}</a></td>"
        f"<td>{escape(target.status)}</td><td>{len(target.technologies)}</td><td>{len(target.evidence)}</td><td>{escape(str(target.security.get('grade', '—')))}</td></tr>"
        for target in target_maps
    ) or "<tr><td colspan='6'>Aucune carte secondaire.</td></tr>"
    dns_rows = "".join(
        f"<tr><td>{escape(record.get('host', ''))}</td><td>{escape(record.get('type', ''))}</td><td class='mono'>{escape(record.get('value', ''))}</td><td><a href='{escape(record.get('source_url', ''))}'>source ↗</a></td></tr>"
        for record in report.dns_records
    ) or "<tr><td colspan='4'>Aucun enregistrement DNS collecté.</td></tr>"
    related_rows = "".join(
        f"<tr><td class='mono'>{escape(item.get('host', ''))}</td><td>{escape(item.get('relation', ''))}</td><td>{escape(item.get('source', ''))}</td><td>{escape(item.get('detail', ''))}</td></tr>"
        for item in report.related_domains
    ) or "<tr><td colspan='4'>Aucun domaine lié public.</td></tr>"
    source_rows = "".join(
        f"<li><strong>{escape(source.get('name', 'Source'))}</strong> · {escape(source.get('method', ''))} — {escape(source.get('description', ''))}</li>"
        for source in report.passive_sources
    ) or "<li>Aucune source passive activée.</li>"
    security_rows = "".join(
        f"<tr><td>{escape(target.target_host)}</td><td><span class='severity {escape(str(finding.get('severity', 'info')))}'>{escape(str(finding.get('severity', 'info')))}</span></td>"
        f"<td>{escape(str(finding.get('status', '')))}</td><td><strong>{escape(str(finding.get('title', 'Observation')))}</strong><br>{escape(str(finding.get('detail', '')))}</td>"
        f"<td>{escape(str(finding.get('recommendation', '')))}</td><td class='mono'>{escape(str(finding.get('evidence', '')))}</td></tr>"
        for target in target_maps
        for finding in target.security.get("findings", [])
    ) or "<tr><td colspan='6'>Aucune observation de posture.</td></tr>"
    document = f"""<!doctype html>
<html lang='fr'><head><meta charset='utf-8'><title>Carte technologique — {escape(report.target_host)}</title>
<style>
body{{font-family:Inter,Segoe UI,Arial,sans-serif;color:#172737;background:#f3f7fb;margin:0;padding:36px}}
main{{max-width:1400px;margin:auto;background:#fff;padding:38px;border-radius:20px;box-shadow:0 12px 40px #18324a16}}
h1{{font-size:32px;margin:0 0 6px}}h2{{margin-top:34px;color:#145c73}}p{{color:#5e6d7e}}a{{color:#0b7a78;text-decoration:none}}
.grid{{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:24px 0}}.metric{{background:#edf8f7;padding:16px;border-radius:14px}}.metric b{{display:block;font-size:25px;color:#0c766c}}
table{{border-collapse:collapse;width:100%;font-size:13px}}th,td{{text-align:left;padding:10px;border-bottom:1px solid #e7edf2;vertical-align:top}}th{{color:#536678;background:#f7fafc}}
 .mono{{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;word-break:break-all}}.confidence{{padding:4px 8px;border-radius:999px;background:#edf2f5;font-size:11px}}.confidence.high{{background:#dcf7ea;color:#177148}}.confidence.medium{{background:#fff4d8;color:#8d6518}}.confidence.low{{background:#eef0ff;color:#5a58a0}}.severity{{padding:4px 8px;border-radius:999px;background:#edf2f5;font-size:11px}}.severity.high,.severity.medium{{background:#ffe5e5;color:#a43c3c}}.severity.low{{background:#fff4d8;color:#8d6518}}.severity.info{{background:#e8f6f5;color:#146f69}}
footer{{margin-top:34px;font-size:12px;color:#7d8b99}}
</style></head><body><main>
<p style='letter-spacing:.14em;text-transform:uppercase;font-size:11px;color:#0e8b80;font-weight:700'>BlackTracer · Technology Map</p>
<h1>Carte technologique de {escape(report.target_host)}</h1><p>{escape(report.target_url)} · {escape(report.created_at)} · {escape(report.mode)}</p>
<div class='grid'><div class='metric'><b>{stats['technologies']}</b>technologies / cibles</div><div class='metric'><b>{stats['exact_versions']}</b>versions exactes</div><div class='metric'><b>{stats['libraries']}</b>bibliothèques</div><div class='metric'><b>{stats['templates']}</b>templates</div><div class='metric'><b>{stats['target_maps']}</b>cartes URL</div><div class='metric'><b>{escape(str(stats.get('security_grade') or '—'))}</b>posture racine · {escape(str(stats.get('security_score') or '—'))}/100</div></div>
<h2>Observations</h2><ul>{finding_rows}</ul>
<h2>Cartes identiques par URL</h2><table><thead><tr><th>Hôte</th><th>URL</th><th>Statut</th><th>Technologies</th><th>Preuves</th><th>Posture</th></tr></thead><tbody>{target_rows}</tbody></table>
<h2>Carte A → Z de toutes les cibles</h2><table><thead><tr><th>URL cible</th><th>Technologie</th><th>Type</th><th>Couche</th><th>Version observée</th><th>Statut version</th><th>Année catalogue</th><th>Confiance</th><th>Référence officielle</th></tr></thead><tbody>{tech_rows}</tbody></table>
<h2>Preuves et références de détection</h2><table><thead><tr><th>URL cible</th><th>Technologie</th><th>Type</th><th>Couche</th><th>Valeur</th><th>Signal</th><th>Statut version</th><th>Confiance</th><th>Source</th></tr></thead><tbody>{evidence_rows}</tbody></table>
<h2>Contrôles de posture défensive</h2><table><thead><tr><th>Cible</th><th>Sévérité</th><th>Statut</th><th>Observation</th><th>Recommandation</th><th>Preuve</th></tr></thead><tbody>{security_rows}</tbody></table>
<h2>DNS public du domaine racine</h2><table><thead><tr><th>Hôte</th><th>Type</th><th>Valeur</th><th>Source</th></tr></thead><tbody>{dns_rows}</tbody></table>
<h2>Domaines liés / même infrastructure publique</h2><table><thead><tr><th>Domaine</th><th>Relation</th><th>Source</th><th>Interprétation</th></tr></thead><tbody>{related_rows}</tbody></table>
<h2>Sources passives</h2><ul>{source_rows}</ul>
<footer>L’année catalogue indique l’apparition publique connue de la technologie, pas l’année d’installation sur le site. Une base de données interne ne doit pas être devinée depuis une page publique.</footer>
</main></body></html>"""
    return document.encode("utf-8")
