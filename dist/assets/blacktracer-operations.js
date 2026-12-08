const opsState = {
  config: null,
  history: [],
  watches: [],
  jobs: [],
  busy: false,
  message: "Initialisation des opérations…",
};

const opsStyle = document.createElement("style");
opsStyle.id = "blacktracer-operations-style";
opsStyle.textContent = `
  #blacktracer-ops-panel{position:fixed;z-index:49;left:22px;bottom:22px;width:min(390px,calc(100vw - 28px));max-height:min(82vh,760px);display:flex;flex-direction:column;border:1px solid rgba(142,125,255,.34);border-radius:18px;background:linear-gradient(150deg,rgba(9,21,38,.98),rgba(7,14,28,.98));box-shadow:0 24px 70px rgba(0,0,0,.42),0 0 0 1px rgba(255,255,255,.03) inset;color:#edf7f7;font:13px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;overflow:hidden}
  #blacktracer-ops-panel[hidden],.bt-ops-reopen[hidden]{display:none!important}
  .bt-ops-head{display:flex;align-items:center;gap:10px;padding:14px 52px 14px 16px;border:0;border-bottom:1px solid rgba(255,255,255,.09);background:transparent;color:inherit;text-align:left;cursor:pointer;width:100%;box-sizing:border-box}
  .bt-ops-mark{display:grid;place-items:center;width:30px;height:30px;border-radius:9px;background:#8e7dff;color:#0c1022;font-weight:900}.bt-ops-head strong{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase}.bt-ops-head small{display:block;color:#96a7bd;font-size:11px}.bt-ops-chevron{margin-left:auto;color:#a9add2;font-size:18px}.bt-ops-close{position:absolute;top:10px;right:10px;width:30px;height:30px;border:0;border-radius:8px;background:rgba(255,255,255,.1);color:#e8f3f4;font-size:20px;line-height:1;cursor:pointer}.bt-ops-close:hover{background:rgba(255,124,138,.22);color:#ffb6bf}.bt-ops-reopen{position:fixed;z-index:49;left:22px;bottom:22px;border:1px solid rgba(142,125,255,.45);border-radius:12px;padding:10px 13px;background:#8e7dff;color:#0b1021;font:800 12px Inter,ui-sans-serif,system-ui,sans-serif;cursor:pointer;box-shadow:0 14px 36px rgba(0,0,0,.32)}
  .bt-ops-body{overflow:auto;padding:12px 14px 16px;display:grid;gap:10px}.bt-ops-card{padding:11px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.035)}.bt-ops-card h3{margin:0 0 8px;color:#b9b7ef;font-size:10px;letter-spacing:.12em;text-transform:uppercase}.bt-ops-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.bt-ops-pill{padding:7px 8px;border-radius:8px;background:rgba(255,255,255,.05);color:#b8c5ce;font-size:11px}.bt-ops-pill b{display:block;color:#eef6f7;font-size:12px}.bt-ops-form{display:grid;gap:7px}.bt-ops-form input,.bt-ops-form select{width:100%;box-sizing:border-box;border:1px solid rgba(255,255,255,.13);border-radius:8px;padding:9px;background:#0e1c2e;color:#ecf5f6;font:inherit}.bt-ops-row{display:flex;gap:7px;align-items:center;flex-wrap:wrap}.bt-ops-button{border:0;border-radius:8px;padding:9px 10px;background:#8e7dff;color:#0b1021;font-weight:800;cursor:pointer}.bt-ops-button.secondary{background:#5bd6c4}.bt-ops-button.ghost{background:rgba(255,255,255,.1);color:#e8f3f4}.bt-ops-button:disabled{opacity:.45;cursor:not-allowed}.bt-ops-link{color:#79daca;text-decoration:none;font-size:11px}.bt-ops-list{display:grid;gap:6px;max-height:180px;overflow:auto}.bt-ops-item{padding:8px;border-radius:8px;background:rgba(255,255,255,.045);color:#c5d3d6;font-size:11px}.bt-ops-item strong{display:block;color:#f0f7f7}.bt-ops-muted{color:#8ea2ac;font-size:11px}.bt-ops-log{max-height:90px;overflow:auto;margin:0;padding-left:17px;color:#9fb4bf;font-size:11px}.bt-ops-check{display:flex;align-items:center;gap:6px;color:#a7bbc0;font-size:11px}.bt-ops-check input{accent-color:#5bd6c4}
  @media(max-width:700px){#blacktracer-ops-panel{left:14px;bottom:14px}.bt-ops-body{max-height:58vh}}
`;
document.head.appendChild(opsStyle);

function opsNode(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

async function opsApi(path, options = {}) {
  const response = await fetch(path, options);
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || `API HTTP ${response.status}`);
  return payload;
}

function logOps(message) {
  opsState.message = message;
  const list = document.getElementById("blacktracer-ops-log");
  if (!list) return;
  const entry = opsNode("li", "", `${new Date().toLocaleTimeString()} · ${message}`);
  list.prepend(entry);
  while (list.children.length > 6) list.lastChild.remove();
}

