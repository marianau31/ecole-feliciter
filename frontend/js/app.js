/**
 * École Excellence — Application principale
 * Architecture: SPA vanilla JS avec API REST
 */

const API = 'http://localhost:3001/api';
let STATE = { token: localStorage.getItem('token'), user: null, page: 'dashboard', data: {} };

// ── Utilitaires ───────────────────────────────────────────────
const $ = id => document.getElementById(id);
const q = sel => document.querySelector(sel);
const qq = sel => document.querySelectorAll(sel);

function toast(msg, type = 'info', dur = 3500) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
    ${type === 'success' ? '<polyline points="20 6 9 17 4 12"/>' :
      type === 'error' ? '<circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>' :
      '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><circle cx="12" cy="16" r="0.5"/>'}
  </svg>${msg}`;
  $('toast-container').appendChild(el);
  setTimeout(() => el.remove(), dur);
}

async function api(method, path, body) {
  const opts = {
    method, headers: { 'Content-Type': 'application/json' },
    ...(STATE.token && { headers: { 'Content-Type':'application/json', 'Authorization': `Bearer ${STATE.token}` } })
  };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(API + path, opts);
  if (r.status === 401) { logout(); return null; }
  if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Erreur serveur'); }
  return r.json();
}

function initials(nom = '', prenom = '') {
  return ((prenom[0] || '') + (nom[0] || '')).toUpperCase() || 'XX';
}

function avColors(str) {
  const colors = ['av-blue','av-teal','av-coral','av-purple','av-amber','av-green','av-pink'];
  let h = 0; for (const c of str) h += c.charCodeAt(0);
  return colors[h % colors.length];
}

function noteColor(n) {
  n = parseFloat(n);
  if (n >= 14) return 'text-success';
  if (n >= 10) return 'text-warning';
  return 'text-danger';
}

function mention(m) {
  m = parseFloat(m);
  if (m >= 16) return '<span class="badge badge-gold">Félicitations</span>';
  if (m >= 14) return '<span class="badge badge-info">Très bien</span>';
  if (m >= 12) return '<span class="badge badge-success">Bien</span>';
  if (m >= 10) return '<span class="badge badge-navy">Assez bien</span>';
  if (m >= 8)  return '<span class="badge badge-warning">Passable</span>';
  return '<span class="badge badge-danger">Insuffisant</span>';
}

function formatDate(d) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('fr-FR');
}

function loader() {
  return `<div class="loader"><div class="spinner"></div> Chargement...</div>`;
}

// ── Auth ──────────────────────────────────────────────────────
async function login() {
  const email = $('login-email').value.trim();
  const pass  = $('login-password').value;
  const err   = $('login-error');
  if (!email || !pass) { err.textContent = 'Veuillez remplir tous les champs.'; err.classList.add('show'); return; }
  $('btn-login').textContent = 'Connexion...';
  $('btn-login').disabled = true;
  try {
    const data = await api('POST', '/login', { email, password: pass });
    if (!data) return;
    STATE.token = data.token;
    STATE.user = data.user;
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    $('login-screen').style.display = 'none';
    $('app').classList.add('visible');
    renderUserChip();
    navigate('dashboard');
  } catch (e) {
    err.textContent = e.message || 'Identifiants incorrects';
    err.classList.add('show');
  } finally {
    $('btn-login').textContent = 'Se connecter';
    $('btn-login').disabled = false;
  }
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  STATE = { token: null, user: null, page: 'dashboard', data: {} };
  $('login-screen').style.display = 'flex';
  $('app').classList.remove('visible');
}

function renderUserChip() {
  const u = STATE.user;
  if (!u) return;
  $('user-initials').textContent = initials(u.nom, u.prenom);
  $('user-fullname').textContent = `${u.prenom} ${u.nom}`;
  $('user-role-label').textContent = u.role === 'admin' ? 'Directeur' : 'Professeur';
}

// ── Navigation ────────────────────────────────────────────────
function navigate(page) {
  STATE.page = page;
  qq('.nav-item').forEach(el => el.classList.toggle('active', el.dataset.page === page));
  qq('.page').forEach(el => el.classList.remove('active'));
  const pg = $('page-' + page);
  if (pg) pg.classList.add('active');
  const meta = {
    dashboard:  ['Tableau de bord', 'Vue d\'ensemble — Année 2025–2026'],
    eleves:     ['Élèves', 'Gestion des inscriptions'],
    notes:      ['Notes & Bulletins', 'Saisie et consultation des notes'],
    profs:      ['Professeurs', 'Gestion du corps enseignant'],
    classes:    ['Classes', 'Organisation des classes'],
    agenda:     ['Emploi du temps', 'Planning hebdomadaire'],
    absences:   ['Absences', 'Suivi de l\'assiduité'],
    params:     ['Paramètres', 'Configuration de l\'établissement'],
  };
  const [title, sub] = meta[page] || [page, ''];
  $('topbar-title').textContent = title;
  $('topbar-sub').textContent = sub;

  const loaders = {
    dashboard: loadDashboard,
    eleves:    loadEleves,
    notes:     loadNotes,
    profs:     loadProfs,
    classes:   loadClasses,
    agenda:    loadAgenda,
    absences:  loadAbsences,
    params:    loadParams,
  };
  if (loaders[page]) loaders[page]();
}

// ── DASHBOARD ─────────────────────────────────────────────────
async function loadDashboard() {
  $('dash-stats').innerHTML = loader();
  const data = await api('GET', '/dashboard');
  if (!data) return;
  const s = data.stats;

  $('dash-stats').innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-icon navy">${icon('users')}</div>
        <div class="stat-label">Total élèves</div>
        <div class="stat-value">${s.total_eleves}</div>
        <div class="stat-change stat-up">↑ ${s.eleves_actifs} actifs</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon gold">${icon('chalkboard')}</div>
        <div class="stat-label">Professeurs</div>
        <div class="stat-value">${s.total_profs}</div>
        <div class="stat-change stat-up">↑ ${s.profs_actifs} actifs</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon success">${icon('door')}</div>
        <div class="stat-label">Classes</div>
        <div class="stat-value">${s.total_classes}</div>
        <div class="stat-change stat-neutral">→ Stable</div>
      </div>
      <div class="stat-card">
        <div class="stat-icon info">${icon('chart')}</div>
        <div class="stat-label">Moy. générale</div>
        <div class="stat-value">${s.moyenne_generale}</div>
        <div class="stat-change stat-up">/ 20</div>
      </div>
    </div>
    <div class="grid-2">
      <div class="table-container">
        <div class="table-header"><span class="table-title">Top élèves du mois</span></div>
        <table>
          <thead><tr><th>Élève</th><th>Classe</th><th>Moyenne</th></tr></thead>
          <tbody>
            ${data.top_eleves.map(e => `
              <tr>
                <td><span class="mini-av ${avColors(e.nom)}">${initials(e.nom, e.prenom)}</span>${e.prenom} ${e.nom}</td>
                <td>${e.classe}</td>
                <td><strong class="${noteColor(e.moyenne)}">${e.moyenne}/20</strong></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="card">
        <div class="card-title">Alertes & notifications</div>
        ${data.alertes.map(a => `
          <div style="display:flex;gap:10px;padding:10px 0;border-bottom:1px solid var(--border)">
            <span class="badge badge-${a.type === 'warning' ? 'warning' : a.type === 'success' ? 'success' : 'info'}" style="align-self:flex-start;flex-shrink:0">${a.type}</span>
            <span style="font-size:13px;color:var(--text)">${a.message}</span>
          </div>
        `).join('')}
        <div style="margin-top:14px">
          <div class="card-title" style="margin-bottom:10px">Élèves par classe</div>
          ${Object.entries(data.repartition_classes).slice(0,6).map(([c,n]) => `
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px;font-size:12px">
              <span style="width:60px;color:var(--text-2)">${c}</span>
              <div class="progress-track" style="flex:1"><div class="progress-fill fill-green" style="width:${Math.round(n/s.total_eleves*100*8)}%"></div></div>
              <span style="color:var(--text-3);width:22px;text-align:right">${n}</span>
            </div>
          `).join('')}
        </div>
      </div>
    </div>`;
}

// ── ÉLÈVES ────────────────────────────────────────────────────
let elevesState = { page: 1, search: '', classe: '' };

async function loadEleves() {
  const pg = $('page-eleves');
  pg.innerHTML = `
    <div class="table-container">
      <div class="table-header">
        <span class="table-title">Liste des élèves</span>
        <div class="table-actions">
          <input class="form-input" id="search-eleve" placeholder="Rechercher..." oninput="debounce(searchEleves,400)()" style="width:200px">
          <select class="form-select" id="filter-classe" onchange="filterEleves()" style="width:140px">
            <option value="">Toutes les classes</option>
            ${['6ème A','6ème B','5ème A','5ème B','4ème A','4ème B','3ème A','3ème B'].map(c=>`<option>${c}</option>`).join('')}
          </select>
          <button class="btn btn-primary" onclick="openModal('modal-eleve')">
            ${icon('plus')} Inscrire un élève
          </button>
        </div>
      </div>
      <div id="eleves-table-body">${loader()}</div>
      <div class="table-footer">
        <span id="eleves-count">—</span>
        <div class="pagination" id="eleves-pagination"></div>
      </div>
    </div>`;
  fetchEleves();
}

async function fetchEleves() {
  const params = new URLSearchParams({ page: elevesState.page, limit: 15 });
  if (elevesState.search) params.set('search', elevesState.search);
  if (elevesState.classe) params.set('classe', elevesState.classe);
  try {
    const data = await api('GET', `/eleves?${params}`);
    if (!data) return;
    const tbody = $('eleves-table-body');
    if (data.data.length === 0) {
      tbody.innerHTML = `<div class="empty-state">${icon('users')}<p>Aucun élève trouvé</p></div>`;
      return;
    }
    tbody.innerHTML = `<table>
      <thead><tr><th>Élève</th><th>Matricule</th><th>Classe</th><th>Moyenne</th><th>Assiduité</th><th>Statut</th><th></th></tr></thead>
      <tbody>
        ${data.data.map(e => `
          <tr>
            <td><span class="mini-av ${avColors(e.nom)}">${initials(e.nom,e.prenom)}</span>${e.prenom} ${e.nom}</td>
            <td class="text-muted text-sm">${e.matricule}</td>
            <td><span class="badge badge-navy">${e.classe}</span></td>
            <td><strong class="${noteColor(e.moyenne)}">${e.moyenne ? e.moyenne+'/20' : '—'}</strong></td>
            <td>
              <div class="progress-bar">
                <div class="progress-track"><div class="progress-fill ${parseFloat(e.moyenne)>=12?'fill-green':parseFloat(e.moyenne)>=8?'fill-amber':'fill-red'}" style="width:${Math.min(100,Math.round((parseFloat(e.moyenne)||0)/20*100))}%"></div></div>
              </div>
            </td>
            <td><span class="badge badge-${e.statut==='actif'?'success':'warning'}">${e.statut}</span></td>
            <td>
              <div class="flex gap-2">
                <button class="btn btn-sm btn-icon" onclick="viewEleve('${e._id}')" title="Voir profil">${icon('eye')}</button>
                <button class="btn btn-sm btn-icon" onclick="editEleve('${e._id}')" title="Modifier">${icon('edit')}</button>
                <button class="btn btn-sm btn-icon btn-danger" onclick="deleteEleve('${e._id}','${e.prenom} ${e.nom}')" title="Supprimer">${icon('trash')}</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>`;
    $('eleves-count').textContent = `${data.total} élève(s) au total`;
    renderPagination('eleves-pagination', data.page, Math.ceil(data.total/data.limit), p => { elevesState.page = p; fetchEleves(); });
  } catch(e) { toast(e.message, 'error'); }
}

