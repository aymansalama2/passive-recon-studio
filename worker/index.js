const ACTIVE_METHOD_CATALOG = [
  { id: "http-get", name: "HTTP GET live probe", category: "HTTP", included: true, risk: "low", description: "Lit la réponse publique, le statut, le type et les en-têtes sans identifiants." },
  { id: "http-head", name: "HTTP HEAD", category: "HTTP", included: true, risk: "low", description: "Vérifie les métadonnées et en-têtes sans télécharger le corps." },
  { id: "http-options", name: "HTTP OPTIONS / CORS", category: "HTTP", included: true, risk: "low", description: "Observe Allow et les indications CORS de la ressource racine." },
  { id: "redirect-chain", name: "Chaîne de redirections", category: "HTTP", included: true, risk: "low", description: "Suit au maximum cinq redirections publiques, sans suivre un autre domaine." },
  { id: "headers-fingerprint", name: "Fingerprint headers", category: "Fingerprint", included: true, risk: "low", description: "Recoupe Server, X-Powered-By, CDN, cookies et types de contenu." },
  { id: "same-origin-assets", name: "Assets same-origin", category: "Web", included: true, risk: "low", description: "Analyse un nombre borné de scripts, styles et ressources du même origin." },
  { id: "linked-entry-points", name: "Points d’entrée liés", category: "Web", included: true, risk: "low", description: "Extrait liens, formulaires et chemins explicitement visibles dans le HTML et les assets." },
  { id: "standard-endpoints", name: "Endpoints standards", category: "Web", included: true, risk: "low", description: "Vérifie robots, sitemaps, security.txt, manifest, service worker et source maps référencées." },
  { id: "favicon-fingerprint", name: "Empreinte favicon", category: "Fingerprint", included: true, risk: "low", description: "Télécharge le favicon public et conserve seulement sa taille, son type et son SHA-256." },
  { id: "tls-posture", name: "Posture TLS", category: "TLS", included: true, risk: "low", description: "Vérifie HTTPS, HSTS et les signaux TLS visibles depuis la réponse publique." },
  { id: "dns-resolution", name: "Résolution DNS publique", category: "DNS", included: true, risk: "low", description: "Interroge un résolveur DNS-over-HTTPS public pour les types utiles au domaine." },
  { id: "subdomain-http-map", name: "Cartes HTTP des sous-domaines", category: "Surface", included: true, risk: "medium", description: "GET bornés sur les hôtes publics découverts, uniquement après autorisation active." },
  { id: "web-port-probe", name: "Ports web courants", category: "Services", included: true, risk: "medium", description: "Teste HTTP(S) sur 80, 443, 8080 et 8443, deux hôtes maximum; ce n’est pas un scan TCP/UDP complet." },
  { id: "tcp-port-scan", name: "Scan TCP/UDP large", category: "Services", included: false, risk: "high", description: "Non exécuté par le Site public; nécessite un agent réseau dédié et un périmètre explicite." },
  { id: "dns-zone-transfer", name: "DNS AXFR / transfert de zone", category: "DNS", included: false, risk: "high", description: "Non exécuté automatiquement; nécessite une validation explicite du serveur DNS autorisé." },
  { id: "subdomain-bruteforce", name: "Brute-force de sous-domaines", category: "Discovery", included: false, risk: "high", description: "Non exécuté; la découverte reste passive ou limitée aux noms explicitement observés." },
  { id: "content-bruteforce", name: "Dirbusting / fuzzing", category: "Discovery", included: false, risk: "high", description: "Non exécuté; seuls les chemins visibles ou standards sont vérifiés." },
  { id: "malformed-probes", name: "Requêtes malformées", category: "Fingerprint", included: false, risk: "high", description: "Non exécuté; aucune charge ou erreur artificielle n’est envoyée." },
  { id: "vulnerability-scan", name: "Scanner de vulnérabilités", category: "Validation", included: false, risk: "high", description: "Hors périmètre de BlackTracer; l’application produit des observations, pas une preuve d’exploitabilité." },
  { id: "authenticated-probes", name: "Tests authentifiés / métier", category: "Application", included: false, risk: "high", description: "Non exécuté; aucune session, donnée de connexion ou action métier n’est acceptée." },
];

const STATIC_FILES = __STATIC_FILES__;
const CONFIG_SOURCE = __CONFIG__;
const CONFIG = { ...CONFIG_SOURCE, active_methods: CONFIG_SOURCE.active_methods || ACTIVE_METHOD_CATALOG };
const DEMO_REPORT = __DEMO_REPORT__;

const JOBS = new Map();
const MAX_PASSIVE_BYTES = 2_000_000;
const MAX_PASSIVE_SUBDOMAINS = 50;
const MAX_SECONDARY_MAPS = 2;
const MAX_ASSETS = 18;
const MAX_ASSET_BYTES = 350_000;
const MAX_PUBLIC_ARTIFACTS = 8;
const MAX_ARTIFACT_BYTES = 300_000;
const MAX_PASSIVE_ARCHIVED_URLS = 50;
const ACTIVE_WEB_PORTS = [80, 443, 8080, 8443];
const MAX_REDIRECT_HOPS = 5;
const MAX_PORT_TARGETS = 2;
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

function cacheKey(jobId) {
  return new Request("https://blacktracer-cache.invalid/api/technology/jobs/" + encodeURIComponent(jobId));
}

async function cacheReport(report) {
  try {
    const cache = globalThis.caches?.default;
    if (!cache || !report?.job_id) return false;
    await cache.put(cacheKey(report.job_id), new Response(JSON.stringify(report), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=86400" },
    }));
    return true;
  } catch {
    return false;
  }
}

async function readCachedReport(jobId) {
  try {
    const cache = globalThis.caches?.default;
    if (!cache) return null;
    const response = await cache.match(cacheKey(jobId));
    return response ? await response.json() : null;
  } catch {
    return null;
  }
}

async function saveD1Report(report, env) {
  try {
    if (!env?.DB?.prepare || !report?.job_id) return false;
    await env.DB.prepare("INSERT OR REPLACE INTO blacktracer_jobs (job_id, target_url, created_at, report_json, expires_at) VALUES (?, ?, ?, ?, ?)")
      .bind(report.job_id, report.target_url, report.created_at, JSON.stringify(report), Date.now() + 7 * 24 * 60 * 60 * 1000)
      .run();
    return true;
  } catch {
    return false;
  }
}

async function readD1Report(jobId, env) {
  try {
    if (!env?.DB?.prepare || !jobId) return null;
    const row = await env.DB.prepare("SELECT report_json, expires_at FROM blacktracer_jobs WHERE job_id = ? LIMIT 1").bind(jobId).first();
    if (!row || Number(row.expires_at || 0) < Date.now()) return null;
    return JSON.parse(row.report_json);
  } catch {
    return null;
  }
}

async function fetchLimitedText(sourceUrl, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 8000;
  const maxBytes = Number(options.maxBytes) || MAX_PASSIVE_BYTES;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(sourceUrl, {
      method: options.method || "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        accept: options.accept || "text/plain,text/html,application/javascript,text/css,application/json;q=0.9,*/*;q=0.1",
        "user-agent": options.userAgent || "BlackTracer-Technology-Map/2.5 authorized-public-read",
      },
    });
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    const text = await response.text();
    if (text.length > maxBytes) throw new Error("Réponse publique trop volumineuse");
    return { response, text };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLimitedBytes(sourceUrl, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const maxBytes = Number(options.maxBytes) || 300_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(sourceUrl, {
      method: options.method || "GET",
      redirect: options.redirect || "follow",
      signal: controller.signal,
      headers: {
        accept: options.accept || "*/*",
        "user-agent": options.userAgent || "BlackTracer-Technology-Map/2.5 authorized-public-read",
      },
    });
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    return { response, bytes };
  } finally {
    clearTimeout(timer);
  }
}

