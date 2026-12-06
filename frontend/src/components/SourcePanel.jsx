function sourceInitials(name = "") {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export default function SourcePanel({ sensors }) {
  return (
    <div className="panel sources-panel spotlight-card" id="methods">
      <div className="panel-heading compact">
        <div>
          <span className="section-kicker">02 / MÉTHODES</span>
          <h2>Capteurs activés</h2>
        </div>
        <span className="source-count">
          {String(sensors.length).padStart(2, "0")}
        </span>
      </div>
      <p className="panel-intro">
        Chaque capteur produit un signal, une référence et un niveau de
        confiance distincts.
      </p>
      <div className="source-summary" aria-label="Résumé des méthodes">
        <span>
          <i className="source-summary-dot" />
          {sensors.length} capteurs
        </span>
        <span>Lecture seule</span>
        <span>Sans authentification</span>
      </div>
      <div className="source-list" aria-live="polite" role="list">
        {sensors.length ? (
          sensors.map((sensor) => (
            <article
              className="source-item"
              role="listitem"
              key={sensor.id || sensor.name}
            >
              <div className="source-avatar">{sourceInitials(sensor.name)}</div>
              <div className="source-info">
                <strong>{sensor.name}</strong>
                <span>
                  {sensor.method} · {sensor.description}
                </span>
              </div>
              <div className="source-status configured">
                <span className="status-dot" />
                <span>Actif</span>
              </div>
            </article>
          ))
        ) : (
          <div className="source-loading">
            <span className="spinner" />
            Chargement du catalogue…
          </div>
        )}
      </div>
      <div className="source-footer">
        <span className="legend-dot" /> Lecture publique ·{" "}
        <span className="legend-muted">aucune authentification envoyée</span>
      </div>
    </div>
  );
}
