const nativeFetch = window.fetch.bind(window);
const state = { report: null, ai: null, config: null, busy: false, open: false, error: "" };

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
    return "anonymous-browser";
  }
}

function withClientHeader(init = {}) {
  const next = { ...init };
  const headers = new Headers(init.headers || {});
  headers.set("X-BlackTracer-Client", clientId());
  next.headers = headers;
  return next;
}

const style = document.createElement("style");
style.id = "blacktracer-ai-style";
style.textContent = `
  #blacktracer-ai-panel{position:fixed;z-index:50;right:22px;bottom:22px;width:min(430px,calc(100vw - 28px));max-height:min(78vh,720px);display:flex;flex-direction:column;border:1px solid rgba(91,214,196,.32);border-radius:18px;background:linear-gradient(150deg,rgba(8,25,36,.98),rgba(6,16,25,.98));box-shadow:0 24px 70px rgba(0,0,0,.42),0 0 0 1px rgba(255,255,255,.03) inset;color:#edf7f7;font:14px/1.45 Inter,ui-sans-serif,system-ui,sans-serif;overflow:hidden}
  #blacktracer-ai-panel.bt-ai-collapsed{width:250px;max-height:none}
  .bt-ai-head{display:flex;align-items:center;gap:12px;padding:14px 16px;border-bottom:1px solid rgba(255,255,255,.09);cursor:pointer}
  .bt-ai-mark{display:grid;place-items:center;width:32px;height:32px;border-radius:10px;background:linear-gradient(135deg,#5bd6c4,#8e7dff);color:#06131e;font-weight:900;box-shadow:0 0 20px rgba(91,214,196,.25)}
  .bt-ai-head strong{display:block;font-size:13px;letter-spacing:.08em;text-transform:uppercase}
  .bt-ai-head small{display:block;margin-top:2px;color:#91aab0;font-size:11px}
  .bt-ai-chevron{margin-left:auto;color:#8ea6ab;font-size:18px}
  .bt-ai-body{overflow:auto;padding:14px 16px 16px}
  .bt-ai-status{display:flex;align-items:center;gap:8px;margin-bottom:12px;color:#9eb5ba;font-size:12px}
  .bt-ai-dot{width:8px;height:8px;border-radius:50%;background:#5bd6c4;box-shadow:0 0 12px rgba(91,214,196,.7)}
  .bt-ai-dot.warn{background:#f6bd63;box-shadow:0 0 12px rgba(246,189,99,.6)}
  .bt-ai-dot.error{background:#ff7c8a;box-shadow:0 0 12px rgba(255,124,138,.6)}
  .bt-ai-action{width:100%;border:0;border-radius:10px;padding:11px 12px;background:#5bd6c4;color:#06131e;font-weight:800;cursor:pointer;transition:transform .2s,filter .2s}
  .bt-ai-action:hover:not(:disabled){filter:brightness(1.08);transform:translateY(-1px)}
  .bt-ai-action:disabled{cursor:not-allowed;opacity:.42}
  .bt-ai-note{margin:10px 0 0;color:#7f989f;font-size:11px}
  .bt-ai-result{margin-top:14px;display:grid;gap:12px}
  .bt-ai-card{padding:12px;border:1px solid rgba(255,255,255,.08);border-radius:12px;background:rgba(255,255,255,.035)}
  .bt-ai-card h3{margin:0 0 7px;color:#a7c8cc;font-size:11px;letter-spacing:.11em;text-transform:uppercase}
  .bt-ai-card p{margin:0;color:#e4eeee}
  .bt-ai-posture{display:flex;align-items:center;gap:12px}
  .bt-ai-grade{font-size:24px;font-weight:900;color:#5bd6c4}
  .bt-ai-list{display:grid;gap:8px;margin:0;padding:0;list-style:none}
  .bt-ai-list li{padding:9px;border-left:3px solid #5bd6c4;border-radius:6px;background:rgba(255,255,255,.035)}
  .bt-ai-list li.medium{border-left-color:#f6bd63}.bt-ai-list li.high,.bt-ai-list li.critical{border-left-color:#ff7c8a}.bt-ai-list li.info{border-left-color:#8e7dff}
  .bt-ai-item-title{display:block;font-weight:750;color:#f1f8f8}.bt-ai-item-meta{display:block;margin-top:2px;color:#91aab0;font-size:11px}.bt-ai-item-detail{display:block;margin-top:5px;color:#c2d1d2;font-size:12px}
  .bt-ai-empty{color:#8fa6aa;font-size:12px}
  @media (max-width:700px){#blacktracer-ai-panel{right:14px;bottom:14px}.bt-ai-body{max-height:58vh}}
`;
document.head.appendChild(style);

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = String(text);
  return element;
}

