const STATIC_FILES = __STATIC_FILES__;
const CONFIG = __CONFIG__;
const DEMO_REPORT = __DEMO_REPORT__;

const JOBS = new Map();
const MAX_PASSIVE_BYTES = 2_000_000;
const MAX_PASSIVE_SUBDOMAINS = 50;
const MAX_SECONDARY_MAPS = 2;
const DNS_RECORD_TYPES = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "CAA", "SOA"];
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "access-control-allow-origin": "*",
};

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function encodeJobToken(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeJobToken(value) {
  try {
    const normalized = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
    const binary = atob(normalized);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

function jsonResponse(value, status = 200, extraHeaders = {}) {
  const headers = new Headers(JSON_HEADERS);
  for (const [key, valueItem] of Object.entries(extraHeaders)) {
    headers.set(key, valueItem);
  }
  return new Response(JSON.stringify(value), { status, headers });
}

function textResponse(value, status = 200, contentType = "text/plain; charset=utf-8", extraHeaders = {}) {
  const headers = new Headers({
    "content-type": contentType,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  for (const [key, valueItem] of Object.entries(extraHeaders)) {
    headers.set(key, valueItem);
  }
  return new Response(value, { status, headers });
}

async function staticResponse(pathname) {
  const requested = pathname === "/" || pathname.endsWith("/") ? "/index.html" : pathname;
  const file = STATIC_FILES[requested] || (!requested.startsWith("/assets/") ? STATIC_FILES["/index.html"] : null);
  if (!file) return textResponse("Not found", 404);
  const compressedBody = new Response(decodeBase64(file.data)).body;
  const body = compressedBody ? compressedBody.pipeThrough(new DecompressionStream("gzip")) : null;
  return new Response(body, {
    headers: {
      "content-type": file.contentType,
      "cache-control": requested === "/index.html" ? "no-cache" : "public, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
    },
  });
}

function normalizeUrl(value) {
  const raw = String(value || "").trim();
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw;
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Seuls HTTP et HTTPS sont acceptés.");
  if (parsed.username || parsed.password) throw new Error("Les identifiants dans l’URL sont refusés.");
  parsed.hash = "";
  return parsed.toString();
}

function safeHost(url) {
  return (new URL(url).hostname || "").toLowerCase();
}

function nowIso() {
  return new Date().toISOString();
}

function addDetection(nodes, evidence, targetUrl, item) {
  if (nodes.some((node) => node.technology_id === item.id)) return;
  const version = item.version || "non exposée";
  const versionStatus = version === "non exposée" ? "not_exposed" : "exact";
  const observedAt = nowIso();
  const node = {
    technology_id: item.id,
    name: item.name,
    layer: item.layer,
    version,
    release_year: item.releaseYear || null,
    confidence: item.confidence || "medium",
    description: item.description || "Signal public observé sur la cible.",
    reference_url: item.reference || targetUrl,
    evidence_count: 1,
    kind: item.kind || "technology",
    version_status: versionStatus,
    version_source: versionStatus === "exact" ? item.source || "public-signal" : "",
    target_url: targetUrl,
  };
  nodes.push(node);
  evidence.push({
    technology_id: item.id,
    technology: item.name,
    layer: item.layer,
    value: item.name + " · " + version,
    label: item.name + " détecté (" + (item.source || "signal public") + ")",
    source: item.source || "public-signal",
    source_url: targetUrl,
    confidence: item.confidence || "medium",
    observed_at: observedAt,
    details: {
      matched: item.matched || item.name,
      version,
      version_status: versionStatus,
      release_year: item.releaseYear || null,
      reference_url: item.reference || targetUrl,
    },
    kind: item.kind || "technology",
    version_status: versionStatus,
    version_source: versionStatus === "exact" ? item.source || "public-signal" : "",
    target_url: targetUrl,
  });
}

function detectTechnologies(targetUrl, html, headers) {
  const nodes = [];
  const evidence = [];
  const lowerHtml = html.toLowerCase();
  const server = headers.server || "";
  const poweredBy = headers["x-powered-by"] || "";
  const generatorMatch = html.match(/<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)/i);
  const generator = generatorMatch ? generatorMatch[1] : "";
  const add = (item) => addDetection(nodes, evidence, targetUrl, item);

  add({ id: "http", name: "HTTP", layer: "infrastructure", kind: "protocol", version: "public", releaseYear: 1991, confidence: "high", source: "page", matched: "HTTP response", reference: "https://developer.mozilla.org/en-US/docs/Web/HTTP" });
  if (/apache/i.test(server)) add({ id: "apache", name: "Apache", layer: "infrastructure", kind: "web-server", version: "non exposée", releaseYear: 1995, confidence: "high", source: "header", matched: "server: " + server, reference: "https://httpd.apache.org/docs/" });
  if (/nginx/i.test(server)) add({ id: "nginx", name: "Nginx", layer: "infrastructure", kind: "web-server", version: "non exposée", releaseYear: 2004, confidence: "high", source: "header", matched: "server: " + server, reference: "https://nginx.org/en/docs/" });
  if (/cloudflare/i.test(server) || headers["cf-ray"] || headers["cf-cache-status"]) add({ id: "cloudflare", name: "Cloudflare", layer: "infrastructure", kind: "cdn", version: "non exposée", releaseYear: 2010, confidence: "high", source: "header", matched: "Cloudflare response headers", reference: "https://developers.cloudflare.com/" });
  if (/php/i.test(poweredBy) || /\.php(?:["'/?#])/i.test(lowerHtml)) add({ id: "php", name: "PHP", layer: "backend", kind: "runtime", version: "non exposée", releaseYear: 1995, confidence: "medium", source: "header", matched: poweredBy || ".php URL", reference: "https://www.php.net/docs.php" });
  if (/express/i.test(poweredBy)) add({ id: "express", name: "Express", layer: "backend", kind: "framework", version: "non exposée", releaseYear: 2010, confidence: "high", source: "header", matched: "x-powered-by: " + poweredBy, reference: "https://expressjs.com/" });
  if (/wordpress|wp-content|wp-includes/i.test(lowerHtml)) add({ id: "wordpress", name: "WordPress", layer: "content", kind: "cms", version: "non exposée", releaseYear: 2003, confidence: "high", source: "markup", matched: "WordPress public markers", reference: "https://wordpress.org/documentation/" });
  if (/_next\/|__next|next\.js/i.test(lowerHtml)) add({ id: "nextjs", name: "Next.js", layer: "frontend", kind: "framework", version: "non exposée", releaseYear: 2016, confidence: "high", source: "asset-url", matched: "Next.js build marker", reference: "https://nextjs.org/docs" });
  if (/react|data-reactroot/i.test(lowerHtml)) add({ id: "react", name: "React", layer: "frontend", kind: "library", version: "non exposée", releaseYear: 2013, confidence: "medium", source: "markup", matched: "React public marker", reference: "https://react.dev/" });
  if (/vue(?:\.js)?|data-v-[a-f0-9]/i.test(lowerHtml)) add({ id: "vue", name: "Vue", layer: "frontend", kind: "framework", version: "non exposée", releaseYear: 2014, confidence: "medium", source: "markup", matched: "Vue public marker", reference: "https://vuejs.org/guide/" });
  if (/angular/i.test(lowerHtml)) add({ id: "angular", name: "Angular", layer: "frontend", kind: "framework", version: "non exposée", releaseYear: 2016, confidence: "medium", source: "markup", matched: "Angular public marker", reference: "https://angular.dev/" });
  if (/bootstrap/i.test(lowerHtml)) add({ id: "bootstrap", name: "Bootstrap", layer: "frontend", kind: "library", version: "non exposée", releaseYear: 2011, confidence: "medium", source: "asset", matched: "Bootstrap public marker", reference: "https://getbootstrap.com/docs/" });
  if (/jquery/i.test(lowerHtml)) add({ id: "jquery", name: "jQuery", layer: "frontend", kind: "library", version: "non exposée", releaseYear: 2006, confidence: "medium", source: "asset", matched: "jQuery public marker", reference: "https://api.jquery.com/" });
  if (/tailwind/i.test(lowerHtml)) add({ id: "tailwind", name: "Tailwind CSS", layer: "frontend", kind: "library", version: "non exposée", releaseYear: 2017, confidence: "medium", source: "asset", matched: "Tailwind public marker", reference: "https://tailwindcss.com/docs" });
  if (/googletagmanager|google-analytics|gtag\(/i.test(lowerHtml)) add({ id: "google-analytics", name: "Google Analytics", layer: "analytics", kind: "analytics", version: "non exposée", releaseYear: 2005, confidence: "high", source: "asset-url", matched: "Google analytics public marker", reference: "https://developers.google.com/analytics" });
  if (/sentry/i.test(lowerHtml)) add({ id: "sentry", name: "Sentry", layer: "observability", kind: "observability", version: "non exposée", releaseYear: 2011, confidence: "medium", source: "asset", matched: "Sentry public marker", reference: "https://docs.sentry.io/" });
  if (generator) add({ id: "generator", name: generator.split(/[\s/]/)[0].slice(0, 48), layer: "tooling", kind: "generator", version: "non exposée", releaseYear: null, confidence: "high", source: "markup", matched: "meta generator: " + generator, reference: targetUrl });
  return { nodes, evidence };
}

function buildSecurity(targetUrl, headers, httpStatus) {
  const checks = [];
  const checkHeader = (id, label, headerName) => {
    const observed = headers[headerName] || "";
    checks.push({ id, label, status: observed ? "pass" : "attention", observed: observed || "Non observé", source_url: targetUrl });
    return Boolean(observed);
  };
  const tls = new URL(targetUrl).protocol === "https:";
  checks.push({ id: "tls", label: "TLS", status: tls ? "pass" : "attention", observed: tls ? "HTTPS public" : "HTTP sans TLS", source_url: targetUrl });
  const present = [
    checkHeader("strict-transport-security", "HSTS", "strict-transport-security"),
    checkHeader("content-security-policy", "Content-Security-Policy", "content-security-policy"),
    checkHeader("x-content-type-options", "X-Content-Type-Options", "x-content-type-options"),
    checkHeader("referrer-policy", "Referrer-Policy", "referrer-policy"),
  ];
  const missing = present.filter((value) => !value).length;
  const score = Math.max(0, (httpStatus >= 200 && httpStatus < 400 ? 100 : 55) - missing * 12);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "E";
  const observedAt = nowIso();
  const findings = [];
  if (!tls) findings.push({ id: "no-tls", title: "TLS non observé", level: "warning", severity: "high", status: "review", detail: "La cible répond sans HTTPS.", recommendation: "Activer HTTPS sur toute la surface publique.", evidence: targetUrl, source_url: targetUrl, method: "Contrôle HTTP public", observed_at: observedAt });
  if (!present[0]) findings.push({ id: "missing-hsts", title: "HSTS non observé", level: "note", severity: "low", status: "review", detail: "Strict-Transport-Security n’est pas présent dans la réponse publique.", recommendation: "Ajouter HSTS après validation de la couverture HTTPS.", evidence: "Header absent: strict-transport-security", source_url: targetUrl, method: "Analyse des headers HTTP publics", observed_at: observedAt });
  return { score, grade, findings, checks, tls: { status: tls ? "verified" : "unavailable", protocol: tls ? "HTTPS" : "HTTP" }, endpoints: [], method: "Contrôles publics HTTP/TLS, sans authentification ni exploitation." };
}

function makeSensors(status, options, counts, error) {
  const now = nowIso();
  const skip = (id) => (id === "assets" && !options.include_assets) || (id === "subdomains" && !options.include_subdomains) || (id === "dns" && !options.include_dns) || (id === "public-artifacts" && !options.include_public_artifacts);
  return (CONFIG.technology_sensors || []).map((sensor) => {
    const isSkipped = skip(sensor.source_id);
    const sensorStatus = isSkipped ? "skipped" : status === "complete" ? "complete" : "error";
    return {
      ...sensor,
      status: sensorStatus,
      count: isSkipped ? 0 : counts[sensor.source_id] || 0,
      note: isSkipped ? "Option désactivée par l’utilisateur." : sensorStatus === "complete" ? "Collecte publique terminée." : error || "Collecte indisponible.",
      error: sensorStatus === "error" ? error || "Collecte indisponible." : null,
      started_at: now,
      finished_at: now,
    };
  });
}

function makeStats(nodes, evidence, security, targetCount, surface = {}) {
  const layers = {};
  for (const node of nodes) layers[node.layer] = (layers[node.layer] || 0) + 1;
  const exactVersions = nodes.filter((node) => node.version_status === "exact").length;
  const libraries = nodes.filter((node) => node.kind === "library").length;
  return {
    total_evidence: evidence.length,
    technologies: nodes.length,
    versions: exactVersions,
    exact_versions: exactVersions,
    libraries,
    templates: 0,
    layers_covered: Object.keys(layers).length,
    assets: 0,
    alerts: security.findings.length,
    security_findings: security.findings.length,
    security_score: security.score,
    security_grade: security.grade,
    layers,
    target_maps: targetCount,
    subdomains_found: Array.isArray(surface.subdomains) ? surface.subdomains.length : 0,
    related_domains: Array.isArray(surface.relatedDomains) ? surface.relatedDomains.length : 0,
    dns_records: Array.isArray(surface.dnsRecords) ? surface.dnsRecords.length : 0,
    passive_sources: Array.isArray(surface.passiveSources) ? surface.passiveSources.length : 0,
  };
}

function normalizePassiveHost(value) {
  const host = String(value || "").trim().toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
  if (!host || host.length > 253 || host.includes("..") || /[^a-z0-9._-]/i.test(host)) return null;
  return host;
}

function inScopeHost(host, rootHost) {
  return host === rootHost || host.endsWith("." + rootHost);
}

async function fetchPassiveJson(sourceUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(sourceUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        accept: "application/json,text/plain;q=0.8,*/*;q=0.1",
        "user-agent": "BlackTracer-Technology-Map/2.3 authorized-passive-surface",
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error("HTTP " + response.status);
    if (text.length > MAX_PASSIVE_BYTES) throw new Error("Réponse de source passive trop volumineuse");
    return JSON.parse(text);
  } finally {
    clearTimeout(timer);
  }
}

function orderedHosts(values) {
  return [...values].sort((left, right) => {
    const depth = left.split(".").length - right.split(".").length;
    return depth || left.localeCompare(right);
  });
}

async function discoverCertificateNames(rootHost) {
  if (rootHost.split(".").length < 2) return { names: [], sourceUrl: "", warning: "Certificate Transparency nécessite un domaine public." };
  const queries = [
    "https://api.certspotter.com/v1/issuances?domain=" + encodeURIComponent(rootHost) + "&include_subdomains=true&expand=dns_names",
    "https://crt.sh/?q=%25." + encodeURIComponent(rootHost) + "&output=json",
    "https://crt.sh/?q=" + encodeURIComponent(rootHost) + "&output=json",
  ];
  const errors = [];
  for (const sourceUrl of queries) {
    try {
      const payload = await fetchPassiveJson(sourceUrl);
      const names = new Set();
      if (Array.isArray(payload)) {
        for (const item of payload) {
          const values = Array.isArray(item?.dns_names) ? item.dns_names : String(item?.name_value || "").split(/\r?\n/);
          for (const raw of values) {
            const host = normalizePassiveHost(raw);
            if (host && host !== rootHost && inScopeHost(host, rootHost)) names.add(host);
          }
        }
      }
      if (names.size) return { names: orderedHosts(names), sourceUrl, warning: "" };
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "source inaccessible");
    }
  }
  const detail = errors.length ? ": " + errors.slice(0, 2).join(", ") + "." : ": aucun nom retourné.";
  return { names: [], sourceUrl: queries[0], warning: "Certificate Transparency indisponible" + detail };
}

async function queryPublicDns(host, recordType) {
  const sourceUrl = "https://dns.google/resolve?name=" + encodeURIComponent(host) + "&type=" + recordType;
  try {
    const payload = await fetchPassiveJson(sourceUrl);
    const answers = Array.isArray(payload?.Answer) ? payload.Answer : [];
    return {
      records: answers.filter((answer) => answer && answer.data).slice(0, 40).map((answer) => ({
        host,
        type: recordType,
        value: String(answer.data),
        source: "Google Public DNS",
        source_url: sourceUrl,
      })),
      warnings: [],
    };
  } catch (error) {
    return { records: [], warnings: ["DNS " + recordType + " indisponible: " + (error instanceof Error ? error.message : "source inaccessible") + "."] };
  }
}

async function discoverPassiveSurface(rootHost, options) {
  const subdomains = [];
  const dnsRecords = [];
  const relatedDomains = [];
  const passiveSources = [];
  const warnings = [];
  const relationKeys = new Set();
  const addRelated = (item) => {
    const host = normalizePassiveHost(item.host);
    const relation = String(item.relation || "");
    if (!host || !relation || relationKeys.has(host + "|" + relation)) return;
    relationKeys.add(host + "|" + relation);
    relatedDomains.push({ ...item, host });
  };

  if (options.include_subdomains) {
    const certificate = await discoverCertificateNames(rootHost);
    const limit = Math.max(1, Math.min(Number(options.subdomain_limit) || MAX_PASSIVE_SUBDOMAINS, MAX_PASSIVE_SUBDOMAINS));
    subdomains.push(...certificate.names.slice(0, limit));
    if (certificate.warning) warnings.push(certificate.warning);
    passiveSources.push({
      id: "crt-sh",
      name: "Certificate Transparency",
      method: "crt.sh + Cert Spotter",
      description: "Noms SAN de certificats publics; aucune brute-force ni connexion aux noms découverts.",
    });
    for (const host of certificate.names.slice(0, 500)) {
      addRelated({
        host,
        relation: "certificate-name",
        source: "Certificate Transparency",
        source_url: certificate.sourceUrl,
        detail: "Nom public observé dans un certificat; il n'est pas forcément un serveur actif.",
      });
    }
    if (certificate.names.length > limit) warnings.push((certificate.names.length - limit) + " sous-domaines supplémentaires sont visibles mais ne sont pas cartographiés dans cette passe.");
  }

  if (options.include_dns) {
    const dnsQueries = [...DNS_RECORD_TYPES.map((recordType) => ({ host: rootHost, recordType })), { host: "_dmarc." + rootHost, recordType: "TXT" }];
    const results = await Promise.all(dnsQueries.map((query) => queryPublicDns(query.host, query.recordType)));
    for (const result of results) {
      dnsRecords.push(...result.records);
      warnings.push(...result.warnings);
    }
    passiveSources.push({
      id: "dns-google",
      name: "DNS public",
      method: "DNS-over-HTTPS",
      description: "Enregistrements A, AAAA, CNAME, MX, NS, TXT, CAA, SOA et DMARC via un résolveur public.",
    });
    for (const record of dnsRecords) {
      if (record.type === "CNAME") {
        const host = normalizePassiveHost(record.value);
        if (host) addRelated({ host, relation: "cname-target", source: record.source, source_url: record.source_url, detail: "Cible CNAME publiée par le domaine racine; elle peut appartenir à un fournisseur." });
      }
    }
  }

  return {
    subdomains,
    relatedDomains: relatedDomains.slice(0, 500),
    dnsRecords,
    passiveSources,
    warnings: [...new Set(warnings)].slice(0, 12),
  };
}

async function mapSecondaryTarget(targetUrl) {
  let response = null;
  let html = "";
  let finalUrl = targetUrl;
  let error = "";
  try {
    response = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      headers: { accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", "user-agent": "BlackTracer-Technology-Map/2.3 public-read-only" },
    });
    finalUrl = response.url || targetUrl;
    html = await response.text();
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "La cible n'a pas pu être lue.";
  }
  const headers = {};
  if (response) for (const [key, value] of response.headers.entries()) headers[key.toLowerCase()] = value;
  const httpStatus = response ? response.status : null;
  const status = response && response.ok ? "complete" : "error";
  if (response && !response.ok) error = "HTTP " + response.status;
  const detection = response ? detectTechnologies(finalUrl, html, headers) : { nodes: [], evidence: [] };
  const security = buildSecurity(finalUrl, headers, httpStatus || 0);
  return {
    target_url: finalUrl,
    target_host: safeHost(finalUrl),
    status,
    http_status: httpStatus,
    technologies: detection.nodes,
    evidence: detection.evidence,
    findings: [{ level: status === "complete" ? "info" : "warning", title: status === "complete" ? "Carte secondaire construite" : "Lecture de la cible interrompue", detail: status === "complete" ? detection.nodes.length + " signal(s) technologique(s) observé(s) depuis la réponse publique." : error || "La cible n'a pas répondu avec un statut exploitable." }],
    warnings: error ? [error] : [],
    security,
    recovery: { status: "disabled", stack_masked: false, artifacts_checked: 0, signals_recovered: 0, source_maps: 0, confidence: "—", method: "Artefacts publics non activés pour les cartes secondaires.", note: "La carte secondaire reste bornée à la réponse publique.", artifacts: [] },
  };
}

async function analyzeTarget(rawUrl, options, forcedJobId = null) {
  const targetUrl = normalizeUrl(rawUrl);
  const createdAt = nowIso();
  let response = null;
  let html = "";
  let finalUrl = targetUrl;
  let error = "";
  try {
    response = await fetch(targetUrl, {
      method: "GET",
      redirect: "follow",
      headers: {
        accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
        "user-agent": "BlackTracer-Technology-Map/2.3 public-read-only",
      },
    });
    finalUrl = response.url || targetUrl;
    html = await response.text();
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "La cible n’a pas pu être lue.";
  }
  const headers = {};
  if (response) for (const [key, value] of response.headers.entries()) headers[key.toLowerCase()] = value;
  const httpStatus = response ? response.status : null;
  const status = response && response.ok ? "complete" : "error";
  if (response && !response.ok) error = "HTTP " + response.status;
  const detection = response ? detectTechnologies(finalUrl, html, headers) : { nodes: [], evidence: [] };
  const security = buildSecurity(finalUrl, headers, httpStatus || 0);
  const targetFindings = [];
  if (status === "complete") targetFindings.push({ level: "info", title: "Carte racine construite", detail: detection.nodes.length + " signal(s) technologique(s) observé(s) depuis la réponse publique." });
  else targetFindings.push({ level: "warning", title: "Lecture de la cible interrompue", detail: error || "La cible n’a pas répondu avec un statut exploitable." });
  const warnings = error ? [error] : [];
  const recovery = options.include_public_artifacts
    ? { status: "unavailable", stack_masked: false, artifacts_checked: 0, signals_recovered: 0, source_maps: 0, confidence: "—", method: "Récupération passive non disponible dans cette publication.", note: "Le Worker a conservé le périmètre public sans requête d’artefact supplémentaire.", artifacts: [] }
    : { status: "disabled", stack_masked: false, artifacts_checked: 0, signals_recovered: 0, source_maps: 0, confidence: "—", method: "Option désactivée.", note: "Option désactivée par l’utilisateur.", artifacts: [] };
  const target = {
    target_url: finalUrl,
    target_host: safeHost(finalUrl),
    status,
    http_status: httpStatus,
    technologies: detection.nodes,
    evidence: detection.evidence,
    findings: targetFindings,
    warnings,
    security,
    recovery,
  };
  const jobId = forcedJobId || "tech-" + encodeJobToken({ url: finalUrl, options });
  const report = {
    job_id: jobId,
    target_url: finalUrl,
    target_host: safeHost(finalUrl),
    created_at: createdAt,
    completed_at: nowIso(),
    mode: options.include_subdomains && options.include_assets ? "URL + assets + sous-domaines passifs" : "URL publique + ressources same-origin",
    status,
    progress: 100,
    sensors: makeSensors(status, options, { page: 1, markup: detection.evidence.length, assets: 0, signatures: detection.nodes.length, map: 1, subdomains: 0, dns: 0, "target-maps": 1, "public-artifacts": 0 }, error),
    technologies: detection.nodes,
    evidence: detection.evidence,
    findings: targetFindings,
    warnings,
    stats: makeStats(detection.nodes, detection.evidence, security, 1),
    targets: [target],
    subdomains: [],
    related_domains: [],
    dns_records: [],
    passive_sources: [],
  };
  if (safeHost(finalUrl)) {
    const surface = await discoverPassiveSurface(safeHost(finalUrl), options);
    report.subdomains = surface.subdomains;
    report.related_domains = surface.relatedDomains;
    report.dns_records = surface.dnsRecords;
    report.passive_sources = surface.passiveSources;
    report.warnings.push(...surface.warnings);
    if (surface.subdomains.length) {
      const scheme = new URL(finalUrl).protocol || "https:";
      const mappedHosts = surface.subdomains.slice(0, MAX_SECONDARY_MAPS);
      const secondaryMaps = await Promise.all(mappedHosts.map((host) => mapSecondaryTarget(scheme + "//" + host + "/")));
      report.targets.push(...secondaryMaps);
      if (surface.subdomains.length > mappedHosts.length) report.warnings.push("La cartographie active des sous-domaines est limitée à " + MAX_SECONDARY_MAPS + " URL(s) par passe; la liste passive complète reste visible.");
      report.findings.push({ level: "info", title: "Sous-domaines passifs cartographiés", detail: surface.subdomains.length + " nom(s) ont été observés via Certificate Transparency; " + secondaryMaps.length + " URL(s) ont reçu la même carte technologique.", });
    }
    if (surface.relatedDomains.length) report.findings.push({ level: "info", title: "Relations publiques observées", detail: surface.relatedDomains.length + " nom(s) sont associés par certificat ou CNAME; cela ne prouve ni une propriété commune ni un serveur exclusif." });
    if (surface.dnsRecords.length) report.findings.push({ level: "info", title: "DNS public ajouté à la surface", detail: surface.dnsRecords.length + " enregistrement(s) DNS ont été collectés via DNS-over-HTTPS." });
    const allTargets = report.targets;
    const allNodes = allTargets.flatMap((item) => item.technologies || []);
    const allEvidence = allTargets.flatMap((item) => item.evidence || []);
    report.stats = makeStats(allNodes, allEvidence, security, allTargets.length, surface);
    for (const sensor of report.sensors) {
      if (sensor.source_id === "subdomains") {
        sensor.count = report.subdomains.length;
        sensor.note = "" + report.subdomains.length + " nom(s) observé(s) dans les certificats publics.";
      }
      if (sensor.source_id === "dns") {
        sensor.count = report.dns_records.length;
        sensor.note = "" + report.dns_records.length + " enregistrement(s) DNS public(s).";
      }
      if (sensor.source_id === "target-maps") {
        sensor.count = report.targets.length;
        sensor.note = "" + report.targets.length + " URL(s) cartographiée(s) avec le même moteur.";
      }
      if (sensor.source_id === "map") sensor.count = report.targets.length;
      if (sensor.source_id === "signatures") sensor.count = allNodes.length;
    }
  }
  JOBS.set(jobId, report);
  return report;
}

function exportHtml(report) {
  const title = String(report.target_host || "cible").replace(/[<>&]/g, "");
  return "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\"><title>Carte technologique — " + title + "</title></head><body><h1>Carte technologique de " + title + "</h1><pre>" + JSON.stringify(report, null, 2).replace(/[<>&]/g, "") + "</pre></body></html>";
}

function exportCsv(report) {
  const cell = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const rows = [["Technologie", "Version", "Couche", "Confiance", "Source", "URL cible"]];
  for (const technology of report.technologies || []) {
    rows.push([technology.name, technology.version, technology.layer, technology.confidence, technology.version_source || "public-signal", technology.target_url || report.target_url]);
  }
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

async function handleApi(request, url) {
  const pathname = url.pathname;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "Content-Type" } });
  if (pathname === "/api/config" && request.method === "GET") return jsonResponse(CONFIG);
  if (pathname === "/api/technology/demo" && request.method === "GET") return jsonResponse(DEMO_REPORT);
  if (pathname === "/api/technology/jobs" && request.method === "POST") {
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    if (payload?.authorized !== true) return jsonResponse({ error: "Confirmez votre autorisation avant de lancer la cartographie." }, 422);
    try {
      return jsonResponse(await analyzeTarget(payload.url, {
        include_assets: payload.include_assets !== false,
        include_subdomains: payload.include_subdomains !== false,
        include_dns: payload.include_dns !== false,
        include_public_artifacts: payload.include_public_artifacts !== false,
        subdomain_limit: payload.subdomain_limit || MAX_PASSIVE_SUBDOMAINS,
      }));
    } catch (caught) {
      return jsonResponse({ error: caught instanceof Error ? caught.message : "Paramètres de cible invalides." }, 422);
    }
  }
  if (pathname.startsWith("/api/technology/jobs/")) {
    const parts = pathname.slice("/api/technology/jobs/".length).split("/").filter(Boolean);
    let report = JOBS.get(parts[0]);
    if (!report && parts[0].startsWith("tech-")) {
      const token = decodeJobToken(parts[0].slice(5));
      if (token?.url) {
        try { report = await analyzeTarget(token.url, token.options || {}, parts[0]); } catch { report = null; }
      }
    }
    if (!report) return jsonResponse({ error: "Cartographie introuvable." }, 404);
    if (parts.length === 1 && request.method === "GET") return jsonResponse(report);
    if (parts[1] === "cancel" && request.method === "POST") return jsonResponse({ ok: true });
    if (parts[1] === "export.json" && request.method === "GET") return jsonResponse(report, 200, { "content-disposition": "attachment; filename=carte-technologique.json" });
    if (parts[1] === "export.csv" && request.method === "GET") return textResponse(exportCsv(report), 200, "text/csv; charset=utf-8", { "content-disposition": "attachment; filename=carte-technologique.csv" });
    if (parts[1] === "export.html" && request.method === "GET") return textResponse(exportHtml(report), 200, "text/html; charset=utf-8", { "content-disposition": "attachment; filename=carte-technologique.html" });
  }
  return jsonResponse({ error: "Route API introuvable." }, 404);
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, url);
    if (request.method !== "GET" && request.method !== "HEAD") return textResponse("Method Not Allowed", 405, "text/plain; charset=utf-8", { allow: "GET, HEAD" });
    return staticResponse(url.pathname);
  },
};
