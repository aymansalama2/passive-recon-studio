import { targetMaps } from "../lib/labels";

const METRICS = [
  ["accent-teal", "✦", "Technologies", "technologies", "En attente d’une URL"],
  [
    "accent-violet",
    "⌘",
    "Versions exposées",
    "exact_versions",
    "Détectées avec une preuve",
  ],
  [
    "accent-amber",
    "◌",
    "Couches couvertes",
    "layers_covered",
    "Frontend → données",
  ],
  ["accent-coral", "!", "À vérifier", "alerts", "Observations contextuelles"],
  [
    "accent-teal",
    "⌂",
    "URLs cartographiées",
    "target_maps",
    "Même carte pour chaque URL",
  ],
  [
    "accent-violet",
    "⌁",
    "Sous-domaines trouvés",
    "subdomains_found",
    "Certificate Transparency",
  ],
  [
    "accent-amber",
    "⌘",
    "Domaines liés publics",
    "related_domains",
    "Certificats · CNAME · PTR",
  ],
  [
    "accent-coral",
    "◉",
    "Posture défensive",
    "security_score",
    "HTTP · TLS · DNS",
  ],
];

export default function MetricGrid({ report }) {
  const stats = report?.stats || {};
  const maps = targetMaps(report);
  const values = {
    ...stats,
    target_maps: stats.target_maps ?? maps.length,
    subdomains_found: stats.subdomains_found ?? report?.subdomains?.length ?? 0,
    related_domains:
      stats.related_domains ?? report?.related_domains?.length ?? 0,
  };
  const notes = {
    technologies: stats.total_evidence
      ? `${stats.total_evidence} signaux dédupliqués`
      : "En attente d’une URL",
    exact_versions: stats.exact_versions
      ? "Versions explicitement exposées"
      : "Aucune version exacte encore",
    layers_covered: `${stats.libraries ?? 0} bibliothèques · ${stats.templates ?? 0} templates`,
    alerts: stats.alerts ? "Limites à examiner" : "Aucune alerte de couverture",
    target_maps:
      maps.length > 1 ? "Racine + sous-domaines" : "Carte de l’URL racine",
    subdomains_found: report?.passive_sources?.length
      ? "Sources publiques passives"
      : "Découverte désactivée",
    related_domains: values.related_domains
      ? "Certificats · CNAME · PTR"
      : "Aucune relation publique",
    security_score: stats.security_grade
      ? `Grade ${stats.security_grade} · contrôles publics`
      : "HTTP · TLS · DNS",
  };

  return (
    <section className="metrics-grid" id="metrics">
      {METRICS.map(([accent, icon, label, key, fallback]) => (
        <div className={`metric-card ${accent}`} key={key}>
          <div className="metric-icon">{icon}</div>
          <div>
            <span>{label}</span>
            <strong>{values[key] ?? "—"}</strong>
            <small>{notes[key] || fallback}</small>
          </div>
        </div>
      ))}
    </section>
  );
}
