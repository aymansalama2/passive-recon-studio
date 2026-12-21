const state = {
  open: false,
  tab: "history",
  loading: false,
  error: "",
  auth: null,
  history: { available: false, rows: [] },
  watchlist: { available: false, rows: [] },
  agent: { available: false, rows: [] },
  fuzzing: { result: null },
  detail: null,
};

function clientId() {
  try {
    const key = "blacktracer-client-id";
    let value = window.localStorage.getItem(key);
    if (!value) {
      value = window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      window.localStorage.setItem(key, value);
    }
    return value;
  } catch {
    return `client-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

function requestInit(init = {}) {
  const next = { ...init };
  const headers = new Headers(init.headers || {});
  headers.set("Accept", "application/json");
  headers.set("X-BlackTracer-Client", clientId());
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  next.headers = headers;
  return next;
}

async function api(path, init = {}) {
  const response = await fetch(path, requestInit(init));
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(payload.error || `Erreur HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return payload;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

function actionButton(label, handler, className = "") {
  const button = node("button", className, label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

function formatDate(value) {
  if (!value) return "date inconnue";
  try { return new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeStyle: "short" }).format(new Date(value)); } catch { return String(value); }
}

function hostFromUrl(value) {
  try { return new URL(value).hostname; } catch { return value || "cible inconnue"; }
}

function setError(error) {
  if (error?.status === 401) state.error = "Session non autorisée. Connectez-vous ou rechargez la page pour renouveler la session.";
  else state.error = error instanceof Error ? error.message : String(error || "Opération indisponible.");
}

async function refresh() {
  state.loading = true;
  state.error = "";
  render();
  const results = await Promise.allSettled([
    api("/api/config"),
    api("/api/history?limit=25"),
    api("/api/watchlist"),
    api("/api/agent/jobs"),
  ]);
  const [config, history, watchlist, agent] = results;
  if (config.status === "fulfilled") state.auth = config.value.authentication || null;
  if (history.status === "fulfilled") state.history = history.value;
  if (watchlist.status === "fulfilled") state.watchlist = watchlist.value;
  if (agent.status === "fulfilled") state.agent = agent.value;
  const failure = results.find((result) => result.status === "rejected");
  if (failure) setError(failure.reason);
  state.loading = false;
  render();
}

function statusLine() {
  const line = node("div", "bt-workspace-status");
  const dot = node("span", `bt-workspace-dot${state.error ? " error" : ""}`);
  const signedIn = Boolean(state.auth?.signed_in);
  line.append(dot, node("span", "", state.loading ? "Actualisation…" : signedIn ? "Compte connecté · données isolées" : "Session locale · données isolées par navigateur"));
  return line;
}

function toolbar(title) {
  const bar = node("div", "bt-workspace-toolbar");
  bar.append(node("strong", "", title), actionButton("Actualiser", refresh, "bt-workspace-refresh"));
  return bar;
}

function errorBox(container) {
  if (state.error) container.appendChild(node("div", "bt-workspace-error", state.error));
}

function empty(container, text) {
  container.appendChild(node("div", "bt-workspace-empty", text));
}

async function showHistoryDetail(jobId) {
  state.loading = true;
  state.error = "";
  render();
  try {
    state.detail = await api(`/api/history/${encodeURIComponent(jobId)}`);
  } catch (error) {
    setError(error);
  } finally {
    state.loading = false;
    render();
  }
}

function renderDetail(container) {
  if (!state.detail) return;
  const report = state.detail;
  const target = report.targets?.[0] || {};
  const detail = node("section", "bt-workspace-detail");
  detail.appendChild(node("h4", "", "Détail du rapport"));
  const grid = node("div", "bt-workspace-detail-grid");
  [["Cible", report.target_host || hostFromUrl(report.target_url)], ["Statut", report.status || "—"], ["Technologies", target.technologies?.length || 0], ["Sous-domaines", report.subdomains?.length || 0], ["DNS", report.dns_records?.length || 0], ["Score", target.security?.score ?? "—"]].forEach(([label, value]) => {
    const item = node("span", "", label);
    item.appendChild(node("b", "", value));
    grid.appendChild(item);
  });
  detail.appendChild(grid);
  detail.appendChild(actionButton("Fermer le détail", () => { state.detail = null; render(); }, "bt-workspace-refresh"));
  container.appendChild(detail);
}

function renderHistory(container) {
  container.appendChild(toolbar("Historique récent"));
  errorBox(container);
  if (!state.history.available) empty(container, "Historique D1 indisponible pour le moment.");
  else if (!state.history.rows?.length) empty(container, "Aucun rapport enregistré dans cette session.");
  else {
    const list = node("div", "bt-workspace-list");
    state.history.rows.forEach((row) => {
      const card = node("article", "bt-workspace-card");
      card.appendChild(node("strong", "", row.target_host || hostFromUrl(row.target_url)));
      card.appendChild(node("small", "", `${formatDate(row.created_at)} · ${row.status || "—"}`));
      const meta = node("div", "bt-workspace-card-meta");
      meta.appendChild(node("span", "bt-workspace-pill", `Score ${row.security_score ?? "—"}`));
      meta.appendChild(node("span", "bt-workspace-pill", row.job_id));
      card.appendChild(meta);
      card.appendChild(node("div", "bt-workspace-actions")).appendChild(actionButton("Détails", () => showHistoryDetail(row.job_id)));
      list.appendChild(card);
    });
    container.appendChild(list);
  }
  renderDetail(container);
}

async function createWatchlist(form) {
  const data = new FormData(form);
  if (!data.get("authorized")) { state.error = "Confirmez votre autorisation avant d’activer la surveillance."; render(); return; }
  state.loading = true;
  state.error = "";
  render();
  try {
    await api("/api/watchlist", { method: "POST", body: JSON.stringify({ url: String(data.get("url") || "").trim(), interval_hours: Number(data.get("interval_hours") || 24), authorized: true, active_mode: true, port_scan: false }) });
    await refresh();
  } catch (error) {
    setError(error);
    state.loading = false;
    render();
  }
}

async function watchAction(watchId, action) {
  state.loading = true;
  state.error = "";
  render();
  try {
    await api(`/api/watchlist/${encodeURIComponent(watchId)}${action === "run" ? "/run" : ""}`, { method: action === "run" ? "POST" : "DELETE" });
    await refresh();
  } catch (error) {
    setError(error);
    state.loading = false;
    render();
  }
}

function renderMonitoring(container) {
  container.appendChild(toolbar("Surveillance continue"));
  errorBox(container);
  const form = document.createElement("form");
  form.className = "bt-workspace-form";
  form.innerHTML = '<input name="url" type="url" placeholder="https://cible-autorisee.tld" required><select name="interval_hours" aria-label="Intervalle"><option value="24">Toutes les 24 h</option><option value="48">Toutes les 48 h</option><option value="168">Chaque semaine</option></select><label class="bt-workspace-check"><input name="authorized" type="checkbox" required> Périmètre autorisé</label><button type="submit">Activer la surveillance</button>';
  form.addEventListener("submit", (event) => { event.preventDefault(); createWatchlist(form); });
  container.appendChild(form);
  if (!state.watchlist.available) empty(container, "Surveillance D1 indisponible pour le moment.");
  else if (!state.watchlist.rows?.length) empty(container, "Aucune surveillance programmée.");
  else {
    const list = node("div", "bt-workspace-list");
    state.watchlist.rows.forEach((row) => {
      const card = node("article", "bt-workspace-card");
      card.appendChild(node("strong", "", hostFromUrl(row.target_url)));
      card.appendChild(node("small", "", `${row.enabled ? "active" : "désactivée"} · prochaine vérification ${formatDate(row.next_run_at)}`));
      const actions = node("div", "bt-workspace-actions");
      actions.append(actionButton("Relancer", () => watchAction(row.watch_id, "run")), actionButton("Désactiver", () => watchAction(row.watch_id, "disable")));
      card.appendChild(actions);
      list.appendChild(card);
    });
    container.appendChild(list);
  }
}

async function createAgentJob(form) {
  const data = new FormData(form);
  if (!data.get("authorized")) { state.error = "Confirmez l’autorisation de la cible avant de créer le job agent."; render(); return; }
  state.loading = true;
  state.error = "";
  render();
  try {
    await api("/api/agent/jobs", { method: "POST", body: JSON.stringify({ target: String(data.get("target") || "").trim(), authorized: true, service_banners: Boolean(data.get("service_banners")), udp_best_effort: Boolean(data.get("udp_best_effort")) }) });
    await refresh();
  } catch (error) {
    setError(error);
    state.loading = false;
    render();
  }
}

function renderAgent(container) {
  container.appendChild(toolbar("Agent réseau autorisé"));
  errorBox(container);
  const form = document.createElement("form");
  form.className = "bt-workspace-form";
  form.innerHTML = '<input name="target" type="text" placeholder="hôte public autorisé" required><label class="bt-workspace-check"><input name="service_banners" type="checkbox" checked> Observer les bannières de service</label><label class="bt-workspace-check"><input name="udp_best_effort" type="checkbox"> UDP best-effort</label><label class="bt-workspace-check"><input name="authorized" type="checkbox" required> Périmètre autorisé</label><button type="submit">Créer le job agent</button>';
  form.addEventListener("submit", (event) => { event.preventDefault(); createAgentJob(form); });
  container.appendChild(form);
  if (!state.agent.available) empty(container, "Agent D1 indisponible pour le moment.");
  else if (!state.agent.rows?.length) empty(container, "Aucun job agent récent.");
  else {
    const list = node("div", "bt-workspace-list");
    state.agent.rows.forEach((row) => {
      const card = node("article", "bt-workspace-card");
      card.appendChild(node("strong", "", row.target_host));
      card.appendChild(node("small", "", `${row.status || "—"} · créé ${formatDate(row.created_at)}`));
      const meta = node("div", "bt-workspace-card-meta");
      meta.appendChild(node("span", "bt-workspace-pill", `${row.open_ports || 0} port(s)`));
      if (row.duration_ms) meta.appendChild(node("span", "bt-workspace-pill", `${row.duration_ms} ms`));
      card.appendChild(meta);
      list.appendChild(card);
    });
    container.appendChild(list);
  }
}

async function createFuzzingJob(form) {
  const data = new FormData(form);
  if (!data.get("authorized")) { state.error = "Confirmez l’autorisation de la cible avant de lancer le fuzzing."; render(); return; }
  state.loading = true;
  state.error = "";
  render();
  const paths = String(data.get("paths") || "").split(/\r?\n/).map((item) => item.trim()).filter(Boolean).slice(0, 40);
  try {
    state.fuzzing.result = await api("/api/fuzzing", { method: "POST", body: JSON.stringify({ url: String(data.get("url") || "").trim(), paths, authorized: true }) });
  } catch (error) {
    setError(error);
  } finally {
    state.loading = false;
    render();
  }
}

function renderFuzzing(container) {
  container.appendChild(toolbar("Fuzzing de contenu borné"));
  errorBox(container);
  const form = document.createElement("form");
  form.className = "bt-workspace-form";
  form.innerHTML = '<input name="url" type="url" placeholder="https://cible-autorisee.tld" required><textarea name="paths" rows="5" placeholder="Chemins optionnels, un par ligne&#10;/api/health&#10;/openapi.json"></textarea><label class="bt-workspace-check"><input name="authorized" type="checkbox" required> Périmètre autorisé</label><button type="submit">Lancer le fuzzing sûr</button>';
  form.addEventListener("submit", (event) => { event.preventDefault(); createFuzzingJob(form); });
  container.appendChild(form);
  container.appendChild(node("small", "bt-workspace-note", "GET uniquement · 40 chemins maximum · sans payload d’injection ni modification de données."));
  const result = state.fuzzing.result;
  if (!result) { empty(container, "Aucun résultat de fuzzing dans cette session."); return; }
  const card = node("article", "bt-workspace-card");
  card.appendChild(node("strong", "", `${result.summary?.anomalies || 0} anomalie(s) · ${result.summary?.found || 0} chemin(s) trouvé(s)`));
  card.appendChild(node("small", "", `${hostFromUrl(result.target_url)} · ${result.summary?.tested || 0} cas · ${result.duration_ms || 0} ms`));
  const meta = node("div", "bt-workspace-card-meta");
  meta.append(node("span", "bt-workspace-pill", `Référence HTTP ${result.baseline?.status ?? "—"}`), node("span", "bt-workspace-pill", `Protégés ${result.summary?.protected || 0}`));
  card.appendChild(meta);
  (result.cases || []).filter((item) => item.anomaly).slice(0, 20).forEach((item) => {
    card.appendChild(node("div", "bt-workspace-card-meta", `${item.path} · HTTP ${item.status ?? "—"} · ${item.state}`));
  });
  container.appendChild(card);
}

function render() {
  const panel = document.getElementById("blacktracer-workspace-panel");
  if (!panel) return;
  panel.hidden = !state.open;
  const body = panel.querySelector(".bt-workspace-body");
  if (!body) return;
  body.replaceChildren(statusLine());
  if (state.tab === "history") renderHistory(body);
  else if (state.tab === "monitoring") renderMonitoring(body);
  else if (state.tab === "agent") renderAgent(body);
  else renderFuzzing(body);
}

function mount() {
  if (document.getElementById("blacktracer-workspace-panel")) return;
  const trigger = node("button", "bt-workspace-trigger", "Suivi");
  trigger.type = "button";
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-controls", "blacktracer-workspace-panel");
  const actions = document.querySelector(".topbar-actions");
  if (actions) actions.insertBefore(trigger, actions.firstChild);
  else document.body.appendChild(trigger);

  const panel = node("aside", "");
  panel.id = "blacktracer-workspace-panel";
  panel.hidden = true;
  const head = node("header", "bt-workspace-head");
  head.append(node("span", "bt-workspace-mark", "↗"));
  const title = node("div", "bt-workspace-title");
  title.append(node("strong", "", "Espace de suivi"), node("small", "", "Historique · monitoring · agent"));
  head.appendChild(title);
  head.appendChild(actionButton("×", () => { state.open = false; trigger.setAttribute("aria-expanded", "false"); render(); }, "bt-workspace-close"));
  panel.appendChild(head);
  const tabs = node("nav", "bt-workspace-tabs");
  [["history", "Historique"], ["monitoring", "Monitoring"], ["agent", "Agent"], ["fuzzing", "Fuzzing"]].forEach(([id, label]) => {
    const tab = actionButton(label, () => { state.tab = id; state.detail = null; render(); }, "bt-workspace-tab");
    tab.dataset.tab = id;
    tabs.appendChild(tab);
  });
  panel.appendChild(tabs);
  panel.appendChild(node("div", "bt-workspace-body"));
  document.body.appendChild(panel);

  trigger.addEventListener("click", () => {
    state.open = !state.open;
    trigger.setAttribute("aria-expanded", String(state.open));
    if (state.open) refresh();
    else render();
  });
  const originalRender = render;
  render = function renderWithTabs() {
    originalRender();
    panel.querySelectorAll(".bt-workspace-tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.tab === state.tab));
  };
  render();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, { once: true });
else mount();