function appendList(container, items, renderItem, emptyText) {
  if (!Array.isArray(items) || !items.length) {
    container.appendChild(node("div", "bt-ai-empty", emptyText));
    return;
  }
  const list = node("ul", "bt-ai-list");
  items.forEach((item) => list.appendChild(renderItem(item)));
  container.appendChild(list);
}

function priorityItem(item) {
  const severity = String(item?.severity || "info").toLowerCase();
  const li = node("li", severity);
  li.appendChild(node("span", "bt-ai-item-title", item?.title || "Observation"));
  li.appendChild(node("span", "bt-ai-item-meta", `${severity} · ${item?.confidence || "à valider"}`));
  li.appendChild(node("span", "bt-ai-item-detail", item?.rationale || item?.detail || ""));
  return li;
}

function renderResult(container) {
  container.replaceChildren();
  const analysis = state.ai?.analysis;
  if (!analysis) return;
  const summary = node("section", "bt-ai-card");
  summary.appendChild(node("h3", "", "Synthèse défensive"));
  summary.appendChild(node("p", "", analysis.executive_summary || "Aucune synthèse."));
  container.appendChild(summary);

  const posture = node("section", "bt-ai-card bt-ai-posture");
  posture.appendChild(node("div", "bt-ai-grade", analysis.posture?.grade || "—"));
  posture.appendChild(node("div", "", `Score public: ${analysis.posture?.score ?? "non classé"}`));
  container.appendChild(posture);

  const priorities = node("section", "bt-ai-card");
  priorities.appendChild(node("h3", "", "Priorités à valider"));
  appendList(priorities, analysis.priorities, priorityItem, "Aucune priorité supplémentaire.");
  container.appendChild(priorities);

  const recommendations = node("section", "bt-ai-card");
  recommendations.appendChild(node("h3", "", "Recommandations"));
  appendList(recommendations, analysis.recommendations, (item) => {
    const li = node("li", "info");
    li.appendChild(node("span", "bt-ai-item-detail", item));
    return li;
  }, "Aucune recommandation.");
  container.appendChild(recommendations);

  const limitations = node("section", "bt-ai-card");
  limitations.appendChild(node("h3", "", "Limites"));
  appendList(limitations, analysis.limitations, (item) => {
    const li = node("li", "info");
    li.appendChild(node("span", "bt-ai-item-detail", item));
    return li;
  }, "Les limites sont celles du rapport source.");
  container.appendChild(limitations);
}