function statusPill(title, value, ok) {
  const pill = opsNode("div", "bt-ops-pill");
  pill.appendChild(opsNode("b", "", title));
  pill.appendChild(opsNode("span", "", value));
  pill.style.borderLeft = `3px solid ${ok ? "#5bd6c4" : "#f6bd63"}`;
  return pill;
}

function renderOps() {
  const panel = document.getElementById("blacktracer-ops-panel");
  if (!panel) return;
  const statusGrid = panel.querySelector("[data-ops-status]");
  if (statusGrid) {
    statusGrid.replaceChildren(
      statusPill("IA", opsState.config?.ai?.mode === "llm" ? `${opsState.config.ai.provider} actif` : "heuristique locale", Boolean(opsState.config?.ai?.configured)),
      statusPill("Historique", opsState.config?.history?.enabled ? `${opsState.config.history.retention_days} jours` : "D1 absent", Boolean(opsState.config?.history?.enabled)),
      statusPill("Monitoring", opsState.config?.monitoring?.watchlist ? `${opsState.watches.length} règle(s)` : "D1 absent", Boolean(opsState.config?.monitoring?.watchlist)),
      statusPill("Agent", opsState.config?.agent?.configured ? "token configuré" : "token absent", Boolean(opsState.config?.agent?.configured)),
    );
  }
  const history = panel.querySelector("[data-ops-history]");
  if (history) {
    history.replaceChildren();
    if (!opsState.history.length) history.appendChild(opsNode("div", "bt-ops-muted", "Aucun rapport durable pour ce navigateur/session."));
    opsState.history.slice(0, 8).forEach((item) => {
      const row = opsNode("div", "bt-ops-item");
      row.appendChild(opsNode("strong", "", item.target_host || item.target_url || "cible"));
      row.appendChild(opsNode("span", "", `${item.created_at || "—"} · score ${item.security_score ?? "—"} · ${item.status || "—"}`));
      history.appendChild(row);
    });
  }
  const watches = panel.querySelector("[data-ops-watches]");
  if (watches) {
    watches.replaceChildren();
    if (!opsState.watches.length) watches.appendChild(opsNode("div", "bt-ops-muted", "Aucune surveillance programmée."));
    opsState.watches.slice(0, 8).forEach((item) => {
      const row = opsNode("div", "bt-ops-item");
      row.appendChild(opsNode("strong", "", `${item.enabled ? "●" : "○"} ${item.target_url}`));
      row.appendChild(opsNode("span", "", `${item.interval_hours} h · prochain passage ${item.next_run_at ? new Date(item.next_run_at).toLocaleString() : "—"}`));
      const actions = opsNode("div", "bt-ops-row");
      const run = opsNode("button", "bt-ops-button ghost", "Relancer");
      run.type = "button";
      run.addEventListener("click", async () => { try { logOps(`Re-scan ${item.target_url} lancé`); await opsApi(`/api/watchlist/${encodeURIComponent(item.watch_id)}/run`, { method: "POST" }); await refreshOps(); logOps("Comparaison et alerte terminées"); } catch (error) { logOps(error.message); } });
      const disable = opsNode("button", "bt-ops-button ghost", "Désactiver");
      disable.type = "button";
      disable.addEventListener("click", async () => { try { await opsApi(`/api/watchlist/${encodeURIComponent(item.watch_id)}`, { method: "DELETE" }); await refreshOps(); logOps("Surveillance désactivée"); } catch (error) { logOps(error.message); } });
      actions.append(run, disable); row.appendChild(actions); watches.appendChild(row);
    });
  }
  const jobs = panel.querySelector("[data-ops-jobs]");
  if (jobs) {
    jobs.replaceChildren();
    if (!opsState.jobs.length) jobs.appendChild(opsNode("div", "bt-ops-muted", "Aucun job d’agent."));
    opsState.jobs.slice(0, 6).forEach((item) => { const row = opsNode("div", "bt-ops-item"); row.appendChild(opsNode("strong", "", `${item.target_host} · ${item.status}`)); row.appendChild(opsNode("span", "", `${item.open_ports ?? 0} port(s)/service(s) · ${item.duration_ms ?? "—"} ms · ${item.updated_at || item.created_at || "—"}`)); jobs.appendChild(row); });
  }
}

async function refreshOps() {
  try {
    const [config, history, watches, jobs] = await Promise.all([
      opsApi("/api/config"), opsApi("/api/history"), opsApi("/api/watchlist"), opsApi("/api/agent/jobs"),
    ]);
    opsState.config = config; opsState.history = history.rows || []; opsState.watches = watches.rows || []; opsState.jobs = jobs.rows || [];
    renderOps();
  } catch (error) {
    logOps(error instanceof Error ? error.message : "API opérations indisponible");
  }
}

