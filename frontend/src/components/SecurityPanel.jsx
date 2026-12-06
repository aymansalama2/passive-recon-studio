import PanelHeader from "./PanelHeader";
import { viewReport } from "../lib/labels";

export default function SecurityPanel({ report, selectedTarget }) {
  const posture = viewReport(report, selectedTarget)?.security || {};
  const findings = posture.findings || [];
  const checks = posture.checks || [];
  const priorityCount = findings.filter((item) =>
    ["high", "medium"].includes(item.severity),
  ).length;
  return (
    <section className="panel security-panel spotlight-card" id="security">
      <PanelHeader
        kicker="07 / POSTURE DÉFENSIVE"
        title="Contrôles HTTP · TLS · DNS"
        note={
          posture.grade
            ? `Grade ${posture.grade} · ${posture.score}/100`
            : "Aucune posture analysée"
        }
      />
      <p className="panel-intro surface-intro">
        Contrôles publics et non intrusifs : en-têtes, cookies sans valeur, TLS,
        CORS, fichiers standards et hygiène DNS. Un signal à examiner n’est pas
        une preuve d’exploitabilité.
      </p>
      <div className="security-summary">
        {posture.grade ? (
          <>
            <div className={`security-score grade-${posture.grade}`}>
              <strong>{posture.score}</strong>
              <span>Score racine · grade {posture.grade}</span>
            </div>
            <div className="security-summary-copy">
              <strong>{priorityCount} observation(s) prioritaire(s)</strong>
              <span>
                Les contrôles sont publics, bornés et ne valident pas
                l’exploitabilité.
              </span>
            </div>
          </>
        ) : (
          <>
            <div className="security-score">
              <strong>—</strong>
              <span>Score racine</span>
            </div>
            <div className="security-summary-copy">
              <strong>En attente d’une URL</strong>
              <span>La posture sera calculée après la cartographie.</span>
            </div>
          </>
        )}
      </div>
      <div className="security-grid">
        <div>
          <div className="subsection-label">CONTRÔLES OBSERVÉS</div>
          <div className="security-checks">
            {checks.length ? (
              checks.map((item) => (
                <div className="security-check" key={item.id || item.label}>
                  <span
                    className={`check-status ${item.status || "unknown"}`}
                  />
                  <div>
                    <strong>{item.label || item.id || "Contrôle"}</strong>
                    <small>{item.observed || item.status || ""}</small>
                  </div>
                </div>
              ))
            ) : (
              <div className="table-empty">Les contrôles apparaîtront ici.</div>
            )}
          </div>
        </div>
        <div>
          <div className="subsection-label">OBSERVATIONS À EXAMINER</div>
          <div className="security-findings">
            {findings.length ? (
              findings.slice(0, 30).map((item, index) => (
                <div
                  className={`security-finding ${item.level || "info"}`}
                  key={`${item.title}-${index}`}
                >
                  <div className="security-finding-top">
                    <strong>{item.title || "Observation"}</strong>
                    <span
                      className={`confidence-tag ${item.severity || "info"}`}
                    >
                      {item.severity || "info"}
                    </span>
                  </div>
                  <p>{item.detail || ""}</p>
                  <small>
                    Action :{" "}
                    {item.recommendation ||
                      "Vérifier dans le périmètre autorisé."}
                  </small>
                </div>
              ))
            ) : (
              <div className="table-empty">Aucune observation de posture.</div>
            )}
          </div>
        </div>
      </div>
      <div className="subsection-label security-endpoints-label">
        FICHIERS PUBLICS STANDARDS
      </div>
      <div className="security-endpoints">
        {posture.endpoints?.length ? (
          posture.endpoints.map((item) => (
            <span
              className="source-badge"
              title={item.url || ""}
              key={item.path || item.label}
            >
              {item.label || item.path || "Fichier"} · HTTP {item.status || "—"}
            </span>
          ))
        ) : (
          <span className="source-badge">Aucun fichier observé</span>
        )}
      </div>
    </section>
  );
}