async function requestMetadata(sourceUrl, method, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(sourceUrl, {
      method,
      redirect: options.redirect || "manual",
      signal: controller.signal,
      headers: {
        accept: options.accept || "*/*",
        "user-agent": "BlackTracer-Technology-Map/2.5 authorized-active-check",
      },
    });
    return { response, headers: headersObject(response) };
  } finally {
    clearTimeout(timer);
  }
}

async function traceRedirects(startUrl) {
  const chain = [];
  const initial = new URL(startUrl);
  let current = startUrl;
  let firstHead = null;
  for (let index = 0; index < MAX_REDIRECT_HOPS; index += 1) {
    try {
      const meta = await requestMetadata(current, "HEAD", { timeoutMs: 5000, redirect: "manual" });
      const status = meta.response.status;
      const location = meta.headers.location || "";
      if (!firstHead) firstHead = { status, headers: meta.headers, url: current };
      const hop = { url: current, status, location: location || null, server: meta.headers.server || "" };
      if (location) {
        try {
          const next = new URL(location, current);
          hop.next_url = next.toString();
          hop.external = next.origin !== initial.origin;
          chain.push(hop);
          if (hop.external || status < 300 || status >= 400) break;
          current = next.toString();
          continue;
        } catch {
          hop.location_invalid = true;
        }
      }
      chain.push(hop);
      break;
    } catch (error) {
      chain.push({ url: current, status: null, error: error instanceof Error ? error.message : "HEAD indisponible" });
      break;
    }
  }
  return { chain, firstHead };
}

