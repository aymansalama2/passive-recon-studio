const bundleUrl = "/assets/index-blacktracer.js";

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

const nativeFetch = window.fetch.bind(window);
window.fetch = (input, init) => {
  try {
    const url = new URL(typeof input === "string" ? input : input?.url || "", window.location.href);
    if (url.origin === window.location.origin && url.pathname.startsWith("/api/")) {
      const next = { ...(init || {}) };
      const headers = new Headers(init?.headers || {});
      headers.set("X-BlackTracer-Client", clientId());
      next.headers = headers;
      return nativeFetch(input, next);
    }
  } catch {
    // Let the browser handle malformed or non-HTTP inputs exactly as before.
  }
  return nativeFetch(input, init);
};

try {
  const source = await fetch(bundleUrl, { cache: "no-store" }).then((response) => {
    if (!response.ok) throw new Error(`Bundle HTTP ${response.status}`);
    return response.text();
  });
  const fixedSource = source
    .replaceAll("children:t.performance?", "children:t?.performance?")
    .replaceAll("t.performance?.", "t?.performance?.")
    .replace(/(?<!\?)\bt\.performance\b/g, "t?.performance");
  const bundle = document.createElement("script");
  bundle.type = "text/javascript";
  bundle.src = URL.createObjectURL(new Blob([fixedSource], { type: "text/javascript" }));
  bundle.onload = () => {
    URL.revokeObjectURL(bundle.src);
    const ai = document.createElement("script");
    ai.type = "module";
    ai.src = "/assets/blacktracer-ai.js?v=27";
    ai.onload = () => {
      const workspace = document.createElement("script");
      workspace.type = "module";
      workspace.src = "/assets/blacktracer-workspace.js?v=27";
      document.head.appendChild(workspace);
    };
    document.head.appendChild(ai);
  };
  bundle.onerror = () => {
    URL.revokeObjectURL(bundle.src);
    document.documentElement.dataset.blacktracerBundleError = "true";
  };
  document.head.appendChild(bundle);
} catch (error) {
  document.documentElement.dataset.blacktracerBundleError = "true";
  console.error("BlackTracer bundle load failed", error);
}
