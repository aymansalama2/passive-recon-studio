import { useEffect, useState } from "react";
import PanelHeader from "./PanelHeader";
import {
  evidenceVersion,
  kindLabel,
  layerLabel,
  viewReport,
} from "../lib/labels";

const FILTERS = [
  ["all", "Toutes"],
  ["frontend", "Frontend"],
  ["backend", "Backend"],
  ["data", "Données"],
  ["infrastructure", "Infra"],
  ["security", "Sécurité"],
];

export default function EvidencePanel({ report, selectedTarget }) {
  const evidence = viewReport(report, selectedTarget)?.evidence || [];
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  const counts = FILTERS.reduce(
    (result, [key]) => ({
      ...result,
      [key]:
        key === "all"
          ? evidence.length
          : evidence.filter((item) => item.layer === key).length,
    }),
    {},
  );
  const visible = evidence.filter(
    (item) =>
      (filter === "all" || item.layer === filter) &&
      (!search.trim() ||
        [
          item.value,
          item.label,
          item.source,
          item.technology,
          item.layer,
          item.kind,
          item.version_status,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase().trim())),
  );

  return (
    <section className="panel evidence-panel spotlight-card" id="evidence">
      <div className="panel-heading evidence-heading">
        <PanelHeader
          kicker="08 / TRACEABILITÉ"
          title="Preuves et références"
          compact
        />
        <ExportActions report={report} />
      </div>
      <div className="evidence-toolbar">
        <label className="search-box">
          <span>⌕</span>
          <input
            type="search"
            placeholder="Filtrer les signaux…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <div className="filter-group">
          {FILTERS.map(([key, label]) => (
            <button
              className={`filter-chip ${filter === key ? "active" : ""}`}
              data-filter={key}
              type="button"
              onClick={() => setFilter(key)}
              key={key}
            >
              {label} <b>{counts[key]}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="table-wrap">
        <table className="evidence-table">
          <thead>
            <tr>
              <th>Technologie · version</th>
              <th>Type</th>
              <th>Couche</th>
              <th>Signal / statut</th>
              <th>Confiance</th>
              <th>Observé</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {visible.length ? (
              visible.slice(0, 400).map((item) => (
                <tr
                  key={`${item.value}-${item.source}-${item.observed_at}`}
                  onClick={() => setSelectedEvidence(item)}
                >
                  <td className="value-cell">{item.value}</td>
                  <td>
                    <span className="map-kind">{kindLabel(item.kind)}</span>
                  </td>
                  <td>
                    <span className="category-tag">
                      {layerLabel(item.layer)}
                    </span>
                  </td>
                  <td>
                    {item.source} · {item.label}
                    <br />
                    <small
                      className={
                        item.version_status === "exact"
                          ? "version-exact"
                          : "version-hidden"
                      }
                    >
                      {item.version_status === "exact"
                        ? `Version exacte · ${evidenceVersion(item)}`
                        : "Version non exposée"}
                    </small>
                  </td>
                  <td>
                    <span className={`confidence-tag ${item.confidence}`}>
                      {item.confidence}
                    </span>
                  </td>
                  <td>
                    {new Date(item.observed_at).toLocaleDateString("fr-FR")}
                  </td>
                  <td className="row-arrow">›</td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan="7">
                  <div className="table-empty">
                    {evidence.length
                      ? "Aucun signal ne correspond à ce filtre."
                      : "Les preuves apparaîtront après la cartographie."}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="table-footer">
        <span>
          {visible.length} signal{visible.length === 1 ? "" : "s"}
        </span>
        <span>
          Les valeurs sont dédupliquées par catégorie, source et contenu.
        </span>
      </div>
      {selectedEvidence && (
        <EvidenceDialog
          item={selectedEvidence}
          onClose={() => setSelectedEvidence(null)}
        />
      )}
    </section>
  );
}

function ExportActions({ report }) {
  const enabled = report?.job_id && report.status === "complete";
  return (
    <div className="export-actions">
      {[
        ["json", "JSON", "↓"],
        ["csv", "CSV", "↓"],
        ["html", "Rapport HTML", "↗"],
      ].map(([suffix, label, icon]) => (
        <button
          className={`export-button ${suffix === "html" ? "featured" : ""}`}
          type="button"
          disabled={!enabled}
          onClick={() => {
            window.location.href = `/api/technology/jobs/${report.job_id}/export.${suffix}`;
          }}
          key={suffix}
        >
          {label} <span>{icon}</span>
        </button>
      ))}
    </div>
  );
}

function EvidenceDialog({ item, onClose }) {
  useEffect(() => {
    const close = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  return (
    <div
      className="evidence-dialog-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="evidence-dialog-content"
        role="dialog"
        aria-modal="true"
        aria-label="Détail de la preuve"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="dialog-head">
          <div>
            <span className="section-kicker">DÉTAIL DE LA PREUVE</span>
            <h2>{item.technology || "Signal technologique"}</h2>
          </div>
          <button className="dialog-close" type="button" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="dialog-content">
          <DetailRow label="Valeur" value={item.value} />
          <DetailRow label="Type" value={kindLabel(item.kind)} />
          <DetailRow
            label="Version"
            value={
              item.version_status === "exact"
                ? `Exacte · ${evidenceVersion(item)}`
                : "Non exposée"
            }
          />
          <DetailRow label="Source" value={item.source_url} />
          <DetailRow
            label="Méthode"
            value={`${kindLabel(item.kind)} · ${layerLabel(item.layer)} · ${item.label}`}
          />
          <DetailRow
            label="Horodatage"
            value={new Date(item.observed_at).toLocaleString("fr-FR")}
          />
          <pre>{JSON.stringify(item.details || {}, null, 2)}</pre>
          {item.source_url && (
            <a
              className="dialog-link"
              href={item.details?.reference_url || item.source_url}
              target="_blank"
              rel="noreferrer"
            >
              {item.details?.reference_url
                ? "Ouvrir la référence officielle ↗"
                : "Ouvrir la source ↗"}
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailRow({ label, value }) {
  return (
    <div className="detail-row">
      <span>{label}</span>
      <strong>{value || "—"}</strong>
    </div>
  );
}