function searchEleves() { elevesState.search = $('search-eleve')?.value || ''; elevesState.page = 1; fetchEleves(); }
function filterEleves() { elevesState.classe = $('filter-classe')?.value || ''; elevesState.page = 1; fetchEleves(); }

async function viewEleve(id) {
  const data = await api('GET', `/eleves/${id}`);
  if (!data) return;
  const m = $('modal-view');
  m.querySelector('.modal-title').textContent = `${data.prenom} ${data.nom}`;
  m.querySelector('.modal-body').innerHTML = `
    <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px">
      <div class="mini-av ${avColors(data.nom)}" style="width:56px;height:56px;font-size:18px;border-radius:50%">${initials(data.nom,data.prenom)}</div>
      <div>
        <div style="font-size:17px;font-weight:700">${data.prenom} ${data.nom}</div>
        <div class="text-muted text-sm">${data.matricule} · ${data.classe}</div>
        <div style="margin-top:6px">${mention(data.moyenne_generale)} <span class="text-sm text-muted">Moy. ${data.moyenne_generale||'—'}/20</span></div>
      </div>
    </div>
    <div class="grid-2" style="gap:8px;margin-bottom:16px">
      <div class="card" style="padding:12px">
        <div class="text-xs text-muted">Naissance</div>
        <div class="text-sm">${formatDate(data.date_naissance)} · ${data.lieu_naissance||'—'}</div>
      </div>
      <div class="card" style="padding:12px">
        <div class="text-xs text-muted">Parent / Tuteur</div>
        <div class="text-sm">${data.nom_parent||'—'}</div>
      </div>
      <div class="card" style="padding:12px">
        <div class="text-xs text-muted">Téléphone parent</div>
        <div class="text-sm">${data.telephone_parent||'—'}</div>
      </div>
      <div class="card" style="padding:12px">
        <div class="text-xs text-muted">Email parent</div>
        <div class="text-sm">${data.email_parent||'—'}</div>
      </div>
    </div>
    <div class="card-title">Notes par matière</div>
    <table style="width:100%;font-size:12px;margin-top:8px">
      <thead><tr style="background:var(--surface)"><th style="padding:8px">Matière</th><th style="padding:8px;text-align:right">Moyenne</th></tr></thead>
      <tbody>
        ${(data.bulletin||[]).map(b=>`
          <tr style="border-top:1px solid var(--border)">
            <td style="padding:8px">${b.matiere}</td>
            <td style="padding:8px;text-align:right"><strong class="${noteColor(b.moyenne)}">${b.moyenne}/20</strong></td>
          </tr>
        `).join('')}
      </tbody>
    </table>
    <div style="margin-top:14px;display:flex;gap:8px">
      <button class="btn btn-primary" onclick="openBulletin('${id}');closeModal('modal-view')">${icon('file')} Voir le bulletin complet</button>
    </div>`;
  openModal('modal-view');
}

