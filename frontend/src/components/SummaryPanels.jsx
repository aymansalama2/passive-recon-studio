import PanelHeader from "./PanelHeader";
import { LAYER_COLORS, layerLabel, viewReport } from "../lib/labels";

export default function SummaryPanels({ report, selectedTarget }) {
  const view = viewReport(report, selectedTarget);
  const findings = [
    ...(view?.findings || report?.findings || []),
    ...(view?.security?.findings || []),
  ];
  const nodes = view?.technologies || [];
  const layers = nodes.reduce(
    (result, node) => ({
      ...result,
      [node.layer]: (result[node.layer] || 0) + 1,
    }),
    {},
  );
  const values = Object.entries(layers).sort((a, b) => b[1] - a[1]);
  const total = values.reduce((sum, [, count]) => sum + count, 0);
  const colors = {
    teal: "var(--teal)",
    violet: "var(--violet)",
    amber: "var(--amber)",
    coral: "var(--coral)",
  };
  let cursor = 0;
  const segments = values.map(([layer, count]) => {
    const start = cursor;
    cursor += (count / total) * 100;
    return `${colors[LAYER_COLORS[layer] || "teal"]} ${start}% ${cursor}%`;
  });

  return (
    <section className="content-grid">
      <div className="panel findings-panel spotlight-card">
        <PanelHeader kicker="03 / SYNTHÈSE" title="Observations" compact />
        <div className="findings-list">
          {findings.length ? (
            findings.map((item, index) => (
              <div
                className={`finding ${item.level || "info"}`}
                key={`${item.title}-${index}`}
              >
                <span className="finding-bar" />
                <div>
                  <strong>{item.title}</strong>
                  <p>{item.detail}</p>
                </div>
              </div>
            ))
          ) : (
            <EmptyState
              title="Votre synthèse apparaîtra ici"
              text="Entrez une URL ou ouvrez la démo pour voir les observations."
            />
          )}
        </div>
      </div>
      <div className="panel distribution-panel spotlight-card">
        <PanelHeader
          kicker="04 / RÉPARTITION"
          title="Couches de la stack"
          compact
        />
        <div className="distribution-body">
          <div
            className="donut"
            style={{
              background: total
                ? `conic-gradient(${segments.join(", ")})`
                : "conic-gradient(rgba(255,255,255,.07) 0 100%)",
            }}
          >
            <div>
              <strong>{nodes.length || "—"}</strong>
              <span>technos</span>
            </div>
          </div>
          <div className="legend-list">
            {values.length ? (
              values.slice(0, 5).map(([layer, count]) => (
                <div className="legend-entry" key={layer}>
                  <i
                    style={{
                      background: colors[LAYER_COLORS[layer] || "teal"],
                    }}
                  />
                  <span>{layerLabel(layer)}</span>
                  <b>{count}</b>
                </div>
              ))
            ) : (
              <div className="legend-empty">Aucune donnée à répartir.</div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function EmptyState({ title, text }) {
  return (
    <div className="empty-state">
      <div className="empty-icon">◌</div>
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