function extractStaticEntryPoints(resourceUrl, textValue) {
  const points = [];
  const pattern = /["'`]((?:\/|https?:\/\/)[A-Za-z0-9_./?&=%:#@+~,-]{2,})["'`]/g;
  let match;
  while ((match = pattern.exec(textValue || "")) && points.length < 80) {
    try {
      const candidate = new URL(match[1], resourceUrl);
      candidate.hash = "";
      if (["http:", "https:"].includes(candidate.protocol) && candidate.origin === new URL(resourceUrl).origin) points.push(candidate.toString());
    } catch {
      // Ignore non-URL strings.
    }
  }
  return [...new Set(points)];
}

function extractEntryPoints(pageUrl, html, assets = []) {
  const page = new URL(pageUrl);
  const points = [];
  const seen = new Set();
  const add = (raw, kind, method = "GET", source = pageUrl) => {
    try {
      const candidate = new URL(raw, page);
      candidate.hash = "";
      if (!["http:", "https:"].includes(candidate.protocol) || candidate.origin !== page.origin) return;
      const url = candidate.toString();
      if (seen.has(url) || points.length >= 120) return;
      seen.add(url);
      points.push({ url, path: candidate.pathname, method, kind, source_url: source });
    } catch {
      // Ignore malformed, javascript:, mailto: and external references.
    }
  };
  const linkPattern = /<(a|link)\b[^>]*?href\s*=\s*["']([^"']+)/gi;
  let match;
  while ((match = linkPattern.exec(html || ""))) add(match[2], match[1].toLowerCase() === "a" ? "link" : "resource");
  const formPattern = /<form\b[^>]*?(?:action\s*=\s*["']([^"']+)["'])?[^>]*>/gi;
  while ((match = formPattern.exec(html || ""))) {
    const tag = match[0];
    const action = match[1] || "/";
    const method = (tag.match(/method\s*=\s*["']([^"']+)/i)?.[1] || "GET").toUpperCase();
    add(action, "form", method);
  }
  for (const asset of assets) {
    for (const url of asset.entry_points || []) add(url, "asset-reference", "GET", asset.url);
  }
  return points;
}

async function sha256Hex(bytes) {
  if (!globalThis.crypto?.subtle) return "";
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((value) => value.toString(16).padStart(2, "0")).join("");
}

async function scanFavicon(pageUrl) {
  const faviconUrl = new URL("/favicon.ico", pageUrl).toString();
  try {
    const result = await fetchLimitedBytes(faviconUrl, { timeoutMs: 5000, maxBytes: 256_000, accept: "image/ico,image/png,image/svg+xml,*/*;q=0.1" });
    return {
      url: faviconUrl,
      status: result.response.status,
      content_type: result.response.headers.get("content-type") || "non exposé",
      size: result.bytes.byteLength,
      sha256: result.response.ok ? await sha256Hex(result.bytes) : "",
    };
  } catch (error) {
    return { url: faviconUrl, status: null, content_type: "non lu", size: 0, sha256: "", error: error instanceof Error ? error.message : "Favicon inaccessible" };
  }
}

async function runActiveHttpChecks(pageUrl, html, headers, assets, artifacts) {
  const redirects = await traceRedirects(pageUrl);
  let optionsProbe = null;
  try {
    const result = await requestMetadata(pageUrl, "OPTIONS", { timeoutMs: 5000, redirect: "manual" });
    optionsProbe = { status: result.response.status, allow: result.headers.allow || "", access_control_allow_origin: result.headers["access-control-allow-origin"] || "", access_control_allow_methods: result.headers["access-control-allow-methods"] || "" };
  } catch (error) {
    optionsProbe = { status: null, error: error instanceof Error ? error.message : "OPTIONS indisponible" };
  }
  const entryPoints = extractEntryPoints(pageUrl, html, assets);
  const favicon = await scanFavicon(pageUrl);
  const successfulArtifacts = (artifacts || []).filter((item) => item.status >= 200 && item.status < 400).length;
  const results = [
    { id: "http-get", status: "complete", count: 1, detail: "Réponse GET racine reçue." },
    { id: "http-head", status: redirects.firstHead ? "complete" : "unavailable", count: redirects.firstHead ? 1 : 0, detail: redirects.firstHead ? "Métadonnées HEAD reçues." : "HEAD indisponible." },
    { id: "http-options", status: optionsProbe.status != null ? "complete" : "unavailable", count: optionsProbe.status != null ? 1 : 0, detail: optionsProbe.status != null ? "OPTIONS reçu; Allow/CORS enregistrés sans exécuter d’action." : optionsProbe.error },
    { id: "redirect-chain", status: redirects.chain.length ? "complete" : "unavailable", count: redirects.chain.length, detail: redirects.chain.length + " hop(s) HEAD observé(s)." },
    { id: "headers-fingerprint", status: "complete", count: Object.keys(headers || {}).length, detail: "En-têtes, cookies et marqueurs CDN recoupés." },
    { id: "same-origin-assets", status: "complete", count: (assets || []).filter((asset) => asset.analyzed).length, detail: "Ressources same-origin analysées." },
    { id: "linked-entry-points", status: "complete", count: entryPoints.length, detail: "Chemins explicitement visibles, sans wordlist ni brute-force." },
    { id: "standard-endpoints", status: "complete", count: successfulArtifacts, detail: successfulArtifacts + " endpoint(s) public(s) accessible(s)." },
    { id: "favicon-fingerprint", status: favicon.status >= 200 && favicon.status < 400 ? "complete" : "limited", count: favicon.status >= 200 && favicon.status < 400 ? 1 : 0, detail: favicon.status ? "HTTP " + favicon.status + "; empreinte conservée sans contenu." : favicon.error },
    { id: "tls-posture", status: "complete", count: 1, detail: new URL(pageUrl).protocol === "https:" ? "HTTPS public observé." : "HTTP sans TLS." },
  ];
  return { results, redirects: redirects.chain, head: redirects.firstHead, options: optionsProbe, entryPoints, favicon };
}

function publicProbeHost(host) {
  const value = String(host || "").toLowerCase();
  if (!value || value === "localhost" || value.endsWith(".localhost") || value === "127.0.0.1" || value === "::1" || value.startsWith("10.") || value.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(value)) return false;
  return true;
}

async function scanCommonWebPorts(targets) {
  const selectedTargets = (targets || []).slice(0, MAX_PORT_TARGETS);
  const probes = await Promise.all(selectedTargets.flatMap((target) => ACTIVE_WEB_PORTS.map(async (port) => {
    const base = new URL(target.target_url);
    const scheme = port === 443 || port === 8443 ? "https:" : "http:";
    base.protocol = scheme;
    base.port = String(port);
    base.pathname = "/";
    base.search = "";
    base.hash = "";
    const url = base.toString();
    try {
      const result = await requestMetadata(url, "HEAD", { timeoutMs: 2500, redirect: "manual" });
      return { target_url: target.target_url, host: base.hostname, port, scheme: scheme.slice(0, -1), url, state: "open", reachability: result.response.status >= 500 ? "edge_or_proxy_response" : "http_endpoint_or_redirect", service: result.headers.server || scheme.slice(0, -1).toUpperCase(), http_status: result.response.status, server: result.headers.server || "", content_type: result.headers["content-type"] || "" };
    } catch (error) {
      return { target_url: target.target_url, host: base.hostname, port, scheme: scheme.slice(0, -1), url, state: "closed_or_filtered", reachability: "no_http_response", service: "unknown", http_status: null, error: error instanceof Error ? error.message : "Service inaccessible" };
    }
  })));
  return { status: "complete", ports: ACTIVE_WEB_PORTS, targets: selectedTargets.map((target) => target.target_url), probes, open: probes.filter((probe) => probe.state === "open") };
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

function mergeDetection(target, addition) {
  for (const node of addition?.nodes || []) {
    const existing = target.nodes.find((item) => item.technology_id === node.technology_id);
    if (!existing) {
      target.nodes.push(node);
      continue;
    }
    if (existing.version === "non exposée" && node.version && node.version !== "non exposée") {
      existing.version = node.version;
      existing.version_status = node.version_status;
      existing.version_source = node.version_source;
      existing.release_year = node.release_year;
    }
  }
  for (const item of addition?.evidence || []) {
    const duplicate = target.evidence.some((existing) => existing.technology_id === item.technology_id && existing.target_url === item.target_url && existing.value === item.value);
    if (!duplicate) target.evidence.push(item);
  }
  return target;
}

function extractSameOriginResources(pageUrl, html, maxAssets = MAX_ASSETS) {
  const page = new URL(pageUrl);
  const resources = [];
  const seen = new Set();
  const tagPattern = /<(script|link|img)\b[^>]*>/gi;
  let match;
  while ((match = tagPattern.exec(html || "")) && resources.length < maxAssets * 2) {
    const tagName = match[1].toLowerCase();
    const tag = match[0];
    const attribute = tagName === "script" || tagName === "img" ? "src" : "href";
    const valueMatch = tag.match(new RegExp(attribute + "\\s*=\\s*[\\\"']([^\\\"']+)", "i"));
    if (!valueMatch) continue;
    try {
      const resolved = new URL(valueMatch[1], page);
      resolved.hash = "";
      if (!["http:", "https:"].includes(resolved.protocol) || resolved.origin !== page.origin) continue;
      const url = resolved.toString();
      if (seen.has(url)) continue;
      seen.add(url);
      resources.push({
        url,
        path: resolved.pathname,
        kind: tagName === "script" ? "script" : tagName === "link" ? "stylesheet-or-preload" : "image",
      });
    } catch {
      // Ignore malformed or non-HTTP resource references.
    }
  }
  return resources.slice(0, maxAssets);
}

function headersObject(response) {
  const headers = {};
  if (response) for (const [key, value] of response.headers.entries()) headers[key.toLowerCase()] = value;
  return headers;
}

async function scanSameOriginAssets(pageUrl, html, maxAssets = MAX_ASSETS) {
  const resources = extractSameOriginResources(pageUrl, html, maxAssets);
  const aggregate = { nodes: [], evidence: [] };
  const assets = await Promise.all(resources.map(async (resource) => {
    try {
      const result = await fetchLimitedText(resource.url, {
        timeoutMs: 6000,
        maxBytes: MAX_ASSET_BYTES,
        accept: "text/javascript,application/javascript,text/css,application/json,text/plain;q=0.9,*/*;q=0.1",
      });
      const responseHeaders = headersObject(result.response);
      const contentType = responseHeaders["content-type"] || "";
      const textLike = /javascript|css|html|json|text|xml|svg/i.test(contentType) || /\.(?:js|mjs|cjs|css|json|html?|xml|svg)(?:[?#]|$)/i.test(resource.url);
      const detection = result.response.ok && textLike ? detectTechnologies(resource.url, result.text, responseHeaders) : { nodes: [], evidence: [] };
      mergeDetection(aggregate, detection);
      return {
        url: resource.url,
        path: resource.path,
        kind: resource.kind,
        status: result.response.status,
        content_type: contentType || "non exposé",
        size: result.text.length,
        analyzed: Boolean(result.response.ok && textLike),
        entry_points: textLike ? extractStaticEntryPoints(resource.url, result.text) : [],
        source_map_urls: textLike ? [...result.text.matchAll(/sourceMappingURL=([^\s*]+)|sourceMappingURL\s*:\s*[\"']([^\"']+)/gi)].map((item) => item[1] || item[2]).slice(0, 3) : [],
      };
    } catch (error) {
      return {
        url: resource.url,
        path: resource.path,
        kind: resource.kind,
        status: null,
        content_type: "non lu",
        size: 0,
        analyzed: false,
        entry_points: [],
        source_map_urls: [],
        error: error instanceof Error ? error.message : "Ressource inaccessible",
      };
    }
  }));
  return { assets, detection: aggregate };
}

function publicArtifactUrls(pageUrl, assets, maxArtifacts = MAX_PUBLIC_ARTIFACTS) {
  const page = new URL(pageUrl);
  const paths = ["/robots.txt", "/sitemap.xml", "/sitemap_index.xml", "/.well-known/security.txt", "/manifest.json", "/service-worker.js"];
  const urls = paths.map((pathname) => new URL(pathname, page).toString());
  for (const asset of assets || []) {
    for (const raw of asset.source_map_urls || []) {
      try {
        const candidate = new URL(raw, asset.url);
        candidate.hash = "";
        if (candidate.origin === page.origin && ["http:", "https:"].includes(candidate.protocol)) urls.push(candidate.toString());
      } catch {
        // Ignore malformed source map references.
      }
    }
  }
  return [...new Set(urls)].slice(0, maxArtifacts);
}

async function scanPublicArtifacts(pageUrl, assets, maxArtifacts = MAX_PUBLIC_ARTIFACTS) {
  const urls = publicArtifactUrls(pageUrl, assets, maxArtifacts);
  const aggregate = { nodes: [], evidence: [] };
  const artifacts = [];
  for (const artifactUrl of urls) {
    const pathname = new URL(artifactUrl).pathname;
    const sourceMap = /\.map(?:$|[?#])/i.test(artifactUrl);
    try {
      const result = await fetchLimitedText(artifactUrl, {
        timeoutMs: 5000,
        maxBytes: MAX_ARTIFACT_BYTES,
        accept: "text/plain,text/html,application/json,application/manifest+json,application/xml;q=0.9,*/*;q=0.1",
      });
      const responseHeaders = headersObject(result.response);
      const contentType = responseHeaders["content-type"] || "";
      if (result.response.ok) mergeDetection(aggregate, detectTechnologies(artifactUrl, result.text, responseHeaders));
      artifacts.push({
        url: artifactUrl,
        path: pathname,
        kind: sourceMap ? "source-map" : pathname === "/.well-known/security.txt" ? "security.txt" : pathname.split("/").pop() || "artifact",
        status: result.response.status,
        content_type: contentType || "non exposé",
        size: result.text.length,
        public: true,
      });
    } catch (error) {
      artifacts.push({
        url: artifactUrl,
        path: pathname,
        kind: sourceMap ? "source-map" : pathname.split("/").pop() || "artifact",
        status: null,
        content_type: "non lu",
        size: 0,
        public: false,
        error: error instanceof Error ? error.message : "Artefact inaccessible",
      });
    }
  }
  const successful = artifacts.filter((item) => item.status >= 200 && item.status < 400);
  const sourceMaps = successful.filter((item) => item.kind === "source-map").length;
  const status = successful.length ? "recovered" : "limited";
  return {
    artifacts,
    detection: aggregate,
    recovery: {
      status,
      stack_masked: true,
      artifacts_checked: artifacts.length,
      signals_recovered: aggregate.nodes.length,
      source_maps: sourceMaps,
      confidence: successful.length ? "medium" : "low",
      method: "GET public borné sur endpoints standards et source maps same-origin; aucun secret ni contenu d’artefact conservé.",
      note: successful.length ? successful.length + " artefact(s) public(s) accessible(s); métadonnées uniquement." : "Aucun artefact public standard accessible dans cette passe.",
      artifacts,
    },
  };
}

function buildSecurity(targetUrl, headers, httpStatus, artifacts = []) {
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
  const supplementalHeaders = [
    ["x-frame-options", "X-Frame-Options", "x-frame-options"],
    ["permissions-policy", "Permissions-Policy", "permissions-policy"],
    ["cross-origin-opener-policy", "Cross-Origin-Opener-Policy", "cross-origin-opener-policy"],
  ];
  for (const [id, label, headerName] of supplementalHeaders) checkHeader(id, label, headerName);
  const cookieHeader = headers["set-cookie"] || "";
  const hasCookies = Boolean(cookieHeader);
  const cookieFlags = hasCookies ? {
    secure: /\bsecure\b/i.test(cookieHeader),
    httpOnly: /\bhttponly\b/i.test(cookieHeader),
    sameSite: /\bsamesite=/i.test(cookieHeader),
  } : { secure: true, httpOnly: true, sameSite: true };
  const cookieSafe = !hasCookies || (cookieFlags.secure && cookieFlags.httpOnly && cookieFlags.sameSite);
  checks.push({ id: "cookies", label: "Cookies publics", status: !hasCookies ? "not_observed" : cookieSafe ? "pass" : "attention", observed: !hasCookies ? "Aucun Set-Cookie observé" : "Attributs évalués sans exposer la valeur", source_url: targetUrl });
  const cors = headers["access-control-allow-origin"] || "";
  checks.push({ id: "cors", label: "CORS", status: !cors ? "not_observed" : cors === "*" ? "attention" : "pass", observed: !cors ? "Non observé" : cors === "*" ? "Origine wildcard (*)" : "Origine explicite", source_url: targetUrl });
  const missing = present.filter((value) => !value).length;
  const supplementalPenalty = (cors === "*" ? 6 : 0) + (hasCookies && !cookieSafe ? 4 : 0);
  const score = Math.max(0, (httpStatus >= 200 && httpStatus < 400 ? 100 : 55) - missing * 12 - supplementalPenalty);
  const grade = score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "E";
  const observedAt = nowIso();
  const findings = [];
  if (!tls) findings.push({ id: "no-tls", title: "TLS non observé", level: "warning", severity: "high", status: "review", detail: "La cible répond sans HTTPS.", recommendation: "Activer HTTPS sur toute la surface publique.", evidence: targetUrl, source_url: targetUrl, method: "Contrôle HTTP public", observed_at: observedAt });
  if (!present[0]) findings.push({ id: "missing-hsts", title: "HSTS non observé", level: "note", severity: "low", status: "review", detail: "Strict-Transport-Security n’est pas présent dans la réponse publique.", recommendation: "Ajouter HSTS après validation de la couverture HTTPS.", evidence: "Header absent: strict-transport-security", source_url: targetUrl, method: "Analyse des headers HTTP publics", observed_at: observedAt });
  if (cors === "*") findings.push({ id: "cors-wildcard", title: "CORS wildcard observé", level: "note", severity: "medium", status: "review", detail: "Access-Control-Allow-Origin autorise toutes les origines sur cette réponse.", recommendation: "Limiter CORS aux origines nécessaires et éviter le wildcard sur les réponses sensibles.", evidence: "access-control-allow-origin: *", source_url: targetUrl, method: "Analyse de header HTTP public", observed_at: observedAt });
  if (hasCookies && !cookieSafe) findings.push({ id: "cookie-flags", title: "Attributs de cookie incomplets", level: "note", severity: "medium", status: "review", detail: "Un cookie public ne présente pas tous les attributs Secure, HttpOnly et SameSite.", recommendation: "Revoir les attributs de sécurité des cookies sans exposer leur valeur.", evidence: "Set-Cookie présent; valeurs masquées", source_url: targetUrl, method: "Analyse de header HTTP public", observed_at: observedAt });
  const endpoints = (artifacts || []).filter((artifact) => artifact.status >= 200 && artifact.status < 400).map((artifact) => ({ path: artifact.path, kind: artifact.kind, status: artifact.status, source_url: artifact.url }));
  return {
    score,
    grade,
    findings,
    checks,
    tls: { status: tls ? "verified" : "unavailable", protocol: tls ? "HTTPS" : "HTTP" },
    cookies: { present: hasCookies, secure: cookieFlags.secure, http_only: cookieFlags.httpOnly, same_site: cookieFlags.sameSite },
    cors: { status: cors ? "observed" : "not_observed", value: cors === "*" ? "wildcard" : cors ? "explicit" : "" },
    endpoints,
    method: "Contrôles publics HTTP/TLS, cookies, CORS et endpoints standards, sans authentification ni exploitation.",
  };
}

function augmentDnsSecurity(security, dnsRecords, rootHost) {
  const records = dnsRecords || [];
  const rootTxt = records.filter((record) => record.host === rootHost && record.type === "TXT").map((record) => record.value).join(" ");
  const dmarcTxt = records.filter((record) => record.host === "_dmarc." + rootHost && record.type === "TXT").map((record) => record.value).join(" ");
  const spf = /v=spf1/i.test(rootTxt);
  const dmarc = /v=dmarc1/i.test(dmarcTxt);
  const caa = records.some((record) => record.type === "CAA");
  const mx = records.some((record) => record.type === "MX");
  const dnsChecks = [
    ["dns-spf", "SPF", spf, spf ? "TXT SPF observé" : "TXT SPF non observé"],
    ["dns-dmarc", "DMARC", dmarc, dmarc ? "TXT DMARC observé" : "TXT DMARC non observé"],
    ["dns-caa", "CAA", caa, caa ? "CAA observé" : "CAA non observé"],
    ["dns-mx", "MX", mx, mx ? "MX observé" : "MX non observé"],
  ];
  for (const [id, label, present, observed] of dnsChecks) security.checks.push({ id, label, status: present ? "pass" : "attention", observed, source_url: "https://" + rootHost });
  if (!dmarc) security.findings.push({ id: "missing-dmarc", title: "DMARC non observé", level: "note", severity: "medium", status: "review", detail: "Aucun enregistrement DMARC public n’a été trouvé sous _dmarc.", recommendation: "Publier et faire évoluer une politique DMARC adaptée au domaine.", evidence: "_dmarc." + rootHost + " TXT absent", source_url: "https://" + rootHost, method: "DNS public", observed_at: nowIso() });
  if (!spf && mx) security.findings.push({ id: "missing-spf", title: "SPF non observé", level: "note", severity: "low", status: "review", detail: "Le domaine publie un MX mais aucun TXT SPF n’a été observé.", recommendation: "Vérifier la politique SPF des expéditeurs autorisés.", evidence: rootHost + " TXT SPF absent", source_url: "https://" + rootHost, method: "DNS public", observed_at: nowIso() });
  security.score = Math.max(0, security.score - (!dmarc ? 3 : 0) - (!spf && mx ? 2 : 0));
  security.grade = security.score >= 90 ? "A" : security.score >= 80 ? "B" : security.score >= 70 ? "C" : security.score >= 60 ? "D" : "E";
  security.dns = { spf, dmarc, caa, mx };
  return security;
}

function makeSensors(status, options, counts, error) {
  const now = nowIso();
  const activeIds = new Set(["http-head", "http-options", "redirects", "entry-points", "favicon", "port-scan"]);
  const skip = (id) => (id === "assets" && !options.include_assets) || (id === "subdomains" && !options.include_subdomains) || (id === "dns" && !options.include_dns) || (id === "public-artifacts" && !options.include_public_artifacts) || (activeIds.has(id) && !options.active_mode) || (id === "port-scan" && !options.port_scan);
  return (CONFIG.technology_sensors || []).map((sensor) => {
    const isSkipped = skip(sensor.source_id);
    const sensorStatus = isSkipped ? "skipped" : status === "complete" ? "complete" : "error";
    return {
      ...sensor,
      status: sensorStatus,
      count: isSkipped ? 0 : counts[sensor.source_id] || 0,
      note: isSkipped ? "Option désactivée ou mode passif." : sensorStatus === "complete" ? (sensor.source_id === "assets" ? "Ressources same-origin lues avec GET borné." : sensor.source_id === "public-artifacts" ? "Endpoints publics standards vérifiés." : sensor.source_id === "target-maps" ? "Cartes secondaires réalisées après autorisation active." : sensor.source_id === "port-scan" ? "Ports web courants sondés par HEAD, sans scan TCP/UDP large." : "Collecte publique terminée.") : error || "Collecte indisponible.",
      error: sensorStatus === "error" ? error || "Collecte indisponible." : null,
      started_at: now,
      finished_at: now,
    };
  });
}

function makeStats(nodes, evidence, security, targetCount, surface = {}, extra = {}) {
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
    assets: Number(extra.assets) || 0,
    artifacts_checked: Number(extra.artifactsChecked) || 0,
    source_maps: Number(extra.sourceMaps) || 0,
    archived_urls: Array.isArray(surface.archivedUrls) ? surface.archivedUrls.length : 0,
    registration_events: Array.isArray(surface.registrationEvents) ? surface.registrationEvents.length : 0,
    active_requests: Number(extra.activeRequests) || 0,
    active_entry_points: Number(extra.entryPoints) || 0,
    redirects: Number(extra.redirects) || 0,
    favicon: Number(extra.favicon) || 0,
    port_probes: Number(extra.portProbes) || 0,
    open_ports: Number(extra.openPorts) || 0,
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
    passive_source_results: Array.isArray(surface.sourceResults) ? surface.sourceResults.length : 0,
  };
}

function activeRequestCount(results = []) {
  const requestMethods = new Set(["http-get", "http-head", "http-options", "redirect-chain", "favicon-fingerprint", "web-port-probe"]);
  return results.filter((item) => requestMethods.has(item.id)).reduce((sum, item) => sum + (item.count || 0), 0);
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
        "user-agent": "BlackTracer-Technology-Map/2.5 authorized-passive-surface",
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

function hostFromPublicUrl(value) {
  try {
    return normalizePassiveHost(new URL(value).hostname);
  } catch {
    return null;
  }
}

async function collectPassiveSource(definition) {
  try {
    const payload = await fetchPassiveJson(definition.url);
    const parsed = definition.parse(payload);
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url },
      result: { id: definition.id, status: "complete", count: parsed.count, note: parsed.note || "Résultat public reçu.", source_url: definition.url },
      parsed,
    };
  } catch (error) {
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url },
      result: { id: definition.id, status: "unavailable", count: 0, note: error instanceof Error ? error.message : "Source inaccessible.", source_url: definition.url },
      parsed: { count: 0, note: "Source inaccessible.", archivedUrls: [], hosts: [], registrationEvents: [] },
    };
  }
}

async function collectCommonCrawlSource(rootHost) {
  const descriptor = {
    id: "commoncrawl",
    name: "Common Crawl",
    method: "Index web public",
    description: "URLs présentes dans un index Common Crawl public; aucune requête n’est envoyée au site cible.",
    source_url: "https://index.commoncrawl.org/collinfo.json",
  };
  try {
    const collections = await fetchPassiveJson(descriptor.source_url);
    const latest = Array.isArray(collections) ? collections[0] : null;
    const indexUrl = latest?.cdx-api;
    if (!indexUrl) throw new Error("Index Common Crawl indisponible");
    const queryUrl = indexUrl + (indexUrl.includes("?") ? "&" : "?") + "url=" + encodeURIComponent(rootHost + "/*") + "&output=json&filter=status:200&collapse=urlkey&limit=50";
    const result = await fetchLimitedText(queryUrl, { timeoutMs: 8000, maxBytes: MAX_PASSIVE_BYTES, accept: "application/json,text/plain;q=0.9,*/*;q=0.1" });
    const items = result.text.split(/\r?\n/).filter(Boolean).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean).map((item) => ({ url: item.url, timestamp: item.timestamp, status: item.status })).filter((item) => item.url);
    return { descriptor: { ...descriptor, source_url: queryUrl }, result: { id: "commoncrawl", status: "complete", count: items.length, note: items.length + " URL(s) indexées", source_url: queryUrl }, parsed: { archivedUrls: items.slice(0, MAX_PASSIVE_ARCHIVED_URLS), hosts: [], registrationEvents: [] } };
  } catch (error) {
    return { descriptor, result: { id: "commoncrawl", status: "unavailable", count: 0, note: error instanceof Error ? error.message : "Source inaccessible.", source_url: descriptor.source_url }, parsed: { archivedUrls: [], hosts: [], registrationEvents: [] } };
  }
}

async function discoverPassiveSurface(rootHost, options) {
  const subdomains = [];
  const dnsRecords = [];
  const relatedDomains = [];
  const passiveSources = [];
  const sourceResults = [];
  const archivedUrls = [];
  const registrationEvents = [];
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

  if (options.include_subdomains || options.include_public_artifacts) {
    const sourceDefinitions = [
      {
        id: "wayback",
        name: "Web Archive",
        method: "CDX public",
        description: "URLs archivées publiquement pour le domaine; aucun contenu d’archive n’est stocké.",
        url: "https://web.archive.org/cdx/search/cdx?url=" + encodeURIComponent(rootHost + "/*") + "&output=json&fl=original,statuscode,timestamp&filter=statuscode:200&collapse=urlkey&limit=50",
        parse: (payload) => {
          const rows = Array.isArray(payload) ? payload : [];
          const header = Array.isArray(rows[0]) ? rows[0] : [];
          const values = header.length ? rows.slice(1) : rows;
          const items = values.map((row) => {
            if (Array.isArray(row)) return { url: row[header.indexOf("original") >= 0 ? header.indexOf("original") : 0], status: row[header.indexOf("statuscode") >= 0 ? header.indexOf("statuscode") : 1], timestamp: row[header.indexOf("timestamp") >= 0 ? header.indexOf("timestamp") : 2] };
            return { url: row?.original, status: row?.statuscode, timestamp: row?.timestamp };
          }).filter((item) => item.url);
          return { count: items.length, note: items.length + " URL(s) archivées", archivedUrls: items.slice(0, MAX_PASSIVE_ARCHIVED_URLS), hosts: [], registrationEvents: [] };
        },
      },
      {
        id: "urlscan",
        name: "URLScan public",
        method: "Search API public",
        description: "Observations publiques URLScan associées au domaine; aucune soumission de scan n’est effectuée.",
        url: "https://urlscan.io/api/v1/search/?q=domain:" + encodeURIComponent(rootHost) + "&size=50",
        parse: (payload) => {
          const items = (Array.isArray(payload?.results) ? payload.results : []).map((item) => ({ url: item?.page?.url || item?.task?.url, timestamp: item?.task?.time || item?.page?.lastVisualChange })).filter((item) => item.url);
          return { count: items.length, note: items.length + " observation(s) publiques", archivedUrls: items.slice(0, MAX_PASSIVE_ARCHIVED_URLS), hosts: [], registrationEvents: [] };
        },
      },
      {
        id: "rdap",
        name: "RDAP public",
        method: "RDAP domain",
        description: "Données d’enregistrement publiques exposées par RDAP; aucun contact privé n’est conservé.",
        url: "https://rdap.org/domain/" + encodeURIComponent(rootHost),
        parse: (payload) => {
          const events = (Array.isArray(payload?.events) ? payload.events : []).map((event) => ({ action: event?.eventAction || "unknown", date: event?.eventDate || "", source: "RDAP" })).filter((event) => event.date).slice(0, 20);
          return { count: events.length, note: events.length + " événement(s) d’enregistrement public(s)", archivedUrls: [], hosts: [], registrationEvents: events };
        },
      },
      {
        id: "otx",
        name: "AlienVault OTX",
        method: "Passive DNS public",
        description: "Observations Passive DNS publiques; aucune résolution active des noms retournés.",
        url: "https://otx.alienvault.com/api/v1/indicators/domain/" + encodeURIComponent(rootHost) + "/passive_dns",
        parse: (payload) => {
          const hosts = [...new Set((Array.isArray(payload?.passive_dns) ? payload.passive_dns : []).map((item) => normalizePassiveHost(item?.hostname || item?.record_value)).filter(Boolean))].slice(0, MAX_PASSIVE_SUBDOMAINS);
          return { count: hosts.length, note: hosts.length + " hôte(s) Passive DNS public(s)", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
    ];
    const sourceResultsBatch = await Promise.all([
      ...sourceDefinitions.map((definition) => collectPassiveSource(definition)),
      collectCommonCrawlSource(rootHost),
    ]);
    for (const sourceResult of sourceResultsBatch) {
      passiveSources.push(sourceResult.descriptor);
      sourceResults.push(sourceResult.result);
      archivedUrls.push(...(sourceResult.parsed.archivedUrls || []));
      registrationEvents.push(...(sourceResult.parsed.registrationEvents || []));
      for (const item of sourceResult.parsed.archivedUrls || []) {
        const host = hostFromPublicUrl(item.url);
        if (host && inScopeHost(host, rootHost) && host !== rootHost) addRelated({ host, relation: "public-observation", source: sourceResult.descriptor.name, source_url: sourceResult.descriptor.source_url, detail: "Hôte observé dans une source publique; cela ne prouve pas qu’il soit actuellement actif." });
      }
      for (const host of sourceResult.parsed.hosts || []) {
        if (inScopeHost(host, rootHost) && host !== rootHost) addRelated({ host, relation: "passive-dns-observation", source: sourceResult.descriptor.name, source_url: sourceResult.descriptor.source_url, detail: "Hôte observé dans une source Passive DNS publique; son activité actuelle n’est pas établie." });
      }
    }
    if (sourceResults.some((result) => result.status === "unavailable")) warnings.push("Une ou plusieurs sources passives complémentaires sont indisponibles; leurs résultats ne sont pas interprétés comme négatifs.");
  }

  return {
    subdomains,
    relatedDomains: relatedDomains.slice(0, 500),
    dnsRecords,
    passiveSources,
    sourceResults,
    archivedUrls: archivedUrls.slice(0, MAX_PASSIVE_ARCHIVED_URLS),
    registrationEvents: registrationEvents.slice(0, 20),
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
      headers: { accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", "user-agent": "BlackTracer-Technology-Map/2.5 public-read-only" },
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

async function analyzeTarget(rawUrl, options, forcedJobId = null, env = null) {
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
        "user-agent": "BlackTracer-Technology-Map/2.5 public-read-only",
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
  const activeMode = options.active_mode === true && options.authorized === true;
  const portScanEnabled = activeMode && options.port_scan === true && publicProbeHost(safeHost(finalUrl));
  const assetLimit = portScanEnabled ? 10 : MAX_ASSETS;
  const artifactLimit = portScanEnabled ? 5 : MAX_PUBLIC_ARTIFACTS;
  const detection = response ? detectTechnologies(finalUrl, html, headers) : { nodes: [], evidence: [] };
  const assetScan = response?.ok && options.include_assets ? await scanSameOriginAssets(finalUrl, html, assetLimit) : { assets: [], detection: { nodes: [], evidence: [] } };
  mergeDetection(detection, assetScan.detection);
  const artifactScan = response?.ok && options.include_public_artifacts ? await scanPublicArtifacts(finalUrl, assetScan.assets, artifactLimit) : {
    artifacts: [],
    detection: { nodes: [], evidence: [] },
    recovery: { status: "disabled", stack_masked: false, artifacts_checked: 0, signals_recovered: 0, source_maps: 0, confidence: "—", method: "Option désactivée.", note: "Option désactivée par l’utilisateur.", artifacts: [] },
  };
  mergeDetection(detection, artifactScan.detection);
  const security = buildSecurity(finalUrl, headers, httpStatus || 0, artifactScan.recovery.artifacts);
  const activeChecks = activeMode && response?.ok ? await runActiveHttpChecks(finalUrl, html, headers, assetScan.assets, artifactScan.recovery.artifacts) : {
    results: [],
    redirects: [],
    head: null,
    options: null,
    entryPoints: [],
    favicon: { status: null, url: "", size: 0, sha256: "" },
  };
  const targetFindings = [];
  if (status === "complete") targetFindings.push({ level: "info", title: "Carte racine construite", detail: detection.nodes.length + " signal(s) technologique(s) observé(s) depuis la réponse publique." });
  else targetFindings.push({ level: "warning", title: "Lecture de la cible interrompue", detail: error || "La cible n’a pas répondu avec un statut exploitable." });
  const warnings = error ? [error] : [];
  const recovery = artifactScan.recovery;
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
    assets: assetScan.assets,
    active_checks: activeChecks.results,
    redirect_chain: activeChecks.redirects,
    entry_points: activeChecks.entryPoints,
    favicon: activeChecks.favicon,
  };
  const jobId = forcedJobId || "tech-" + encodeJobToken({ url: finalUrl, options });
  const report = {
    job_id: jobId,
    target_url: finalUrl,
    target_host: safeHost(finalUrl),
    created_at: createdAt,
    completed_at: nowIso(),
    mode: activeMode ? (portScanEnabled ? "Actif autorisé · HTTP/TLS + ports web bornés + surface confirmée" : "Actif autorisé · URL + ressources same-origin + sous-domaines confirmés") : "Passif · URL publique + ressources same-origin",
    active_mode: activeMode,
    authorization: activeMode ? (portScanEnabled ? "Périmètre auto-déclaré par l’utilisateur; HEAD/OPTIONS/GET publics bornés et ports web courants uniquement, sans identifiants, exploitation ni scan TCP/UDP large." : "Périmètre auto-déclaré par l’utilisateur; GET/HEAD/OPTIONS publics bornés, sans identifiants ni exploitation.") : "Aucun contrôle actif de sous-domaine; surface passive uniquement.",
    method_catalog: ACTIVE_METHOD_CATALOG,
    active_methods: activeChecks.results,
    port_scan: { enabled: portScanEnabled, scope: portScanEnabled ? "2 hôtes maximum · 80/443/8080/8443" : "désactivé", probes: [], open: [] },
    persistence: { memory: true, cache: "best-effort", durable_store: "D1 si le binding est disponible" },
    status,
    progress: 100,
    sensors: makeSensors(status, options, { page: 1, markup: detection.evidence.length, assets: assetScan.assets.filter((asset) => asset.analyzed).length, signatures: detection.nodes.length, map: 1, subdomains: 0, dns: 0, "target-maps": 1, "public-artifacts": recovery.artifacts_checked, "http-head": activeChecks.head ? 1 : 0, "http-options": activeChecks.options?.status != null ? 1 : 0, redirects: activeChecks.redirects.length, "entry-points": activeChecks.entryPoints.length, favicon: activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0, "port-scan": 0 }, error),
    technologies: detection.nodes,
    evidence: detection.evidence,
    findings: targetFindings,
    warnings,
    stats: makeStats(detection.nodes, detection.evidence, security, 1, {}, { assets: assetScan.assets.filter((asset) => asset.analyzed).length, artifactsChecked: recovery.artifacts_checked, sourceMaps: recovery.source_maps, activeRequests: activeRequestCount(activeChecks.results), entryPoints: activeChecks.entryPoints.length, redirects: activeChecks.redirects.length, favicon: activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0 }),
    targets: [target],
    subdomains: [],
    related_domains: [],
    dns_records: [],
    passive_sources: [],
    source_results: [],
    archived_urls: [],
    registration_events: [],
  };
  if (safeHost(finalUrl)) {
    const surface = await discoverPassiveSurface(safeHost(finalUrl), options);
    report.subdomains = surface.subdomains;
    report.related_domains = surface.relatedDomains;
    report.dns_records = surface.dnsRecords;
    report.passive_sources = surface.passiveSources;
    report.source_results = surface.sourceResults;
    report.archived_urls = surface.archivedUrls;
    report.registration_events = surface.registrationEvents;
    report.warnings.push(...surface.warnings);
    augmentDnsSecurity(security, surface.dnsRecords, safeHost(finalUrl));
    const mapLimit = portScanEnabled ? 1 : MAX_SECONDARY_MAPS;
    if (surface.subdomains.length && activeMode) {
      const scheme = new URL(finalUrl).protocol || "https:";
      const mappedHosts = surface.subdomains.slice(0, mapLimit);
      const secondaryMaps = await Promise.all(mappedHosts.map((host) => mapSecondaryTarget(scheme + "//" + host + "/")));
      report.targets.push(...secondaryMaps);
      if (surface.subdomains.length > mappedHosts.length) report.warnings.push("La cartographie active des sous-domaines est limitée à " + mapLimit + " URL(s) par passe; la liste passive complète reste visible.");
      report.findings.push({ level: "info", title: "Sous-domaines passifs cartographiés", detail: surface.subdomains.length + " nom(s) ont été observés via Certificate Transparency; " + secondaryMaps.length + " URL(s) ont reçu la même carte technologique.", });
    } else if (surface.subdomains.length) {
      report.findings.push({ level: "info", title: "Sous-domaines passifs découverts", detail: surface.subdomains.length + " nom(s) sont visibles passivement; aucune requête active vers ces hôtes n’a été effectuée.", });
    }
    if (surface.relatedDomains.length) report.findings.push({ level: "info", title: "Relations publiques observées", detail: surface.relatedDomains.length + " nom(s) sont associés par certificat ou CNAME; cela ne prouve ni une propriété commune ni un serveur exclusif." });
    if (surface.dnsRecords.length) report.findings.push({ level: "info", title: "DNS public ajouté à la surface", detail: surface.dnsRecords.length + " enregistrement(s) DNS ont été collectés via DNS-over-HTTPS." });
    const portScan = portScanEnabled ? await scanCommonWebPorts(report.targets) : { status: "disabled", ports: ACTIVE_WEB_PORTS, targets: [], probes: [], open: [] };
    report.port_scan = { enabled: portScanEnabled, scope: portScanEnabled ? "2 hôtes maximum · 80/443/8080/8443" : "désactivé", probes: portScan.probes, open: portScan.open };
    report.targets[0].port_scan = portScan;
    const gatedActiveMethods = activeChecks.results.map((method) => {
      if (method.id === "same-origin-assets" && !options.include_assets) return { ...method, status: "disabled", count: 0, detail: "Option assets désactivée." };
      if (method.id === "standard-endpoints" && !options.include_public_artifacts) return { ...method, status: "disabled", count: 0, detail: "Option artefacts publics désactivée." };
      return method;
    });
    report.active_methods = [...gatedActiveMethods, { id: "dns-resolution", status: options.include_dns ? "complete" : "disabled", count: report.dns_records.length, detail: options.include_dns ? report.dns_records.length + " enregistrement(s) observé(s) via DNS-over-HTTPS public." : "Option DNS désactivée." }, { id: "subdomain-http-map", status: activeMode && options.include_subdomains ? "complete" : "disabled", count: activeMode && options.include_subdomains ? Math.max(0, report.targets.length - 1) : 0, detail: activeMode && options.include_subdomains ? Math.max(0, report.targets.length - 1) + " carte(s) secondaire(s) HTTP construite(s) après autorisation." : "Option sous-domaines désactivée ou mode passif." }, { id: "web-port-probe", status: portScanEnabled ? "complete" : "disabled", count: portScan.probes.length, detail: portScanEnabled ? portScan.open.length + " service(s) HTTP(S) répondent sur les ports courants; les statuts 5xx peuvent être générés par un proxy." : "Case de port scan non activée." }];
    if (portScan.open.length) report.findings.push({ level: "info", title: "Services web répondant sur des ports courants", detail: portScan.open.length + " réponse(s) HTTP(S) observée(s); un port ouvert n’est pas une vulnérabilité en soi." });
    const allTargets = report.targets;
    const allNodes = allTargets.flatMap((item) => item.technologies || []);
    const allEvidence = allTargets.flatMap((item) => item.evidence || []);
    report.stats = makeStats(allNodes, allEvidence, security, allTargets.length, surface, {
      assets: allTargets.reduce((sum, item) => sum + (item.assets || []).filter((asset) => asset.analyzed).length, 0),
      artifactsChecked: allTargets.reduce((sum, item) => sum + (item.recovery?.artifacts_checked || 0), 0),
      sourceMaps: allTargets.reduce((sum, item) => sum + (item.recovery?.source_maps || 0), 0),
      activeRequests: activeRequestCount(report.active_methods),
      entryPoints: activeChecks.entryPoints.length,
      redirects: activeChecks.redirects.length,
      favicon: activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0,
      portProbes: portScan.probes.length,
      openPorts: portScan.open.length,
    });
    for (const sensor of report.sensors) {
      if (sensor.source_id === "assets") {
        sensor.count = assetScan.assets.filter((asset) => asset.analyzed).length;
        sensor.note = sensor.count + " ressource(s) same-origin analysée(s).";
      }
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
      if (sensor.source_id === "public-artifacts") {
        sensor.count = recovery.artifacts_checked;
        sensor.note = recovery.note;
      }
      if (sensor.source_id === "http-head") sensor.count = activeChecks.head ? 1 : 0;
      if (sensor.source_id === "http-options") sensor.count = activeChecks.options?.status != null ? 1 : 0;
      if (sensor.source_id === "redirects") sensor.count = activeChecks.redirects.length;
      if (sensor.source_id === "entry-points") sensor.count = activeChecks.entryPoints.length;
      if (sensor.source_id === "favicon") sensor.count = activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0;
      if (sensor.source_id === "port-scan") {
        sensor.count = portScan.open.length;
        sensor.note = portScanEnabled ? portScan.open.length + " service(s) HTTP(S) répondant(s) sur les ports web courants." : "Option désactivée; aucun port sondé.";
      }
      if (sensor.source_id === "http-head") sensor.note = sensor.count + " réponse(s) HEAD sans corps téléchargé.";
      if (sensor.source_id === "http-options") sensor.note = sensor.count + " réponse(s) OPTIONS; Allow/CORS observés.";
      if (sensor.source_id === "redirects") sensor.note = sensor.count + " hop(s) de redirection vérifié(s).";
      if (sensor.source_id === "entry-points") sensor.note = sensor.count + " point(s) explicitement visible(s), sans wordlist.";
      if (sensor.source_id === "favicon") sensor.note = sensor.count ? "Empreinte favicon calculée sans conserver le fichier." : "Favicon non accessible.";
    }
  }
  JOBS.set(jobId, report);
  const cached = await cacheReport(report);
  const d1Expected = Boolean(env?.DB?.prepare);
  report.persistence = {
    memory: true,
    cache: cached ? "edge" : "best-effort",
    durable_store: d1Expected ? "D1" : "Binding D1 absent ou indisponible; repli par jeton",
  };
  const durable = await saveD1Report(report, env);
  if (d1Expected && !durable) report.persistence.durable_store = "Binding D1 indisponible; repli par jeton";
  await cacheReport(report);
  return report;
}

function exportHtml(report) {
  const title = String(report.target_host || "cible").replace(/[<>&]/g, "");
  return "<!doctype html><html lang=\"fr\"><head><meta charset=\"utf-8\"><title>Carte technologique — " + title + "</title></head><body><h1>Carte technologique de " + title + "</h1><pre>" + JSON.stringify(report, null, 2).replace(/[<>&]/g, "") + "</pre></body></html>";
}

function exportCsv(report) {
  const cell = (value) => '"' + String(value ?? "").replace(/"/g, '""') + '"';
  const rows = [["Type", "Cible", "Nom ou hôte", "Version ou statut", "Couche ou relation", "Source", "Détail"]];
  for (const target of report.targets || []) for (const technology of target.technologies || []) {
    rows.push(["technology", target.target_url, technology.name, technology.version, technology.layer, technology.version_source || "public-signal", technology.confidence]);
  }
  for (const record of report.dns_records || []) rows.push(["dns", report.target_url, record.host, record.type, "DNS", record.source, record.value]);
  for (const relation of report.related_domains || []) rows.push(["relation", report.target_url, relation.host, "", relation.relation, relation.source, relation.detail]);
  for (const source of report.source_results || []) rows.push(["passive-source", report.target_url, source.id, source.status, "source", source.source_url, source.note]);
  for (const event of report.registration_events || []) rows.push(["rdap-event", report.target_url, event.action, event.date, "registration", event.source, "public metadata"]);
  for (const probe of report.port_scan?.probes || []) rows.push(["port-service", probe.target_url, probe.host, probe.port + "/" + probe.scheme, "service", probe.service || "unknown", probe.state + " · " + (probe.reachability || "unknown") + (probe.http_status ? " · HTTP " + probe.http_status : "")]);
  for (const method of report.active_methods || []) rows.push(["active-method", report.target_url, method.id, method.status, "recon", "BlackTracer", method.detail]);
  for (const target of report.targets || []) for (const finding of target.security?.findings || []) rows.push(["security", target.target_url, finding.title, finding.severity, finding.level, finding.method, finding.detail]);
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

async function handleApi(request, url, env) {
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
        authorized: payload.authorized === true,
        active_mode: payload.active_mode !== false && payload.authorized === true,
        port_scan: payload.port_scan === true && payload.active_mode !== false && payload.authorized === true,
        include_assets: payload.include_assets !== false,
        include_subdomains: payload.include_subdomains !== false,
        include_dns: payload.include_dns !== false,
        include_public_artifacts: payload.include_public_artifacts !== false,
        subdomain_limit: payload.subdomain_limit || MAX_PASSIVE_SUBDOMAINS,
      }, null, env));
    } catch (caught) {
      return jsonResponse({ error: caught instanceof Error ? caught.message : "Paramètres de cible invalides." }, 422);
    }
  }
  if (pathname.startsWith("/api/technology/jobs/")) {
    const parts = pathname.slice("/api/technology/jobs/".length).split("/").filter(Boolean);
    let report = JOBS.get(parts[0]);
    if (!report) report = await readCachedReport(parts[0]);
    if (!report) report = await readD1Report(parts[0], env);
    if (!report && parts[0].startsWith("tech-")) {
      const token = decodeJobToken(parts[0].slice(5));
      if (token?.url) {
        try { report = await analyzeTarget(token.url, token.options || {}, parts[0], env); } catch { report = null; }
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
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) return handleApi(request, url, env);
    if (request.method !== "GET" && request.method !== "HEAD") return textResponse("Method Not Allowed", 405, "text/plain; charset=utf-8", { allow: "GET, HEAD" });
    return staticResponse(url.pathname);
  },
};