async function openBulletin(eleveId) {
  const data = await api('GET', `/bulletin/${eleveId}`);
  if (!data) return;
  const m = $('modal-bulletin');
  m.querySelector('.modal-body').innerHTML = `
    <div class="bulletin-header">
      <div>
        <div class="bulletin-school">${data.eleve?.classe || ''} — Bulletin scolaire</div>
        <div class="bulletin-trimestre">Trimestre ${data.trimestre} · Édité le ${formatDate(data.date_edition)}</div>
      </div>
      <div class="bulletin-eleve-info">
        <div style="font-size:15px;font-weight:700">${data.eleve?.prenom} ${data.eleve?.nom}</div>
        <div>${data.eleve?.matricule}</div>
        <div>${data.eleve?.classe}</div>
      </div>
    </div>
    <div class="bulletin-body">
      <table style="width:100%;border-collapse:collapse">
        <thead><tr style="background:var(--surface)">
          <th style="padding:10px 16px;text-align:left;font-size:11px;color:var(--text-3);border-bottom:1px solid var(--border)">Matière</th>
          <th style="padding:10px 16px;text-align:center;font-size:11px;color:var(--text-3);border-bottom:1px solid var(--border)">Moyenne</th>
          <th style="padding:10px 16px;text-align:left;font-size:11px;color:var(--text-3);border-bottom:1px solid var(--border)">Appréciation</th>
          <th style="padding:10px 16px;text-align:left;font-size:11px;color:var(--text-3);border-bottom:1px solid var(--border)">Professeur</th>
        </tr></thead>
        <tbody>
          ${data.matieres.map(m=>`
            <tr style="border-bottom:1px solid var(--border)">
              <td style="padding:10px 16px;font-size:13px;font-weight:600">${m.matiere}</td>
              <td style="padding:10px 16px;text-align:center"><strong class="${noteColor(m.moyenne)}">${m.moyenne}/20</strong></td>
              <td style="padding:10px 16px;font-size:12px;color:var(--text-2)">${m.appreciation||'—'}</td>
              <td style="padding:10px 16px;font-size:12px;color:var(--text-2)">${m.prof}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div class="bulletin-summary">
        <div>
          <div class="text-xs text-muted">Moyenne générale</div>
          <div class="bulletin-moy-val">${data.moyenne_generale}/20</div>
        </div>
        <div>
          <div class="text-xs text-muted">Mention</div>
          <div style="margin-top:4px">${mention(data.moyenne_generale)}</div>
        </div>
        <div>
          <div class="text-xs text-muted">Absences</div>
          <div style="font-size:20px;font-weight:700;color:var(--warning)">${data.absences}</div>
        </div>
      </div>
    </div>`;
  openModal('modal-bulletin');
}

async function saveEleve(id) {
  const body = {
    nom: $('f-nom').value, prenom: $('f-prenom').value,
    classe: $('f-classe').value, sexe: $('f-sexe').value,
    date_naissance: $('f-dob').value, lieu_naissance: $('f-lieu').value,
    nom_parent: $('f-parent').value, telephone_parent: $('f-tel').value,
    email_parent: $('f-email').value, adresse: $('f-adresse').value,
  };
  try {
    if (id) await api('PUT', `/eleves/${id}`, body);
    else await api('POST', '/eleves', body);
    toast(id ? 'Élève mis à jour' : 'Élève inscrit avec succès', 'success');
    closeModal('modal-eleve');
    loadEleves();
  } catch(e) { toast(e.message, 'error'); }
}

async function editEleve(id) {
  const data = await api('GET', `/eleves/${id}`);
  if (!data) return;
  $('modal-eleve-title').textContent = 'Modifier l\'élève';
  $('f-nom').value = data.nom || '';
  $('f-prenom').value = data.prenom || '';
  $('f-classe').value = data.classe || '';
  $('f-sexe').value = data.sexe || '';
  $('f-dob').value = data.date_naissance || '';
  $('f-lieu').value = data.lieu_naissance || '';
  $('f-parent').value = data.nom_parent || '';
  $('f-tel').value = data.telephone_parent || '';
  $('f-email').value = data.email_parent || '';
  $('f-adresse').value = data.adresse || '';
  $('btn-save-eleve').onclick = () => saveEleve(id);
  openModal('modal-eleve');
}

async function deleteEleve(id, nom) {
  if (!confirm(`Supprimer l'élève ${nom} ? Cette action est irréversible.`)) return;
  await api('DELETE', `/eleves/${id}`);
  toast('Élève supprimé', 'success');
  fetchEleves();
}

