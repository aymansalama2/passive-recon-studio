const LINK_DETAILS = {
  launch: {
    label: "Analyser une URL",
    description: "Définir une cible publique et son périmètre.",
  },
  methods: {
    label: "Méthodes",
    description: "Comprendre les capteurs et leurs limites.",
  },
  "technology-map": {
    label: "Carte techno",
    description: "Lire les signaux, couches et versions observés.",
  },
  surface: {
    label: "Surface passive",
    description: "Explorer les URLs, DNS et domaines liés.",
  },
  security: {
    label: "Posture défensive",
    description: "Revoir les contrôles HTTP, TLS et DNS.",
  },
  evidence: {
    label: "Preuves",
    description: "Consulter les sources et exporter le rapport.",
  },
};

export default function SectionLinks({ title = "Continuer dans l’espace", links, onSelect }) {
  return (
    <section className="section-links panel" aria-label={title}>
      <div className="section-links-heading">
        <div>
          <span className="section-kicker">NAVIGATION CONTEXTUELLE</span>
          <h2>{title}</h2>
        </div>
        <span className="section-links-note">Une vue à la fois</span>
      </div>
      <div className="section-links-grid">
        {links.map((id) => {
          const detail = LINK_DETAILS[id];
          if (!detail) return null;
          return (
            <button
              className="section-link-card"
              key={id}
              type="button"
              onClick={() => onSelect(id)}
            >
              <span className="section-link-dot" aria-hidden="true" />
              <span>
                <strong>{detail.label}</strong>
                <small>{detail.description}</small>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