function mountOps() {
  if (document.getElementById("blacktracer-ops-panel")) return;
  const panel = opsNode("aside"); panel.id = "blacktracer-ops-panel";
  const head = opsNode("button", "bt-ops-head"); head.type = "button"; head.setAttribute("aria-label", "Réduire ou développer le Centre opérations");
  head.append(opsNode("span", "bt-ops-mark", "⌁"), opsNode("span", "", ""), opsNode("span", "bt-ops-chevron", "⌃"));
  head.children[1].append(opsNode("strong", "", "Centre opérations"), opsNode("small", "", "Historique · monitoring · agent autorisé"));
  const body = opsNode("div", "bt-ops-body");
  const status = opsNode("section", "bt-ops-card"); status.appendChild(opsNode("h3", "", "État des capacités")); const grid = opsNode("div", "bt-ops-grid"); grid.dataset.opsStatus = ""; status.appendChild(grid);
  const watch = opsNode("section", "bt-ops-card"); watch.appendChild(opsNode("h3", "", "Surveillance continue"));
  const watchForm = opsNode("div", "bt-ops-form"); const watchUrl = document.createElement("input"); watchUrl.placeholder = "https://cible-autorisee.tld"; watchUrl.setAttribute("aria-label", "URL à surveiller"); const interval = document.createElement("select"); [1, 6, 12, 24, 72, 168].forEach((hours) => { const option = opsNode("option", "", `${hours} h`); option.value = String(hours); if (hours === 24) option.selected = true; interval.appendChild(option); }); const watchAuthorized = document.createElement("label"); watchAuthorized.className = "bt-ops-check"; const watchBox = document.createElement("input"); watchBox.type = "checkbox"; watchAuthorized.append(watchBox, opsNode("span", "", "Périmètre autorisé")); const watchButton = opsNode("button", "bt-ops-button secondary", "Activer"); watchButton.type = "button"; watchForm.append(watchUrl, interval, watchAuthorized, watchButton); watch.append(watchForm); const watches = opsNode("div", "bt-ops-list"); watches.dataset.opsWatches = ""; watch.appendChild(watches);
  watchButton.addEventListener("click", async () => { if (!watchBox.checked || !watchUrl.value.trim()) { logOps("Cochez l’autorisation et indiquez une URL"); return; } try { await opsApi("/api/watchlist", { method: "POST", body: JSON.stringify({ url: watchUrl.value.trim(), interval_hours: Number(interval.value), authorized: true, active_mode: true, port_scan: false }) }); watchUrl.value = ""; watchBox.checked = false; await refreshOps(); logOps("Surveillance enregistrée"); } catch (error) { logOps(error.message); } });
  const agent = opsNode("section", "bt-ops-card"); agent.appendChild(opsNode("h3", "", "Scan TCP/UDP via agent local")); const agentForm = opsNode("div", "bt-ops-form"); const agentUrl = document.createElement("input"); agentUrl.placeholder = "hôte public autorisé"; const agentAuthorized = document.createElement("label"); agentAuthorized.className = "bt-ops-check"; const agentBox = document.createElement("input"); agentBox.type = "checkbox"; agentAuthorized.append(agentBox, opsNode("span", "", "Périmètre autorisé")); const agentButton = opsNode("button", "bt-ops-button", "Créer le job agent"); agentButton.type = "button"; agentForm.append(agentUrl, agentAuthorized, agentButton); agent.append(agentForm); const jobs = opsNode("div", "bt-ops-list"); jobs.dataset.opsJobs = ""; agent.appendChild(jobs); agentButton.addEventListener("click", async () => { if (!agentBox.checked || !agentUrl.value.trim()) { logOps("Cochez l’autorisation et indiquez l’hôte"); return; } try { await opsApi("/api/agent/jobs", { method: "POST", body: JSON.stringify({ target: agentUrl.value.trim(), authorized: true, service_banners: true, udp_best_effort: false }) }); agentUrl.value = ""; agentBox.checked = false; await refreshOps(); logOps("Job agent placé en file; lancez l’agent local"); } catch (error) { logOps(error.message); } });
  const history = opsNode("section", "bt-ops-card"); history.appendChild(opsNode("h3", "", "Historique utilisateur")); const historyList = opsNode("div", "bt-ops-list"); historyList.dataset.opsHistory = ""; history.appendChild(historyList); const signIn = document.createElement("a"); signIn.className = "bt-ops-link"; signIn.href = "/signin-with-chatgpt?returnTo=/"; signIn.textContent = "Se connecter avec ChatGPT pour rattacher les résultats"; signIn.target = "_top"; history.appendChild(signIn);
  const close = opsNode("button", "bt-ops-close", "×"); close.type = "button"; close.setAttribute("aria-label", "Fermer le Centre opérations"); close.title = "Fermer";
  const reopen = opsNode("button", "bt-ops-reopen", "Ouvrir Centre opérations"); reopen.type = "button"; reopen.hidden = true;
  const log = opsNode("ol", "bt-ops-log"); log.id = "blacktracer-ops-log"; body.append(status, watch, agent, history, log); panel.append(head, close, body); document.body.append(panel, reopen);
  close.addEventListener("click", (event) => { event.stopPropagation(); panel.hidden = true; reopen.hidden = false; });
  reopen.addEventListener("click", () => { panel.hidden = false; reopen.hidden = true; });
  let open = true; head.addEventListener("click", () => { open = !open; body.hidden = !open; head.lastChild.textContent = open ? "⌃" : "⌄"; });
  renderOps(); refreshOps();
}

mountOps();
