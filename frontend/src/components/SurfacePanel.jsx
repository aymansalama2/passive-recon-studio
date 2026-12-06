import { useMemo } from "react";
import PanelHeader from "./PanelHeader";
import { relationLabel, targetMaps, viewReport } from "../lib/labels";

export default function SurfacePanel({
  report,
  selectedTarget,
  onSelectTarget,
  filters,
  setFilters,
}) {
  const maps = targetMaps(report);
  const selected = viewReport(report, selectedTarget)?.target_url;
  const related = report?.related_domains || [];
  const warnings = report?.warnings || [];
  const relationTypes = useMemo(
    () => [
      "all",
      ...new Set(related.map((item) => item.relation).filter(Boolean)),
    ],
    [related],
  );
  const visibleRelated = related.filter((item) => {
    const haystack = [item.host, item.relation, item.source, item.detail]
      .join(" ")
      .toLowerCase();
    return (
      (!filters.relatedSearch ||
        haystack.includes(filters.relatedSearch.toLowerCase().trim())) &&
      (filters.relatedRelation === "all" ||
        item.relation === filters.relatedRelation)
    );
  });
  const relationEmpty = ["queued", "running", "cancelling"].includes(
    report?.status,
  )
    ? "Collecte des certificats et des relations publiques en cours…"
    : warnings.length
      ? "Aucune relation retournée par les sources disponibles pour cette passe."
      : "Aucun domaine lié public observé.";

  return (
    <section className="panel surface-panel spotlight-card" id="surface">
      <PanelHeader
        kicker="06 / SURFACE PASSIVE"
        title="Une carte identique pour chaque URL"
        note={
          maps.length
            ? `${maps.length} URL(s) · ${report?.subdomains?.length || 0} sous-domaine(s) · ${related.length} domaine(s) lié(s)`
            : "Aucune surface analysée"
        }
      />
      <p className="panel-intro surface-intro">
        Les noms viennent de sources publiques passives. Sélectionnez une URL
        pour afficher sa carte, ses bibliothèques, ses templates et ses versions
        visibles.
      </p>
      <div className="surface-grid">
        <div>
          <div className="subsection-label">CIBLES DÉCOUVERTES</div>
          <div className="target-list">
            {maps.length ? (
              maps.map((target) => (
                <button
                  type="button"
                  className={`target-card ${target.target_url === selected ? "active" : ""} ${target.status === "error" ? "error" : ""}`}
                  data-target-url={target.target_url}
                  onClick={() => onSelectTarget(target.target_url)}
                  key={target.target_url}
                >
                  <span className="target-card-top">
                    <strong>{target.target_host || target.target_url}</strong>
                    <span className="target-card-status">{target.status}</span>
                  </span>
                  <span className="target-card-url">{target.target_url}</span>
                  <span className="target-card-meta">
                    <span>
                      <b>{target.technologies?.length || 0}</b> éléments
                    </span>
                    <span>
                      <b>{target.evidence?.length || 0}</b> preuves
                    </span>
                    {target.http_status ? (
                      <span>
                        HTTP <b>{target.http_status}</b>
                      </span>
                    ) : null}
                    {target.security?.grade ? (
                      <span>
                        Posture <b>{target.security.grade}</b>
                      </span>
                    ) : null}
                  </span>
                </button>
              ))
            ) : (
              <div className="table-empty">
                Les URLs cartographiées apparaîtront ici.
              </div>
            )}
          </div>
        </div>
        <div>
          <div className="subsection-label">DNS PUBLIC DU DOMAINE RACINE</div>
          <div className="table-wrap dns-wrap">
            <table className="evidence-table dns-table">
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Valeur</th>
                </tr>
              </thead>
              <tbody>
                {report?.dns_records?.length ? (
                  report.dns_records.slice(0, 300).map((record, index) => (
                    <tr key={`${record.type}-${record.value}-${index}`}>
                      <td>
                        <span className="category-tag">{record.type}</span>
                      </td>
                      <td className="value-cell">{record.value}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="2">
                      <div className="table-empty">
                        Aucun enregistrement DNS collecté.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="subsection-label sources-label">SOURCES PASSIVES</div>
          <div className="surface-sources">
            {report?.passive_sources?.length ? (
              report.passive_sources.map((source) => (
                <span
                  className="source-badge"
                  title={source.description}
                  key={source.id || source.name}
                >
                  {source.name} · {source.method}
                </span>
              ))
            ) : (
              <span className="source-badge">Aucune source passive</span>
            )}
          </div>
          <div className="surface-warnings">
            {warnings.slice(0, 6).map((warning) => (
              <div className="surface-warning" key={warning}>
                {warning}
              </div>
            ))}
          </div>
          <div className="subsection-label related-label">
            DOMAINES LIÉS / MÊME INFRASTRUCTURE PUBLIQUE
          </div>
          <div
            className="related-toolbar flex items-center gap-2"
            role="search"
            aria-label="Filtrer les domaines liés"
          >
            <span className="related-count">
              {related.length
                ? `${visibleRelated.length} / ${related.length} domaine${related.length === 1 ? " lié" : "s liés"}`
                : "0 domaine lié"}
            </span>
            <label className="compact-search">
              <span>⌕</span>
              <input
                type="search"
                placeholder="Rechercher un domaine…"
                aria-label="Rechercher un domaine lié"
                value={filters.relatedSearch}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    relatedSearch: event.target.value,
                  }))
                }
              />
            </label>
            <select
              aria-label="Filtrer par type de relation"
              value={filters.relatedRelation}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  relatedRelation: event.target.value,
                }))
              }
            >
              {relationTypes.map((relation) => (
                <option value={relation} key={relation}>
                  {relation === "all"
                    ? "Toutes les relations"
                    : relationLabel(relation)}
                </option>
              ))}
            </select>
          </div>
          <div className="table-wrap related-wrap">
            <table className="evidence-table related-table">
              <thead>
                <tr>
                  <th>Domaine</th>
                  <th>Relation</th>
                </tr>
              </thead>
              <tbody>
                {visibleRelated.length ? (
                  visibleRelated.slice(0, 500).map((item) => (
                    <tr key={`${item.host}-${item.relation}`}>
                      <td className="value-cell">{item.host}</td>
                      <td>
                        <span className="category-tag">
                          {relationLabel(item.relation)}
                        </span>
                        <br />
                        <small className="version-hidden">
                          {item.detail || item.source || "Source publique"}
                        </small>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="2">
                      <div className="table-empty">
                        {related.length
                          ? "Aucun domaine ne correspond à ce filtre."
                          : relationEmpty}
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
