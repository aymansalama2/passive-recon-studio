import { isRunning } from "../lib/labels";

export default function RunStatus({ report, onCancel }) {
  if (!report) return null;
  const running = isRunning(report.status);
  const progress = Number(report.progress || 0);
  const completed = (report.sensors || []).filter((item) =>
    ["complete", "error", "skipped"].includes(item.status),
  ).length;
  const title =
    report.status === "complete"
      ? "Carte terminée"
      : report.status === "error"
        ? "Cartographie partielle"
        : report.status === "cancelled"
          ? "Cartographie arrêtée"
          : "Lecture de la stack publique";
  const stages = [
    ["Cible", progress >= 25, progress > 0],
    ["Sources", progress >= 60, progress >= 25 && progress < 60],
    [
      "Carte",
      progress >= 100 || report.status === "complete",
      progress >= 60 && progress < 100,
    ],
  ];

  return (
    <section
      className="run-status panel spotlight-card"
      id="run-status"
      aria-live="polite"
    >
      <div className="run-status-top">
        <div className="run-title-wrap">
          <span
            className={`run-pulse ${report.status === "complete" ? "done" : report.status === "error" ? "error" : ""}`}
          />
          <div>
            <span className="section-kicker">CARTOGRAPHIE EN COURS</span>
            <h2>{title}</h2>
          </div>
        </div>
        <div className="run-meta">
          <span>{report.mode || "URL publique"}</span>
          <strong>{progress}%</strong>
        </div>
      </div>
      <div className="progress-track">
        <span style={{ width: `${progress}%` }} />
      </div>
      <div className="run-bottom">
        <span>
          {running
            ? `${completed} / ${(report.sensors || []).length} capteurs traités · lecture passive en cours…`
            : `${completed} capteur${completed === 1 ? "" : "s"} traité${completed === 1 ? "" : "s"} · ${report.completed_at ? new Date(report.completed_at).toLocaleString("fr-FR") : ""}`}
        </span>
        {running && (
          <button className="cancel-button" type="button" onClick={onCancel}>
            Arrêter
          </button>
        )}
      </div>
      <div className="run-stage-list" aria-label="Étapes de progression">
        {stages.map(([label, done, active], index) => (
          <span
            className={`run-stage ${done ? "done" : active ? "active" : ""}`}
            key={label}
          >
            <b>{done ? "✓" : index + 1}</b>
            {label}
          </span>
        ))}
      </div>
    </section>
  );
}