function mount() {
  if (document.getElementById("blacktracer-ai-panel")) return;
  const panel = node("aside", "", "");
  panel.id = "blacktracer-ai-panel";
  const head = node("button", "bt-ai-head");
  head.type = "button";
  head.setAttribute("aria-expanded", String(state.open));
  head.innerHTML = '<span class="bt-ai-mark">✦</span><span><strong>Analyste IA</strong><small>Preuves BlackTracer · aucune exploitation</small></span><span class="bt-ai-chevron">⌄</span>';
  const body = node("div", "bt-ai-body");
  const status = node("div", "bt-ai-status");
  const dot = node("span", "bt-ai-dot");
  const statusText = node("span", "", "L’IA attend une carte complète.");
  status.append(dot, statusText);
  const action = node("button", "bt-ai-action", "Analyser le rapport");
  action.type = "button";
  const note = node("p", "bt-ai-note", "L’analyse reçoit uniquement le rapport structuré, jamais les clés API. Une absence de fournisseur active le mode heuristique local.");
  const result = node("div", "bt-ai-result");
  body.append(status, action, note, result);
  panel.append(head, body);
  document.body.appendChild(panel);
  panel.classList.toggle("bt-ai-collapsed", !state.open);
  body.hidden = !state.open;

  head.addEventListener("click", () => {
    state.open = !state.open;
    panel.classList.toggle("bt-ai-collapsed", !state.open);
    body.hidden = !state.open;
    head.setAttribute("aria-expanded", String(state.open));
    head.querySelector(".bt-ai-chevron").textContent = state.open ? "⌄" : "⌃";
  });

  action.addEventListener("click", async () => {
    if (!state.report || state.busy) return;
    state.busy = true;
    state.error = "";
    render();
    const reportId = String(state.report.job_id || "");
    const isDemo = !reportId || reportId.startsWith("demo") || reportId.startsWith("tech-demo");
    try {
      const request = isDemo ? { demo: true, force: Boolean(state.ai) } : { job_id: state.report.job_id, force: Boolean(state.ai) };
      const response = await nativeFetch("/api/ai/analyze", withClientHeader({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(request) }));
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || `Erreur IA HTTP ${response.status}`);
      state.ai = payload;
    } catch (error) {
      state.error = error instanceof Error ? error.message : "Analyse IA indisponible.";
    } finally {
      state.busy = false;
      render();
    }
  });

  state.panel = panel;
  state.status = status;
  state.statusText = statusText;
  state.dot = dot;
  state.action = action;
  state.result = result;
  render();
}

function render() {
  if (!state.panel) return;
  const host = state.report?.target_host || "aucune cible";
  if (state.busy) {
    state.statusText.textContent = `Analyse en cours de ${host}…`;
    state.dot.className = "bt-ai-dot warn";
  } else if (state.error) {
    state.statusText.textContent = state.error;
    state.dot.className = "bt-ai-dot error";
  } else if (state.ai) {
    state.statusText.textContent = `${state.ai.mode === "llm" ? "LLM" : "Heuristique locale"} · ${state.ai.provider || "BlackTracer"} · ${state.ai.duration_ms || 0} ms`;
    state.dot.className = `bt-ai-dot ${state.ai.mode === "llm" ? "" : "warn"}`;
  } else if (state.report) {
    state.statusText.textContent = `Rapport prêt · ${host}`;
    state.dot.className = "bt-ai-dot";
  } else {
    const configured = state.config?.ai?.configured;
    state.statusText.textContent = configured ? `Fournisseur ${state.config.ai.provider} prêt` : "Aucun fournisseur LLM · fallback local";
    state.dot.className = `bt-ai-dot ${configured ? "" : "warn"}`;
  }
  state.action.disabled = !state.report || state.busy;
  state.action.textContent = state.busy ? "Analyse en cours…" : state.ai ? "Réanalyser le rapport" : "Analyser le rapport";
  renderResult(state.result);
}

const previousFetch = window.fetch;
window.fetch = async function blackTracerObservedFetch(input, init) {
  const url = typeof input === "string" ? input : input?.url || "";
  let requestInit = init;
  try {
    const parsedUrl = new URL(url, window.location.href);
    if (parsedUrl.origin === window.location.origin && parsedUrl.pathname.startsWith("/api/")) requestInit = withClientHeader(init || {});
  } catch {
    requestInit = init;
  }
  const response = await previousFetch(input, requestInit);
  if ((url.includes("/api/technology/jobs") && !url.includes("/cancel") && !url.includes("/export")) || url.endsWith("/api/technology/demo")) {
    response.clone().json().then((payload) => {
      if (payload && (payload.job_id || payload.targets)) {
        state.report = payload;
        state.ai = payload.ai_analysis || null;
        state.error = "";
        render();
      }
    }).catch(() => {});
  }
  return response;
};

mount();
nativeFetch("/api/config", withClientHeader()).then((response) => response.json()).then((payload) => { state.config = payload; render(); }).catch(() => {});
