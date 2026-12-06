const state = { report: null, filter: "all", search: "", poll: null, selectedTarget: null };
const $ = (selector) => document.querySelector(selector);
const LAYER_LABELS = { frontend: "Frontend", backend: "Backend", content: "CMS / contenu", data: "Données", infrastructure: "Infrastructure", security: "Sécurité", analytics: "Analytics", observability: "Observabilité", tooling: "Outillage" };
const LAYER_COLORS = { frontend: "teal", backend: "violet", content: "amber", data: "coral", infrastructure: "teal", security: "violet", analytics: "amber", observability: "coral", tooling: "teal" };
const KIND_LABELS = { technology: "Technologie", framework: "Framework", library: "Bibliothèque", cms: "CMS", runtime: "Runtime", server: "Serveur", cdn: "CDN", hosting: "Hébergement", platform: "Plateforme", build_tool: "Outil de build", service: "Service", analytics: "Analytics", security: "Sécurité", template: "Template" };

function escapeHtml(value) { return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#039;", "\"": "&quot;" }[char])); }
function setText(selector, value) { const node = $(selector); if (node) node.textContent = value; }
async function api(path, options = {}) { const response = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || ("Erreur HTTP " + response.status)); return payload; }
function sourceInitials(name) { return name.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(); }
function layerLabel(layer) { return LAYER_LABELS[layer] || layer; }
function kindLabel(kind) { return KIND_LABELS[kind] || kind || "Technologie"; }
function targetMaps(report) { return report?.targets?.length ? report.targets : (report ? [report] : []); }
function viewReport(report = state.report) { const maps = targetMaps(report); return maps.find((item) => item.target_url === state.selectedTarget) || maps[0] || report; }
function versionLabel(item) { return item?.version_status === "exact" ? "Version exacte · " + (item.version || "—") : "Version non exposée"; }
function evidenceVersion(item) { return item?.version || item?.details?.version || (item?.value?.includes(" · ") ? item.value.split(" · ").slice(1).join(" · ") : "—"); }

function renderCatalog(sensors) {
  setText("#source-count", String(sensors.length).padStart(2, "0"));
  $("#source-list").innerHTML = sensors.map((sensor) => "<div class=\"source-item\"><div class=\"source-avatar\">" + sourceInitials(sensor.name) + "</div><div class=\"source-info\"><strong>" + escapeHtml(sensor.name) + "</strong><span>" + escapeHtml(sensor.method) + " · " + escapeHtml(sensor.description) + "</span></div><div class=\"source-status configured\"><span class=\"status-dot\"></span>Prêt</div></div>").join("");
}

function renderStatus(report) {
  const running = ["queued", "running", "cancelling"].includes(report.status);
  $("#run-status").classList.toggle("hidden", !running && !state.report);
  setText("#run-title", report.status === "complete" ? "Carte terminée" : report.status === "error" ? "Cartographie partielle" : report.status === "cancelled" ? "Cartographie arrêtée" : "Lecture de la stack publique");
  setText("#run-mode", report.mode || "URL publique");
  const progress = Number(report.progress || 0); setText("#run-percent", progress + "%"); $("#progress-bar").style.width = progress + "%";
  const sensors = report.sensors || []; const completed = sensors.filter((item) => ["complete", "error", "skipped"].includes(item.status)).length;
  setText("#run-detail", running ? completed + " / " + sensors.length + " capteurs traités…" : completed + " capteurs traités · " + (report.completed_at ? new Date(report.completed_at).toLocaleString("fr-FR") : ""));
  $("#cancel-button").classList.toggle("hidden", !running); $("#run-pulse").className = "run-pulse " + (report.status === "complete" ? "done" : report.status === "error" ? "error" : "");
}

function renderMetrics(report) {
  const stats = report.stats || {}; const maps = targetMaps(report); const subdomains = stats.subdomains_found ?? report.subdomains?.length ?? 0; const related = stats.related_domains ?? report.related_domains?.length ?? 0;
  setText("#metric-technologies", stats.technologies ?? "—"); setText("#metric-versions", stats.exact_versions ?? stats.versions ?? "—"); setText("#metric-layers", stats.layers_covered ?? "—"); setText("#metric-alerts", stats.alerts ?? 0);
  setText("#metric-targets", stats.target_maps ?? maps.length ?? "—"); setText("#metric-subdomains", subdomains); setText("#metric-related", related);
  setText("#metric-evidence-note", stats.total_evidence ? stats.total_evidence + " signaux dédupliqués" : "En attente d’une URL"); setText("#metric-host-note", stats.exact_versions ? "Versions explicitement exposées" : "Aucune version exacte encore"); setText("#metric-source-note", (stats.libraries ?? 0) + " bibliothèques · " + (stats.templates ?? 0) + " templates"); setText("#metric-alert-note", stats.alerts ? "Limites à examiner" : "Aucune alerte de couverture");
  setText("#metric-target-note", maps.length > 1 ? "Racine + sous-domaines" : "Carte de l’URL racine"); setText("#metric-subdomain-note", report.passive_sources?.length ? "Sources publiques passives" : "Découverte désactivée"); setText("#metric-related-note", related ? "Certificats · CNAME · PTR" : "Aucune relation publique");
  setText("#metric-security-score", stats.security_score ?? "—"); setText("#metric-security-note", stats.security_grade ? "Grade " + stats.security_grade + " · contrôles publics" : "HTTP · TLS · DNS");
}

