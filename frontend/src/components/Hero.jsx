export default function Hero() {
  return (
    <section className="hero" id="overview">
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="eyebrow-line" />
          TECHNOLOGY INTELLIGENCE · A→Z
        </div>
        <h1>
          Voir toute la stack,
          <br />
          <em>sans deviner.</em>
        </h1>
        <p className="hero-lead">
          Une carte structurée des technologies visibles d’un site, du frontend
          aux données, avec versions, années catalogue et références.
        </p>
        <div className="hero-chips">
          <span className="hero-chip">
            <span className="chip-dot teal" />
            URL publique
          </span>
          <span className="hero-chip">
            <span className="chip-dot violet" />
            Frontend → données
          </span>
          <span className="hero-chip">
            <span className="chip-dot amber" />
            Versions prouvées
          </span>
        </div>
      </div>
      <div className="hero-orbit" aria-hidden="true">
        <div className="orbit orbit-a" />
        <div className="orbit orbit-b" />
        <div className="orbit-core">
          <span>STACK</span>
          <small>PUBLIC</small>
        </div>
        <span className="orbit-node node-a">UI</span>
        <span className="orbit-node node-b">API</span>
        <span className="orbit-node node-c">DB</span>
      </div>
    </section>
  );
}
