import { useState } from "react";
import PanelHeader from "./PanelHeader";
import { isRunning } from "../lib/labels";

const INITIAL_FORM = {
  target: "",
  profile: "balanced",
  ports: "",
  authorized: false,
  labAck: false,
};

export default function ActiveScanPanel({ config = {}, report, onSubmit, onCancel }) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [message, setMessage] = useState({ text: "", error: false });
  const enabled = Boolean(config.enabled);
  const running = isRunning(report?.status);
  const observations = report?.observations || [];
  const openPorts = observations.filter((item) => item.status === "open");
  const tlsServices = observations.filter(
    (item) => item.tls?.status === "verified",
  );

  const setValue = (key, value) =>
    setForm((current) => ({ ...current, [key]: value }));

  async function submit(event) {
    event.preventDefault();
    if (!form.target.trim()) {
      setMessage({ text: "Indiquez une cible de lab.", error: true });
      return;
    }
    if (!form.authorized || !form.labAck) {
      setMessage({
        text: "Confirmez l’autorisation et les règles du lab actif.",
        error: true,
      });
      return;
    }
    try {
      setMessage({ text: "Préparation de la sonde active…", error: false });
      await onSubmit(form);
      setMessage({
        text: "Scan actif lancé avec les limites du profil choisi.",
        error: false,
      });
    } catch (error) {
      setMessage({ text: error.message, error: true });
    }
  }

  return (
    <section className="panel active-scan-panel spotlight-card" id="active-scan">
      <PanelHeader
        kicker="03 / LAB ACTIF"
        title="Ports & services autorisés"
        badge={enabled ? "LAB SCOPE" : "DÉSACTIVÉ"}
      />
      <p className="panel-intro">
        Sonde active bornée pour un lab ou une cible explicitement allowlistée.
        Elle réalise des connexions TCP, une requête HTTP HEAD sur les ports web
        connus et un handshake TLS vérifié. Aucun compte, exploit, UDP ou
        brute-force n’est envoyé.
      </p>

      <div className="active-scan-layout">
        <form className="active-scan-form" onSubmit={submit}>
          <label className="field-label" htmlFor="active-target">
            Hôte ou IP de lab
          </label>
          <div className="input-wrap">
            <span className="input-prefix">⚡</span>
            <input
              id="active-target"
              type="text"
              autoComplete="off"
              spellCheck="false"
              placeholder="10.10.10.15 ou lab.example.test"
              value={form.target}
              onChange={(event) => setValue("target", event.target.value)}
              disabled={!enabled || running}
            />
          </div>

          <div className="active-form-row">
            <label className="field-label" htmlFor="active-profile">
              Profil
              <select
                id="active-profile"
                value={form.profile}
                onChange={(event) => setValue("profile", event.target.value)}
                disabled={!enabled || running}
              >
                <option value="balanced">Balanced · ports fréquents</option>
                <option value="aggressive">Aggressive · TCP 1–1024</option>
              </select>
            </label>
            <label className="field-label" htmlFor="active-ports">
              Ports optionnels
              <input
                id="active-ports"
                type="text"
                autoComplete="off"
                placeholder="80,443,8000-8080"
                value={form.ports}
                onChange={(event) => setValue("ports", event.target.value)}
                disabled={!enabled || running}
              />
            </label>
          </div>
          <div className="field-help">
            Vide = liste du profil. La limite maximale est contrôlée par le
            serveur et l’allowlist n’est jamais renvoyée à l’interface.
          </div>

          <label className="consent-row active-consent">
            <input
              type="checkbox"
              checked={form.authorized}
              onChange={(event) => setValue("authorized", event.target.checked)}
              disabled={!enabled || running}
            />
            <span className="check-ui" />
            <span>Je confirme posséder l’autorisation sur cette cible.</span>
          </label>
          <label className="consent-row active-consent">
            <input
              type="checkbox"
              checked={form.labAck}
              onChange={(event) => setValue("labAck", event.target.checked)}
              disabled={!enabled || running}
            />
            <span className="check-ui" />
            <span>J’accepte les règles du lab et le trafic TCP généré.</span>
          </label>

          <div className="form-actions">
            <button
              className="primary-button moving-border"
              type="submit"
              disabled={!enabled || running}
            >
              <span>⚡</span> {running ? "Sonde en cours…" : "Lancer le lab"} <b>↗</b>
            </button>
            {running && (
              <button className="ghost-button" type="button" onClick={onCancel}>
                Arrêter
              </button>
            )}
          </div>
          <div className={`form-message ${message.error ? "error" : message.text ? "success" : ""}`} role="status">
            {message.text}
          </div>

          {!enabled && (
            <div className="active-disabled-note">
              Pour activer cette fonction en local, définissez
              <code>PASSIVE_RECON_ENABLE_ACTIVE=true</code> et
              <code>PASSIVE_RECON_ACTIVE_SCOPE</code> avec des hôtes ou réseaux
              autorisés, puis redémarrez le backend.
            </div>
          )}
        </form>

        <div className="active-results">
          <div className="active-stat-grid">
            <div><strong>{openPorts.length}</strong><span>Ports ouverts</span></div>
            <div><strong>{observations.length}</strong><span>Ports traités</span></div>
            <div><strong>{tlsServices.length}</strong><span>TLS vérifiés</span></div>
          </div>
          <div className="subsection-label">RÉSULTATS DE LA DERNIÈRE PASSE</div>
          {report ? (
            <>
              <div className="active-report-meta">
                <span>{report.target}</span>
                <b>{report.status}</b>
                <span>{report.progress || 0}%</span>
              </div>
              <div className="table-wrap active-table-wrap">
                <table className="evidence-table active-table">
                  <thead>
                    <tr><th>Port</th><th>État</th><th>Service</th><th>Signal</th></tr>
                  </thead>
                  <tbody>
                    {observations.length ? observations.map((item) => (
                      <tr key={item.port}>
                        <td className="value-cell">{item.port}</td>
                        <td><span className={`active-status ${item.status}`}>{item.status}</span></td>
                        <td>{item.service}</td>
                        <td>{item.http?.status ? `HTTP ${item.http.status}` : item.tls?.status || "TCP connect"}</td>
                      </tr>
                    )) : (
                      <tr><td colSpan="4"><div className="table-empty">Les ports apparaîtront pendant la passe.</div></td></tr>
                    )}
                  </tbody>
                </table>
              </div>
              {report.findings?.map((item, index) => (
                <div className={`active-finding ${item.level || "info"}`} key={`${item.title}-${index}`}>
                  <strong>{item.title}</strong><span>{item.detail}</span>
                </div>
              ))}
              {report.job_id && report.status === "complete" && (
                <a className="dialog-link active-export" href={`/api/active/jobs/${report.job_id}/export.json`}>
                  Exporter le JSON de la passe ↗
                </a>
              )}
            </>
          ) : (
            <div className="table-empty">Aucune passe active exécutée.</div>
          )}
        </div>
      </div>
    </section>
  );
}
