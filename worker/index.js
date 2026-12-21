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
  { id: "passive-vulnerability-review", name: "Revue passive de sécurité", category: "Validation", included: true, risk: "low", description: "Relève les contrôles visibles dans les réponses publiques; aucune exploitation, charge ou preuve de vulnérabilité n’est exécutée." },
  { id: "tcp-port-scan", name: "Scan TCP/UDP large", category: "Services", included: false, risk: "high", description: "Non exécuté par le Site public; nécessite un agent réseau dédié et un périmètre explicite." },
  { id: "dns-zone-transfer", name: "DNS AXFR / transfert de zone", category: "DNS", included: false, risk: "high", description: "Non exécuté automatiquement; nécessite une validation explicite du serveur DNS autorisé." },
  { id: "subdomain-bruteforce", name: "Brute-force de sous-domaines", category: "Discovery", included: false, risk: "high", description: "Non exécuté; la découverte reste passive ou limitée aux noms explicitement observés." },
  { id: "content-fuzzing", name: "Fuzzing de contenu borné", category: "Discovery", included: true, risk: "medium", description: "GET séquentiels sur un dictionnaire non destructif et limité, uniquement après confirmation d’un périmètre autorisé." },
  { id: "malformed-probes", name: "Requêtes malformées", category: "Fingerprint", included: false, risk: "high", description: "Non exécuté; aucune charge ou erreur artificielle n’est envoyée." },
  { id: "vulnerability-scan", name: "Scanner de vulnérabilités", category: "Validation", included: false, risk: "high", description: "Hors périmètre de BlackTracer; l’application produit des observations, pas une preuve d’exploitabilité." },
  { id: "authenticated-probes", name: "Tests authentifiés / métier", category: "Application", included: false, risk: "high", description: "Non exécuté; aucune session, donnée de connexion ou action métier n’est acceptée." },
];

const STATIC_FILES = __STATIC_FILES__;
const CONFIG_SOURCE = __CONFIG__;
const CONFIG = { ...CONFIG_SOURCE, active_methods: ACTIVE_METHOD_CATALOG };
const DEMO_REPORT = { ...__DEMO_REPORT__, method_catalog: ACTIVE_METHOD_CATALOG };

const JOBS = new Map();
const JOB_OWNERS = new Map();
const AI_RESULTS = new Map();
const RATE_BUCKETS = new Map();
const PUBLIC_DNS_CACHE = new Map();
let D1_SCHEMA_PROMISE = null;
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
const MAX_FUZZ_CASES = 40;
const MAX_FUZZ_RESPONSE_BYTES = 64_000;
const FUZZ_TIMEOUT_MS = 2500;
const DEFAULT_FUZZ_PATHS = [
  "/robots.txt",
  "/sitemap.xml",
  "/security.txt",
  "/.well-known/security.txt",
  "/manifest.json",
  "/openapi.json",
  "/swagger.json",
  "/swagger/v1/swagger.json",
  "/api/openapi.json",
  "/api/docs",
  "/api",
  "/api/health",
  "/api/status",
  "/api/metrics",
  "/health",
  "/status",
  "/login",
  "/admin",
  "/.git/HEAD",
  "/graphql",
  "/docs",
];
const MAX_SOURCE_HOSTS = 250;
const MAX_HISTORY_ROWS = 50;
const MAX_WATCHLIST_ROWS = 25;
const MAX_AGENT_RESULT_BYTES = 1_500_000;
const DEFAULT_HISTORY_TTL_DAYS = 30;
const DEFAULT_RATE_LIMIT_PER_MINUTE = 8;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_RATE_BUCKETS = 5000;
// Cloudflare Workers WebCrypto rejects PBKDF2 values above 100000.
const PASSWORD_ITERATIONS = 100000;
const DNS_RECORD_TYPES = ["A", "AAAA", "CNAME", "MX", "NS", "TXT", "CAA", "SOA"];
const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
  "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "access-control-allow-origin": "*",
  "access-control-expose-headers": "Retry-After",
};

function perfClock() {
  return typeof globalThis.performance?.now === "function" ? globalThis.performance.now() : Date.now();
}

function roundMs(value) {
  return Math.max(0, Math.round(Number(value || 0) * 10) / 10);
}

function createPerformance() {
  return {
    version: "1.0",
    started_at: nowIso(),
    started_ms: perfClock(),
    stages: [],
    functions: [],
    parallelism: {
      same_origin_assets: "parallel",
      public_artifacts: "parallel",
      passive_sources: "parallel",
      dns_records: "parallel",
      web_port_probes: "parallel",
      redirects: "sequential_same_origin_hops",
    },
    budgets: {
      max_assets: MAX_ASSETS,
      max_public_artifacts: MAX_PUBLIC_ARTIFACTS,
      max_subdomains: MAX_PASSIVE_SUBDOMAINS,
      max_secondary_maps: MAX_SECONDARY_MAPS,
      max_port_targets: MAX_PORT_TARGETS,
      web_ports: ACTIVE_WEB_PORTS,
    },
  };
}

function addPerformanceRow(performanceReport, bucket, id, durationMs, extra = {}) {
  if (!performanceReport) return null;
  const row = { id, duration_ms: roundMs(durationMs), ...extra };
  performanceReport[bucket].push(row);
  return row;
}

function startPerformanceStage(performanceReport, id) {
  return { performanceReport, id, startedMs: perfClock() };
}

function finishPerformanceStage(scope, extra = {}) {
  if (!scope) return null;
  return addPerformanceRow(scope.performanceReport, "stages", scope.id, perfClock() - scope.startedMs, extra);
}

function finalizePerformance(performanceReport) {
  if (!performanceReport) return null;
  performanceReport.total_ms = roundMs(perfClock() - performanceReport.started_ms);
  performanceReport.completed_at = nowIso();
  const rows = [...performanceReport.stages, ...performanceReport.functions];
  performanceReport.slowest_operation = rows.reduce((slowest, row) => !slowest || row.duration_ms > slowest.duration_ms ? row : slowest, null);
  delete performanceReport.started_ms;
  return performanceReport;
}

function decodeBase64(value) {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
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
    "strict-transport-security": "max-age=31536000; includeSubDomains",
    "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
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
      "strict-transport-security": "max-age=31536000; includeSubDomains",
      "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self' https:; font-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
      "x-frame-options": "DENY",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()",
    },
  });
}

function normalizeUrl(value) {
  const raw = String(value || "").trim();
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw;
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Seuls HTTP et HTTPS sont acceptés.");
  if (parsed.username || parsed.password) throw new Error("Les identifiants dans l’URL sont refusés.");
  if (isPrivateHostLiteral(parsed.hostname)) throw new Error("Les cibles locales, privées ou réservées sont refusées.");
  parsed.hash = "";
  return parsed.toString();
}

function safeHost(url) {
  return (new URL(url).hostname || "").toLowerCase();
}

function nowIso() {
  return new Date().toISOString();
}

function normalizedHost(value) {
  return String(value || "").trim().toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
}

function parseIpv4(value) {
  const host = normalizedHost(value);
  if (/^\d+$/.test(host)) {
    const number = Number(host);
    if (Number.isSafeInteger(number) && number >= 0 && number <= 0xffffffff) return [(number >>> 24) & 255, (number >>> 16) & 255, (number >>> 8) & 255, number & 255];
  }
  const parts = host.split(".");
  const parsed = parts.map((part) => /^0x[0-9a-f]+$/i.test(part) ? Number.parseInt(part, 16) : /^\d+$/.test(part) ? Number(part) : NaN);
  if (parsed.some((part) => !Number.isInteger(part) || part < 0)) return null;
  if (parts.length === 4 && parsed.every((part) => part <= 255)) return parsed;
  if (parts.length === 3 && parsed[0] <= 255 && parsed[1] <= 255 && parsed[2] <= 0xffff) return [parsed[0], parsed[1], (parsed[2] >>> 8) & 255, parsed[2] & 255];
  if (parts.length === 2 && parsed[0] <= 255 && parsed[1] <= 0xffffff) return [parsed[0], (parsed[1] >>> 16) & 255, (parsed[1] >>> 8) & 255, parsed[1] & 255];
  return null;
}

function parseIpv6(value) {
  const host = normalizedHost(value);
  if (!host.includes(":")) return null;
  const halves = host.split("::");
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(":").filter(Boolean).map((part) => Number.parseInt(part, 16)) : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(":").filter(Boolean).map((part) => Number.parseInt(part, 16)) : [];
  if ([...left, ...right].some((part) => !Number.isInteger(part) || part < 0 || part > 0xffff)) return null;
  if (halves.length === 1 && left.length !== 8) return null;
  if (halves.length === 2 && left.length + right.length >= 8) return null;
  return halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill(0), ...right] : left;
}

function isPrivateHostLiteral(value) {
  const host = normalizedHost(value);
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host === "metadata.google.internal") return true;
  const ipv4 = parseIpv4(host);
  if (ipv4) {
    const [a, b] = ipv4;
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && [0, 168].includes(b)) || (a === 198 && (b === 18 || b === 19 || b === 51)) || (a === 203 && b === 0) || a >= 224;
  }
  if (host.includes(":")) {
    const groups = parseIpv6(host);
    if (!groups) return true;
    const first = groups[0];
    if (groups.every((part) => part === 0) || (groups.slice(0, 7).every((part) => part === 0) && groups[7] === 1)) return true;
    if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80 || (first & 0xff00) === 0xff00 || (first === 0x2001 && groups[1] === 0x0db8)) return true;
    if (groups.slice(0, 5).every((part) => part === 0) && groups[5] === 0xffff) {
      const mapped = [(groups[6] >>> 8) & 255, groups[6] & 255, (groups[7] >>> 8) & 255, groups[7] & 255];
      if (isPrivateHostLiteral(mapped.join("."))) return true;
    }
  }
  return false;
}

function randomBytes(size = 32) {
  const bytes = new Uint8Array(size);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

function base64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function sha256Text(value) {
  return sha256Hex(new TextEncoder().encode(String(value || "")));
}

async function passwordHash(password, salt) {
  if (!globalThis.crypto?.subtle) throw new Error("Le moteur cryptographique n’est pas disponible.");
  const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await globalThis.crypto.subtle.deriveBits({ name: "PBKDF2", salt: new TextEncoder().encode(salt), iterations: PASSWORD_ITERATIONS, hash: "SHA-256" }, key, 256);
  return sha256Hex(new Uint8Array(bits));
}

function constantTimeEqual(left, right) {
  const a = String(left || "");
  const b = String(right || "");
  let result = a.length ^ b.length;
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) result |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0);
  return result === 0;
}

function cookieValue(request, name) {
  const cookieHeader = String(request.headers.get("cookie") || "");
  for (const item of cookieHeader.split(";")) {
    const [key, ...rest] = item.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return "";
}

function sessionCookie(request, token, maxAge = SESSION_TTL_MS / 1000) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `blacktracer_session=${token}; Max-Age=${Math.max(0, Math.floor(maxAge))}; Path=/; HttpOnly; SameSite=Lax${secure}`;
}

function clearSessionCookie(request) {
  return sessionCookie(request, "", 0);
}

function normalizedEmail(value) {
  return String(value || "").trim().toLowerCase().slice(0, 254);
}

function envEmailList(value) {
  return new Set(String(value || "").split(",").map((item) => normalizedEmail(item)).filter(Boolean));
}

function roleForEmail(email, env) {
  const normalized = normalizedEmail(email);
  if (envEmailList(env?.BLACKTRACER_ADMIN_EMAILS).has(normalized)) return "admin";
  if (envEmailList(env?.BLACKTRACER_DEVELOPER_EMAILS).has(normalized)) return "developer";
  return "client";
}

