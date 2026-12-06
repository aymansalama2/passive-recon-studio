import PanelHeader from "./PanelHeader";
import TechVisual from "./TechVisual";
import { kindLabel, layerLabel, versionLabel, viewReport } from "../lib/labels";

const ORDER = [
  "frontend",
  "backend",
  "data",
  "content",
  "infrastructure",
  "security",
  "analytics",
  "observability",
  "tooling",
];

export default function TechnologyMap({ report, selectedTarget }) {
  const view = viewReport(report, selectedTarget);
  const nodes = view?.technologies || [];
  const groups = nodes.reduce(
    (result, node) => ({
      ...result,
      [node.layer]: [...(result[node.layer] || []), node],
    }),
    {},
  );
  return (
    <section
      className="panel tech-map-panel spotlight-card"
      id="technology-map"
    >
      <PanelHeader
        kicker="05 / CARTE A → Z"
        title="Architecture technologique observée"
        note={
          nodes.length
            ? `${view.target_host} · ${nodes.length} éléments · carte sélectionnée`
            : "Aucune URL analysée"
        }
      />
      <TechVisual
        nodes={nodes}
        host={view?.target_host || report?.target_host || "URL sélectionnée"}
      />
      <StackRecovery recovery={view?.recovery} />
      <div className="tech-map-grid">
        {nodes.length ? (
          Object.keys(groups)
            .sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))
            .map((layer) => (
              <div className="tech-layer" key={layer}>
                <div className="tech-layer-head">
                  <strong>{layerLabel(layer)}</strong>
                  <span>{groups[layer].length}</span>
                </div>
                <div className="tech-node-list">
                  {groups[layer].map((node) => (
                    <div className="tech-node" key={`${layer}-${node.name}`}>
                      <strong>{node.name}</strong>
                      <small>
                        <em className="map-kind">{kindLabel(node.kind)}</em> ·{" "}
                        <span
                          className={
                            node.version_status === "exact"
                              ? "version-exact"
                              : "version-hidden"
                          }
                        >
                          {versionLabel(node)}
                        </span>{" "}
                        · {node.release_year || "année inconnue"}
                      </small>
                      <em>
                        {node.confidence} · {node.evidence_count || 0} signal
                        {(node.evidence_count || 0) > 1 ? "s" : ""}
                      </em>
                    </div>
                  ))}
                </div>
              </div>
            ))
        ) : (
          <div className="map-empty">
            <div className="empty-icon">◫</div>
            <strong>La carte de la stack apparaîtra ici</strong>
            <p>
              Frontend, backend, données, infrastructure, sécurité et outillage.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function StackRecovery({ recovery }) {
  if (!recovery?.status) return null;
  const statusLabels = {
    recovered: "Indices recoupés",
    limited: "Indices limités",
    unavailable: "Aucun artefact exploitable",
    disabled: "Option désactivée",
  };
  const status = recovery.status;
  const artifacts = recovery.artifacts || [];
  return (
    <div className={`stack-recovery stack-recovery-${status}`}>
      <div className="stack-recovery-head">
        <div>
          <span className="section-kicker">RÉCUPÉRATION PASSIVE</span>
          <strong>{statusLabels[status] || "État inconnu"}</strong>
        </div>
        <span className="stack-recovery-badge">
          {recovery.signals_recovered || 0} signal(s)
        </span>
      </div>
      <p>{recovery.note}</p>
      <div className="stack-recovery-meta">
        <span>{recovery.artifacts_checked || 0} artefact(s) vérifié(s)</span>
        <span>{recovery.source_maps || 0} source map(s) · confiance {recovery.confidence || "—"}</span>
        {recovery.stack_masked && <span>Bannières directes masquées</span>}
      </div>
      {artifacts.length > 0 && (
        <div className="stack-recovery-artifacts" aria-label="Artefacts publics vérifiés">
          {artifacts.slice(0, 8).map((artifact) => (
            <span key={`${artifact.type}-${artifact.path}`}>
              {artifact.path || artifact.type}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