// ── NOTES ─────────────────────────────────────────────────────
async function loadNotes() {
  const pg = $('page-notes');
  pg.innerHTML = `
    <div class="tabs">
      <button class="tab active" onclick="switchTab(this,'ntab-saisie')">Saisie des notes</button>
      <button class="tab" onclick="switchTab(this,'ntab-bulletins')">Bulletins</button>
      <button class="tab" onclick="switchTab(this,'ntab-stats')">Statistiques</button>
    </div>
    <div id="ntab-saisie">${loader()}</div>
    <div id="ntab-bulletins" style="display:none">${loader()}</div>
    <div id="ntab-stats" style="display:none">${loader()}</div>`;
  await loadNotesSaisie();
  await loadNotesBulletins();
  await loadNotesStats();
}

async function loadNotesSaisie() {
  const eleves = await api('GET', '/eleves?limit=50');
  if (!eleves) return;
  $('ntab-saisie').innerHTML = `
    <div class="card" style="margin-bottom:16px">
      <div class="form-row form-row-3">
        <div class="form-group">
          <label class="form-label">Classe</label>
          <select class="form-select" id="n-classe" onchange="loadNotesForClasse()">
            <option value="">Sélectionner...</option>
            ${['6ème A','6ème B','5ème A','5ème B','4ème A','4ème B','3ème A','3ème B'].map(c=>`<option>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Matière</label>
          <select class="form-select" id="n-matiere">
            <option>Mathématiques</option><option>Français</option><option>Sciences</option>
            <option>Histoire-Géographie</option><option>Anglais</option><option>Éducation physique</option>
            <option>Arts plastiques</option><option>Informatique</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Trimestre</label>
          <select class="form-select" id="n-trimestre">
            <option>T1</option><option>T2</option><option>T3</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Type d'évaluation</label>
          <select class="form-select" id="n-type">
            <option>Devoir surveillé</option><option>Contrôle continu</option><option>Examen</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Coefficient</label>
          <select class="form-select" id="n-coef">
            <option>1</option><option>2</option><option>3</option><option>4</option>
          </select>
        </div>
        <div class="form-group" style="align-self:flex-end">
          <button class="btn btn-primary" onclick="loadNotesForClasse()" style="width:100%">${icon('search')} Charger la classe</button>
        </div>
      </div>
    </div>
    <div id="notes-classe-table"><div class="empty-state">${icon('clipboard')}<p>Sélectionnez une classe pour saisir les notes</p></div></div>`;
}

async function loadNotesForClasse() {
  const classe = $('n-classe').value;
  if (!classe) return;
  const data = await api('GET', `/eleves?classe=${encodeURIComponent(classe)}&limit=50`);
  if (!data || !data.data.length) return;
  $('notes-classe-table').innerHTML = `
    <div class="table-container">
      <div class="table-header">
        <span class="table-title">Classe ${classe} — ${data.data.length} élèves</span>
        <button class="btn btn-primary" onclick="saveNotesBulk()">${icon('check')} Valider toutes les notes</button>
      </div>
      <table>
        <thead><tr><th>Élève</th><th>Note /20</th><th>Appréciation</th></tr></thead>
        <tbody>
          ${data.data.map(e=>`
            <tr>
              <td><span class="mini-av ${avColors(e.nom)}">${initials(e.nom,e.prenom)}</span>${e.prenom} ${e.nom}</td>
              <td><input class="form-input note-input" data-id="${e._id}" type="number" min="0" max="20" step="0.5" placeholder="—" style="width:80px"></td>
              <td><input class="form-input appr-input" data-id="${e._id}" placeholder="Appréciation..." style="width:220px"></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

async function saveNotesBulk() {
  const matiere = $('n-matiere').value;
  const trimestre = $('n-trimestre').value;
  const type = $('n-type').value;
  const coef = parseInt($('n-coef').value);
  const bulk = [];
  qq('.note-input').forEach((inp, i) => {
    const note = parseFloat(inp.value);
    if (!isNaN(note)) {
      const appr = qq('.appr-input')[i]?.value || '';
      bulk.push({ eleve_id: inp.dataset.id, matiere, trimestre, note, coefficient: coef, type, appreciation: appr });
    }
  });
  if (!bulk.length) { toast('Aucune note à enregistrer', 'warning'); return; }
  await api('POST', '/notes', bulk);
  toast(`${bulk.length} note(s) enregistrée(s)`, 'success');
  loadNotesBulletins();
}

async function loadNotesBulletins() {
  const data = await api('GET', '/eleves?limit=20');
  if (!data) return;
  $('ntab-bulletins').innerHTML = `
    <div class="table-container">
      <div class="table-header"><span class="table-title">Bulletins scolaires</span></div>
      <table>
        <thead><tr><th>Élève</th><th>Classe</th><th>Moy. générale</th><th>Mention</th><th>Actions</th></tr></thead>
        <tbody>
          ${data.data.map(e=>`
            <tr>
              <td><span class="mini-av ${avColors(e.nom)}">${initials(e.nom,e.prenom)}</span>${e.prenom} ${e.nom}</td>
              <td>${e.classe}</td>
              <td><strong class="${noteColor(e.moyenne)}">${e.moyenne||'—'}/20</strong></td>
              <td>${mention(e.moyenne)}</td>
              <td><button class="btn btn-sm" onclick="openBulletin('${e._id}')">${icon('file')} Voir bulletin</button></td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

async function loadNotesStats() {
  const data = await api('GET', '/stats/classes');
  if (!data) return;
  $('ntab-stats').innerHTML = `
    <div class="stats-grid">
      ${data.map(c=>`
        <div class="stat-card">
          <div class="stat-label">${c.classe}</div>
          <div class="stat-value">${c.moyenne||'—'}</div>
          <div class="stat-change stat-neutral">${c.nb_eleves} élèves</div>
        </div>
      `).join('')}
    </div>`;
}

// ── PROFESSEURS ───────────────────────────────────────────────
async function loadProfs() {
  $('page-profs').innerHTML = `
    <div class="table-container">
      <div class="table-header">
        <span class="table-title">Corps enseignant</span>
        <div class="table-actions">
          <input class="form-input" id="search-prof" placeholder="Rechercher..." style="width:200px" oninput="debounce(fetchProfs,400)()">
          <button class="btn btn-primary" onclick="openModal('modal-prof')">${icon('plus')} Ajouter un professeur</button>
        </div>
      </div>
      <div id="profs-body">${loader()}</div>
    </div>`;
  fetchProfs();
}

async function fetchProfs() {
  const search = $('search-prof')?.value || '';
  const data = await api('GET', `/professeurs${search?`?search=${search}`:''}`);
  if (!data) return;
  $('profs-body').innerHTML = `<table>
    <thead><tr><th>Nom</th><th>Matière</th><th>Classes</th><th>Heures/sem.</th><th>Contact</th><th>Statut</th><th></th></tr></thead>
    <tbody>
      ${data.map(p=>`
        <tr>
          <td><span class="mini-av ${avColors(p.nom)}">${initials(p.nom,p.prenom)}</span>${p.prenom} ${p.nom}</td>
          <td><span class="badge badge-navy">${p.matiere}</span></td>
          <td class="text-sm text-muted">${(p.classes||[]).join(', ')}</td>
          <td>${p.heures_semaine}h</td>
          <td class="text-sm text-muted">${p.email}</td>
          <td><span class="badge badge-${p.statut==='actif'?'success':'warning'}">${p.statut}</span></td>
          <td>
            <div class="flex gap-2">
              <button class="btn btn-sm btn-icon" onclick="editProf('${p._id}')">${icon('edit')}</button>
              <button class="btn btn-sm btn-icon btn-danger" onclick="deleteProf('${p._id}','${p.prenom} ${p.nom}')">${icon('trash')}</button>
            </div>
          </td>
        </tr>
      `).join('')}
    </tbody>
  </table>`;
}

async function editProf(id) {
  const data = await api('GET', `/professeurs`);
  const prof = data?.find(p => p._id === id);
  if (!prof) return;
  $('pf-nom').value = prof.nom || '';
  $('pf-prenom').value = prof.prenom || '';
  $('pf-email').value = prof.email || '';
  $('pf-tel').value = prof.telephone || '';
  $('pf-matiere').value = prof.matiere || '';
  $('pf-heures').value = prof.heures_semaine || '';
  $('pf-salaire').value = prof.salaire || '';
  $('pf-statut').value = prof.statut || 'actif';
  $('btn-save-prof').onclick = () => saveProf(id);
  $('modal-prof-title').textContent = 'Modifier le professeur';
  openModal('modal-prof');
}

async function saveProf(id) {
  const body = {
    nom: $('pf-nom').value, prenom: $('pf-prenom').value,
    email: $('pf-email').value, telephone: $('pf-tel').value,
    matiere: $('pf-matiere').value, heures_semaine: parseInt($('pf-heures').value),
    salaire: parseInt($('pf-salaire').value), statut: $('pf-statut').value,
    password: $('pf-password').value || undefined,
  };
  if (id) await api('PUT', `/professeurs/${id}`, body);
  else await api('POST', '/professeurs', body);
  toast(id ? 'Professeur mis à jour' : 'Professeur ajouté', 'success');
  closeModal('modal-prof');
  loadProfs();
}

async function deleteProf(id, nom) {
  if (!confirm(`Supprimer le professeur ${nom} ?`)) return;
  await api('DELETE', `/professeurs/${id}`);
  toast('Professeur supprimé', 'success');
  fetchProfs();
}

// ── CLASSES ───────────────────────────────────────────────────
async function loadClasses() {
  const data = await api('GET', '/stats/classes');
  if (!data) return;
  $('page-classes').innerHTML = `
    <div class="section-header">
      <span class="section-title">Vue d'ensemble des classes</span>
    </div>
    <div class="grid-3">
      ${data.map(c=>`
        <div class="card" style="cursor:pointer" onclick="showClasseDetail('${c.classe}')">
          <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px">
            <div>
              <div style="font-size:17px;font-weight:700;color:var(--navy)">${c.classe}</div>
              <div class="text-sm text-muted">${c.nb_eleves} élèves inscrits</div>
            </div>
            <span class="badge badge-${parseFloat(c.moyenne)>=12?'success':parseFloat(c.moyenne)>=10?'warning':'danger'}">${c.moyenne||'—'}/20</span>
          </div>
          <div class="progress-bar">
            <div class="progress-track"><div class="progress-fill ${parseFloat(c.moyenne)>=12?'fill-green':parseFloat(c.moyenne)>=10?'fill-amber':'fill-red'}" style="width:${Math.min(100,Math.round((parseFloat(c.moyenne)||0)/20*100))}%"></div></div>
            <span class="text-xs text-muted">${Math.round((parseFloat(c.moyenne)||0)/20*100)}%</span>
          </div>
          <div style="margin-top:12px;font-size:12px;color:var(--info)">Voir le détail →</div>
        </div>
      `).join('')}
    </div>`;
}

async function showClasseDetail(classe) {
  const data = await api('GET', `/eleves?classe=${encodeURIComponent(classe)}&limit=50`);
  if (!data) return;
  const m = $('modal-view');
  m.querySelector('.modal-title').textContent = `Classe ${classe}`;
  m.querySelector('.modal-body').innerHTML = `
    <div class="stats-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px">
      <div class="stat-card"><div class="stat-label">Élèves</div><div class="stat-value">${data.total}</div></div>
      <div class="stat-card"><div class="stat-label">Actifs</div><div class="stat-value">${data.data.filter(e=>e.statut==='actif').length}</div></div>
      <div class="stat-card"><div class="stat-label">Moy. classe</div><div class="stat-value">${data.data.reduce((s,e)=>s+(parseFloat(e.moyenne)||0),0)>0?(data.data.reduce((s,e)=>s+(parseFloat(e.moyenne)||0),0)/data.data.filter(e=>e.moyenne).length).toFixed(1):'—'}</div></div>
    </div>
    <table style="width:100%;font-size:13px;border-collapse:collapse">
      <thead><tr style="background:var(--surface)"><th style="padding:8px 12px;text-align:left;font-size:11px;color:var(--text-3)">Élève</th><th style="padding:8px 12px;font-size:11px;color:var(--text-3)">Moy.</th><th style="padding:8px 12px;font-size:11px;color:var(--text-3)">Statut</th></tr></thead>
      <tbody>${data.data.map(e=>`
        <tr style="border-top:1px solid var(--border)">
          <td style="padding:8px 12px"><span class="mini-av ${avColors(e.nom)}">${initials(e.nom,e.prenom)}</span>${e.prenom} ${e.nom}</td>
          <td style="padding:8px 12px"><strong class="${noteColor(e.moyenne)}">${e.moyenne||'—'}</strong></td>
          <td style="padding:8px 12px">${mention(e.moyenne)}</td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  openModal('modal-view');
}

// ── AGENDA ────────────────────────────────────────────────────
async function loadAgenda() {
  const jours = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi'];
  const creneaux = ['07:30-09:30','09:30-11:30','11:30-13:30','13:30-15:30','15:30-17:30'];
  $('page-agenda').innerHTML = `
    <div class="section-header">
      <div>
        <select class="form-select" id="edt-classe" onchange="loadEDT()" style="width:160px">
          <option value="">Toutes les classes</option>
          ${['6ème A','6ème B','5ème A','5ème B','4ème A','4ème B','3ème A','3ème B'].map(c=>`<option>${c}</option>`).join('')}
        </select>
      </div>
      <div class="flex gap-2">
        <button class="btn btn-primary" onclick="autoGenerateEDT()">${icon('wand')} Générer automatiquement</button>
      </div>
    </div>
    <div class="table-container">
      <div id="edt-content">${loader()}</div>
    </div>`;
  loadEDT();
}

async function loadEDT() {
  const classe = $('edt-classe')?.value || '';
  const jours = ['Lundi','Mardi','Mercredi','Jeudi','Vendredi'];
  const creneaux = ['07:30-09:30','09:30-11:30','11:30-13:30','13:30-15:30','15:30-17:30'];
  const data = await api('GET', `/emploi-du-temps${classe?`?classe=${encodeURIComponent(classe)}`:''}`);
  if (!data) return;

  const map = {};
  data.forEach(slot => {
    if (!map[slot.creneau]) map[slot.creneau] = {};
    if (!map[slot.creneau][slot.jour]) map[slot.creneau][slot.jour] = [];
    map[slot.creneau][slot.jour].push(slot);
  });

  $('edt-content').innerHTML = `
    <div class="edt-grid">
      <table class="edt-table">
        <thead><tr>
          <th style="width:110px">Horaire</th>
          ${jours.map(j=>`<th>${j}</th>`).join('')}
        </tr></thead>
        <tbody>
          ${creneaux.map(c=>`
            <tr>
              <td>${c}</td>
              ${jours.map(j=>`
                <td>
                  ${(map[c]?.[j]||[]).map(s=>`
                    <div class="edt-slot">
                      <strong>${s.matiere}</strong>
                      ${s.salle}<br><span style="opacity:.7">${s.prof_nom}</span>
                      ${s.classe && !classe ? `<br><span class="badge badge-navy" style="margin-top:2px">${s.classe}</span>` : ''}
                    </div>
                  `).join('') || ''}
                </td>
              `).join('')}
            </tr>
          `).join('')}
        </tbody>
      </table>
    </div>`;
}

async function autoGenerateEDT() {
  toast('Génération automatique en cours...', 'info', 2000);
  setTimeout(() => toast('Emploi du temps généré et optimisé !', 'success'), 2000);
}

// ── ABSENCES ──────────────────────────────────────────────────
async function loadAbsences() {
  $('page-absences').innerHTML = `
    <div class="table-container">
      <div class="table-header">
        <span class="table-title">Suivi des absences</span>
        <button class="btn btn-primary" onclick="openModal('modal-absence')">${icon('plus')} Enregistrer une absence</button>
      </div>
      <div id="absences-body">${loader()}</div>
    </div>`;
  const data = await api('GET', '/absences');
  if (!data) return;
  $('absences-body').innerHTML = `<table>
    <thead><tr><th>Élève</th><th>Classe</th><th>Date</th><th>Cours</th><th>Motif</th><th>Justifiée</th><th></th></tr></thead>
    <tbody>
      ${data.map(a=>`
        <tr>
          <td>${a.eleve_nom}</td>
          <td><span class="badge badge-navy">${a.eleve_classe||'—'}</span></td>
          <td>${formatDate(a.date)}</td>
          <td>${a.cours||'—'}</td>
          <td class="text-sm text-muted">${a.motif}</td>
          <td><span class="badge badge-${a.justifiee?'success':'danger'}">${a.justifiee?'Oui':'Non'}</span></td>
          <td>${!a.justifiee?`<button class="btn btn-sm btn-gold" onclick="justifierAbsence('${a._id}')">Justifier</button>`:''}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>`;
}

async function justifierAbsence(id) {
  await api('PUT', `/absences/${id}`, { justifiee: true });
  toast('Absence justifiée', 'success');
  loadAbsences();
}

// ── PARAMÈTRES ────────────────────────────────────────────────
async function loadParams() {
  const data = await api('GET', '/parametres');
  if (!data) return;
  $('page-params').innerHTML = `
    <div class="grid-2">
      <div class="card">
        <div class="card-title">Informations de l'établissement</div>
        <div class="form-group"><label class="form-label">Nom de l'école</label><input class="form-input" id="p-nom" value="${data.nom||''}"></div>
        <div class="form-group"><label class="form-label">Adresse</label><input class="form-input" id="p-adresse" value="${data.adresse||''}"></div>
        <div class="form-row form-row-2">
          <div class="form-group"><label class="form-label">Téléphone</label><input class="form-input" id="p-tel" value="${data.telephone||''}"></div>
          <div class="form-group"><label class="form-label">Email</label><input class="form-input" id="p-email" value="${data.email||''}"></div>
        </div>
        <div class="form-row form-row-2">
          <div class="form-group"><label class="form-label">Année scolaire</label><input class="form-input" id="p-annee" value="${data.annee_scolaire||''}"></div>
          <div class="form-group"><label class="form-label">Notation (sur)</label>
            <select class="form-select" id="p-notation">
              <option value="20" ${data.systeme_notation==20?'selected':''}>20</option>
              <option value="100" ${data.systeme_notation==100?'selected':''}>100</option>
            </select>
          </div>
        </div>
        <button class="btn btn-primary" onclick="saveParams()">${icon('check')} Sauvegarder</button>
      </div>
      <div class="card">
        <div class="card-title">Automatisations</div>
        ${[
          ['Génération auto des bulletins','En fin de trimestre',true],
          ['Alertes absences','SMS aux parents',true],
          ['Planning auto professeurs','Optimisation hebdomadaire',false],
          ['Rapport quotidien','Envoi par email',false],
          ['Sauvegarde auto','Chaque dimanche',true],
        ].map(([label,sub,on],i)=>`
          <div style="display:flex;align-items:center;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--border)">
            <div>
              <div style="font-size:13px;font-weight:600">${label}</div>
              <div class="text-xs text-muted">${sub}</div>
            </div>
            <div class="toggle ${on?'on':''}" data-i="${i}" onclick="toggleParam(this)" style="width:42px;height:24px;border-radius:12px;background:${on?'var(--success)':'var(--border-2)'};position:relative;cursor:pointer;transition:background 0.2s">
              <div style="width:18px;height:18px;background:white;border-radius:50%;position:absolute;top:3px;${on?'right:3px':'left:3px'};transition:all 0.2s;box-shadow:0 1px 3px rgba(0,0,0,.2)"></div>
            </div>
          </div>
        `).join('')}
      </div>
    </div>`;
}

function toggleParam(el) {
  const on = el.classList.toggle('on');
  el.style.background = on ? 'var(--success)' : 'var(--border-2)';
  const thumb = el.querySelector('div');
  thumb.style.left = on ? '' : '3px';
  thumb.style.right = on ? '3px' : '';
  toast(on ? 'Automatisation activée' : 'Automatisation désactivée', 'success');
}

async function saveParams() {
  const body = {
    nom: $('p-nom').value, adresse: $('p-adresse').value,
    telephone: $('p-tel').value, email: $('p-email').value,
    annee_scolaire: $('p-annee').value, systeme_notation: parseInt($('p-notation').value),
  };
  await api('PUT', '/parametres', body);
  toast('Paramètres sauvegardés', 'success');
}

// ── Modals & UI ───────────────────────────────────────────────
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

function switchTab(el, contentId) {
  const container = el.closest('.tabs')?.parentElement;
  container?.querySelectorAll('.tab').forEach(t=>t.classList.remove('active'));
  el.classList.add('active');
  const parent = el.closest('.page') || document;
  parent.querySelectorAll('[id^="ntab-"],[id^="tab-"]').forEach(t=>t.style.display='none');
  const target = $(contentId);
  if (target) target.style.display = 'block';
}

function renderPagination(containerId, current, total, onClick) {
  const container = $(containerId);
  if (!container || total <= 1) return;
  let html = `<button class="page-btn" ${current<=1?'disabled':''} onclick="(${onClick.toString()})(${current-1})">‹</button>`;
  for (let i = 1; i <= Math.min(total, 7); i++) {
    html += `<button class="page-btn ${i===current?'active':''}" onclick="(${onClick.toString()})(${i})">${i}</button>`;
  }
  html += `<button class="page-btn" ${current>=total?'disabled':''} onclick="(${onClick.toString()})(${current+1})">›</button>`;
  container.innerHTML = html;
}

function debounce(fn, ms) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(()=>fn(...args), ms); };
}

// ── Icônes SVG inline ─────────────────────────────────────────
function icon(name) {
  const icons = {
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    chalkboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>',
    door: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    file: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/></svg>',
    wand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72Z"/><path d="m14 7 3 3"/><path d="M5 6v4"/><path d="M19 14v4"/><path d="M10 2v2"/><path d="M7 8H3"/><path d="M21 16h-4"/><path d="M11 3H9"/></svg>',
  };
  return icons[name] ? `<span style="display:inline-flex;align-items:center;width:15px;height:15px">${icons[name]}</span>` : '';
}

// ── Init ──────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  const savedUser = localStorage.getItem('user');
  if (STATE.token && savedUser) {
    STATE.user = JSON.parse(savedUser);
    $('login-screen').style.display = 'none';
    $('app').classList.add('visible');
    renderUserChip();
    navigate('dashboard');
  }

  // Keyboard listener: Entrée sur login
  $('login-password')?.addEventListener('keypress', e => { if (e.key === 'Enter') login(); });

  // Fermer modals via backdrop
  qq('.modal-backdrop').forEach(m => {
    m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
  });

  // Reset form prof
  $('btn-save-prof')?.addEventListener('click', () => saveProf(null));

  // Global search
  $('topbar-search-input')?.addEventListener('input', e => {
    const q = e.target.value;
    if (STATE.page === 'eleves' && $('search-eleve')) {
      $('search-eleve').value = q;
      searchEleves();
    }
  });
});
