const bundleUrl = "/assets/index-blacktracer.js";

try {
  const source = await fetch(bundleUrl, { cache: "no-store" }).then((response) => {
    if (!response.ok) throw new Error(`Bundle HTTP ${response.status}`);
    return response.text();
  });
  const fixedSource = source
    .replaceAll("children:t.performance?", "children:t?.performance?")
    .replaceAll("t.performance?.", "t?.performance?.");
  const bundle = document.createElement("script");
  bundle.type = "text/javascript";
  bundle.src = URL.createObjectURL(new Blob([fixedSource], { type: "text/javascript" }));
  bundle.onload = () => {
    URL.revokeObjectURL(bundle.src);
    const ai = document.createElement("script");
    ai.type = "module";
    ai.src = "/assets/blacktracer-ai.js?v=21";
    ai.onload = () => {
      const operations = document.createElement("script");
      operations.type = "module";
      operations.src = "/assets/blacktracer-operations.js?v=21";
      document.head.appendChild(operations);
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
