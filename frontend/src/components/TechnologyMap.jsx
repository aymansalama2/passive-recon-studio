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
