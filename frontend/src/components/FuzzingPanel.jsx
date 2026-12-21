import { useState } from "react";
import PanelHeader from "./PanelHeader";
import { api, jsonPost } from "../lib/api";

const DEFAULT_PATHS = "/api/health\n/openapi.json\n/swagger.json\n/robots.txt";

export default function FuzzingPanel() {
  const [url, setUrl] = useState("");
  const [paths, setPaths] = useState(DEFAULT_PATHS);
  const [authorized, setAuthorized] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ text: "", error: false });
  const [result, setResult] = useState(null);

  async function submit(event) {
    event.preventDefault();
    if (!authorized) return setMessage({ text: "Confirmez l’autorisation de la cible.", error: true });
    setLoading(true);
    setMessage({ text: "Fuzzing borné en cours…", error: false });
    try {
      const next = await api("/api/fuzzing", jsonPost({
        url,
        authorized: true,
        paths: paths.split(/\r?\n/).map((path) => path.trim()).filter(Boolean).slice(0, 40),
      }));
      setResult(next);
      setMessage({ text: "Fuzzing terminé. Vérifiez les chemins marqués anomaly.", error: false });
    } catch (error) {
      setMessage({ text: error.message, error: true });
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel spotlight-card fuzzing-panel" id="fuzzing">
      <PanelHeader kicker="09 / FUZZING BORNÉ" title="Découvrir les chemins publics" badge="GET ONLY" />
      <p className="panel-intro">
        Teste uniquement des chemins publics autorisés avec des requêtes GET séquentielles. Aucun identifiant, payload d’injection ou changement de données n’est envoyé.
      </p>
      <form onSubmit={submit}>
        <label className="field-label" htmlFor="fuzz-url">URL publique autorisée</label>
        <input id="fuzz-url" type="url" placeholder="https://example.com" value={url} onChange={(event) => setUrl(event.target.value)} required />
        <label className="field-label" htmlFor="fuzz-paths">Chemins à vérifier (un par ligne, 40 maximum)</label>
        <textarea id="fuzz-paths" rows="5" value={paths} onChange={(event) => setPaths(event.target.value)} />
        <label className="consent-row">
          <input type="checkbox" checked={authorized} onChange={(event) => setAuthorized(event.target.checked)} />
          <span className="check-ui" />
          <span>Je confirme être autorisé à tester cette cible.</span>
        </label>
        <button className="primary-button" type="submit" disabled={loading}>{loading ? "Test en cours…" : "Lancer le fuzzing sûr"}</button>
        <div className={`form-message ${message.error ? "error" : message.text ? "success" : ""}`} role="status">{message.text}</div>
      </form>
      {result && (
        <div className="fuzzing-results" aria-live="polite">
          <strong>{result.summary.anomalies} anomalie(s) · {result.summary.found} chemin(s) trouvé(s)</strong>
          <small>Référence HTTP {result.baseline?.status ?? "—"} · {result.summary.tested} cas · {result.duration_ms} ms</small>
          {(result.cases || []).filter((item) => item.anomaly).map((item) => (
            <div className="fuzzing-result" key={item.path}><code>{item.path}</code><span>HTTP {item.status ?? "—"} · {item.state}</span></div>
          ))}
        </div>
      )}
    </section>
  );
}