function randomId(prefix) {
  const suffix = globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${prefix}-${suffix}`;
}

function historyTtlMs(env) {
  const days = Math.max(1, Math.min(Number(env?.BLACKTRACER_HISTORY_TTL_DAYS) || DEFAULT_HISTORY_TTL_DAYS, 365));
  return days * 24 * 60 * 60 * 1000;
}

function requestActor(request) {
  const ownerId = String(request.headers.get("oai-authenticated-user-id") || "").trim();
  const email = String(request.headers.get("oai-authenticated-user-email") || "").trim();
  const clientId = String(request.headers.get("x-blacktracer-client") || "").trim().slice(0, 160);
  const ip = String(request.headers.get("cf-connecting-ip") || "anonymous").split(",")[0].trim().slice(0, 120);
  return { ownerId, email, clientId, ip, authenticated: Boolean(ownerId), role: ownerId ? "client" : "anonymous", key: `${ownerId || "anonymous"}|${ip}` };
}

function agentTokenMatches(request, env) {
  const configured = String(env?.BLACKTRACER_AGENT_TOKEN || "");
  const supplied = String(request.headers.get("x-blacktracer-agent-token") || "");
  return Boolean(configured && supplied && configured === supplied);
}

function accessFailure(request, env, actor, options = {}) {
  if (options.agent && !agentTokenMatches(request, env)) return jsonResponse({ error: "Agent non authentifié." }, 401);
  if (env?.BLACKTRACER_REQUIRE_AUTH === "1" && !actor.authenticated && !agentTokenMatches(request, env)) {
    return jsonResponse({ error: "Connexion requise pour cette opération.", code: "AUTH_REQUIRED" }, 401, { "www-authenticate": "Session" });
  }
  if (options.write && env?.BLACKTRACER_WRITE_KEY && !actor.authenticated && !agentTokenMatches(request, env)) {
    const supplied = String(request.headers.get("x-blacktracer-key") || "");
    if (!supplied || supplied !== String(env.BLACKTRACER_WRITE_KEY)) return jsonResponse({ error: "Autorisation d’écriture requise." }, 403);
  }
  return null;
}

function rateLimitFailure(request, actor, env, bucket = "scan") {
  const limit = Math.max(1, Math.min(Number(env?.BLACKTRACER_RATE_LIMIT_PER_MINUTE) || DEFAULT_RATE_LIMIT_PER_MINUTE, 60));
  const key = bucket + "|" + (actor?.authenticated ? actor.key : `anonymous|${actor?.ip || "unknown"}`);
  const now = Date.now();
  const windowMs = 60_000;
  if (RATE_BUCKETS.size >= MAX_RATE_BUCKETS && !RATE_BUCKETS.has(key)) {
    const oldest = RATE_BUCKETS.keys().next().value;
    if (oldest) RATE_BUCKETS.delete(oldest);
  }
  const previous = RATE_BUCKETS.get(key) || [];
  const recent = previous.filter((timestamp) => now - timestamp < windowMs);
  if (recent.length >= limit) {
    RATE_BUCKETS.set(key, recent);
    const retryAfter = Math.max(1, Math.ceil((windowMs - (now - recent[0])) / 1000));
    return jsonResponse({ error: "Limite de requêtes atteinte.", bucket, retry_after_seconds: retryAfter }, 429, { "retry-after": String(retryAfter) });
  }
  recent.push(now);
  RATE_BUCKETS.set(key, recent);
  return null;
}

async function ensureD1Schema(env) {
  if (!env?.DB?.prepare) return false;
  if (!D1_SCHEMA_PROMISE) {
    D1_SCHEMA_PROMISE = (async () => {
      const statements = [
        `CREATE TABLE IF NOT EXISTS blacktracer_history (job_id TEXT PRIMARY KEY, owner_id TEXT, client_id TEXT, target_url TEXT NOT NULL, target_host TEXT, created_at TEXT NOT NULL, status TEXT NOT NULL, security_score INTEGER, report_json TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_history_owner ON blacktracer_history (owner_id, created_at)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_history_client ON blacktracer_history (client_id, created_at)`,
        `CREATE TABLE IF NOT EXISTS blacktracer_watchlist (watch_id TEXT PRIMARY KEY, owner_id TEXT, client_id TEXT, target_url TEXT NOT NULL, options_json TEXT NOT NULL, interval_hours INTEGER NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, next_run_at INTEGER NOT NULL, last_run_at INTEGER, last_job_id TEXT, last_fingerprint TEXT, last_status TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_watchlist_owner ON blacktracer_watchlist (owner_id, updated_at)`,
        `CREATE TABLE IF NOT EXISTS blacktracer_alerts (alert_id TEXT PRIMARY KEY, watch_id TEXT NOT NULL, job_id TEXT, kind TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL, delivered_at TEXT)`,
        `CREATE TABLE IF NOT EXISTS blacktracer_agent_jobs (agent_job_id TEXT PRIMARY KEY, owner_id TEXT, client_id TEXT, target_host TEXT NOT NULL, options_json TEXT NOT NULL, status TEXT NOT NULL, result_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_agent_jobs_status ON blacktracer_agent_jobs (status, created_at)`,
        `CREATE TABLE IF NOT EXISTS blacktracer_users (user_id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL, password_hash TEXT NOT NULL, password_salt TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'client', disabled INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, last_login_at TEXT)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_users_role ON blacktracer_users (role, created_at)`,
        `CREATE TABLE IF NOT EXISTS blacktracer_sessions (session_id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL, expires_at INTEGER NOT NULL)`,
        `CREATE INDEX IF NOT EXISTS idx_blacktracer_sessions_expiry ON blacktracer_sessions (expires_at)`,
      ];
      for (const statement of statements) await env.DB.prepare(statement).run();
      return true;
    })().catch(() => false);
  }
  const ready = await D1_SCHEMA_PROMISE;
  if (!ready) D1_SCHEMA_PROMISE = null;
  return ready;
}

async function readSessionActor(request, env) {
  const token = cookieValue(request, "blacktracer_session");
  if (!token || !env?.DB?.prepare || !(await ensureD1Schema(env))) return null;
  try {
    const tokenHash = await sha256Text(token);
    const row = await env.DB.prepare("SELECT s.user_id, s.expires_at, u.email, u.display_name, u.role FROM blacktracer_sessions s JOIN blacktracer_users u ON u.user_id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ? AND u.disabled = 0 LIMIT 1").bind(tokenHash, Date.now()).first();
    if (!row) return null;
    const effectiveRole = roleForEmail(row.email, env);
    if (effectiveRole !== (row.role || "client")) await env.DB.prepare("UPDATE blacktracer_users SET role = ? WHERE user_id = ?").bind(effectiveRole, row.user_id).run();
    return { ownerId: row.user_id, userId: row.user_id, email: row.email, displayName: row.display_name, role: effectiveRole, authenticated: true, authSource: "session" };
  } catch {
    return null;
  }
}

async function resolveActor(request, env) {
  const base = requestActor(request);
  const session = await readSessionActor(request, env);
  if (session) return { ...base, ...session, key: `${session.ownerId}|${base.ip}` };
  if (base.ownerId) return { ...base, authenticated: true, role: roleForEmail(base.email, env), authSource: "platform" };
  return base;
}

function roleFailure(actor, roles) {
  if (!actor?.authenticated) return jsonResponse({ error: "Connexion requise.", code: "AUTH_REQUIRED" }, 401, { "www-authenticate": "Session" });
  if (!roles.includes(actor.role)) return jsonResponse({ error: "Espace non autorisé pour ce rôle.", code: "ROLE_REQUIRED", required_roles: roles }, 403);
  return null;
}

function authUserDto(actor) {
  if (!actor?.authenticated) return null;
  return { id: actor.ownerId || actor.userId || "platform-user", email: actor.email || "", name: actor.displayName || actor.email || "Utilisateur", role: actor.role || "client", source: actor.authSource || "platform" };
}

async function createSession(userId, request, env) {
  if (!(await ensureD1Schema(env))) throw new Error("Le stockage des comptes est indisponible.");
  const token = base64Url(randomBytes(32));
  const sessionId = randomId("session");
  const createdAt = nowIso();
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const tokenHash = await sha256Text(token);
  await env.DB.prepare("INSERT INTO blacktracer_sessions (session_id, user_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)").bind(sessionId, userId, tokenHash, createdAt, expiresAt).run();
  return { token, expiresAt, cookie: sessionCookie(request, token) };
}

function validateCredentials(email, password) {
  const normalized = normalizedEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return "Adresse e-mail invalide.";
  if (String(password || "").length < 12) return "Le mot de passe doit contenir au moins 12 caractères.";
  return "";
}

function reportFingerprint(report) {
  const targets = (report?.targets || []).map((target) => ({
    host: target.target_host,
    technologies: (target.technologies || []).map((item) => `${item.name}|${item.version || ""}`).sort(),
    security: { score: target.security?.score, grade: target.security?.grade },
  })).sort((left, right) => String(left.host).localeCompare(String(right.host)));
  return JSON.stringify({
    targets,
    subdomains: [...(report?.subdomains || [])].sort(),
    dns: (report?.dns_records || []).map((item) => `${item.host}|${item.type}|${item.value}`).sort(),
    historical_dns: (report?.historical_dns || []).map((item) => `${item.host}|${item.type}|${item.value}|${item.first_seen || ""}|${item.last_seen || ""}`).sort(),
    ports: (report?.port_scan?.open || []).map((item) => `${item.host}|${item.port}|${item.scheme}|${item.service || ""}`).sort(),
  });
}

function setDiff(left = [], right = []) {
  const a = new Set(left);
  const b = new Set(right);
  return { added: [...b].filter((item) => !a.has(item)).slice(0, 100), removed: [...a].filter((item) => !b.has(item)).slice(0, 100) };
}

function compareReports(previous, current) {
  const tech = (report) => (report?.targets || []).flatMap((target) => (target.technologies || []).map((item) => `${item.name}|${item.version || ""}`));
  const dns = (report) => (report?.dns_records || []).map((item) => `${item.host}|${item.type}|${item.value}`);
  const historicalDns = (report) => (report?.historical_dns || []).map((item) => `${item.host}|${item.type}|${item.value}|${item.first_seen || ""}|${item.last_seen || ""}`);
  const ports = (report) => (report?.port_scan?.open || []).map((item) => `${item.host}|${item.port}|${item.scheme}|${item.service || ""}`);
  const previousScore = previous?.targets?.[0]?.security?.score ?? null;
  const currentScore = current?.targets?.[0]?.security?.score ?? null;
  return {
    changed: reportFingerprint(previous) !== reportFingerprint(current),
    technologies: setDiff(tech(previous), tech(current)),
    subdomains: setDiff(previous?.subdomains || [], current?.subdomains || []),
    dns: setDiff(dns(previous), dns(current)),
    historical_dns: setDiff(historicalDns(previous), historicalDns(current)),
    ports: setDiff(ports(previous), ports(current)),
    security_score_delta: previousScore == null || currentScore == null ? null : currentScore - previousScore,
  };
}

async function hmacSha256Hex(secret, value) {
  if (!globalThis.crypto?.subtle) return "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function sendWatchWebhook(watch, payload, env) {
  const endpoint = String(env?.BLACKTRACER_WEBHOOK_URL || "").trim();
  const secret = String(env?.BLACKTRACER_WEBHOOK_SECRET || "");
  if (!endpoint || !secret) return { status: "not_configured" };
  try {
    const parsed = new URL(endpoint);
    if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error("Webhook HTTP(S) requis");
    const body = JSON.stringify(payload);
    const signature = await hmacSha256Hex(secret, body);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(parsed.toString(), { method: "POST", signal: controller.signal, headers: { "content-type": "application/json", "user-agent": "BlackTracer-Monitor/1.0", "x-blacktracer-signature": "sha256=" + signature }, body });
      return { status: response.ok ? "delivered" : "failed", http_status: response.status, watch_id: watch?.watch_id };
    } finally {
      clearTimeout(timer);
    }
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : "Webhook indisponible", watch_id: watch?.watch_id };
  }
}

async function runWatchlist(watch, env, actor) {
  const previous = watch?.last_job_id ? (await readD1Report(watch.last_job_id, env)) || (await readHistoryReport(watch.last_job_id, env)) : null;
  let options = {};
  try { options = JSON.parse(watch?.options_json || "{}"); } catch { options = {}; }
  const runActor = { ownerId: watch?.owner_id || actor?.ownerId || "", clientId: watch?.client_id || actor?.clientId || "" };
  const report = await analyzeTarget(watch.target_url, { ...options, authorized: true }, null, env, runActor);
  const diff = compareReports(previous, report);
  const now = Date.now();
  const intervalHours = Math.max(1, Math.min(Number(watch.interval_hours) || 24, 24 * 7));
  const nextRun = now + intervalHours * 60 * 60 * 1000;
  let webhook = { status: "not_configured" };
  if (env?.DB?.prepare && await ensureD1Schema(env)) {
    await env.DB.prepare("UPDATE blacktracer_watchlist SET next_run_at = ?, last_run_at = ?, last_job_id = ?, last_fingerprint = ?, last_status = ?, updated_at = ? WHERE watch_id = ?")
      .bind(nextRun, now, report.job_id, reportFingerprint(report), report.status || "complete", nowIso(), watch.watch_id)
      .run();
    if (diff.changed) {
      const payload = { event: "blacktracer.surface.changed", watch_id: watch.watch_id, job_id: report.job_id, target_url: report.target_url, generated_at: nowIso(), diff };
      webhook = await sendWatchWebhook(watch, payload, env);
      await env.DB.prepare("INSERT OR REPLACE INTO blacktracer_alerts (alert_id, watch_id, job_id, kind, payload_json, created_at, delivered_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
        .bind(randomId("alert"), watch.watch_id, report.job_id, "surface.changed", JSON.stringify({ diff, webhook }), nowIso(), webhook.status === "delivered" ? nowIso() : null)
        .run();
    }
  }
  return { watch_id: watch.watch_id, report, diff, webhook, next_run_at: nextRun };
}

function cacheKey(jobId) {
  return new Request("https://blacktracer-cache.invalid/api/technology/jobs/" + encodeURIComponent(jobId));
}

async function cacheReport(report) {
  try {
    const cache = globalThis.caches?.default;
    if (!cache || !report?.job_id) return false;
    await cache.put(cacheKey(report.job_id), new Response(JSON.stringify(report), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store", "x-content-type-options": "nosniff" },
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

async function saveD1Report(report, env, actor = null) {
  try {
    if (!env?.DB?.prepare || !report?.job_id) return false;
    const expiresAt = Date.now() + historyTtlMs(env);
    await env.DB.prepare("INSERT OR REPLACE INTO blacktracer_jobs (job_id, target_url, created_at, report_json, expires_at) VALUES (?, ?, ?, ?, ?)")
      .bind(report.job_id, report.target_url, report.created_at, JSON.stringify(report), expiresAt)
      .run();
    if (await ensureD1Schema(env)) {
      await env.DB.prepare("INSERT OR REPLACE INTO blacktracer_history (job_id, owner_id, client_id, target_url, target_host, created_at, status, security_score, report_json, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(report.job_id, actor?.ownerId || null, actor?.clientId || null, report.target_url, report.target_host, report.created_at, report.status || "complete", report.stats?.security_score ?? report.targets?.[0]?.security?.score ?? null, JSON.stringify(report), expiresAt)
        .run();
    }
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

async function readHistoryReport(jobId, env) {
  if (!env?.DB?.prepare || !jobId) return null;
  try {
    await ensureD1Schema(env);
    const row = await env.DB.prepare("SELECT report_json, expires_at FROM blacktracer_history WHERE job_id = ? LIMIT 1").bind(jobId).first();
    if (!row || Number(row.expires_at || 0) < Date.now()) return null;
    return JSON.parse(row.report_json);
  } catch {
    return null;
  }
}

async function readHistoryRows(env, actor, limit = MAX_HISTORY_ROWS) {
  if (!env?.DB?.prepare || !actor?.authenticated || (!actor?.ownerId && !actor?.clientId)) return [];
  try {
    if (!(await ensureD1Schema(env))) return [];
    const bounded = Math.max(1, Math.min(Number(limit) || MAX_HISTORY_ROWS, MAX_HISTORY_ROWS));
    const column = actor.ownerId ? "owner_id" : "client_id";
    const value = actor.ownerId || actor.clientId;
    const rows = await env.DB.prepare(`SELECT job_id, target_url, target_host, created_at, status, security_score, expires_at FROM blacktracer_history WHERE ${column} = ? AND expires_at >= ? ORDER BY created_at DESC LIMIT ${bounded}`).bind(value, Date.now()).all();
    return Array.isArray(rows?.results) ? rows.results : [];
  } catch {
    return [];
  }
}

async function readWatchlistRows(env, actor) {
  if (!env?.DB?.prepare || !actor?.authenticated || (!actor?.ownerId && !actor?.clientId)) return [];
  try {
    if (!(await ensureD1Schema(env))) return [];
    const column = actor.ownerId ? "owner_id" : "client_id";
    const value = actor.ownerId || actor.clientId;
    const rows = await env.DB.prepare(`SELECT watch_id, target_url, interval_hours, enabled, next_run_at, last_run_at, last_job_id, last_status, created_at, updated_at FROM blacktracer_watchlist WHERE ${column} = ? ORDER BY updated_at DESC LIMIT ${MAX_WATCHLIST_ROWS}`).bind(value).all();
    return Array.isArray(rows?.results) ? rows.results : [];
  } catch {
    return [];
  }
}

async function readWatchlistRow(watchId, env) {
  if (!env?.DB?.prepare || !watchId) return null;
  try {
    if (!(await ensureD1Schema(env))) return null;
    return await env.DB.prepare("SELECT * FROM blacktracer_watchlist WHERE watch_id = ? LIMIT 1").bind(watchId).first();
  } catch {
    return null;
  }
}

function watchMatchesActor(watch, actor, request, env) {
  if (agentTokenMatches(request, env)) return true;
  if (!actor?.authenticated) return false;
  if (watch?.owner_id) return Boolean(actor?.ownerId && actor.ownerId === watch.owner_id);
  return Boolean(actor?.clientId && watch?.client_id && actor.clientId === watch.client_id);
}

function sanitizeWatchOptions(payload) {
  return {
    authorized: true,
    active_mode: payload?.active_mode !== false,
    port_scan: payload?.port_scan === true,
    include_assets: payload?.include_assets !== false,
    include_subdomains: payload?.include_subdomains !== false,
    include_dns: payload?.include_dns !== false,
    include_public_artifacts: payload?.include_public_artifacts !== false,
    subdomain_limit: Math.max(1, Math.min(Number(payload?.subdomain_limit) || MAX_PASSIVE_SUBDOMAINS, MAX_PASSIVE_SUBDOMAINS)),
  };
}

async function fetchLimitedText(sourceUrl, options = {}) {
  const startedMs = perfClock();
  const timeoutMs = Number(options.timeoutMs) || 8000;
  const maxBytes = Number(options.maxBytes) || MAX_PASSIVE_BYTES;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchWithPublicRedirects(sourceUrl, {
      method: options.method || "GET",
      signal: controller.signal,
      headers: {
        accept: options.accept || "text/plain,text/html,application/javascript,text/css,application/json;q=0.9,*/*;q=0.1",
        "user-agent": options.userAgent || "BlackTracer-Technology-Map/2.5 authorized-public-read",
        ...(options.headers || {}),
      },
    }, { userControlled: options.userControlled === true, maxHops: MAX_REDIRECT_HOPS });
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    const text = await response.text();
    if (text.length > maxBytes) throw new Error("Réponse publique trop volumineuse");
    return { response, text, duration_ms: roundMs(perfClock() - startedMs) };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchLimitedBytes(sourceUrl, options = {}) {
  const startedMs = perfClock();
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const maxBytes = Number(options.maxBytes) || 300_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchWithPublicRedirects(sourceUrl, {
      method: options.method || "GET",
      signal: controller.signal,
      headers: {
        accept: options.accept || "*/*",
        "user-agent": options.userAgent || "BlackTracer-Technology-Map/2.5 authorized-public-read",
        ...(options.headers || {}),
      },
    }, { userControlled: options.userControlled === true, maxHops: MAX_REDIRECT_HOPS });
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength && contentLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new Error("Réponse publique trop volumineuse");
    return { response, bytes, duration_ms: roundMs(perfClock() - startedMs) };
  } finally {
    clearTimeout(timer);
  }
}

async function requestMetadata(sourceUrl, method, options = {}) {
  const startedMs = perfClock();
  const timeoutMs = Number(options.timeoutMs) || 5000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (options.userControlled === true) await assertPublicTarget(sourceUrl, { resolveDns: true, timeoutMs: timeoutMs });
    const response = await fetch(sourceUrl, {
      method,
      redirect: options.redirect || "manual",
      signal: controller.signal,
      headers: {
        accept: options.accept || "*/*",
        "user-agent": "BlackTracer-Technology-Map/2.5 authorized-active-check",
        ...(options.headers || {}),
      },
    });
    return { response, headers: headersObject(response), duration_ms: roundMs(perfClock() - startedMs) };
  } finally {
    clearTimeout(timer);
  }
}

async function resolvePublicHost(host, timeoutMs = 3000) {
  const normalized = normalizedHost(host);
  if (isPrivateHostLiteral(normalized)) throw new Error("La cible résout vers une adresse locale, privée ou réservée.");
  if (parseIpv4(normalized) || normalized.includes(":")) return;
  const cachedUntil = PUBLIC_DNS_CACHE.get(normalized) || 0;
  if (cachedUntil > Date.now()) return;
  const types = ["A", "AAAA"];
  const answers = await Promise.allSettled(types.map(async (type) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(`https://dns.google/resolve?name=${encodeURIComponent(normalized)}&type=${type}`, { headers: { accept: "application/dns-json" }, signal: controller.signal });
      if (!response.ok) return [];
      const payload = await response.json();
      return (Array.isArray(payload?.Answer) ? payload.Answer : []).filter((item) => item.type === (type === "A" ? 1 : 28)).map((item) => String(item.data || "").replace(/^"|"$/g, "").replace(/\.$/, ""));
    } finally {
      clearTimeout(timer);
    }
  }));
  const addresses = answers.flatMap((result) => result.status === "fulfilled" ? result.value : []);
  if (!addresses.length) throw new Error("La cible ne possède pas de résolution DNS publique exploitable.");
  if (addresses.some((address) => isPrivateHostLiteral(address))) throw new Error("La cible résout vers une adresse locale, privée ou réservée.");
  PUBLIC_DNS_CACHE.set(normalized, Date.now() + 60_000);
  if (PUBLIC_DNS_CACHE.size > 2000) PUBLIC_DNS_CACHE.delete(PUBLIC_DNS_CACHE.keys().next().value);
}

