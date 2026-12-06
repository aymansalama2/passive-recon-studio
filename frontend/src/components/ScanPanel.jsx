import PanelHeader from "./PanelHeader";

export default function ScanPanel({
  form,
  setForm,
  message,
  onSubmit,
  onDemo,
}) {
  const setValue = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));
  const validUrl =
    !form.url || /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(form.url);

  return (
    <div className="panel scan-panel spotlight-card">
      <PanelHeader
        kicker="01 / CIBLE"
        title="Analyser une URL"
        badge="SAFE SCOPE"
      />
      <p className="panel-intro">
        Entrez une URL publique autorisée. Le moteur lit la page, ses headers et
        ses ressources du même domaine, puis peut cartographier les
        sous-domaines trouvés passivement. Si les bannières sont masquées, il
        recoupe aussi les artefacts publics de build activés ci-dessous.
      </p>

      <div
        className="scan-steps grid grid-cols-3 gap-2"
        aria-label="Étapes de la cartographie"
      >
        <div className="scan-step active">
          <span>1</span>
          <div>
            <strong>Cible</strong>
            <small>URL publique</small>
          </div>
        </div>
        <div className="scan-step">
          <span>2</span>
          <div>
            <strong>Périmètre</strong>
            <small>Options de collecte</small>
          </div>
        </div>
        <div className="scan-step">
          <span>3</span>
          <div>
            <strong>Carte</strong>
            <small>Résultats vérifiables</small>
          </div>
        </div>
      </div>

      <form id="scan-form" onSubmit={onSubmit}>
        <label className="field-label" htmlFor="target">
          URL publique
        </label>
        <div className="input-wrap">
          <span className="input-prefix">↗</span>
          <input
            id="target"
            name="target"
            type="url"
            autoComplete="off"
            spellCheck="false"
            placeholder="https://example.com"
            value={form.url}
            onChange={(event) => setValue("url", event.target.value)}
            aria-describedby="target-help"
          />
          <span
            className={`input-state ${form.url ? (validUrl ? "valid" : "invalid") : ""}`}
          >
            {form.url ? (validUrl ? "✓" : "!") : "⌁"}
          </span>
        </div>
        <div className="field-help" id="target-help">
          HTTP(S) public · sans identifiant ni port personnalisé · pas de
          brute-force, de scan de ports ou d’authentification.
        </div>

        <div className="options-heading">
          <span>Options de collecte</span>
          <small>Activez uniquement les sources utiles</small>
        </div>
        <div className="options-row">
          <ToggleCard
            id="include-assets"
            label="Ressources same-origin"
            hint="Scripts + styles · maximum 18"
            checked={form.includeAssets}
            onChange={(value) => setValue("includeAssets", value)}
          />
          <ToggleCard
            id="include-subdomains"
            label="Sous-domaines passifs"
            hint="Certificate Transparency · maximum 50 cartes"
            checked={form.includeSubdomains}
            onChange={(value) => setValue("includeSubdomains", value)}
          />
        </div>
        <div className="options-row surface-options">
          <ToggleCard
            id="include-dns"
            label="DNS public"
            hint="A · AAAA · CNAME · MX · NS · TXT"
            checked={form.includeDns}
            onChange={(value) => setValue("includeDns", value)}
          />
          <label className="limit-card" htmlFor="subdomain-limit">
            <span>
              <strong>Limite de sous-domaines</strong>
              <small>Cartes identiques par URL</small>
            </span>
            <select
              id="subdomain-limit"
              value={form.subdomainLimit}
              onChange={(event) =>
                setValue("subdomainLimit", event.target.value)
              }
            >
              <option value="12">12</option>
              <option value="20">20</option>
              <option value="50">50</option>
            </select>
          </label>
        </div>
        <div className="options-row recovery-options">
          <ToggleCard
            id="include-public-artifacts"
            label="Indices stack masquée"
            hint="Manifestes + workers + métadonnées de source maps"
            checked={form.includePublicArtifacts}
            onChange={(value) => setValue("includePublicArtifacts", value)}
          />
          <div className="option-note">
            <strong>Récupération passive</strong>
            <small>
              Lecture bornée de fichiers publics same-origin; aucune brute-force,
              aucun contournement d’accès et aucun contenu source conservé.
            </small>
          </div>
        </div>
        <div className="scope-pill">
          <span className="scope-icon">✓</span>
          <span>
            <strong>Périmètre contrôlé</strong>
            <small>Public · lecture seule · sources CT/DNS</small>
          </span>
        </div>

        <label className="consent-row">
          <input
            id="authorized"
            type="checkbox"
            checked={form.authorized}
            onChange={(event) => setValue("authorized", event.target.checked)}
          />
          <span className="check-ui" />
          <span>
            Je confirme être autorisé à analyser cette URL publique, ses
            ressources same-origin, ses artefacts publics et les sous-domaines
            publics découverts.
          </span>
        </label>
        <div className="form-actions">
          <button
            className="primary-button moving-border"
            id="launch-button"
            type="submit"
            disabled={form.submitting}
          >
            <span>⌁</span>{" "}
            {form.submitting ? "Préparation…" : "Construire la carte"} <b>↗</b>
          </button>
          <button
            className="ghost-button"
            id="demo-button"
            type="button"
            onClick={onDemo}
          >
            Voir la démo <span>→</span>
          </button>
        </div>
        <div
          className={`form-message ${message.error ? "error" : message.text ? "success" : ""}`}
          role="status"
        >
          {message.text}
        </div>
      </form>
    </div>
  );
}

function ToggleCard({ id, label, hint, checked, onChange }) {
  return (
    <label className="switch-card" htmlFor={id}>
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch-ui" />
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
    </label>
  );
}