function renderFindings(findings) {
  const list = $("#findings-list");
  if (!findings?.length) { list.innerHTML = "<div class=\"empty-state\"><div class=\"empty-icon\">◌</div><strong>Votre synthèse apparaîtra ici</strong><p>Entrez une URL ou ouvrez la démo pour voir les observations.</p></div>"; return; }
  list.innerHTML = findings.map((item) => "<div class=\"finding " + escapeHtml(item.level || "info") + "\"><span class=\"finding-bar\"></span><div><strong>" + escapeHtml(item.title) + "</strong><p>" + escapeHtml(item.detail) + "</p></div></div>").join("");
}

function renderDistribution(report) {
  const view = viewReport(report); const nodes = view?.technologies || []; const layers = {};
  nodes.forEach((node) => { layers[node.layer] = (layers[node.layer] || 0) + 1; });
  const values = Object.entries(layers).sort((a, b) => b[1] - a[1]); const total = values.reduce((sum, item) => sum + item[1], 0); setText("#donut-total", nodes.length || 0);
  if (!total) { $("#donut").style.background = "conic-gradient(rgba(255,255,255,.07) 0 100%)"; $("#category-legend").innerHTML = "<div class=\"legend-empty\">Aucune couche à répartir.</div>"; return; }
  let cursor = 0; const colors = { teal: "var(--teal)", violet: "var(--violet)", amber: "var(--amber)", coral: "var(--coral)" }; const segments = values.map(([layer, count]) => { const start = cursor; cursor += count / total * 100; return colors[LAYER_COLORS[layer] || "teal"] + " " + start + "% " + cursor + "%"; }); $("#donut").style.background = "conic-gradient(" + segments.join(", ") + ")";
  $("#category-legend").innerHTML = values.slice(0, 5).map(([layer, count]) => "<div class=\"legend-entry\"><i style=\"background:" + colors[LAYER_COLORS[layer] || "teal"] + "\"></i><span>" + escapeHtml(layerLabel(layer)) + "</span><b>" + count + "</b></div>").join("");
}

function renderTechMap(report) {
  const view = viewReport(report); const nodes = view?.technologies || []; const host = view?.target_host || report.target_host;
  setText("#map-note", nodes.length ? host + " · " + nodes.length + " éléments · carte sélectionnée" : "Aucune URL analysée");
  if (!nodes.length) { $("#tech-map-grid").innerHTML = "<div class=\"map-empty\"><div class=\"empty-icon\">◫</div><strong>La carte de la stack apparaîtra ici</strong><p>Frontend, backend, données, infrastructure, sécurité et outillage.</p></div>"; return; }
  const groups = {}; nodes.forEach((node) => { (groups[node.layer] ||= []).push(node); }); const order = ["frontend", "backend", "data", "content", "infrastructure", "security", "analytics", "observability", "tooling"];
  $("#tech-map-grid").innerHTML = Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((layer) => "<div class=\"tech-layer\"><div class=\"tech-layer-head\"><strong>" + escapeHtml(layerLabel(layer)) + "</strong><span>" + groups[layer].length + "</span></div><div class=\"tech-node-list\">" + groups[layer].map((node) => "<div class=\"tech-node\"><strong>" + escapeHtml(node.name) + "</strong><small><em class=\"map-kind\">" + escapeHtml(kindLabel(node.kind)) + "</em> · <span class=\"" + (node.version_status === "exact" ? "version-exact" : "version-hidden") + "\">" + escapeHtml(versionLabel(node)) + "</span> · " + (node.release_year || "année inconnue") + "</small><em>" + escapeHtml(node.confidence) + " · " + (node.evidence_count || 0) + " signal" + ((node.evidence_count || 0) > 1 ? "s" : "") + "</em></div>").join("") + "</div></div>").join("");
}