async function assertPublicTarget(sourceUrl, options = {}) {
  const parsed = new URL(sourceUrl);
  if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error("URL publique HTTP(S) invalide.");
  if (isPrivateHostLiteral(parsed.hostname)) throw new Error("Les cibles locales, privées ou réservées sont refusées.");
  if (options.resolveDns !== false) await resolvePublicHost(parsed.hostname, Number(options.timeoutMs) || 3000);
  return parsed;
}

async function fetchWithPublicRedirects(sourceUrl, init, options = {}) {
  let current = sourceUrl;
  const maxHops = Math.max(0, Math.min(Number(options.maxHops) || MAX_REDIRECT_HOPS, MAX_REDIRECT_HOPS));
  for (let hop = 0; hop <= maxHops; hop += 1) {
    if (options.userControlled === true) await assertPublicTarget(current, { resolveDns: true, timeoutMs: 2500 });
    const response = await fetch(current, { ...init, redirect: "manual" });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    if (!location) return response;
    if (hop >= maxHops) throw new Error("Trop de redirections publiques.");
    const next = new URL(location, current);
    next.hash = "";
    if (!["http:", "https:"].includes(next.protocol) || next.username || next.password) throw new Error("Redirection non sûre refusée.");
    current = next.toString();
  }
  throw new Error("Chaîne de redirections non sûre.");
}

async function traceRedirects(startUrl) {
  const startedMs = perfClock();
  const chain = [];
  const initial = new URL(startUrl);
  let current = startUrl;
  let firstHead = null;
  for (let index = 0; index < MAX_REDIRECT_HOPS; index += 1) {
    try {
      const meta = await requestMetadata(current, "HEAD", { timeoutMs: 5000, redirect: "manual", userControlled: true });
      const status = meta.response.status;
      const location = meta.headers.location || "";
      if (!firstHead) firstHead = { status, headers: meta.headers, url: current, duration_ms: meta.duration_ms };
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
  return { chain, firstHead, duration_ms: roundMs(perfClock() - startedMs) };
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
  const startedMs = perfClock();
  const faviconUrl = new URL("/favicon.ico", pageUrl).toString();
  try {
    const result = await fetchLimitedBytes(faviconUrl, { timeoutMs: 5000, maxBytes: 256_000, accept: "image/ico,image/png,image/svg+xml,*/*;q=0.1", userControlled: true });
    return {
      url: faviconUrl,
      status: result.response.status,
      content_type: result.response.headers.get("content-type") || "non exposé",
      size: result.bytes.byteLength,
      sha256: result.response.ok ? await sha256Hex(result.bytes) : "",
      duration_ms: roundMs(perfClock() - startedMs),
    };
  } catch (error) {
    return { url: faviconUrl, status: null, content_type: "non lu", size: 0, sha256: "", duration_ms: roundMs(perfClock() - startedMs), error: error instanceof Error ? error.message : "Favicon inaccessible" };
  }
}

async function runActiveHttpChecks(pageUrl, html, headers, assets, artifacts, timings = {}) {
  const startedMs = perfClock();
  const [redirects, optionsProbe, favicon] = await Promise.all([
    traceRedirects(pageUrl),
    (async () => {
      try {
        const result = await requestMetadata(pageUrl, "OPTIONS", { timeoutMs: 5000, redirect: "manual", userControlled: true });
        return { status: result.response.status, allow: result.headers.allow || "", access_control_allow_origin: result.headers["access-control-allow-origin"] || "", access_control_allow_methods: result.headers["access-control-allow-methods"] || "", duration_ms: result.duration_ms };
      } catch (error) {
        return { status: null, error: error instanceof Error ? error.message : "OPTIONS indisponible", duration_ms: 0 };
      }
    })(),
    scanFavicon(pageUrl),
  ]);
  const entryPointStartedMs = perfClock();
  const entryPoints = extractEntryPoints(pageUrl, html, assets);
  const entryPointDuration = roundMs(perfClock() - entryPointStartedMs);
  const successfulArtifacts = (artifacts || []).filter((item) => item.status >= 200 && item.status < 400).length;
  const results = [
    { id: "http-get", status: "complete", count: 1, duration_ms: timings.rootFetchDuration || 0, detail: "Réponse GET racine reçue." },
    { id: "http-head", status: redirects.firstHead ? "complete" : "unavailable", count: redirects.firstHead ? 1 : 0, duration_ms: redirects.firstHead?.duration_ms || 0, detail: redirects.firstHead ? "Métadonnées HEAD reçues." : "HEAD indisponible." },
    { id: "http-options", status: optionsProbe.status != null ? "complete" : "unavailable", count: optionsProbe.status != null ? 1 : 0, duration_ms: optionsProbe.duration_ms || 0, detail: optionsProbe.status != null ? "OPTIONS reçu; Allow/CORS enregistrés sans exécuter d’action." : optionsProbe.error },
    { id: "redirect-chain", status: redirects.chain.length ? "complete" : "unavailable", count: redirects.chain.length, duration_ms: redirects.duration_ms, detail: redirects.chain.length + " hop(s) HEAD observé(s)." },
    { id: "headers-fingerprint", status: "complete", count: Object.keys(headers || {}).length, duration_ms: timings.headersDuration || 0, detail: "En-têtes, cookies et marqueurs CDN recoupés." },
    { id: "same-origin-assets", status: "complete", count: (assets || []).filter((asset) => asset.analyzed).length, duration_ms: timings.assetsDuration || 0, detail: "Ressources same-origin analysées." },
    { id: "linked-entry-points", status: "complete", count: entryPoints.length, duration_ms: entryPointDuration, detail: "Chemins explicitement visibles, sans wordlist ni brute-force." },
    { id: "standard-endpoints", status: "complete", count: successfulArtifacts, duration_ms: timings.artifactsDuration || 0, detail: successfulArtifacts + " endpoint(s) public(s) accessible(s)." },
    { id: "favicon-fingerprint", status: favicon.status >= 200 && favicon.status < 400 ? "complete" : "limited", count: favicon.status >= 200 && favicon.status < 400 ? 1 : 0, duration_ms: favicon.duration_ms || 0, detail: favicon.status ? "HTTP " + favicon.status + "; empreinte conservée sans contenu." : favicon.error },
    { id: "tls-posture", status: "complete", count: 1, duration_ms: timings.tlsDuration || 0, detail: new URL(pageUrl).protocol === "https:" ? "HTTPS public observé." : "HTTP sans TLS." },
  ];
  return { results, redirects: redirects.chain, head: redirects.firstHead, options: optionsProbe, entryPoints, favicon, duration_ms: roundMs(perfClock() - startedMs) };
}

function publicProbeHost(host) {
  const value = normalizedHost(host);
  return Boolean(value && !isPrivateHostLiteral(value));
}

function normalizeFuzzPath(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.length > 160 || raw.includes("\\") || /[\u0000-\u001f\u007f]/.test(raw)) return null;
  const path = raw.startsWith("/") ? raw : "/" + raw;
  if (path.includes("//") || path.includes("..") || path.includes("?") || path.includes("#")) return null;
  return path;
}

async function runSafeContentFuzzing(targetUrl, requestedPaths = []) {
  const startedMs = perfClock();
  const base = await assertPublicTarget(targetUrl, { resolveDns: true, timeoutMs: 3000 });
  base.hash = "";
  base.search = "";
  const sourcePaths = Array.isArray(requestedPaths) && requestedPaths.length ? requestedPaths : DEFAULT_FUZZ_PATHS;
  const paths = [...new Set(sourcePaths.map(normalizeFuzzPath).filter(Boolean))].slice(0, MAX_FUZZ_CASES);
  const requestCase = async (candidate) => {
    const caseStartedMs = perfClock();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FUZZ_TIMEOUT_MS);
    try {
      const response = await fetch(candidate, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          accept: "text/html,application/json,text/plain;q=0.9,*/*;q=0.1",
          "user-agent": "BlackTracer-Safe-Fuzzer/1.1 authorized-discovery",
        },
      });
      const contentLength = Number(response.headers.get("content-length") || 0);
      const body = contentLength && contentLength <= MAX_FUZZ_RESPONSE_BYTES ? await response.text() : "";
      return { status: response.status, content_type: response.headers.get("content-type") || "", content_length: contentLength || body.length || null, location: response.headers.get("location") || null, duration_ms: roundMs(perfClock() - caseStartedMs) };
    } finally {
      clearTimeout(timer);
    }
  };
  let baseline = null;
  try { baseline = await requestCase(base.toString()); } catch { baseline = null; }
  const results = [];
  for (const path of paths) {
    const candidate = new URL(base.toString());
    candidate.pathname = path;
    const caseStartedMs = perfClock();
    try {
      const response = await requestCase(candidate.toString());
      const state = response.status >= 200 && response.status < 300 ? "found" : response.status === 401 || response.status === 403 ? "protected" : response.status >= 300 && response.status < 400 ? "redirect" : "not_found_or_error";
      const sizeDelta = baseline?.content_length != null && response.content_length != null ? Math.abs(response.content_length - baseline.content_length) : 0;
      const baselineDiff = Boolean(baseline && response.status !== 404 && (response.status !== baseline.status || response.content_type !== baseline.content_type || sizeDelta > 1024));
      const anomaly = state === "found" || state === "protected" || state === "redirect" || response.status >= 500 || baselineDiff;
      results.push({
        path,
        url: candidate.toString(),
        ...response,
        state,
        anomaly,
        comparison: baseline ? { baseline_status: baseline.status, baseline_content_type: baseline.content_type, size_delta: sizeDelta } : null,
        duration_ms: roundMs(perfClock() - caseStartedMs),
      });
    } catch (error) {
      results.push({ path, url: candidate.toString(), status: null, state: "unreachable", error: error instanceof Error ? error.message : "Requête indisponible", duration_ms: roundMs(perfClock() - caseStartedMs) });
    }
  }
  const anomalies = results.filter((item) => item.anomaly);
  return {
    job_id: randomId("fuzz"),
    target_url: base.toString(),
    mode: "Fuzzing de contenu borné · GET uniquement",
    authorization: "Périmètre auto-déclaré par l’utilisateur; dictionnaire limité, sans identifiants, payloads d’injection ni modification de données.",
    baseline: baseline ? { status: baseline.status, content_type: baseline.content_type, content_length: baseline.content_length } : null,
    limits: { max_cases: MAX_FUZZ_CASES, timeout_ms: FUZZ_TIMEOUT_MS, max_response_bytes: MAX_FUZZ_RESPONSE_BYTES, method: "GET", concurrency: 1 },
    cases: results,
    summary: { tested: results.length, found: results.filter((item) => item.state === "found").length, protected: results.filter((item) => item.state === "protected").length, redirects: results.filter((item) => item.state === "redirect").length, anomalies: anomalies.length },
    recommendations: anomalies.length ? ["Examiner manuellement les chemins marqués anomaly.", "Vérifier les contrôles d’accès sur les réponses 2xx, 401 et 403.", "Confirmer qu’aucune information sensible n’est exposée par les endpoints découverts."] : ["Aucun chemin atypique détecté par comparaison avec la réponse de référence."],
    duration_ms: roundMs(perfClock() - startedMs),
    generated_at: nowIso(),
  };
}

