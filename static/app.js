const state = { report: null, filter: 'all', search: '', poll: null };
const $ = (selector) => document.querySelector(selector);
const LAYER_LABELS = { frontend: 'Frontend', backend: 'Backend', content: 'CMS / contenu', data: 'Données', infrastructure: 'Infrastructure', security: 'Sécurité', analytics: 'Analytics', observability: 'Observabilité', tooling: 'Outillage' };
const LAYER_COLORS = { frontend: 'teal', backend: 'violet', content: 'amber', data: 'coral', infrastructure: 'teal', security: 'violet', analytics: 'amber', observability: 'coral', tooling: 'teal' };

function escapeHtml(value) { return String(value ?? '').replace(/[&<>'"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#039;', '"': '&quot;' }[char])); }
function setText(selector, value) { const node = $(selector); if (node) node.textContent = value; }
async function api(path, options = {}) { const response = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options }); const payload = await response.json().catch(() => ({})); if (!response.ok) throw new Error(payload.error || `Erreur HTTP ${response.status}`); return payload; }
function sourceInitials(name) { return name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase(); }
function layerLabel(layer) { return LAYER_LABELS[layer] || layer; }

function renderCatalog(sensors) {
  setText('#source-count', `${sensors.length}`.padStart(2, '0'));
  $('#source-list').innerHTML = sensors.map((sensor) => `<div class="source-item"><div class="source-avatar">${sourceInitials(sensor.name)}</div><div class="source-info"><strong>${escapeHtml(sensor.name)}</strong><span>${escapeHtml(sensor.method)} · ${escapeHtml(sensor.description)}</span></div><div class="source-status configured"><span class="status-dot"></span>Prêt</div></div>`).join('');
}

function renderStatus(report) {
  const running = ['queued', 'running', 'cancelling'].includes(report.status);
  $('#run-status').classList.toggle('hidden', !running && !state.report);
  setText('#run-title', report.status === 'complete' ? 'Carte terminée' : report.status === 'error' ? 'Cartographie partielle' : report.status === 'cancelled' ? 'Cartographie arrêtée' : 'Lecture de la stack publique');
  setText('#run-mode', report.mode || 'URL publique');
  const progress = Number(report.progress || 0); setText('#run-percent', `${progress}%`); $('#progress-bar').style.width = `${progress}%`;
  const sensors = report.sensors || []; const completed = sensors.filter((item) => ['complete', 'error', 'skipped'].includes(item.status)).length;
  setText('#run-detail', running ? `${completed} / ${sensors.length} capteurs traités…` : `${completed} capteurs traités · ${report.completed_at ? new Date(report.completed_at).toLocaleString('fr-FR') : ''}`);
  $('#cancel-button').classList.toggle('hidden', !running); $('#run-pulse').className = `run-pulse ${report.status === 'complete' ? 'done' : report.status === 'error' ? 'error' : ''}`;
}

function renderMetrics(report) {
  const stats = report.stats || {}; setText('#metric-technologies', stats.technologies ?? '—'); setText('#metric-versions', stats.versions ?? '—'); setText('#metric-layers', stats.layers_covered ?? '—'); setText('#metric-alerts', stats.alerts ?? 0);
  setText('#metric-evidence-note', stats.total_evidence ? `${stats.total_evidence} signaux dédupliqués` : 'En attente d’une URL'); setText('#metric-host-note', stats.versions ? 'Preuves de version visibles' : 'Aucune version fiable encore'); setText('#metric-source-note', stats.assets ? `${stats.assets} assets same-origin` : 'Page publique uniquement'); setText('#metric-alert-note', stats.alerts ? 'Limites à examiner' : 'Aucune alerte de couverture');
}

function renderFindings(findings) {
  const list = $('#findings-list');
  if (!findings?.length) { list.innerHTML = '<div class="empty-state"><div class="empty-icon">◌</div><strong>Votre synthèse apparaîtra ici</strong><p>Entrez une URL ou ouvrez la démo pour voir les observations.</p></div>'; return; }
  list.innerHTML = findings.map((item) => `<div class="finding ${escapeHtml(item.level || 'info')}"><span class="finding-bar"></span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p></div></div>`).join('');
}