function renderSurface(report) {
  const maps = targetMaps(report); const selected = viewReport(report)?.target_url;
  const related = report.related_domains || [];
  const warnings = report.warnings || [];
  setText("#surface-note", maps.length ? maps.length + " URL(s) · " + (report.subdomains?.length || 0) + " sous-domaine(s) · " + related.length + " domaine(s) lié(s)" : "Aucune surface analysée");
  $("#target-list").innerHTML = maps.length ? maps.map((target) => "<button type=\"button\" class=\"target-card " + (target.target_url === selected ? "active " : "") + (target.status === "error" ? "error" : "") + "\" data-target-url=\"" + escapeHtml(target.target_url) + "\"><span class=\"target-card-top\"><strong>" + escapeHtml(target.target_host || target.target_url) + "</strong><span class=\"target-card-status\">" + escapeHtml(target.status) + "</span></span><span class=\"target-card-url\">" + escapeHtml(target.target_url) + "</span><span class=\"target-card-meta\"><span><b>" + (target.technologies?.length || 0) + "</b> éléments</span><span><b>" + (target.evidence?.length || 0) + "</b> preuves</span>" + (target.http_status ? "<span>HTTP <b>" + target.http_status + "</b></span>" : "") + (target.security?.grade ? "<span>Posture <b>" + escapeHtml(target.security.grade) + "</b></span>" : "") + "</span></button>").join("") : "<div class=\"table-empty\">Les URLs cartographiées apparaîtront ici.</div>";
  const dns = report.dns_records || [];
  $("#dns-body").innerHTML = dns.length ? dns.slice(0, 300).map((record) => "<tr><td><span class=\"category-tag\">" + escapeHtml(record.type) + "</span></td><td class=\"value-cell\">" + escapeHtml(record.value) + "</td></tr>").join("") : "<tr><td colspan=\"2\"><div class=\"table-empty\">Aucun enregistrement DNS collecté.</div></td></tr>";
  const sources = report.passive_sources || [];
  $("#surface-sources").innerHTML = sources.length ? sources.map((source) => "<span class=\"source-badge\" title=\"" + escapeHtml(source.description) + "\">" + escapeHtml(source.name) + " · " + escapeHtml(source.method) + "</span>").join("") : "<span class=\"source-badge\">Aucune source passive</span>";
  $("#surface-warnings").innerHTML = warnings.length ? warnings.slice(0, 6).map((warning) => "<div class=\"surface-warning\">" + escapeHtml(warning) + "</div>").join("") : "";
  const relationEmpty = ["queued", "running", "cancelling"].includes(report.status) ? "Collecte des certificats et des relations publiques en cours…" : warnings.length ? "Aucune relation retournée par les sources disponibles pour cette passe." : "Aucun domaine lié public observé.";
  $("#related-body").innerHTML = related.length ? related.slice(0, 500).map((item) => "<tr><td class=\"value-cell\">" + escapeHtml(item.host) + "</td><td><span class=\"category-tag\">" + escapeHtml(item.relation) + "</span><br><small class=\"version-hidden\">" + escapeHtml(item.detail || item.source || "Source publique") + "</small></td></tr>").join("") : "<tr><td colspan=\"2\"><div class=\"table-empty\">" + relationEmpty + "</div></td></tr>";
}

function renderSecurity(report) {
  const posture = viewReport(report)?.security || {};
  const findings = posture.findings || [];
  const checks = posture.checks || [];
  const score = posture.score ?? "—";
  const grade = posture.grade || "—";
  setText("#security-note", posture.grade ? "Grade " + posture.grade + " · " + score + "/100" : "Aucune posture analysée");
  $("#security-summary").innerHTML = posture.grade ? "<div class=\"security-score grade-" + escapeHtml(grade) + "\"><strong>" + escapeHtml(score) + "</strong><span>Score racine · grade " + escapeHtml(grade) + "</span></div><div class=\"security-summary-copy\"><strong>" + findings.filter((item) => ["high", "medium"].includes(item.severity)).length + " observation(s) prioritaire(s)</strong><span>Les contrôles sont publics, bornés et ne valident pas l'exploitabilité.</span></div>" : "<div class=\"security-score\"><strong>—</strong><span>Score racine</span></div><div class=\"security-summary-copy\"><strong>En attente d’une URL</strong><span>La posture sera calculée après la cartographie.</span></div>";
  $("#security-checks").innerHTML = checks.length ? checks.map((item) => "<div class=\"security-check\"><span class=\"check-status " + escapeHtml(item.status || "unknown") + "\"></span><div><strong>" + escapeHtml(item.label || item.id || "Contrôle") + "</strong><small>" + escapeHtml(item.observed || item.status || "") + "</small></div></div>").join("") : "<div class=\"table-empty\">Les contrôles apparaîtront ici.</div>";
  $("#security-findings").innerHTML = findings.length ? findings.slice(0, 30).map((item) => "<div class=\"security-finding " + escapeHtml(item.level || "info") + "\"><div class=\"security-finding-top\"><strong>" + escapeHtml(item.title || "Observation") + "</strong><span class=\"confidence-tag " + escapeHtml(item.severity || "info") + "\">" + escapeHtml(item.severity || "info") + "</span></div><p>" + escapeHtml(item.detail || "") + "</p><small>Action : " + escapeHtml(item.recommendation || "Vérifier dans le périmètre autorisé.") + "</small></div>").join("") : "<div class=\"table-empty\">Aucune observation de posture.</div>";
  const endpoints = posture.endpoints || [];
  $("#security-endpoints").innerHTML = endpoints.length ? endpoints.map((item) => "<span class=\"source-badge\" title=\"" + escapeHtml(item.url || "") + "\">" + escapeHtml(item.label || item.path || "Fichier") + " · HTTP " + escapeHtml(item.status || "—") + "</span>").join("") : "<span class=\"source-badge\">Aucun fichier observé</span>";
}