async function scanCommonWebPorts(targets) {
  const startedMs = perfClock();
  const selectedTargets = (targets || []).slice(0, MAX_PORT_TARGETS);
  const probes = await Promise.all(selectedTargets.flatMap((target) => ACTIVE_WEB_PORTS.map(async (port) => {
    const probeStartedMs = perfClock();
    const base = new URL(target.target_url);
    const scheme = port === 443 || port === 8443 ? "https:" : "http:";
    base.protocol = scheme;
    base.port = String(port);
    base.pathname = "/";
    base.search = "";
    base.hash = "";
    const url = base.toString();
    try {
      const result = await requestMetadata(url, "HEAD", { timeoutMs: 2500, redirect: "manual", userControlled: true });
      return { target_url: target.target_url, host: base.hostname, port, scheme: scheme.slice(0, -1), url, state: "open", reachability: result.response.status >= 500 ? "edge_or_proxy_response" : "http_endpoint_or_redirect", service: result.headers.server || scheme.slice(0, -1).toUpperCase(), http_status: result.response.status, server: result.headers.server || "", content_type: result.headers["content-type"] || "", duration_ms: result.duration_ms };
    } catch (error) {
      return { target_url: target.target_url, host: base.hostname, port, scheme: scheme.slice(0, -1), url, state: "closed_or_filtered", reachability: "no_http_response", service: "unknown", http_status: null, duration_ms: roundMs(perfClock() - probeStartedMs), error: error instanceof Error ? error.message : "Service inaccessible" };
    }
  })));
  return { status: "complete", ports: ACTIVE_WEB_PORTS, targets: selectedTargets.map((target) => target.target_url), probes, open: probes.filter((probe) => probe.state === "open"), duration_ms: roundMs(perfClock() - startedMs) };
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
  const startedMs = perfClock();
  const resources = extractSameOriginResources(pageUrl, html, maxAssets);
  const aggregate = { nodes: [], evidence: [] };
  const assets = await Promise.all(resources.map(async (resource) => {
    const assetStartedMs = perfClock();
    try {
      const result = await fetchLimitedText(resource.url, {
        timeoutMs: 6000,
        maxBytes: MAX_ASSET_BYTES,
        userControlled: true,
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
        duration_ms: roundMs(perfClock() - assetStartedMs),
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
        duration_ms: roundMs(perfClock() - assetStartedMs),
        error: error instanceof Error ? error.message : "Ressource inaccessible",
      };
    }
  }));
  return { assets, detection: aggregate, duration_ms: roundMs(perfClock() - startedMs) };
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
  const startedMs = perfClock();
  const urls = publicArtifactUrls(pageUrl, assets, maxArtifacts);
  const aggregate = { nodes: [], evidence: [] };
  const collected = await Promise.all(urls.map(async (artifactUrl) => {
    const artifactStartedMs = perfClock();
    const pathname = new URL(artifactUrl).pathname;
    const sourceMap = /\.map(?:$|[?#])/i.test(artifactUrl);
    try {
      const result = await fetchLimitedText(artifactUrl, {
        timeoutMs: 5000,
        maxBytes: MAX_ARTIFACT_BYTES,
        userControlled: true,
        accept: "text/plain,text/html,application/json,application/manifest+json,application/xml;q=0.9,*/*;q=0.1",
      });
      const responseHeaders = headersObject(result.response);
      const contentType = responseHeaders["content-type"] || "";
      return {
        artifact: {
          url: artifactUrl,
          path: pathname,
          kind: sourceMap ? "source-map" : pathname === "/.well-known/security.txt" ? "security.txt" : pathname.split("/").pop() || "artifact",
          status: result.response.status,
          content_type: contentType || "non exposé",
          size: result.text.length,
          public: true,
          duration_ms: roundMs(perfClock() - artifactStartedMs),
        },
        detection: result.response.ok ? detectTechnologies(artifactUrl, result.text, responseHeaders) : { nodes: [], evidence: [] },
      };
    } catch (error) {
      return {
        artifact: {
          url: artifactUrl,
          path: pathname,
          kind: sourceMap ? "source-map" : pathname.split("/").pop() || "artifact",
          status: null,
          content_type: "non lu",
          size: 0,
          public: false,
          duration_ms: roundMs(perfClock() - artifactStartedMs),
          error: error instanceof Error ? error.message : "Artefact inaccessible",
        },
        detection: { nodes: [], evidence: [] },
      };
    }
  }));
  const artifacts = collected.map((item) => item.artifact);
  for (const item of collected) mergeDetection(aggregate, item.detection);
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
    duration_ms: roundMs(perfClock() - startedMs),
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
    historical_dns_records: Array.isArray(surface.historicalDns) ? surface.historicalDns.length : 0,
    passive_sources: Array.isArray(surface.passiveSources) ? surface.passiveSources.length : 0,
    passive_source_results: Array.isArray(surface.sourceResults) ? surface.sourceResults.length : 0,
    performance_ms: Number(extra.performanceMs) || 0,
    performance_functions: Number(extra.performanceFunctions) || 0,
    performance_stages: Number(extra.performanceStages) || 0,
    slowest_operation_ms: Number(extra.slowestOperationMs) || 0,
    configured_sources: Number(extra.configuredSources) || 0,
    results_returned: Number(extra.resultsReturned) || 0,
  };
}

function activeRequestCount(results = []) {
  const requestMethods = new Set(["http-get", "http-head", "http-options", "redirect-chain", "favicon-fingerprint", "web-port-probe"]);
  return results.filter((item) => requestMethods.has(item.id)).reduce((sum, item) => sum + (item.count || 0), 0);
}

function configForEnv(env, actor = null) {
  const ai = aiRuntimeConfig(env);
  const advancedPassiveSources = [
    { id: "hackertarget-hostsearch", name: "HackerTarget Hostsearch", method: "Passive DNS CSV", description: "Source passive publique bornée.", optional: true, requires_key: null },
    { id: "rapiddns-subdomains", name: "RapidDNS", method: "Passive DNS HTML", description: "Source passive publique bornée.", optional: true, requires_key: null },
    { id: "robtex-passive-dns", name: "Robtex", method: "Passive DNS JSON", description: "Source passive publique bornée.", optional: true, requires_key: null },
    { id: "subdomain-center", name: "Subdomain Center", method: "Passive DNS JSON", description: "Source passive publique bornée.", optional: true, requires_key: null },
    { id: "securitytrails-dns-history", name: "SecurityTrails DNS history", method: "Historical DNS API", description: "Historique DNS A/AAAA opt-in pour maîtriser le quota API.", optional: true, requires_key: "SECURITYTRAILS_API_KEY", enabled_by: "BLACKTRACER_SECURITYTRAILS_HISTORY" },
    { id: "subevil-anubis", name: "SubEvil · Anubis", method: "Passive subdomain API", description: "Connecteur passif inspiré de SubEvil, désactivé sans opt-in serveur.", optional: true, requires_key: null, enabled_by: "BLACKTRACER_SUBEVIL_PASSIVE" },
    { id: "subevil-bufferover", name: "SubEvil · BufferOver DNS", method: "Passive DNS API", description: "Observations DNS publiques inspirées du module BufferOver de SubEvil.", optional: true, requires_key: null, enabled_by: "BLACKTRACER_SUBEVIL_PASSIVE" },
    { id: "subevil-tls-bufferover", name: "SubEvil · TLS BufferOver", method: "Passive TLS/DNS API", description: "Observations TLS/DNS publiques inspirées du module TLS BufferOver de SubEvil.", optional: true, requires_key: null, enabled_by: "BLACKTRACER_SUBEVIL_PASSIVE" },
    { id: "subevil-threatminer", name: "SubEvil · ThreatMiner", method: "Passive domain API", description: "Relations de domaine publiques inspirées du module ThreatMiner de SubEvil.", optional: true, requires_key: null, enabled_by: "BLACKTRACER_SUBEVIL_PASSIVE" },
  ];
  return {
    ...CONFIG,
    sources: [...(CONFIG.sources || []), ...advancedPassiveSources].map((source) => ({
      ...source,
      configured: (source.requires_key ? Boolean(env?.[source.requires_key]) : true) && (!source.enabled_by || env?.[source.enabled_by] === "1"),
    })),
    ai: {
      configured: ai.enabled,
      provider: ai.provider || "heuristic",
      model: ai.model,
      mode: ai.enabled ? "llm" : "heuristic",
      capabilities: ["evidence-summary", "priority-triage", "defensive-recommendations"],
    },
    history: {
      enabled: Boolean(env?.DB?.prepare),
      retention_days: Math.max(1, Math.min(Number(env?.BLACKTRACER_HISTORY_TTL_DAYS) || DEFAULT_HISTORY_TTL_DAYS, 365)),
      signed_in: Boolean(actor?.authenticated),
    },
    monitoring: {
      watchlist: Boolean(env?.DB?.prepare),
      webhook: Boolean(env?.BLACKTRACER_WEBHOOK_URL),
      scheduler: Boolean(env?.BLACKTRACER_SCHEDULER_KEY),
    },
    authentication: {
      required_for_scans: env?.BLACKTRACER_REQUIRE_AUTH === "1",
      signed_in: Boolean(actor?.authenticated),
      account_mode: true,
      roles: ["client", "developer", "admin"],
      session_ttl_days: SESSION_TTL_MS / (24 * 60 * 60 * 1000),
      sign_in_path: "/",
      user: authUserDto(actor),
    },
    agent: {
      configured: Boolean(env?.BLACKTRACER_AGENT_TOKEN),
      capabilities: ["tcp-connect-all-ports", "service-banner-observation", "udp-best-effort"],
      vulnerability_mode: "passive-only",
    },
  };
}

function aiRuntimeConfig(env) {
  const provider = String(env?.BLACKTRACER_AI_PROVIDER || env?.AI_PROVIDER || "").trim().toLowerCase();
  const baseUrl = String(env?.BLACKTRACER_AI_BASE_URL || env?.AI_BASE_URL || "").trim();
  const apiKey = String(env?.BLACKTRACER_AI_API_KEY || env?.AI_API_KEY || env?.OPENAI_API_KEY || "").trim();
  const model = String(env?.BLACKTRACER_AI_MODEL || env?.AI_MODEL || (provider === "ollama" ? "llama3.2" : "gpt-4o-mini")).trim();
  const localProvider = new Set(["ollama", "lmstudio", "vllm", "local", "custom"]);
  const enabled = Boolean(apiKey || (baseUrl && localProvider.has(provider)));
  return { provider: provider || (baseUrl ? "custom" : "heuristic"), baseUrl, apiKey, model, enabled };
}

function truncateText(value, max = 1200) {
  const text = String(value ?? "");
  return text.length > max ? text.slice(0, max) + "…" : text;
}

function compactReportForAi(report) {
  const targets = Array.isArray(report?.targets) ? report.targets : [];
  const technologies = targets.flatMap((target) => (target.technologies || []).map((technology) => ({
    name: technology.name,
    version: technology.version,
    version_status: technology.version_status,
    layer: technology.layer,
    kind: technology.kind,
    confidence: technology.confidence,
    source: technology.source,
    source_url: technology.source_url,
  }))).slice(0, 160);
  const evidence = targets.flatMap((target) => (target.evidence || []).map((item) => ({
    technology: item.technology,
    value: truncateText(item.value, 320),
    kind: item.kind,
    source: item.source,
    source_url: item.source_url,
    confidence: item.confidence,
    observed_at: item.observed_at,
  }))).slice(0, 160);
  const findings = [
    ...(report?.findings || []),
    ...targets.flatMap((target) => [...(target.findings || []), ...(target.security?.findings || [])]),
  ].slice(0, 80).map((finding) => ({
    level: finding.level,
    severity: finding.severity,
    title: truncateText(finding.title, 240),
    detail: truncateText(finding.detail, 600),
    recommendation: truncateText(finding.recommendation, 500),
    method: finding.method,
    evidence: truncateText(finding.evidence, 500),
    source_url: finding.source_url,
  }));
  return {
    target_url: report?.target_url,
    target_host: report?.target_host,
    status: report?.status,
    mode: report?.mode,
    stats: report?.stats || {},
    security: targets.map((target) => ({
      target_url: target.target_url,
      score: target.security?.score,
      grade: target.security?.grade,
      checks: (target.security?.checks || []).slice(0, 40),
    })),
    technologies,
    evidence,
    findings,
    warnings: (report?.warnings || []).slice(0, 30).map((item) => truncateText(item, 500)),
    subdomains: (report?.subdomains || []).slice(0, 50),
    related_domains: (report?.related_domains || []).slice(0, 50),
    dns_records: (report?.dns_records || []).slice(0, 80),
    historical_dns: (report?.historical_dns || []).slice(0, 80),
    source_results: (report?.source_results || []).slice(0, 40).map((source) => ({
      id: source.id,
      status: source.status,
      count: source.count,
      duration_ms: source.duration_ms,
      note: truncateText(source.note, 400),
      source_url: source.source_url,
      configured: source.configured,
    })),
    port_scan: {
      enabled: Boolean(report?.port_scan?.enabled),
      scope: report?.port_scan?.scope,
      open: (report?.port_scan?.open || []).slice(0, 30),
    },
    performance: {
      total_ms: report?.performance?.total_ms,
      slowest_operation: report?.performance?.slowest_operation,
      stages: (report?.performance?.stages || []).slice(0, 40),
      functions: (report?.performance?.functions || []).slice(0, 120),
    },
  };
}

function severityFromFinding(finding) {
  const explicit = String(finding?.severity || "").toLowerCase();
  if (["critical", "high", "medium", "low", "info"].includes(explicit)) return explicit;
  const level = String(finding?.level || "").toLowerCase();
  if (level === "warning" || level === "error") return "medium";
  return "low";
}

function heuristicAiAnalysis(report, reason = "") {
  const context = compactReportForAi(report);
  const targetSecurity = context.security[0] || {};
  const priorities = [];
  for (const finding of context.findings.slice(0, 12)) {
    const title = finding.title || "Observation publique";
    if (priorities.some((item) => item.title === title)) continue;
    priorities.push({
      title,
      severity: severityFromFinding(finding),
      confidence: "observed",
      rationale: finding.detail || "Signal observé dans la collecte publique.",
      evidence: [finding.source_url || finding.method || "BlackTracer"].filter(Boolean),
    });
  }
  if (context.port_scan.open.length) priorities.push({
    title: "Services web répondant sur des ports courants",
    severity: "medium",
    confidence: "observed",
    rationale: "Une réponse HTTP(S) a été observée sur un port web borné; cela ne constitue pas une preuve de vulnérabilité.",
    evidence: context.port_scan.open.map((item) => item.target_url || `${item.host}:${item.port}`),
  });
  const recommendations = [...new Set([
    ...context.findings.map((finding) => finding.recommendation).filter(Boolean),
    context.technologies.some((technology) => technology.version_status === "exact") ? "Vérifier les versions explicitement exposées et planifier leur maintien à jour." : "Conserver une vérification régulière des signaux de version publique.",
    context.performance.total_ms ? "Utiliser les durées par fonction pour ajuster les sources lentes ou indisponibles." : "Conserver le minutage par source pour suivre la couverture dans le temps.",
  ])].slice(0, 8);
  const technologySummary = context.technologies.slice(0, 40).map((technology) => ({
    name: technology.name,
    version: technology.version || "non exposée",
    layer: technology.layer,
    confidence: technology.confidence,
    source_url: technology.source_url,
  }));
  const limitations = [
    "Analyse fondée uniquement sur les observations publiques fournies par BlackTracer.",
    "Une technologie détectée ne prouve ni une vulnérabilité ni une exploitabilité.",
    "Les résultats passifs peuvent être incomplets, obsolètes ou nécessiter une validation humaine.",
    ...context.warnings,
  ].filter(Boolean).slice(0, 10);
  return {
    executive_summary: `Analyse locale de ${context.target_host || "la cible"}: ${context.technologies.length} signal(s) technologique(s), ${context.subdomains.length} sous-domaine(s) passif(s), ${context.dns_records.length} enregistrement(s) DNS et ${context.port_scan.open.length} service(s) web observé(s). Posture publique ${targetSecurity.grade || context.stats.security_grade || "non classée"}.`,
    posture: { grade: targetSecurity.grade || context.stats.security_grade || "—", score: targetSecurity.score ?? context.stats.security_score ?? null },
    priorities: priorities.slice(0, 16),
    technology_summary: technologySummary,
    attack_surface: {
      targets: context.stats.target_maps ?? context.security.length,
      subdomains: context.subdomains.length,
      related_domains: context.related_domains.length,
      dns_records: context.dns_records.length,
      open_web_services: context.port_scan.open.length,
      performance_ms: context.performance.total_ms || null,
    },
    recommendations,
    limitations,
    analysis_note: reason || "Aucun fournisseur LLM configuré; résultat produit par une analyse déterministe locale.",
  };
}

function parseAiJson(value) {
  if (value && typeof value === "object") return value;
  const raw = String(value || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  try { return JSON.parse(raw); } catch { return null; }
}

function normalizeAiAnalysis(value, report) {
  const fallback = heuristicAiAnalysis(report);
  if (!value || typeof value !== "object") return fallback;
  const priorities = Array.isArray(value.priorities) ? value.priorities : (Array.isArray(value.priority_findings) ? value.priority_findings : fallback.priorities);
  return {
    executive_summary: truncateText(value.executive_summary || value.summary || fallback.executive_summary, 2500),
    posture: {
      grade: truncateText(value.posture?.grade || fallback.posture.grade, 40),
      score: Number.isFinite(Number(value.posture?.score)) ? Number(value.posture.score) : fallback.posture.score,
    },
    priorities: priorities.slice(0, 16).map((item) => ({
      title: truncateText(item?.title || "Observation", 240),
      severity: severityFromFinding(item),
      confidence: truncateText(item?.confidence || "à valider", 80),
      rationale: truncateText(item?.rationale || item?.detail || "Observation issue des données fournies.", 700),
      evidence: Array.isArray(item?.evidence) ? item.evidence.slice(0, 6).map((entry) => truncateText(entry, 500)) : [],
    })),
    technology_summary: (Array.isArray(value.technology_summary) ? value.technology_summary : fallback.technology_summary).slice(0, 60).map((item) => ({
      name: truncateText(item?.name || "Technologie", 160),
      version: truncateText(item?.version || "non exposée", 120),
      layer: truncateText(item?.layer || "—", 80),
      confidence: truncateText(item?.confidence || "à valider", 80),
      source_url: truncateText(item?.source_url || "", 500),
    })),
    attack_surface: { ...fallback.attack_surface, ...(value.attack_surface || {}) },
    recommendations: (Array.isArray(value.recommendations) ? value.recommendations : fallback.recommendations).slice(0, 10).map((item) => truncateText(item, 700)),
    limitations: (Array.isArray(value.limitations) ? value.limitations : fallback.limitations).slice(0, 12).map((item) => truncateText(item, 700)),
    analysis_note: truncateText(value.analysis_note || "Analyse générée à partir des preuves fournies.", 800),
  };
}

async function callAiProvider(report, env) {
  const config = aiRuntimeConfig(env);
  if (!config.enabled) return { analysis: heuristicAiAnalysis(report), mode: "heuristic", provider: config.provider, model: config.model, provider_error: "Aucun fournisseur IA configuré." };
  const startedMs = perfClock();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  const system = "Tu es l’analyste défensif de BlackTracer. Utilise exclusivement les observations fournies. N’invente aucune technologie, version, relation ou vulnérabilité. Distingue clairement observation, hypothèse et limite. Un port ouvert ou une version visible ne constitue pas une vulnérabilité. Réponds uniquement avec un objet JSON valide contenant executive_summary, posture {grade, score}, priorities [{title, severity, confidence, rationale, evidence}], technology_summary [{name, version, layer, confidence, source_url}], attack_surface, recommendations et limitations. Les citations doivent reprendre les URL ou identifiants présents dans les données.";
  const user = JSON.stringify(compactReportForAi(report));
  try {
    const endpointBase = config.baseUrl.replace(/\/+$/, "") || "https://api.openai.com/v1";
    const endpoint = /\/chat\/completions$/i.test(endpointBase) ? endpointBase : endpointBase + "/chat/completions";
    const isOllama = config.provider === "ollama";
    const body = {
      model: config.model,
      messages: [{ role: "system", content: system }, { role: "user", content: user }],
      temperature: 0.1,
      max_tokens: 1400,
      ...(isOllama ? { stream: false, format: "json" } : { response_format: { type: "json_object" } }),
    };
    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", accept: "application/json", ...(config.apiKey ? { authorization: "Bearer " + config.apiKey } : {}) },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error("Fournisseur IA HTTP " + response.status);
    const content = payload?.choices?.[0]?.message?.content ?? payload?.message?.content ?? payload?.response;
    const parsed = parseAiJson(content);
    if (!parsed) throw new Error("Réponse IA non JSON");
    return { analysis: normalizeAiAnalysis(parsed, report), mode: "llm", provider: config.provider, model: config.model, duration_ms: roundMs(perfClock() - startedMs) };
  } catch (error) {
    return { analysis: heuristicAiAnalysis(report, error instanceof Error ? error.message : "Fournisseur IA indisponible."), mode: "heuristic", provider: config.provider, model: config.model, provider_error: error instanceof Error ? error.message : "Fournisseur IA indisponible.", duration_ms: roundMs(perfClock() - startedMs) };
  } finally {
    clearTimeout(timer);
  }
}

async function analyzeReportWithAi(report, env, force = false) {
  const cacheId = report?.job_id || "demo";
  if (!force && AI_RESULTS.has(cacheId)) return AI_RESULTS.get(cacheId);
  const result = await callAiProvider(report, env);
  const response = { ...result, generated_at: nowIso(), job_id: report?.job_id || null };
  AI_RESULTS.set(cacheId, response);
  if (report?.job_id) {
    report.ai_analysis = response;
    await cacheReport(report);
    await saveD1Report(report, env);
  }
  return response;
}

function normalizePassiveHost(value) {
  const host = String(value || "").trim().toLowerCase().replace(/^\*\./, "").replace(/\.$/, "");
  if (!host || host.length > 253 || host.includes("..") || /[^a-z0-9._-]/i.test(host)) return null;
  return host;
}

function inScopeHost(host, rootHost) {
  return host === rootHost || host.endsWith("." + rootHost);
}

async function fetchPassiveJson(sourceUrl, options = {}) {
  const startedMs = perfClock();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(options.timeoutMs) || 8000);
  try {
    const response = await fetch(sourceUrl, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        accept: "application/json,text/plain;q=0.8,*/*;q=0.1",
        "user-agent": "BlackTracer-Technology-Map/2.5 authorized-passive-surface",
        ...(options.headers || {}),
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
  const startedMs = perfClock();
  if (rootHost.split(".").length < 2) return { names: [], sourceUrl: "", sources: [], duration_ms: roundMs(perfClock() - startedMs), warning: "Certificate Transparency nécessite un domaine public." };
  const queries = [
    "https://api.certspotter.com/v1/issuances?domain=" + encodeURIComponent(rootHost) + "&include_subdomains=true&expand=dns_names",
    "https://crt.sh/?q=%25." + encodeURIComponent(rootHost) + "&output=json",
    "https://crt.sh/?q=" + encodeURIComponent(rootHost) + "&output=json",
  ];
  const responses = await Promise.all(queries.map(async (sourceUrl) => {
    const sourceStartedMs = perfClock();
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
      return { sourceUrl, names: [...names], error: "", duration_ms: roundMs(perfClock() - sourceStartedMs) };
    } catch (error) {
      return { sourceUrl, names: [], error: error instanceof Error ? error.message : "source inaccessible", duration_ms: roundMs(perfClock() - sourceStartedMs) };
    }
  }));
  const names = orderedHosts(new Set(responses.flatMap((item) => item.names)));
  const errors = responses.filter((item) => item.error).map((item) => item.error);
  const detail = errors.length ? ": " + errors.slice(0, 2).join(", ") + "." : names.length ? "" : ": aucun nom retourné.";
  return { names, sourceUrl: responses.find((item) => item.names.length)?.sourceUrl || queries[0], sources: responses, duration_ms: roundMs(perfClock() - startedMs), warning: errors.length === responses.length ? "Certificate Transparency indisponible" + detail : errors.length ? "Certificate Transparency partiellement disponible" + detail : "" };
}

async function queryPublicDns(host, recordType) {
  const startedMs = perfClock();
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
      duration_ms: roundMs(perfClock() - startedMs),
    };
  } catch (error) {
    return { records: [], warnings: ["DNS " + recordType + " indisponible: " + (error instanceof Error ? error.message : "source inaccessible") + "."], duration_ms: roundMs(perfClock() - startedMs) };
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
  const startedMs = perfClock();
  try {
    const requestUrl = typeof definition.requestUrl === "function" ? definition.requestUrl() : definition.requestUrl || definition.url;
    const payload = await fetchPassiveJson(requestUrl, { headers: definition.headers, timeoutMs: definition.timeoutMs || 7000 });
    const parsed = definition.parse(payload);
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url, optional: Boolean(definition.optional || definition.requiredEnv), requires_key: definition.requiredEnv || null, configured: true },
      result: { id: definition.id, status: "complete", count: parsed.count, note: parsed.note || "Résultat public reçu.", source_url: definition.url, duration_ms: roundMs(perfClock() - startedMs), configured: true },
      parsed,
    };
  } catch (error) {
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url, optional: Boolean(definition.optional || definition.requiredEnv), requires_key: definition.requiredEnv || null, configured: true },
      result: { id: definition.id, status: "unavailable", count: 0, note: error instanceof Error ? error.message : "Source inaccessible.", source_url: definition.url, duration_ms: roundMs(perfClock() - startedMs), configured: true },
      parsed: { count: 0, note: "Source inaccessible.", archivedUrls: [], hosts: [], registrationEvents: [], historicalDns: [] },
    };
  }
}

