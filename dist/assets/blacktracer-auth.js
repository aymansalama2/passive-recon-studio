(function () {
  "use strict";

  var state = { user: null, view: "home", error: "", busy: false, demo: false, layer: null };
  var root = document.documentElement;
  root.classList.add("bt-auth-pending");

  function clientId() {
    try {
      var key = "blacktracer-client-id";
      var value = window.localStorage.getItem(key);
      if (!value) {
        value = window.crypto && window.crypto.randomUUID ? window.crypto.randomUUID() : "client-" + Date.now() + "-" + Math.random().toString(36).slice(2);
        window.localStorage.setItem(key, value);
      }
      return value;
    } catch (error) {
      return "client-" + Date.now();
    }
  }

  function node(tag, className, text) {
    var element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = String(text);
    return element;
  }

  function button(label, handler, className) {
    var element = node("button", className || "", label);
    element.type = "button";
    element.addEventListener("click", handler);
    return element;
  }

  function request(path, init) {
    var next = Object.assign({}, init || {});
    var headers = new Headers((init && init.headers) || {});
    headers.set("Accept", "application/json");
    headers.set("X-BlackTracer-Client", clientId());
    if (next.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    next.headers = headers;
    next.credentials = "same-origin";
    return fetch(path, next).then(function (response) {
      return response.json().catch(function () { return {}; }).then(function (payload) {
        if (!response.ok) {
          var error = new Error(payload.error || "Erreur HTTP " + response.status);
          error.status = response.status;
          throw error;
        }
        return payload;
      });
    });
  }

  function makeGate() {
    if (document.getElementById("blacktracer-auth-gate")) return document.getElementById("blacktracer-auth-gate");
    var gate = node("div", "bt-auth-gate");
    gate.id = "blacktracer-auth-gate";
    var card = node("section", "bt-auth-card");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-modal", "true");
    var brand = node("div", "bt-auth-brand");
    brand.append(node("span", "bt-auth-logo", "B"), node("div", "", "BlackTracer"));
    brand.lastChild.appendChild(node("small", "", "Technology Map Studio"));
    card.appendChild(brand);
    card.appendChild(node("div", "bt-auth-view"));
    gate.appendChild(card);
    document.body.appendChild(gate);
    return gate;
  }

  function renderGate() {
    var gate = makeGate();
    var view = gate.querySelector(".bt-auth-view");
    view.replaceChildren();
    if (state.error) view.appendChild(node("div", "bt-auth-error", state.error));
    if (state.view === "home") {
      view.appendChild(node("span", "bt-auth-kicker", "ESPACE SÉCURISÉ"));
      view.appendChild(node("h1", "", "Cartographiez votre surface publique."));
      view.appendChild(node("p", "bt-auth-lead", "BlackTracer rassemble les preuves publiques, l’historique et la surveillance autorisée dans un espace séparé par compte."));
      var cards = node("div", "bt-auth-features");
      [["CLIENT", "Cartes, historique, monitoring et agent local."], ["DEV", "Méthodes, sources et contrôles exposés proprement."], ["ADMIN", "Utilisateurs, capacité D1 et posture de la plateforme."]].forEach(function (item) {
        var feature = node("div", "bt-auth-feature");
        feature.append(node("strong", "", item[0]), node("span", "", item[1]));
        cards.appendChild(feature);
      });
      view.appendChild(cards);
      var actions = node("div", "bt-auth-actions");
      actions.append(button("Se connecter", function () { state.view = "login"; state.error = ""; renderGate(); }, "bt-auth-primary"));
      actions.append(button("Créer un compte", function () { state.view = "signup"; state.error = ""; renderGate(); }, "bt-auth-secondary"));
      actions.append(button("Voir la démo locale", function () { state.demo = true; state.error = ""; closeGate(); mountSpaces(); }, "bt-auth-ghost"));
      view.appendChild(actions);
      view.appendChild(node("small", "bt-auth-footnote", "Les scans réels exigent une session et une confirmation de périmètre autorisé."));
      return;
    }
    var title = state.view === "login" ? "Bienvenue" : "Créer votre espace";
    var subtitle = state.view === "login" ? "Retrouvez vos cartes et vos surveillances." : "Un compte client est créé par défaut; les rôles Dev/Admin sont attribués côté serveur.";
    view.append(node("span", "bt-auth-kicker", state.view === "login" ? "CONNEXION" : "INSCRIPTION"), node("h1", "", title), node("p", "bt-auth-lead", subtitle));
    var form = node("form", "bt-auth-form");
    if (state.view === "signup") {
      var name = node("input", "", "");
      name.name = "name"; name.type = "text"; name.placeholder = "Nom affiché"; name.autocomplete = "name"; name.maxLength = 80; name.required = true;
      form.appendChild(name);
    }
    var email = node("input", "", "");
    email.name = "email"; email.type = "email"; email.placeholder = "vous@exemple.com"; email.autocomplete = "email"; email.required = true;
    var password = node("input", "", "");
    password.name = "password"; password.type = "password"; password.placeholder = "Mot de passe (12 caractères minimum)"; password.autocomplete = state.view === "login" ? "current-password" : "new-password"; password.minLength = 12; password.required = true;
    form.append(email, password);
    if (state.view === "signup") {
      var confirm = node("input", "", "");
      confirm.name = "confirm"; confirm.type = "password"; confirm.placeholder = "Confirmer le mot de passe"; confirm.autocomplete = "new-password"; confirm.minLength = 12; confirm.required = true;
      form.appendChild(confirm);
    }
    var submit = node("button", "bt-auth-primary", state.busy ? "Patientez…" : state.view === "login" ? "Ouvrir mon espace" : "Créer mon compte");
    submit.type = "submit"; submit.disabled = state.busy;
    form.appendChild(submit);
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (state.busy) return;
      var data = new FormData(form);
      if (state.view === "signup" && data.get("password") !== data.get("confirm")) { state.error = "Les mots de passe ne correspondent pas."; renderGate(); return; }
      state.busy = true; state.error = ""; renderGate();
      var endpoint = state.view === "login" ? "/api/auth/login" : "/api/auth/signup";
      request(endpoint, { method: "POST", body: JSON.stringify({ name: data.get("name"), email: data.get("email"), password: data.get("password") }) }).then(function (payload) {
        state.user = payload.user || null; state.busy = false; state.error = ""; closeGate(); mountSpaces();
      }).catch(function (error) {
        state.busy = false; state.error = error.message || "Opération indisponible."; renderGate();
      });
    });
    view.appendChild(form);
    var back = node("div", "bt-auth-back");
    back.appendChild(button("← Accueil", function () { state.view = "home"; state.error = ""; renderGate(); }, "bt-auth-link"));
    back.appendChild(button(state.view === "login" ? "Créer un compte" : "J’ai déjà un compte", function () { state.view = state.view === "login" ? "signup" : "login"; state.error = ""; renderGate(); }, "bt-auth-link"));
    view.appendChild(back);
  }

  function closeGate() {
    var gate = document.getElementById("blacktracer-auth-gate");
    if (gate) gate.classList.add("is-hidden");
    root.classList.remove("bt-auth-pending");
  }

  function showGate() {
    root.classList.remove("bt-auth-pending");
    var gate = makeGate();
    gate.classList.remove("is-hidden");
    state.view = "home"; state.error = ""; state.busy = false;
    renderGate();
  }

  function closeLayer() {
    if (!state.layer) return;
    state.layer.classList.add("is-hidden");
    state.layer.replaceChildren();
  }

  function openLayer(title, subtitle) {
    if (!state.layer) {
      state.layer = node("div", "bt-space-layer");
      state.layer.id = "blacktracer-space-layer";
      document.body.appendChild(state.layer);
    }
    state.layer.classList.remove("is-hidden");
    state.layer.replaceChildren();
    var panel = node("section", "bt-space-panel");
    var head = node("header", "bt-space-head");
    var copy = node("div", "", "");
    copy.append(node("span", "bt-auth-kicker", title), node("h2", "", subtitle));
    head.appendChild(copy);
    head.appendChild(button("×", closeLayer, "bt-space-close"));
    panel.appendChild(head);
    var body = node("div", "bt-space-body");
    panel.appendChild(body);
    state.layer.appendChild(panel);
    return body;
  }

  function addStatGrid(container, stats) {
    var grid = node("div", "bt-space-stats");
    Object.keys(stats || {}).forEach(function (key) {
      var item = node("div", "bt-space-stat");
      item.append(node("small", "", key.replaceAll("_", " ")), node("strong", "", stats[key]));
      grid.appendChild(item);
    });
    container.appendChild(grid);
  }

  function renderRoleError(body, error) {
    body.appendChild(node("div", "bt-auth-error", error.message || "Espace indisponible."));
    body.appendChild(node("p", "bt-space-muted", "Le rôle se configure côté serveur avec BLACKTRACER_ADMIN_EMAILS ou BLACKTRACER_DEVELOPER_EMAILS."));
  }

  function showHome() {
    var body = openLayer("ACCUEIL", "Votre espace BlackTracer");
    body.appendChild(node("p", "bt-space-lead", "Choisissez votre espace selon votre rôle. Le scanner client reste séparé des fonctions d’administration et de développement."));
    var grid = node("div", "bt-space-cards");
    [["Client", "Lancer une cartographie, consulter l’historique, surveiller une cible et envoyer un job à l’agent local.", function () { closeLayer(); document.getElementById("launch") && document.getElementById("launch").scrollIntoView({ behavior: "smooth" }); }], ["Admin", "Voir les utilisateurs et l’état global de la plateforme.", function () { loadRole("admin"); }], ["Dev", "Inspecter les méthodes, les sources et les contrôles actifs.", function () { loadRole("developer"); }]].forEach(function (item) {
      var card = node("button", "bt-space-card", ""); card.type = "button"; card.append(node("strong", "", item[0]), node("span", "", item[1])); card.addEventListener("click", item[2]); grid.appendChild(card);
    });
    body.appendChild(grid);
  }

  function loadRole(role) {
    var body = openLayer(role === "admin" ? "ADMINISTRATION" : "DÉVELOPPEMENT", role === "admin" ? "Pilotage de la plateforme" : "Observabilité technique");
    body.appendChild(node("div", "bt-space-loading", "Chargement de l’espace…"));
    request(role === "admin" ? "/api/admin/overview" : "/api/developer/overview").then(function (payload) {
      body.replaceChildren();
      if (role === "admin") {
        body.appendChild(node("p", "bt-space-lead", "Vue réservée au rôle administrateur. Les secrets ne sont jamais renvoyés au navigateur."));
        addStatGrid(body, payload.stats);
        var tableTitle = node("h3", "bt-space-section-title", "Comptes récents"); body.appendChild(tableTitle);
        var list = node("div", "bt-space-users");
        (payload.users || []).forEach(function (user) {
          var row = node("div", "bt-space-user");
          row.append(node("strong", "", user.name || user.email), node("span", "", (user.role || "client") + " · " + user.email), node("small", "", user.disabled ? "désactivé" : "actif")); list.appendChild(row);
        });
        if (!payload.users || !payload.users.length) list.appendChild(node("div", "bt-space-muted", "Aucun compte."));
        body.appendChild(list);
      } else {
        body.appendChild(node("p", "bt-space-lead", "Les contrôles sont en lecture seule et ne donnent pas accès aux clés serveur."));
        addStatGrid(body, { version: payload.version, methods: (payload.active_methods || []).length, sources: (payload.sources || []).length, protections: Object.keys(payload.security_controls || {}).length });
        body.appendChild(node("h3", "bt-space-section-title", "Contrôles de sécurité"));
        var controls = node("div", "bt-space-list"); Object.keys(payload.security_controls || {}).forEach(function (key) { controls.appendChild(node("div", "bt-space-list-item", key + " · " + payload.security_controls[key])); }); body.appendChild(controls);
        body.appendChild(node("h3", "bt-space-section-title", "Méthodes actives autorisées"));
        var methods = node("div", "bt-space-list"); (payload.active_methods || []).filter(function (method) { return method.included; }).slice(0, 18).forEach(function (method) { methods.appendChild(node("div", "bt-space-list-item", method.name + " · " + method.risk)); }); body.appendChild(methods);
      }
    }).catch(function (error) { body.replaceChildren(); renderRoleError(body, error); });
  }

  function mountSpaces() {
    if (!state.user && !state.demo) return;
    if (document.getElementById("blacktracer-space-nav")) { updateNav(); return; }
    var nav = node("nav", "bt-space-nav"); nav.id = "blacktracer-space-nav";
    var identity = node("div", "bt-space-identity"); identity.id = "bt-space-identity"; nav.appendChild(identity);
    var actions = node("div", "bt-space-nav-actions");
    actions.appendChild(button("Accueil", showHome, "bt-space-nav-button"));
    actions.appendChild(button("Client", function () { closeLayer(); document.getElementById("launch") && document.getElementById("launch").scrollIntoView({ behavior: "smooth" }); }, "bt-space-nav-button"));
    var admin = button("Admin", function () { loadRole("admin"); }, "bt-space-nav-button bt-role-admin");
    var developer = button("Dev", function () { loadRole("developer"); }, "bt-space-nav-button bt-role-developer");
    actions.append(admin, developer);
    actions.append(button("Déconnexion", function () { request("/api/auth/logout", { method: "POST" }).catch(function () {}).finally(function () { state.user = null; state.demo = false; nav.remove(); showGate(); }); }, "bt-space-nav-button bt-space-logout"));
    nav.appendChild(actions); document.body.appendChild(nav); updateNav();
  }

  function updateNav() {
    var nav = document.getElementById("blacktracer-space-nav"); if (!nav) return;
    var identity = nav.querySelector("#bt-space-identity");
    if (identity) { identity.replaceChildren(node("strong", "", state.demo ? "Démo locale" : (state.user && state.user.name) || "Utilisateur"), node("small", "", state.demo ? "lecture publique" : ((state.user && state.user.role) || "client"))); }
    var admin = nav.querySelector(".bt-role-admin"); var developer = nav.querySelector(".bt-role-developer");
    if (admin) admin.hidden = !state.demo && (!state.user || state.user.role !== "admin");
    if (developer) developer.hidden = !state.demo && (!state.user || !["admin", "developer"].includes(state.user.role));
  }

  function start() {
    makeGate();
    request("/api/auth/me").then(function (payload) {
      state.user = payload.user || null;
      root.classList.remove("bt-auth-pending");
      if (state.user) { closeGate(); mountSpaces(); } else renderGate();
    }).catch(function () {
      state.error = "Impossible de vérifier la session. Vous pouvez ouvrir la démo locale ou réessayer.";
      renderGate();
    });
  }

  window.blackTracerAuth = { current: function () { return state.user; }, openHome: showHome, openLogin: function () { state.view = "login"; renderGate(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true }); else start();
})();