function currentEvidence() { return viewReport()?.evidence || []; }
function filteredEvidence() { const evidence = currentEvidence(); const search = state.search.toLowerCase().trim(); return evidence.filter((item) => (state.filter === "all" || item.layer === state.filter) && (!search || [item.value, item.label, item.source, item.technology, item.layer, item.kind, item.version_status].join(" ").toLowerCase().includes(search))); }

function renderEvidence() {
  const evidence = currentEvidence(); const counts = { all: evidence.length, frontend: 0, backend: 0, data: 0, infrastructure: 0, security: 0 }; evidence.forEach((item) => { if (counts[item.layer] !== undefined) counts[item.layer] += 1; }); Object.entries(counts).forEach(([key, count]) => setText("#filter-" + key + "-count", count));
  const items = filteredEvidence(); setText("#table-count", items.length + " signal" + (items.length === 1 ? "" : "s")); if (!items.length) { $("#evidence-body").innerHTML = "<tr><td colspan=\"7\"><div class=\"table-empty\">Aucun signal ne correspond à ce filtre.</div></td></tr>"; return; }
  $("#evidence-body").innerHTML = items.slice(0, 400).map((item) => "<tr data-evidence-index=\"" + evidence.indexOf(item) + "\"><td class=\"value-cell\">" + escapeHtml(item.value) + "</td><td><span class=\"map-kind\">" + escapeHtml(kindLabel(item.kind)) + "</span></td><td><span class=\"category-tag\">" + escapeHtml(layerLabel(item.layer)) + "</span></td><td>" + escapeHtml(item.source) + " · " + escapeHtml(item.label) + "<br><small class=\"" + (item.version_status === "exact" ? "version-exact" : "version-hidden") + "\">" + escapeHtml(item.version_status === "exact" ? "Version exacte · " + evidenceVersion(item) : "Version non exposée") + "</small></td><td><span class=\"confidence-tag " + escapeHtml(item.confidence) + "\">" + escapeHtml(item.confidence) + "</span></td><td>" + escapeHtml(new Date(item.observed_at).toLocaleDateString("fr-FR")) + "</td><td class=\"row-arrow\">›</td></tr>").join("");
}

function renderReport(report) {
  state.report = report; const maps = targetMaps(report); if (!maps.some((item) => item.target_url === state.selectedTarget)) state.selectedTarget = maps[0]?.target_url || null;
  renderStatus(report); renderMetrics(report); renderSurface(report); renderSecurity(report); const view = viewReport(report); renderFindings([...(view?.findings || report.findings || []), ...(view?.security?.findings || [])]); renderDistribution(report); renderTechMap(report); renderEvidence();
  ["json", "csv", "html"].forEach((suffix) => { const button = $("#export-" + suffix); button.disabled = !report.job_id || report.status !== "complete"; button.onclick = () => { if (!button.disabled) window.location.href = "/api/technology/jobs/" + report.job_id + "/export." + suffix; }; });
  const running = ["queued", "running", "cancelling"].includes(report.status); $("#launch-button").disabled = running;
}