async function collectPassiveTextSource(definition) {
  const startedMs = perfClock();
  try {
    const requestUrl = typeof definition.requestUrl === "function" ? definition.requestUrl() : definition.requestUrl || definition.url;
    const result = await fetchLimitedText(requestUrl, { headers: definition.headers, timeoutMs: definition.timeoutMs || 7000, maxBytes: definition.maxBytes || 600_000, accept: definition.accept || "text/plain,text/html,application/json;q=0.9,*/*;q=0.1" });
    const parsed = definition.parseText(result.text, result.response);
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url, optional: Boolean(definition.optional), requires_key: null, configured: true },
      result: { id: definition.id, status: "complete", count: parsed.count, note: parsed.note || "Résultat public reçu.", source_url: definition.url, duration_ms: roundMs(perfClock() - startedMs), configured: true },
      parsed,
    };
  } catch (error) {
    return {
      descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url, optional: Boolean(definition.optional), requires_key: null, configured: true },
      result: { id: definition.id, status: "unavailable", count: 0, note: error instanceof Error ? error.message : "Source inaccessible.", source_url: definition.url, duration_ms: roundMs(perfClock() - startedMs), configured: true },
      parsed: { count: 0, note: "Source inaccessible.", archivedUrls: [], hosts: [], registrationEvents: [], historicalDns: [] },
    };
  }
}

function unconfiguredPassiveSource(definition) {
  return {
    descriptor: { id: definition.id, name: definition.name, method: definition.method, description: definition.description, source_url: definition.url, optional: true, requires_key: definition.requiredEnv, configured: false },
    result: { id: definition.id, status: "not_configured", count: 0, note: "Connecteur optionnel non configuré; ajoutez " + definition.requiredEnv + " côté serveur pour l’activer.", source_url: definition.url, duration_ms: 0, configured: false },
    parsed: { count: 0, note: "Connecteur non configuré.", archivedUrls: [], hosts: [], registrationEvents: [], historicalDns: [] },
  };
}

async function collectCommonCrawlSource(rootHost) {
  const startedMs = perfClock();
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
    return { descriptor: { ...descriptor, source_url: queryUrl, configured: true }, result: { id: "commoncrawl", status: "complete", count: items.length, note: items.length + " URL(s) indexées", source_url: queryUrl, duration_ms: roundMs(perfClock() - startedMs), configured: true }, parsed: { archivedUrls: items.slice(0, MAX_PASSIVE_ARCHIVED_URLS), hosts: [], registrationEvents: [] } };
  } catch (error) {
    return { descriptor: { ...descriptor, configured: true }, result: { id: "commoncrawl", status: "unavailable", count: 0, note: error instanceof Error ? error.message : "Source inaccessible.", source_url: descriptor.source_url, duration_ms: roundMs(perfClock() - startedMs), configured: true }, parsed: { archivedUrls: [], hosts: [], registrationEvents: [] } };
  }
}

