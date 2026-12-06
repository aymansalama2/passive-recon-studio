export const LAYER_LABELS = {
  frontend: "Frontend",
  backend: "Backend",
  content: "CMS / contenu",
  data: "Données",
  infrastructure: "Infrastructure",
  security: "Sécurité",
  analytics: "Analytics",
  observability: "Observabilité",
  tooling: "Outillage",
};

export const LAYER_COLORS = {
  frontend: "teal",
  backend: "violet",
  content: "amber",
  data: "coral",
  infrastructure: "teal",
  security: "violet",
  analytics: "amber",
  observability: "coral",
  tooling: "teal",
};

export const KIND_LABELS = {
  technology: "Technologie",
  framework: "Framework",
  library: "Bibliothèque",
  cms: "CMS",
  runtime: "Runtime",
  server: "Serveur",
  cdn: "CDN",
  hosting: "Hébergement",
  platform: "Plateforme",
  build_tool: "Outil de build",
  service: "Service",
  analytics: "Analytics",
  security: "Sécurité",
  template: "Template",
};

export const RELATION_LABELS = {
  "certificate-name": "Certificate Transparency",
  "shared-public-ip": "Même IP publique",
  "cname-target": "Cible CNAME",
  "reverse-dns": "Reverse DNS",
};

export const layerLabel = (layer) => LAYER_LABELS[layer] || layer;
export const kindLabel = (kind) => KIND_LABELS[kind] || kind || "Technologie";
export const relationLabel = (relation) =>
  RELATION_LABELS[relation] ||
  String(relation || "Relation publique").replace(/[-_]/g, " ");

export function countLabel(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function targetMaps(report) {
  return report?.targets?.length ? report.targets : report ? [report] : [];
}

export function viewReport(report, selectedTarget) {
  const maps = targetMaps(report);
  return (
    maps.find((item) => item.target_url === selectedTarget) || maps[0] || report
  );
}

export function versionLabel(item) {
  return item?.version_status === "exact"
    ? `Version exacte · ${item.version || "—"}`
    : "Version non exposée";
}

export function evidenceVersion(item) {
  return (
    item?.version ||
    item?.details?.version ||
    (item?.value?.includes(" · ")
      ? item.value.split(" · ").slice(1).join(" · ")
      : "—")
  );
}

export const isRunning = (status) =>
  ["queued", "running", "cancelling"].includes(status);