function renderDistribution(report) {
  const layers = report.stats?.layers || {}; const values = Object.entries(layers).sort((a, b) => b[1] - a[1]); const total = values.reduce((sum, item) => sum + item[1], 0); setText('#donut-total', report.technologies?.length || 0);
  if (!total) { $('#donut').style.background = 'conic-gradient(rgba(255,255,255,.07) 0 100%)'; $('#category-legend').innerHTML = '<div class="legend-empty">Aucune couche à répartir.</div>'; return; }
  let cursor = 0; const colors = { teal: 'var(--teal)', violet: 'var(--violet)', amber: 'var(--amber)', coral: 'var(--coral)' }; const segments = values.map(([layer, count]) => { const start = cursor; cursor += count / total * 100; return `${colors[LAYER_COLORS[layer] || 'teal']} ${start}% ${cursor}%`; }); $('#donut').style.background = `conic-gradient(${segments.join(', ')})`;
  $('#category-legend').innerHTML = values.slice(0, 5).map(([layer, count]) => `<div class="legend-entry"><i style="background:${colors[LAYER_COLORS[layer] || 'teal']}"></i><span>${escapeHtml(layerLabel(layer))}</span><b>${count}</b></div>`).join('');
}

function renderTechMap(report) {
  const nodes = report.technologies || []; setText('#map-note', nodes.length ? `${report.target_host} · ${nodes.length} technologies · ${report.stats?.layers_covered || 0} couches` : 'Aucune URL analysée');
  if (!nodes.length) { $('#tech-map-grid').innerHTML = '<div class="map-empty"><div class="empty-icon">◫</div><strong>La carte de la stack apparaîtra ici</strong><p>Frontend, backend, données, infrastructure, sécurité et outillage.</p></div>'; return; }
  const groups = {}; nodes.forEach((node) => { (groups[node.layer] ||= []).push(node); }); const order = ['frontend', 'backend', 'data', 'content', 'infrastructure', 'security', 'analytics', 'observability', 'tooling'];
  $('#tech-map-grid').innerHTML = Object.keys(groups).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((layer) => `<div class="tech-layer"><div class="tech-layer-head"><strong>${escapeHtml(layerLabel(layer))}</strong><span>${groups[layer].length}</span></div><div class="tech-node-list">${groups[layer].map((node) => `<div class="tech-node"><strong>${escapeHtml(node.name)}</strong><small>${escapeHtml(node.version)} · ${node.release_year || 'année inconnue'}</small><em>${escapeHtml(node.confidence)} · ${node.evidence_count} signal${node.evidence_count > 1 ? 's' : ''}</em></div>`).join('')}</div></div>`).join('');
}

function filteredEvidence() { const evidence = state.report?.evidence || []; const search = state.search.toLowerCase().trim(); return evidence.filter((item) => (state.filter === 'all' || item.layer === state.filter) && (!search || [item.value, item.label, item.source, item.technology, item.layer].join(' ').toLowerCase().includes(search))); }

function renderEvidence() {
  const evidence = state.report?.evidence || []; const counts = { all: evidence.length, frontend: 0, backend: 0, data: 0, infrastructure: 0, security: 0 }; evidence.forEach((item) => { if (counts[item.layer] !== undefined) counts[item.layer] += 1; }); Object.entries(counts).forEach(([key, count]) => setText(`#filter-${key}-count`, count));
  const items = filteredEvidence(); setText('#table-count', `${items.length} signal${items.length === 1 ? '' : 's'}`); if (!items.length) { $('#evidence-body').innerHTML = '<tr><td colspan="6"><div class="table-empty">Aucun signal ne correspond à ce filtre.</div></td></tr>'; return; }
  $('#evidence-body').innerHTML = items.slice(0, 400).map((item) => `<tr data-evidence-index="${state.report.evidence.indexOf(item)}"><td class="value-cell">${escapeHtml(item.value)}</td><td><span class="category-tag">${escapeHtml(layerLabel(item.layer))}</span></td><td>${escapeHtml(item.source)} · ${escapeHtml(item.label)}</td><td><span class="confidence-tag ${escapeHtml(item.confidence)}">${escapeHtml(item.confidence)}</span></td><td>${escapeHtml(new Date(item.observed_at).toLocaleDateString('fr-FR'))}</td><td class="row-arrow">›</td></tr>`).join('');
}

function renderReport(report) {
  state.report = report; renderStatus(report); renderMetrics(report); renderFindings(report.findings || []); renderDistribution(report); renderTechMap(report); renderEvidence();
  ['json', 'csv', 'html'].forEach((suffix) => { const button = $(`#export-${suffix}`); button.disabled = !report.job_id || report.status !== 'complete'; button.onclick = () => { if (!button.disabled) window.location.href = `/api/technology/jobs/${report.job_id}/export.${suffix}`; }; });
  const running = ['queued', 'running', 'cancelling'].includes(report.status); $('#launch-button').disabled = running;
}