async function discoverPassiveSurface(rootHost, options, env = null) {
  const startedMs = perfClock();
  const subdomains = [];
  const dnsRecords = [];
  const historicalDns = [];
  const relatedDomains = [];
  const passiveSources = [];
  const sourceResults = [];
  const archivedUrls = [];
  const registrationEvents = [];
  const warnings = [];
  const dnsOperations = [];
  let certificateOperations = [];
  const relationKeys = new Set();
  const subdomainLimit = Math.max(1, Math.min(Number(options.subdomain_limit) || MAX_PASSIVE_SUBDOMAINS, MAX_PASSIVE_SUBDOMAINS));
  const dnsQueries = [...DNS_RECORD_TYPES.map((recordType) => ({ host: rootHost, recordType })), { host: "_dmarc." + rootHost, recordType: "TXT" }];
  const certificatePromise = options.include_subdomains ? discoverCertificateNames(rootHost) : Promise.resolve(null);
  const dnsPromise = options.include_dns ? Promise.all(dnsQueries.map((query) => queryPublicDns(query.host, query.recordType))) : Promise.resolve([]);
  const addRelated = (item) => {
    const host = normalizePassiveHost(item.host);
    const relation = String(item.relation || "");
    if (!host || !relation || relationKeys.has(host + "|" + relation)) return;
    relationKeys.add(host + "|" + relation);
    relatedDomains.push({ ...item, host });
  };

  if (options.include_subdomains) {
    const certificate = await certificatePromise;
    subdomains.push(...certificate.names.slice(0, subdomainLimit));
    if (certificate.warning) warnings.push(certificate.warning);
    passiveSources.push({
      id: "crt-sh",
      name: "Certificate Transparency",
      method: "crt.sh + Cert Spotter",
      description: "Noms SAN de certificats publics; aucune brute-force ni connexion aux noms découverts.",
      source_url: certificate.sourceUrl,
      configured: true,
    });
    sourceResults.push({ id: "crt-sh", status: certificate.names.length ? "complete" : "limited", count: certificate.names.length, note: certificate.names.length + " nom(s) SAN fusionné(s) depuis " + (certificate.sources?.length || 0) + " endpoint(s) CT.", source_url: certificate.sourceUrl, duration_ms: certificate.duration_ms || 0, configured: true });
    certificateOperations = (certificate.sources || []).map((item) => ({ id: "certificate-transparency:" + new URL(item.sourceUrl).hostname, duration_ms: item.duration_ms, status: item.error ? "unavailable" : "complete", count: item.names.length }));
    for (const host of certificate.names.slice(0, 500)) {
      addRelated({
        host,
        relation: "certificate-name",
        source: "Certificate Transparency",
        source_url: certificate.sourceUrl,
        detail: "Nom public observé dans un certificat; il n'est pas forcément un serveur actif.",
      });
    }
    if (certificate.names.length > subdomainLimit) warnings.push((certificate.names.length - subdomainLimit) + " sous-domaines supplémentaires sont visibles mais ne sont pas cartographiés dans cette passe.");
  }

  if (options.include_dns) {
    const results = await dnsPromise;
    for (const [index, result] of results.entries()) {
      dnsRecords.push(...result.records);
      warnings.push(...result.warnings);
      dnsOperations.push({ id: "dns-query:" + dnsQueries[index].host + ":" + dnsQueries[index].recordType, duration_ms: result.duration_ms, status: result.warnings.length ? "unavailable" : "complete", count: result.records.length });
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
    const toScopedHost = (value) => {
      const normalized = normalizePassiveHost(value);
      if (!normalized) return null;
      if (normalized === rootHost) return null;
      if (inScopeHost(normalized, rootHost)) return normalized;
      const candidate = normalizePassiveHost(normalized + "." + rootHost);
      return candidate && candidate !== rootHost && inScopeHost(candidate, rootHost) ? candidate : null;
    };
    const optionalDefinitions = [
      {
        id: "securitytrails",
        name: "SecurityTrails",
        method: "Passive DNS API",
        description: "Historique de sous-domaines retourné par l’API SecurityTrails, uniquement avec une clé serveur configurée.",
        url: "https://api.securitytrails.com/v1/domain/" + encodeURIComponent(rootHost) + "/subdomains",
        requiredEnv: "SECURITYTRAILS_API_KEY",
        headers: { APIKEY: env?.SECURITYTRAILS_API_KEY || "" },
        parse: (payload) => {
          const hosts = [...new Set((Array.isArray(payload?.subdomains) ? payload.subdomains : []).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par SecurityTrails", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "virustotal",
        name: "VirusTotal",
        method: "Domain relationship API",
        description: "Sous-domaines directs déjà référencés par VirusTotal, uniquement avec une clé serveur configurée.",
        url: "https://www.virustotal.com/api/v3/domains/" + encodeURIComponent(rootHost) + "/subdomains?limit=40",
        requiredEnv: "VIRUSTOTAL_API_KEY",
        headers: { "x-apikey": env?.VIRUSTOTAL_API_KEY || "" },
        parse: (payload) => {
          const hosts = [...new Set((Array.isArray(payload?.data) ? payload.data : []).map((item) => toScopedHost(item?.id)).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par VirusTotal", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "shodan",
        name: "Shodan DNSDB",
        method: "DNS domain API",
        description: "Enregistrements et sous-domaines déjà indexés par Shodan; aucune nouvelle requête n’est envoyée à la cible.",
        url: "https://api.shodan.io/dns/domain/" + encodeURIComponent(rootHost),
        requestUrl: () => "https://api.shodan.io/dns/domain/" + encodeURIComponent(rootHost) + "?key=" + encodeURIComponent(env?.SHODAN_API_KEY || ""),
        requiredEnv: "SHODAN_API_KEY",
        parse: (payload) => {
          const hosts = [...new Set((Array.isArray(payload?.subdomains) ? payload.subdomains : []).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par Shodan DNSDB", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
    ];
    const securityTrailsHistoryEnabled = Boolean(env?.SECURITYTRAILS_API_KEY && env?.BLACKTRACER_SECURITYTRAILS_HISTORY === "1");
    const historyTypes = [...new Set(String(env?.SECURITYTRAILS_HISTORY_TYPES || "a,aaaa").toLowerCase().split(",").map((item) => item.trim()).filter((item) => ["a", "aaaa", "mx", "ns", "txt", "soa"].includes(item)))].slice(0, 3);
    const securityTrailsHistoryDefinitions = securityTrailsHistoryEnabled ? historyTypes.map((recordType) => ({
      id: "securitytrails-history-" + recordType,
      name: "SecurityTrails DNS history " + recordType.toUpperCase(),
      method: "Historical DNS API",
      description: "Historique DNS passif retourné par SecurityTrails; activé explicitement pour maîtriser le quota API.",
      url: "https://api.securitytrails.com/v1/history/" + encodeURIComponent(rootHost) + "/dns/" + recordType,
      requiredEnv: "SECURITYTRAILS_API_KEY",
      headers: { APIKEY: env.SECURITYTRAILS_API_KEY },
      parse: (payload) => {
        const records = Array.isArray(payload?.records) ? payload.records : [];
        const historical = records.flatMap((record) => {
          const values = Array.isArray(record?.values) ? record.values : [];
          return values.map((value) => ({
            host: rootHost,
            type: recordType.toUpperCase(),
            value: String(value?.ip || value?.value || value?.host || value || "").trim(),
            first_seen: String(record?.first_seen || value?.first_seen || ""),
            last_seen: String(record?.last_seen || value?.last_seen || ""),
          })).filter((item) => item.value);
        }).slice(0, 200);
        return { count: historical.length, note: historical.length + " enregistrement(s) DNS historique(s) retourné(s) par SecurityTrails", archivedUrls: [], hosts: [], registrationEvents: [], historicalDns: historical };
      },
    })) : [];
    const subEvilPassiveEnabled = env?.BLACKTRACER_SUBEVIL_PASSIVE === "1";
    const subEvilDefinitions = subEvilPassiveEnabled ? [
      {
        id: "subevil-anubis",
        name: "SubEvil · Anubis",
        method: "Passive subdomain API",
        description: "Noms de sous-domaines déjà publiés par Anubis; aucune requête n’est envoyée aux hôtes retournés.",
        url: "https://jldc.me/anubis/subdomains/" + encodeURIComponent(rootHost),
        parse: (payload) => {
          const values = Array.isArray(payload) ? payload : Array.isArray(payload?.subdomains) ? payload.subdomains : Array.isArray(payload?.data) ? payload.data : [];
          const hosts = [...new Set(values.map((item) => typeof item === "string" ? item : item?.domain || item?.hostname || item?.name).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par Anubis", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "subevil-bufferover",
        name: "SubEvil · BufferOver DNS",
        method: "Passive DNS API",
        description: "Réponses DNS publiques déjà indexées par BufferOver; aucune résolution active des noms n’est réalisée.",
        url: "https://dns.bufferover.run/dns?q=." + encodeURIComponent(rootHost),
        parse: (payload) => {
          const lines = [...(Array.isArray(payload?.FDNS_A) ? payload.FDNS_A : []), ...(Array.isArray(payload?.fdns_a) ? payload.fdns_a : [])];
          const candidates = lines.flatMap((line) => {
            const parts = String(line || "").split(",");
            return parts.length > 1 ? parts.slice(1) : parts;
          });
          const hosts = [...new Set(candidates.map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par BufferOver", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "subevil-tls-bufferover",
        name: "SubEvil · TLS BufferOver",
        method: "Passive TLS/DNS API",
        description: "Noms observés dans les données TLS/DNS publiques de BufferOver; aucun probe vers la cible.",
        url: "https://tls.bufferover.run/dns?q=." + encodeURIComponent(rootHost),
        parse: (payload) => {
          const lines = Array.isArray(payload?.Results) ? payload.Results : Array.isArray(payload?.results) ? payload.results : [];
          const candidates = lines.flatMap((line) => {
            const parts = String(line || "").split(",");
            return parts.length > 2 ? [parts[2]] : parts;
          });
          const hosts = [...new Set(candidates.map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par TLS BufferOver", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "subevil-threatminer",
        name: "SubEvil · ThreatMiner",
        method: "Passive domain API",
        description: "Relations de domaine publiques retournées par ThreatMiner; elles restent des observations historiques.",
        url: "https://api.threatminer.org/v2/domain.php?q=" + encodeURIComponent(rootHost) + "&rt=5",
        parse: (payload) => {
          const values = Array.isArray(payload?.results) ? payload.results : Array.isArray(payload?.data) ? payload.data : [];
          const candidates = values.flatMap((item) => typeof item === "string" ? [item] : [item?.domain, item?.hostname, item?.host, item?.name, item?.value]);
          const hosts = [...new Set(candidates.map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par ThreatMiner", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
    ] : [];
    const escapedRootHost = rootHost.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const advancedDefinitions = [
      {
        id: "hackertarget-hostsearch",
        name: "HackerTarget Hostsearch",
        method: "Passive DNS CSV",
        description: "Sous-domaines déjà indexés par HackerTarget; aucune connexion n’est envoyée aux hôtes retournés.",
        url: "https://api.hackertarget.com/hostsearch/?q=" + encodeURIComponent(rootHost),
        parseText: (text) => {
          const hosts = [...new Set(String(text || "").split(/\r?\n/).map((line) => toScopedHost(line.split(",")[0])).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) Passive DNS public(s)", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "rapiddns-subdomains",
        name: "RapidDNS",
        method: "Passive DNS HTML",
        description: "Noms de sous-domaines exposés dans la page publique RapidDNS; résultat borné et dédupliqué.",
        url: "https://rapiddns.io/subdomain/" + encodeURIComponent(rootHost) + "?full=1",
        parseText: (text) => {
          const pattern = new RegExp("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+" + escapedRootHost, "gi");
          const hosts = [...new Set((String(text || "").match(pattern) || []).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) détecté(s) dans RapidDNS", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "robtex-passive-dns",
        name: "Robtex",
        method: "Passive DNS JSON",
        description: "Réponses Passive DNS publiques de Robtex; aucun probe vers la cible n’est réalisé.",
        url: "https://freeapi.robtex.com/pdns/forward/" + encodeURIComponent(rootHost),
        parseText: (text) => {
          let values = [];
          try {
            const parsed = JSON.parse(text);
            values = Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            values = String(text || "").split(/\r?\n/).map((line) => { try { return JSON.parse(line); } catch { return null; } }).filter(Boolean);
          }
          const hosts = [...new Set(values.flatMap((item) => [item?.rrname, item?.name, item?.hostname, item?.record_value, item?.rrdata]).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par Robtex", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
      {
        id: "subdomain-center",
        name: "Subdomain Center",
        method: "Passive DNS JSON",
        description: "Résultats publics de Subdomain Center, utilisés uniquement comme source d’observation.",
        url: "https://api.subdomain.center/?domain=" + encodeURIComponent(rootHost),
        parse: (payload) => {
          const values = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : Array.isArray(payload?.subdomains) ? payload.subdomains : [];
          const hosts = [...new Set(values.map((item) => typeof item === "string" ? item : item?.domain || item?.hostname || item?.name).map(toScopedHost).filter(Boolean))].slice(0, MAX_SOURCE_HOSTS);
          return { count: hosts.length, note: hosts.length + " hôte(s) retourné(s) par Subdomain Center", archivedUrls: [], hosts, registrationEvents: [] };
        },
      },
    ];
    const sourceResultsBatch = await Promise.all([
      ...sourceDefinitions.map((definition) => collectPassiveSource(definition)),
      ...optionalDefinitions.map((definition) => env?.[definition.requiredEnv] ? collectPassiveSource(definition) : unconfiguredPassiveSource(definition)),
      ...securityTrailsHistoryDefinitions.map((definition) => collectPassiveSource(definition)),
      ...subEvilDefinitions.map((definition) => collectPassiveSource(definition)),
      ...advancedDefinitions.map((definition) => definition.parseText ? collectPassiveTextSource(definition) : collectPassiveSource(definition)),
      collectCommonCrawlSource(rootHost),
    ]);
    for (const sourceResult of sourceResultsBatch) {
      passiveSources.push(sourceResult.descriptor);
      sourceResults.push(sourceResult.result);
      archivedUrls.push(...(sourceResult.parsed.archivedUrls || []));
      registrationEvents.push(...(sourceResult.parsed.registrationEvents || []));
      historicalDns.push(...(sourceResult.parsed.historicalDns || []).map((item) => ({ ...item, source: item.source || sourceResult.descriptor.name, source_url: item.source_url || sourceResult.descriptor.source_url })));
      for (const item of sourceResult.parsed.archivedUrls || []) {
        const host = hostFromPublicUrl(item.url);
        if (host && inScopeHost(host, rootHost) && host !== rootHost) addRelated({ host, relation: "public-observation", source: sourceResult.descriptor.name, source_url: sourceResult.descriptor.source_url, detail: "Hôte observé dans une source publique; cela ne prouve pas qu’il soit actuellement actif." });
      }
      for (const host of sourceResult.parsed.hosts || []) {
        if (inScopeHost(host, rootHost) && host !== rootHost) {
          if (options.include_subdomains && subdomains.length < subdomainLimit && !subdomains.includes(host)) subdomains.push(host);
          addRelated({ host, relation: "passive-dns-observation", source: sourceResult.descriptor.name, source_url: sourceResult.descriptor.source_url, detail: "Hôte observé dans une source Passive DNS publique; son activité actuelle n’est pas établie." });
        }
      }
    }
    if (sourceResults.some((result) => result.status === "unavailable")) warnings.push("Une ou plusieurs sources passives complémentaires sont indisponibles; leurs résultats ne sont pas interprétés comme négatifs.");
  }

  return {
    subdomains,
    relatedDomains: relatedDomains.slice(0, 500),
    dnsRecords,
    historicalDns: historicalDns.slice(0, 400),
    passiveSources,
    sourceResults,
    archivedUrls: archivedUrls.slice(0, MAX_PASSIVE_ARCHIVED_URLS),
    registrationEvents: registrationEvents.slice(0, 20),
    warnings: [...new Set(warnings)].slice(0, 12),
    dnsOperations,
    certificateOperations,
    duration_ms: roundMs(perfClock() - startedMs),
  };
}

async function mapSecondaryTarget(targetUrl) {
  const startedMs = perfClock();
  let response = null;
  let html = "";
  let finalUrl = targetUrl;
  let error = "";
  try {
    const result = await fetchLimitedText(targetUrl, { timeoutMs: 8000, maxBytes: MAX_PASSIVE_BYTES, accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", userAgent: "BlackTracer-Technology-Map/2.5 public-read-only", userControlled: true });
    response = result.response;
    finalUrl = response.url || targetUrl;
    html = result.text;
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
    duration_ms: roundMs(perfClock() - startedMs),
  };
}

async function analyzeTarget(rawUrl, options, forcedJobId = null, env = null, actor = null) {
  const performanceReport = createPerformance();
  const targetUrl = normalizeUrl(rawUrl);
  const createdAt = nowIso();
  let response = null;
  let html = "";
  let finalUrl = targetUrl;
  let error = "";
  const rootFetchStage = startPerformanceStage(performanceReport, "root-fetch");
  let rootFetchDuration = 0;
  try {
    const result = await fetchLimitedText(targetUrl, { timeoutMs: 8000, maxBytes: MAX_PASSIVE_BYTES, accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8", userAgent: "BlackTracer-Technology-Map/2.5 public-read-only", userControlled: true });
    response = result.response;
    finalUrl = response.url || targetUrl;
    html = result.text;
  } catch (caught) {
    error = caught instanceof Error ? caught.message : "La cible n’a pas pu être lue.";
  } finally {
    rootFetchDuration = finishPerformanceStage(rootFetchStage, { status: response?.status || null, request: "GET", target: targetUrl })?.duration_ms || 0;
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
  const surfaceStage = startPerformanceStage(performanceReport, "passive-surface");
  const surfacePromise = safeHost(finalUrl) ? discoverPassiveSurface(safeHost(finalUrl), options, env) : Promise.resolve(null);
  const detectionStage = startPerformanceStage(performanceReport, "technology-detection");
  const detection = response ? detectTechnologies(finalUrl, html, headers) : { nodes: [], evidence: [] };
  finishPerformanceStage(detectionStage, { technologies: detection.nodes.length, evidence: detection.evidence.length });
  const assetStage = startPerformanceStage(performanceReport, "same-origin-assets");
  const assetScan = response?.ok && options.include_assets ? await scanSameOriginAssets(finalUrl, html, assetLimit) : { assets: [], detection: { nodes: [], evidence: [] }, duration_ms: 0 };
  finishPerformanceStage(assetStage, { enabled: Boolean(response?.ok && options.include_assets), count: assetScan.assets.length, analyzed: assetScan.assets.filter((asset) => asset.analyzed).length });
  mergeDetection(detection, assetScan.detection);
  const artifactStage = startPerformanceStage(performanceReport, "public-artifacts");
  const artifactScan = response?.ok && options.include_public_artifacts ? await scanPublicArtifacts(finalUrl, assetScan.assets, artifactLimit) : {
    artifacts: [],
    detection: { nodes: [], evidence: [] },
    recovery: { status: "disabled", stack_masked: false, artifacts_checked: 0, signals_recovered: 0, source_maps: 0, confidence: "—", method: "Option désactivée.", note: "Option désactivée par l’utilisateur.", artifacts: [] },
    duration_ms: 0,
  };
  finishPerformanceStage(artifactStage, { enabled: Boolean(response?.ok && options.include_public_artifacts), count: artifactScan.recovery.artifacts_checked });
  mergeDetection(detection, artifactScan.detection);
  const securityStage = startPerformanceStage(performanceReport, "security-posture");
  const security = buildSecurity(finalUrl, headers, httpStatus || 0, artifactScan.recovery.artifacts);
  finishPerformanceStage(securityStage, { findings: security.findings.length, checks: security.checks.length });
  const activeStage = startPerformanceStage(performanceReport, "active-http-checks");
  const activeChecks = activeMode && response?.ok ? await runActiveHttpChecks(finalUrl, html, headers, assetScan.assets, artifactScan.recovery.artifacts, { rootFetchDuration, assetsDuration: assetScan.duration_ms, artifactsDuration: artifactScan.duration_ms, headersDuration: 0, tlsDuration: securityStage ? securityStage.startedMs ? roundMs(perfClock() - securityStage.startedMs) : 0 : 0 }) : {
    results: [],
    redirects: [],
    head: null,
    options: null,
    entryPoints: [],
    favicon: { status: null, url: "", size: 0, sha256: "" },
    duration_ms: 0,
  };
  finishPerformanceStage(activeStage, { enabled: activeMode && Boolean(response?.ok), methods: activeChecks.results.length, requests: activeRequestCount(activeChecks.results) });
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
  const jobId = forcedJobId || randomId("tech");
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
    performance: performanceReport,
    status,
    progress: 100,
    sensors: makeSensors(status, options, { page: 1, markup: detection.evidence.length, assets: assetScan.assets.filter((asset) => asset.analyzed).length, signatures: detection.nodes.length, map: 1, subdomains: 0, dns: 0, "target-maps": 1, "public-artifacts": recovery.artifacts_checked, "http-head": activeChecks.head ? 1 : 0, "http-options": activeChecks.options?.status != null ? 1 : 0, redirects: activeChecks.redirects.length, "entry-points": activeChecks.entryPoints.length, favicon: activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0, "port-scan": 0, performance: performanceReport.stages.length }, error),
    technologies: detection.nodes,
    evidence: detection.evidence,
    findings: targetFindings,
    warnings,
    stats: makeStats(detection.nodes, detection.evidence, security, 1, {}, { assets: assetScan.assets.filter((asset) => asset.analyzed).length, artifactsChecked: recovery.artifacts_checked, sourceMaps: recovery.source_maps, activeRequests: activeRequestCount(activeChecks.results), entryPoints: activeChecks.entryPoints.length, redirects: activeChecks.redirects.length, favicon: activeChecks.favicon.status >= 200 && activeChecks.favicon.status < 400 ? 1 : 0, performanceMs: 0, performanceFunctions: 0, performanceStages: performanceReport.stages.length }),
    targets: [target],
    subdomains: [],
    related_domains: [],
    dns_records: [],
    historical_dns: [],
    passive_sources: [],
    source_results: [],
    archived_urls: [],
    registration_events: [],
  };
  if (safeHost(finalUrl)) {
    const surface = await surfacePromise;
    finishPerformanceStage(surfaceStage, { sources: surface.sourceResults.length, subdomains: surface.subdomains.length, dns: surface.dnsRecords.length, historical_dns: surface.historicalDns.length, related: surface.relatedDomains.length });
    report.subdomains = surface.subdomains;
    report.related_domains = surface.relatedDomains;
    report.dns_records = surface.dnsRecords;
    report.historical_dns = surface.historicalDns;
    report.passive_sources = surface.passiveSources;
    report.source_results = surface.sourceResults;
    report.archived_urls = surface.archivedUrls;
    report.registration_events = surface.registrationEvents;
    report.warnings.push(...surface.warnings);
    augmentDnsSecurity(security, surface.dnsRecords, safeHost(finalUrl));
    const mapLimit = portScanEnabled ? 1 : MAX_SECONDARY_MAPS;
    const mapsStage = startPerformanceStage(performanceReport, "secondary-maps");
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
    finishPerformanceStage(mapsStage, { enabled: Boolean(surface.subdomains.length && activeMode), mapped: Math.max(0, report.targets.length - 1), limit: mapLimit });
    if (surface.relatedDomains.length) report.findings.push({ level: "info", title: "Relations publiques observées", detail: surface.relatedDomains.length + " nom(s) sont associés par certificat ou CNAME; cela ne prouve ni une propriété commune ni un serveur exclusif." });
    if (surface.dnsRecords.length) report.findings.push({ level: "info", title: "DNS public ajouté à la surface", detail: surface.dnsRecords.length + " enregistrement(s) DNS ont été collectés via DNS-over-HTTPS." });
    if (surface.historicalDns.length) report.findings.push({ level: "info", title: "Historique DNS passif ajouté", detail: surface.historicalDns.length + " enregistrement(s) historique(s) ont été retournés par SecurityTrails; il s’agit d’observations historiques, pas d’une résolution active." });
    const portsStage = startPerformanceStage(performanceReport, "web-port-probes");
    const portScan = portScanEnabled ? await scanCommonWebPorts(report.targets) : { status: "disabled", ports: ACTIVE_WEB_PORTS, targets: [], probes: [], open: [], duration_ms: 0 };
    finishPerformanceStage(portsStage, { enabled: portScanEnabled, probes: portScan.probes.length, open: portScan.open.length });
    report.port_scan = { enabled: portScanEnabled, scope: portScanEnabled ? "2 hôtes maximum · 80/443/8080/8443" : "désactivé", probes: portScan.probes, open: portScan.open };
    report.targets[0].port_scan = portScan;
    const gatedActiveMethods = activeChecks.results.map((method) => {
      if (method.id === "same-origin-assets" && !options.include_assets) return { ...method, status: "disabled", count: 0, detail: "Option assets désactivée." };
      if (method.id === "standard-endpoints" && !options.include_public_artifacts) return { ...method, status: "disabled", count: 0, detail: "Option artefacts publics désactivée." };
      return method;
    });
    report.active_methods = [...gatedActiveMethods, { id: "dns-resolution", status: options.include_dns ? "complete" : "disabled", count: report.dns_records.length, duration_ms: options.include_dns ? surface.dnsOperations.reduce((sum, item) => sum + (item.duration_ms || 0), 0) : 0, detail: options.include_dns ? report.dns_records.length + " enregistrement(s) observé(s) via DNS-over-HTTPS public." : "Option DNS désactivée." }, { id: "subdomain-http-map", status: activeMode && options.include_subdomains ? "complete" : "disabled", count: activeMode && options.include_subdomains ? Math.max(0, report.targets.length - 1) : 0, duration_ms: activeMode && options.include_subdomains ? report.targets.slice(1).reduce((sum, item) => sum + (item.duration_ms || 0), 0) : 0, detail: activeMode && options.include_subdomains ? Math.max(0, report.targets.length - 1) + " carte(s) secondaire(s) HTTP construite(s) après autorisation." : "Option sous-domaines désactivée ou mode passif." }, { id: "web-port-probe", status: portScanEnabled ? "complete" : "disabled", count: portScan.probes.length, duration_ms: portScan.duration_ms || 0, detail: portScanEnabled ? portScan.open.length + " service(s) HTTP(S) répondent sur les ports courants; les statuts 5xx peuvent être générés par un proxy." : "Case de port scan non activée." }, { id: "passive-vulnerability-review", status: "complete", count: security.findings.length, duration_ms: security.checks.length ? security.checks.reduce((sum, item) => sum + (item.duration_ms || 0), 0) : 0, detail: security.findings.length + " observation(s) de posture publique; aucune exploitation ni test destructif." }];
    for (const asset of assetScan.assets) addPerformanceRow(performanceReport, "functions", "asset-fetch:" + asset.path, asset.duration_ms, { kind: "same-origin-asset", status: asset.status, analyzed: asset.analyzed });
    for (const artifact of recovery.artifacts || []) addPerformanceRow(performanceReport, "functions", "artifact-fetch:" + artifact.path, artifact.duration_ms, { kind: "public-artifact", status: artifact.status, public: artifact.public });
    for (const source of surface.sourceResults || []) addPerformanceRow(performanceReport, "functions", "passive-source:" + source.id, source.duration_ms, { kind: "passive-source", status: source.status, count: source.count, configured: source.configured !== false });
    for (const operation of surface.certificateOperations || []) addPerformanceRow(performanceReport, "functions", operation.id, operation.duration_ms, { kind: "certificate-transparency", status: operation.status, count: operation.count });
    for (const operation of surface.dnsOperations || []) addPerformanceRow(performanceReport, "functions", operation.id, operation.duration_ms, { kind: "dns-query", status: operation.status, count: operation.count });
    for (const targetItem of report.targets.slice(1)) addPerformanceRow(performanceReport, "functions", "secondary-map:" + targetItem.target_host, targetItem.duration_ms, { kind: "secondary-target", status: targetItem.status, http_status: targetItem.http_status });
    for (const probe of portScan.probes || []) addPerformanceRow(performanceReport, "functions", "web-port-probe:" + probe.host + ":" + probe.port, probe.duration_ms, { kind: "web-port-probe", state: probe.state, http_status: probe.http_status });
    for (const method of report.active_methods) addPerformanceRow(performanceReport, "functions", "active-method:" + method.id, method.duration_ms, { kind: "active-method", status: method.status, count: method.count });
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
      performanceFunctions: performanceReport.functions.length,
      performanceStages: performanceReport.stages.length,
      configuredSources: report.source_results.filter((item) => item.configured !== false).length,
      resultsReturned: allNodes.length + allEvidence.length + report.subdomains.length + report.related_domains.length + report.dns_records.length + report.historical_dns.length + report.archived_urls.length + report.registration_events.length + report.port_scan.open.length,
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
      if (sensor.source_id === "performance") {
        sensor.count = performanceReport.functions.length;
        sensor.note = performanceReport.functions.length + " fonction(s) instrumentée(s); le temps total sera finalisé après la persistance.";
      }
      if (sensor.source_id === "http-head") sensor.note = sensor.count + " réponse(s) HEAD sans corps téléchargé.";
      if (sensor.source_id === "http-options") sensor.note = sensor.count + " réponse(s) OPTIONS; Allow/CORS observés.";
      if (sensor.source_id === "redirects") sensor.note = sensor.count + " hop(s) de redirection vérifié(s).";
      if (sensor.source_id === "entry-points") sensor.note = sensor.count + " point(s) explicitement visible(s), sans wordlist.";
      if (sensor.source_id === "favicon") sensor.note = sensor.count ? "Empreinte favicon calculée sans conserver le fichier." : "Favicon non accessible.";
    }
  }
  const persistenceStage = startPerformanceStage(performanceReport, "persistence");
  const cached = await cacheReport(report);
  const d1Expected = Boolean(env?.DB?.prepare);
  report.persistence = {
    memory: true,
    cache: cached ? "edge" : "best-effort",
    durable_store: d1Expected ? "D1" : "Binding D1 absent ou indisponible; conservation mémoire uniquement",
  };
  const durable = await saveD1Report(report, env, actor);
  if (d1Expected && !durable) report.persistence.durable_store = "Binding D1 indisponible; conservation mémoire uniquement";
  finishPerformanceStage(persistenceStage, { cache: cached ? "edge" : "best-effort", d1: durable ? "saved" : "unavailable" });
  finalizePerformance(performanceReport);
  report.stats.performance_ms = performanceReport.total_ms;
  report.stats.performance_functions = performanceReport.functions.length;
  report.stats.performance_stages = performanceReport.stages.length;
  report.stats.slowest_operation_ms = performanceReport.slowest_operation?.duration_ms || 0;
  for (const sensor of report.sensors || []) {
    if (sensor.source_id === "performance") {
      sensor.count = performanceReport.functions.length;
      sensor.note = performanceReport.total_ms + " ms total; chaque opération expose duration_ms dans le rapport.";
    }
  }
  JOBS.set(jobId, report);
  JOB_OWNERS.set(jobId, { ownerId: actor?.ownerId || "", clientId: actor?.clientId || "" });
  if (JOB_OWNERS.size > 2000) JOB_OWNERS.delete(JOB_OWNERS.keys().next().value);
  await cacheReport(report);
  await saveD1Report(report, env, actor);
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
  for (const record of report.historical_dns || []) rows.push(["historical-dns", report.target_url, record.host, record.type, "DNS history", record.source || "SecurityTrails", record.value + " · " + (record.first_seen || "") + " → " + (record.last_seen || "")]);
  for (const relation of report.related_domains || []) rows.push(["relation", report.target_url, relation.host, "", relation.relation, relation.source, relation.detail]);
  for (const source of report.source_results || []) rows.push(["passive-source", report.target_url, source.id, source.status, "source", source.source_url, source.note]);
  for (const event of report.registration_events || []) rows.push(["rdap-event", report.target_url, event.action, event.date, "registration", event.source, "public metadata"]);
  for (const probe of report.port_scan?.probes || []) rows.push(["port-service", probe.target_url, probe.host, probe.port + "/" + probe.scheme, "service", probe.service || "unknown", probe.state + " · " + (probe.reachability || "unknown") + (probe.http_status ? " · HTTP " + probe.http_status : "")]);
  for (const method of report.active_methods || []) rows.push(["active-method", report.target_url, method.id, method.status, "recon", "BlackTracer", method.detail]);
  for (const stage of report.performance?.stages || []) rows.push(["performance-stage", report.target_url, stage.id, stage.duration_ms + " ms", "timing", "BlackTracer", JSON.stringify(stage)]);
  for (const operation of report.performance?.functions || []) rows.push(["performance-function", report.target_url, operation.id, operation.duration_ms + " ms", "timing", "BlackTracer", JSON.stringify(operation)]);
  for (const target of report.targets || []) for (const finding of target.security?.findings || []) rows.push(["security", target.target_url, finding.title, finding.severity, finding.level, finding.method, finding.detail]);
  return rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

async function resolveReport(jobId, env) {
  if (!jobId) return null;
  let report = JOBS.get(jobId);
  if (!report) report = await readCachedReport(jobId);
  if (!report) report = await readD1Report(jobId, env);
  if (!report) report = await readHistoryReport(jobId, env);
  return report;
}

async function readReportOwner(jobId, env) {
  const memoryOwner = JOB_OWNERS.get(jobId);
  if (memoryOwner) return memoryOwner;
  return readHistoryOwner(jobId, env);
}

function reportMatchesActor(row, actor) {
  if (!row || !actor?.authenticated) return false;
  if (row.ownerId || row.owner_id) return Boolean(actor.ownerId && actor.ownerId === (row.ownerId || row.owner_id));
  return Boolean(actor.clientId && (row.clientId || row.client_id) && actor.clientId === (row.clientId || row.client_id));
}

async function readHistoryOwner(jobId, env) {
  if (!env?.DB?.prepare || !jobId) return null;
  try {
    if (!(await ensureD1Schema(env))) return null;
    return await env.DB.prepare("SELECT owner_id, client_id, expires_at FROM blacktracer_history WHERE job_id = ? LIMIT 1").bind(jobId).first();
  } catch {
    return null;
  }
}

function historyMatchesActor(row, actor) {
  if (!row || !actor?.authenticated) return false;
  if (row.owner_id) return Boolean(actor.ownerId && actor.ownerId === row.owner_id);
  return Boolean(actor.clientId && row.client_id && actor.clientId === row.client_id);
}

async function readAgentJob(agentJobId, env) {
  if (!env?.DB?.prepare || !agentJobId) return null;
  try {
    if (!(await ensureD1Schema(env))) return null;
    return await env.DB.prepare("SELECT * FROM blacktracer_agent_jobs WHERE agent_job_id = ? LIMIT 1").bind(agentJobId).first();
  } catch {
    return null;
  }
}

function agentJobMatchesActor(job, actor, request, env) {
  if (agentTokenMatches(request, env)) return true;
  if (!actor?.authenticated) return false;
  if (job?.owner_id) return Boolean(actor?.ownerId && actor.ownerId === job.owner_id);
  return Boolean(actor?.clientId && job?.client_id && actor.clientId === job.client_id);
}

function normalizeAgentHost(value, allowPrivate = false) {
  const raw = String(value || "").trim();
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : "https://" + raw;
  const parsed = new URL(candidate);
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== "/" && parsed.pathname !== "") throw new Error("Hôte agent invalide.");
  const host = normalizePassiveHost(parsed.hostname);
  if (!host) throw new Error("Hôte agent invalide.");
  if (!allowPrivate && !publicProbeHost(host)) throw new Error("Les cibles privées nécessitent allow_private explicite.");
  return host;
}

function sanitizeAgentResult(payload) {
  const ports = Array.isArray(payload?.ports) ? payload.ports.slice(0, 4096).map((item) => ({
    port: Math.max(1, Math.min(65535, Number(item?.port) || 0)),
    protocol: String(item?.protocol || "tcp").toLowerCase() === "udp" ? "udp" : "tcp",
    state: String(item?.state || "open").slice(0, 24),
    service: truncateText(item?.service || "unknown", 80),
    banner: truncateText(item?.banner || "", 240),
    duration_ms: roundMs(item?.duration_ms),
  })).filter((item) => item.port > 0) : [];
  return {
    status: String(payload?.status || "complete").slice(0, 24),
    ports,
    services: ports,
    duration_ms: roundMs(payload?.duration_ms),
    completed_at: String(payload?.completed_at || nowIso()).slice(0, 64),
    limitations: Array.isArray(payload?.limitations) ? payload.limitations.slice(0, 20).map((item) => truncateText(item, 300)) : [],
    agent_version: truncateText(payload?.agent_version || "unknown", 80),
  };
}

async function runDueWatchlist(env, limit = 10) {
  if (!env?.DB?.prepare || !(await ensureD1Schema(env))) return { available: false, processed: 0, results: [] };
  const bounded = Math.max(1, Math.min(Number(limit) || 10, 25));
  let rows = [];
  try {
    const result = await env.DB.prepare("SELECT * FROM blacktracer_watchlist WHERE enabled = 1 AND next_run_at <= ? ORDER BY next_run_at ASC LIMIT " + bounded).bind(Date.now()).all();
    rows = Array.isArray(result?.results) ? result.results : [];
  } catch {
    return { available: true, processed: 0, results: [], error: "Watchlist indisponible." };
  }
  const results = [];
  for (const watch of rows) {
    try {
      results.push(await runWatchlist(watch, env, { ownerId: watch.owner_id || "", clientId: watch.client_id || "" }));
    } catch (error) {
      results.push({ watch_id: watch.watch_id, error: error instanceof Error ? error.message : "Re-scan indisponible." });
    }
  }
  return { available: true, processed: results.length, results };
}

async function handleApi(request, url, env) {
  const pathname = url.pathname;
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET,POST,DELETE,OPTIONS", "access-control-allow-headers": "Content-Type, X-BlackTracer-Client, X-BlackTracer-Key, X-BlackTracer-Agent-Token, X-BlackTracer-Scheduler-Key" } });
  const actor = await resolveActor(request, env);
  if (pathname === "/api/auth/me" && request.method === "GET") return jsonResponse({ signed_in: Boolean(actor.authenticated), user: authUserDto(actor), roles: ["client", "developer", "admin"] });
  if (pathname === "/api/auth/signup" && request.method === "POST") {
    const limited = rateLimitFailure(request, actor, env, "auth-signup");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    const email = normalizedEmail(payload?.email);
    const password = String(payload?.password || "");
    const validationError = validateCredentials(email, password);
    if (validationError) return jsonResponse({ error: validationError }, 422);
    const displayName = String(payload?.name || email.split("@")[0] || "Utilisateur").trim().slice(0, 80);
    try {
      if (!(await ensureD1Schema(env))) return jsonResponse({ error: "Le stockage des comptes est indisponible." }, 503);
      const existing = await env.DB.prepare("SELECT user_id FROM blacktracer_users WHERE email = ? LIMIT 1").bind(email).first();
      if (existing) return jsonResponse({ error: "Cette adresse est déjà inscrite." }, 409);
      const userId = randomId("user");
      const salt = base64Url(randomBytes(16));
      const hash = await passwordHash(password, salt);
      const createdAt = nowIso();
      const role = roleForEmail(email, env);
      await env.DB.prepare("INSERT INTO blacktracer_users (user_id, email, display_name, password_hash, password_salt, role, disabled, created_at, last_login_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)").bind(userId, email, displayName, hash, salt, role, createdAt, createdAt).run();
      const session = await createSession(userId, request, env);
      return jsonResponse({ signed_in: true, user: { id: userId, email, name: displayName, role, source: "session" } }, 201, { "set-cookie": session.cookie });
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : "Inscription indisponible." }, 503);
    }
  }
  if (pathname === "/api/auth/login" && request.method === "POST") {
    const limited = rateLimitFailure(request, actor, env, "auth-login");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    const email = normalizedEmail(payload?.email);
    const password = String(payload?.password || "");
    if (!email || !password) return jsonResponse({ error: "E-mail et mot de passe requis." }, 422);
    try {
      if (!(await ensureD1Schema(env))) return jsonResponse({ error: "Le stockage des comptes est indisponible." }, 503);
      const row = await env.DB.prepare("SELECT * FROM blacktracer_users WHERE email = ? LIMIT 1").bind(email).first();
      const candidate = row ? await passwordHash(password, row.password_salt) : "invalid";
      if (!row || row.disabled || !constantTimeEqual(candidate, row.password_hash)) return jsonResponse({ error: "Identifiants invalides." }, 401);
      const effectiveRole = roleForEmail(row.email, env);
      await env.DB.prepare("UPDATE blacktracer_users SET role = ?, last_login_at = ? WHERE user_id = ?").bind(effectiveRole, nowIso(), row.user_id).run();
      const session = await createSession(row.user_id, request, env);
      return jsonResponse({ signed_in: true, user: { id: row.user_id, email: row.email, name: row.display_name, role: effectiveRole, source: "session" } }, 200, { "set-cookie": session.cookie });
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : "Connexion indisponible." }, 503);
    }
  }
  if (pathname === "/api/auth/logout" && request.method === "POST") {
    try {
      const token = cookieValue(request, "blacktracer_session");
      if (token && env?.DB?.prepare && await ensureD1Schema(env)) await env.DB.prepare("DELETE FROM blacktracer_sessions WHERE token_hash = ?").bind(await sha256Text(token)).run();
    } catch {
      // Always clear the browser cookie even if the durable session store is unavailable.
    }
    return jsonResponse({ signed_in: false }, 200, { "set-cookie": clearSessionCookie(request) });
  }
  if (pathname === "/api/config" && request.method === "GET") return jsonResponse(configForEnv(env, actor));
  if (pathname === "/api/technology/demo" && request.method === "GET") return jsonResponse(DEMO_REPORT);
  if (pathname === "/api/admin/overview" && request.method === "GET") {
    const blocked = roleFailure(actor, ["admin"]);
    if (blocked) return blocked;
    if (!(await ensureD1Schema(env))) return jsonResponse({ error: "Le stockage administrateur est indisponible." }, 503);
    try {
      const [users, history, watches, agents] = await Promise.all([
        env.DB.prepare("SELECT user_id, email, display_name, role, disabled, created_at, last_login_at FROM blacktracer_users ORDER BY created_at DESC LIMIT 50").all(),
        env.DB.prepare("SELECT COUNT(*) AS count FROM blacktracer_history").first(),
        env.DB.prepare("SELECT COUNT(*) AS count FROM blacktracer_watchlist WHERE enabled = 1").first(),
        env.DB.prepare("SELECT COUNT(*) AS count FROM blacktracer_agent_jobs WHERE status IN ('queued', 'running')").first(),
      ]);
      return jsonResponse({ role: actor.role, stats: { users: Number(users?.results?.length || 0), history: Number(history?.count || 0), active_watchlist: Number(watches?.count || 0), agent_pending: Number(agents?.count || 0) }, users: users?.results || [], posture: configForEnv(env, actor) });
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : "Espace administrateur indisponible." }, 503);
    }
  }
  if (pathname === "/api/developer/overview" && request.method === "GET") {
    const blocked = roleFailure(actor, ["developer", "admin"]);
    if (blocked) return blocked;
    const config = configForEnv(env, actor);
    return jsonResponse({ role: actor.role, version: CONFIG.version || "2.6.0", active_methods: ACTIVE_METHOD_CATALOG, sources: config.sources, security_controls: { auth: "session-cookie + RBAC", ssrf: "DNS public + redirections manuelles", report_access: "propriété vérifiée", rate_limit: "fenêtre mémoire bornée", fuzzing: "GET bornés · 40 cas maximum · sans payload d’injection" } });
  }
  if (pathname === "/api/ai/analyze" && request.method === "POST") {
    const limited = rateLimitFailure(request, actor, env, "ai");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    const isDemo = payload?.demo === true;
    const blocked = isDemo ? null : accessFailure(request, env, actor);
    if (blocked) return blocked;
    const reportId = String(payload?.job_id || "");
    if (!isDemo) {
      const owner = await readReportOwner(reportId, env);
      if (!reportMatchesActor(owner, actor)) return jsonResponse({ error: "Rapport non accessible." }, 403);
    }
    const report = isDemo ? DEMO_REPORT : await resolveReport(reportId, env);
    if (!report) return jsonResponse({ error: "Rapport introuvable pour l’analyse IA." }, 404);
    try {
      return jsonResponse(await analyzeReportWithAi(report, env, payload?.force === true));
    } catch (caught) {
      return jsonResponse({ error: caught instanceof Error ? caught.message : "Analyse IA indisponible." }, 502);
    }
  }
  if (pathname === "/api/fuzzing" && request.method === "POST") {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    const limited = rateLimitFailure(request, actor, env, "fuzzing");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    if (payload?.authorized !== true) return jsonResponse({ error: "Confirmez votre autorisation avant de lancer le fuzzing." }, 422);
    try {
      const target = String(payload?.url || "").trim();
      if (!target) return jsonResponse({ error: "Une URL publique est requise." }, 422);
      return jsonResponse(await runSafeContentFuzzing(target, payload?.paths));
    } catch (caught) {
      return jsonResponse({ error: caught instanceof Error ? caught.message : "Fuzzing indisponible." }, 422);
    }
  }
  if (pathname === "/api/technology/jobs" && request.method === "POST") {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    const limited = rateLimitFailure(request, actor, env, "scan");
    if (limited) return limited;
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
      }, null, env, actor));
    } catch (caught) {
      return jsonResponse({ error: caught instanceof Error ? caught.message : "Paramètres de cible invalides." }, 422);
    }
  }
  if (pathname === "/api/history" && request.method === "GET") {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    return jsonResponse({ available: Boolean(env?.DB?.prepare), rows: await readHistoryRows(env, actor, url.searchParams.get("limit")) });
  }
  if (pathname.startsWith("/api/history/") && !pathname.endsWith("/compare") && request.method === "GET") {
    const jobId = decodeURIComponent(pathname.slice("/api/history/".length));
    const owner = await readHistoryOwner(jobId, env);
    if (!historyMatchesActor(owner, actor)) return jsonResponse({ error: "Historique non accessible." }, 403);
    const report = await readHistoryReport(jobId, env);
    return report ? jsonResponse(report) : jsonResponse({ error: "Historique introuvable ou expiré." }, 404);
  }
  if (pathname === "/api/history/compare" && request.method === "GET") {
    const leftId = String(url.searchParams.get("left") || "");
    const rightId = String(url.searchParams.get("right") || "");
    const leftOwner = await readHistoryOwner(leftId, env);
    const rightOwner = await readHistoryOwner(rightId, env);
    if (!historyMatchesActor(leftOwner, actor) || !historyMatchesActor(rightOwner, actor)) return jsonResponse({ error: "Comparaison non accessible." }, 403);
    const [left, right] = await Promise.all([readHistoryReport(leftId, env), readHistoryReport(rightId, env)]);
    if (!left || !right) return jsonResponse({ error: "Les deux rapports sont nécessaires." }, 404);
    return jsonResponse({ left: leftId, right: rightId, diff: compareReports(left, right) });
  }
  if (pathname === "/api/watchlist" && request.method === "GET") {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    return jsonResponse({ available: Boolean(env?.DB?.prepare), rows: await readWatchlistRows(env, actor) });
  }
  if (pathname === "/api/watchlist" && request.method === "POST") {
    const blocked = accessFailure(request, env, actor, { write: true });
    if (blocked) return blocked;
    const limited = rateLimitFailure(request, actor, env, "watchlist");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    if (payload?.authorized !== true) return jsonResponse({ error: "Confirmez votre autorisation avant d’activer la surveillance." }, 422);
    if (!actor.ownerId && !actor.clientId) return jsonResponse({ error: "Identité de session ou identifiant client requis." }, 401);
    try {
      if (!(await ensureD1Schema(env))) return jsonResponse({ error: "Le binding D1 est indisponible." }, 503);
      const targetUrl = normalizeUrl(payload.url);
      const intervalHours = Math.max(1, Math.min(Number(payload.interval_hours) || 24, 24 * 7));
      const watchId = randomId("watch");
      const now = Date.now();
      await env.DB.prepare("INSERT INTO blacktracer_watchlist (watch_id, owner_id, client_id, target_url, options_json, interval_hours, enabled, next_run_at, last_run_at, last_job_id, last_fingerprint, last_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, NULL, NULL, 'scheduled', ?, ?)")
        .bind(watchId, actor.ownerId || null, actor.clientId || null, targetUrl, JSON.stringify(sanitizeWatchOptions(payload)), intervalHours, now + intervalHours * 60 * 60 * 1000, nowIso(), nowIso()).run();
      return jsonResponse({ watch_id: watchId, target_url: targetUrl, interval_hours: intervalHours, next_run_at: now + intervalHours * 60 * 60 * 1000 }, 201);
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : "Surveillance invalide." }, 422);
    }
  }
  if (pathname.startsWith("/api/watchlist/")) {
    const parts = pathname.slice("/api/watchlist/".length).split("/").filter(Boolean);
    const watch = await readWatchlistRow(decodeURIComponent(parts[0] || ""), env);
    if (!watch || !watchMatchesActor(watch, actor, request, env)) return jsonResponse({ error: "Surveillance non accessible." }, 403);
    if (parts.length === 1 && request.method === "GET") return jsonResponse(watch);
    if (parts[1] === "run" && request.method === "POST") {
      const limited = rateLimitFailure(request, actor, env, "watchlist-run");
      if (limited) return limited;
      try { return jsonResponse(await runWatchlist(watch, env, actor)); } catch (error) { return jsonResponse({ error: error instanceof Error ? error.message : "Re-scan indisponible." }, 502); }
    }
    if (parts.length === 1 && request.method === "DELETE") {
      await env.DB.prepare("UPDATE blacktracer_watchlist SET enabled = 0, last_status = 'disabled', updated_at = ? WHERE watch_id = ?").bind(nowIso(), watch.watch_id).run();
      return jsonResponse({ ok: true, watch_id: watch.watch_id, enabled: false });
    }
  }
  if (pathname === "/api/monitor/run-due" && request.method === "POST") {
    const schedulerKey = String(env?.BLACKTRACER_SCHEDULER_KEY || "");
    const supplied = String(request.headers.get("x-blacktracer-scheduler-key") || "");
    if (!schedulerKey || supplied !== schedulerKey) return jsonResponse({ error: "Scheduler non authentifié." }, 401);
    return jsonResponse(await runDueWatchlist(env, url.searchParams.get("limit")));
  }
  if (pathname === "/api/agent/jobs" && request.method === "GET") {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    if (!(await ensureD1Schema(env))) return jsonResponse({ available: false, rows: [] });
    const rows = agentTokenMatches(request, env)
      ? await env.DB.prepare("SELECT agent_job_id, target_host, status, created_at, updated_at, expires_at FROM blacktracer_agent_jobs WHERE expires_at >= ? ORDER BY created_at DESC LIMIT 25").bind(Date.now()).all()
      : actor.ownerId || actor.clientId ? await env.DB.prepare("SELECT agent_job_id, target_host, status, created_at, updated_at, expires_at FROM blacktracer_agent_jobs WHERE (owner_id = ? OR client_id = ?) AND expires_at >= ? ORDER BY created_at DESC LIMIT 25").bind(actor.ownerId || "", actor.clientId || "", Date.now()).all() : { results: [] };
    const summaries = (rows?.results || []).map((row) => {
      let result = null;
      try { result = row.result_json ? JSON.parse(row.result_json) : null; } catch { result = null; }
      return { ...row, open_ports: Array.isArray(result?.ports) ? result.ports.length : 0, duration_ms: result?.duration_ms || null };
    });
    return jsonResponse({ available: true, rows: summaries });
  }
  if (pathname === "/api/agent/jobs" && request.method === "POST") {
    const blocked = accessFailure(request, env, actor, { write: true });
    if (blocked) return blocked;
    const limited = rateLimitFailure(request, actor, env, "agent-job");
    if (limited) return limited;
    let payload;
    try { payload = await request.json(); } catch { return jsonResponse({ error: "Le corps JSON est invalide." }, 400); }
    if (payload?.authorized !== true) return jsonResponse({ error: "Confirmez l’autorisation de la cible." }, 422);
    if (!actor.ownerId && !actor.clientId && !agentTokenMatches(request, env)) return jsonResponse({ error: "Identité de session requise." }, 401);
    try {
      if (!(await ensureD1Schema(env))) return jsonResponse({ error: "Le binding D1 est indisponible." }, 503);
      const targetHost = normalizeAgentHost(payload.target || payload.host, payload.allow_private === true && Boolean(actor.ownerId));
      const agentJobId = randomId("agent");
      const now = nowIso();
      const options = { tcp_all_ports: true, service_banners: payload.service_banners !== false, udp_best_effort: payload.udp_best_effort === true, allow_private: payload.allow_private === true && Boolean(actor.ownerId) };
      await env.DB.prepare("INSERT INTO blacktracer_agent_jobs (agent_job_id, owner_id, client_id, target_host, options_json, status, result_json, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, 'queued', NULL, ?, ?, ?)")
        .bind(agentJobId, actor.ownerId || null, actor.clientId || null, targetHost, JSON.stringify(options), now, now, Date.now() + 24 * 60 * 60 * 1000).run();
      return jsonResponse({ agent_job_id: agentJobId, target_host: targetHost, status: "queued", options }, 201);
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : "Job agent invalide." }, 422);
    }
  }
  if (pathname === "/api/agent/jobs/claim" && request.method === "POST") {
    if (!agentTokenMatches(request, env)) return jsonResponse({ error: "Agent non authentifié." }, 401);
    if (!(await ensureD1Schema(env))) return jsonResponse({ job: null });
    const row = await env.DB.prepare("SELECT * FROM blacktracer_agent_jobs WHERE status = 'queued' AND expires_at >= ? ORDER BY created_at ASC LIMIT 1").bind(Date.now()).first();
    if (!row) return jsonResponse({ job: null });
    await env.DB.prepare("UPDATE blacktracer_agent_jobs SET status = 'running', updated_at = ? WHERE agent_job_id = ? AND status = 'queued'").bind(nowIso(), row.agent_job_id).run();
    return jsonResponse({ job: { agent_job_id: row.agent_job_id, target_host: row.target_host, options: JSON.parse(row.options_json || "{}") } });
  }
  if (pathname.startsWith("/api/agent/jobs/") && request.method === "GET") {
    const job = await readAgentJob(decodeURIComponent(pathname.slice("/api/agent/jobs/".length)), env);
    if (!job || !agentJobMatchesActor(job, actor, request, env)) return jsonResponse({ error: "Job agent non accessible." }, 403);
    return jsonResponse({ ...job, options: JSON.parse(job.options_json || "{}"), result: job.result_json ? JSON.parse(job.result_json) : null });
  }
  if (pathname.startsWith("/api/agent/jobs/") && pathname.endsWith("/result") && request.method === "POST") {
    if (!agentTokenMatches(request, env)) return jsonResponse({ error: "Agent non authentifié." }, 401);
    const agentJobId = decodeURIComponent(pathname.slice("/api/agent/jobs/".length, -"/result".length));
    const job = await readAgentJob(agentJobId, env);
    if (!job) return jsonResponse({ error: "Job agent introuvable." }, 404);
    const length = Number(request.headers.get("content-length") || 0);
    if (length > MAX_AGENT_RESULT_BYTES) return jsonResponse({ error: "Résultat agent trop volumineux." }, 413);
    let payload;
    try {
      const body = await request.text();
      if (body.length > MAX_AGENT_RESULT_BYTES) return jsonResponse({ error: "Résultat agent trop volumineux." }, 413);
      payload = JSON.parse(body);
    } catch { return jsonResponse({ error: "Résultat agent invalide." }, 400); }
    const result = sanitizeAgentResult(payload);
    await env.DB.prepare("UPDATE blacktracer_agent_jobs SET status = ?, result_json = ?, updated_at = ? WHERE agent_job_id = ?").bind(result.status === "error" ? "error" : "complete", JSON.stringify(result), nowIso(), agentJobId).run();
    return jsonResponse({ ok: true, agent_job_id: agentJobId, status: result.status });
  }
  if (pathname.startsWith("/api/technology/jobs/")) {
    const blocked = accessFailure(request, env, actor);
    if (blocked) return blocked;
    const parts = pathname.slice("/api/technology/jobs/".length).split("/").filter(Boolean);
    const owner = await readReportOwner(decodeURIComponent(parts[0] || ""), env);
    if (!reportMatchesActor(owner, actor)) return jsonResponse({ error: "Cartographie non accessible." }, 403);
    if (parts[1] === "ai" && request.method === "GET") {
      const limited = rateLimitFailure(request, actor, env, "ai-report");
      if (limited) return limited;
    }
    const report = await resolveReport(parts[0], env);
    if (!report) return jsonResponse({ error: "Cartographie introuvable." }, 404);
    if (parts.length === 1 && request.method === "GET") return jsonResponse(report);
    if (parts[1] === "cancel" && request.method === "POST") return jsonResponse({ ok: true });
    if (parts[1] === "ai" && request.method === "GET") return jsonResponse(await analyzeReportWithAi(report, env));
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
