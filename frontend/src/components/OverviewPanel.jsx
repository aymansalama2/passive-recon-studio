import Hero from "./Hero";
import SectionLinks from "./SectionLinks";

export default function OverviewPanel({ report, onDemo, onSelect }) {
  const status = report
    ? report.status === "complete"
      ? "Une cartographie est prête à consulter."
      : "Une cartographie est disponible dans l’espace de travail."
    : "Aucune cartographie ouverte pour le moment.";

  return (
    <section className="overview-view" id="overview-view">
      <Hero />
      <div className="overview-dashboard">
        <section className="overview-route panel">
          <div className="section-links-heading">
            <div>
              <span className="section-kicker">PARCOURS BLACKTRACER</span>
              <h2>De la cible aux preuves</h2>
            </div>
            <span className="section-links-note">Lecture guidée</span>
          </div>
          <p className="overview-copy">
            Chaque étape garde son propre espace. Les résultats suivent la même
            cible de l’analyse à la posture, puis jusqu’aux preuves vérifiables.
          </p>
          <div className="overview-flow" aria-label="Parcours de cartographie">
            <button type="button" onClick={() => onSelect("launch")}>
              <span className="overview-flow-dot" />
              <strong>Cible</strong>
              <small>URL publique autorisée</small>
            </button>
            <button type="button" onClick={() => onSelect("technology-map")}>
              <span className="overview-flow-dot" />
              <strong>Carte</strong>
              <small>Technologies et couches</small>
            </button>
            <button type="button" onClick={() => onSelect("surface")}>
              <span className="overview-flow-dot" />
              <strong>Surface</strong>
              <small>DNS et domaines publics</small>
            </button>
            <button type="button" onClick={() => onSelect("evidence")}>
              <span className="overview-flow-dot" />
              <strong>Preuves</strong>
              <small>Sources et export</small>
            </button>
          </div>
        </section>

        <section className="overview-status panel">
          <span className="section-kicker">ESPACE ACTUEL</span>
          <h2>{report ? "Dernière cartographie" : "Prêt à cartographier"}</h2>
          <p>{status}</p>
          <button className="overview-demo-button" type="button" onClick={onDemo}>
            {report ? "Rejouer la démo" : "Ouvrir la démo"}
          </button>
          <button
            className="overview-secondary-button"
            type="button"
            onClick={() => onSelect("methods")}
          >
            Voir les méthodes
          </button>
        </section>
      </div>
      <SectionLinks
        title="Accéder directement à une section"
        links={["launch", "methods", "technology-map", "surface"]}
        onSelect={onSelect}
      />
    </section>
  );
}