async function loadDemo() { clearMessage(); try { const report = await api('/api/technology/demo'); renderReport(report); showMessage('Démo locale chargée — aucune URL réelle n’a été interrogée.'); } catch (error) { showMessage(error.message, true); } }
async function pollJob(jobId) { if (state.poll) clearInterval(state.poll); state.poll = setInterval(async () => { try { const report = await api(`/api/technology/jobs/${jobId}`); renderReport(report); if (['complete', 'error', 'cancelled'].includes(report.status)) { clearInterval(state.poll); state.poll = null; } } catch (error) { clearInterval(state.poll); state.poll = null; showMessage(error.message, true); } }, 1000); }
function showMessage(message, error = false) { setText('#form-message', message); $('#form-message').className = `form-message ${error ? 'error' : 'success'}`; }
function clearMessage() { setText('#form-message', ''); $('#form-message').className = 'form-message'; }

async function startScan(event) {
  event.preventDefault(); clearMessage(); const url = $('#target').value.trim(); if (!url) return showMessage('Saisissez une URL publique.', true); if (!$('#authorized').checked) return showMessage('Confirmez votre autorisation avant de lancer la cartographie.', true); $('#launch-button').disabled = true; showMessage('Préparation de la cartographie…');
  try { const report = await api('/api/technology/jobs', { method: 'POST', body: JSON.stringify({ url, authorized: true, include_assets: $('#include-assets').checked }) }); renderReport(report); showMessage('Cartographie lancée. Les capteurs travaillent source par source.'); pollJob(report.job_id); } catch (error) { $('#launch-button').disabled = false; showMessage(error.message, true); }
}

function showEvidence(index) { const item = state.report?.evidence?.[index]; if (!item) return; setText('#dialog-title', item.technology || 'Signal technologique'); setText('#dialog-value', item.value); setText('#dialog-source', item.source_url); setText('#dialog-label', `${layerLabel(item.layer)} · ${item.label}`); setText('#dialog-date', new Date(item.observed_at).toLocaleString('fr-FR')); $('#dialog-details').textContent = JSON.stringify(item.details || {}, null, 2); const link = $('#dialog-link'); link.href = item.details?.reference_url || item.source_url || '#'; link.textContent = item.details?.reference_url ? 'Ouvrir la référence officielle ↗' : 'Ouvrir la source ↗'; link.classList.toggle('hidden', !item.source_url); $('#evidence-dialog').showModal(); }

async function init() {
  try { const config = await api('/api/config'); renderCatalog(config.technology_sensors || []); } catch (error) { $('#source-list').innerHTML = '<div class="source-loading">Impossible de charger les capteurs.</div>'; }
  $('#scan-form').addEventListener('submit', startScan); $('#demo-button').addEventListener('click', loadDemo); $('#cancel-button').addEventListener('click', async () => { if (state.report?.job_id) { try { await api(`/api/technology/jobs/${state.report.job_id}/cancel`, { method: 'POST', body: '{}' }); } catch (error) { showMessage(error.message, true); } } });
  $('#target').addEventListener('input', (event) => { const value = event.target.value.trim(); const valid = /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(value); $('#input-state').className = `input-state ${value ? (valid ? 'valid' : 'invalid') : ''}`; $('#input-state').textContent = value ? (valid ? '✓' : '!') : '⌁'; });
  $('#evidence-search').addEventListener('input', (event) => { state.search = event.target.value; renderEvidence(); }); $('#filter-group').addEventListener('click', (event) => { const button = event.target.closest('[data-filter]'); if (!button) return; state.filter = button.dataset.filter; document.querySelectorAll('.filter-chip').forEach((chip) => chip.classList.toggle('active', chip === button)); renderEvidence(); }); $('#evidence-body').addEventListener('click', (event) => { const row = event.target.closest('[data-evidence-index]'); if (row) showEvidence(Number(row.dataset.evidenceIndex)); }); $('#dialog-close').addEventListener('click', () => $('#evidence-dialog').close()); $('#evidence-dialog').addEventListener('click', (event) => { if (event.target === $('#evidence-dialog')) $('#evidence-dialog').close(); });
}
window.addEventListener('DOMContentLoaded', init);