async function loadDemo() { clearMessage(); state.selectedTarget = null; try { const report = await api("/api/technology/demo"); renderReport(report); showMessage("Démo locale chargée — aucune URL réelle n’a été interrogée."); } catch (error) { showMessage(error.message, true); } }
async function pollJob(jobId) { if (state.poll) clearInterval(state.poll); state.poll = setInterval(async () => { try { const report = await api("/api/technology/jobs/" + jobId); renderReport(report); if (["complete", "error", "cancelled"].includes(report.status)) { clearInterval(state.poll); state.poll = null; } } catch (error) { clearInterval(state.poll); state.poll = null; showMessage(error.message, true); } }, 1000); }
function showMessage(message, error = false) { setText("#form-message", message); $("#form-message").className = "form-message " + (error ? "error" : "success"); }
function clearMessage() { setText("#form-message", ""); $("#form-message").className = "form-message"; }

async function startScan(event) {
  event.preventDefault(); clearMessage(); const url = $("#target").value.trim(); if (!url) return showMessage("Saisissez une URL publique.", true); if (!$("#authorized").checked) return showMessage("Confirmez votre autorisation avant de lancer la cartographie.", true); $("#launch-button").disabled = true; state.selectedTarget = null; showMessage("Préparation de la cartographie…");
  try { const report = await api("/api/technology/jobs", { method: "POST", body: JSON.stringify({ url, authorized: true, include_assets: $("#include-assets").checked, include_subdomains: $("#include-subdomains").checked, include_dns: $("#include-dns").checked, subdomain_limit: Number($("#subdomain-limit").value || 12) }) }); renderReport(report); showMessage("Cartographie lancée. Les capteurs travaillent source par source."); pollJob(report.job_id); } catch (error) { $("#launch-button").disabled = false; showMessage(error.message, true); }
}

function showEvidence(index) { const item = currentEvidence()[index]; if (!item) return; setText("#dialog-title", item.technology || "Signal technologique"); setText("#dialog-value", item.value); setText("#dialog-source", item.source_url); setText("#dialog-label", kindLabel(item.kind) + " · " + layerLabel(item.layer) + " · " + item.label); setText("#dialog-date", new Date(item.observed_at).toLocaleString("fr-FR")); setText("#dialog-kind", kindLabel(item.kind)); setText("#dialog-version", item.version_status === "exact" ? "Exacte · " + evidenceVersion(item) : "Non exposée"); $("#dialog-details").textContent = JSON.stringify(item.details || {}, null, 2); const link = $("#dialog-link"); link.href = item.details?.reference_url || item.source_url || "#"; link.textContent = item.details?.reference_url ? "Ouvrir la référence officielle ↗" : "Ouvrir la source ↗"; link.classList.toggle("hidden", !item.source_url); $("#evidence-dialog").showModal(); }

async function init() {
  try { const config = await api("/api/config"); renderCatalog(config.technology_sensors || []); } catch (error) { $("#source-list").innerHTML = "<div class=\"source-loading\">Impossible de charger les capteurs.</div>"; }
  $("#scan-form").addEventListener("submit", startScan); $("#demo-button").addEventListener("click", loadDemo); $("#cancel-button").addEventListener("click", async () => { if (state.report?.job_id) { try { await api("/api/technology/jobs/" + state.report.job_id + "/cancel", { method: "POST", body: "{}" }); } catch (error) { showMessage(error.message, true); } } });
  $("#target").addEventListener("input", (event) => { const value = event.target.value.trim(); const valid = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value); $("#input-state").className = "input-state " + (value ? (valid ? "valid" : "invalid") : ""); $("#input-state").textContent = value ? (valid ? "✓" : "!") : "⌁"; });
  $("#evidence-search").addEventListener("input", (event) => { state.search = event.target.value; renderEvidence(); }); $("#filter-group").addEventListener("click", (event) => { const button = event.target.closest("[data-filter]"); if (!button) return; state.filter = button.dataset.filter; document.querySelectorAll(".filter-chip").forEach((chip) => chip.classList.toggle("active", chip === button)); renderEvidence(); }); $("#evidence-body").addEventListener("click", (event) => { const row = event.target.closest("[data-evidence-index]"); if (row) showEvidence(Number(row.dataset.evidenceIndex)); }); $("#target-list").addEventListener("click", (event) => { const card = event.target.closest("[data-target-url]"); if (!card || !state.report) return; state.selectedTarget = card.dataset.targetUrl; renderReport(state.report); $("#technology-map").scrollIntoView({ behavior: "smooth", block: "start" }); }); $("#dialog-close").addEventListener("click", () => $("#evidence-dialog").close()); $("#evidence-dialog").addEventListener("click", (event) => { if (event.target === $("#evidence-dialog")) $("#evidence-dialog").close(); });
}
window.addEventListener("DOMContentLoaded", init);
