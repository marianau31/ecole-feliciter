/**
 * École Excellence — Serveur API REST
 * Node.js + Express + JSON (NeDB-style)
 * 
 * Démarrer : node server.js
 * Port      : 3001
 */

const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const cron = require('node-cron');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = 3001;
const JWT_SECRET = 'ecole_excellence_secret_2025';

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '../frontend')));

// ── Base de données JSON simple ──────────────────────────────────────────────
const DATA_DIR = path.join(__dirname, '../data');

function readDB(name) {
  const file = path.join(DATA_DIR, `${name}.json`);
  if (!fs.existsSync(file)) return [];
  try {
    const content = fs.readFileSync(file, 'utf8');
    return JSON.parse(content);
  } catch { return []; }
}

function writeDB(name, data) {
  fs.writeFileSync(path.join(DATA_DIR, `${name}.json`), JSON.stringify(data, null, 2), 'utf8');
}

function genId(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
}

// ── Middleware Auth ──────────────────────────────────────────────────────────
function auth(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token manquant' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Token invalide' });
  }
}

function adminOnly(req, res, next) {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Accès réservé admin' });
  next();
}

// ── AUTH ─────────────────────────────────────────────────────────────────────
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Champs requis' });

  const admins = readDB('admin');
  const profs = readDB('professeurs');

  const admin = Array.isArray(admins) ? admins : [admins];
  const allUsers = [...admin, ...profs];

  const user = allUsers.find(u => u.email === email);
  if (!user) return res.status(401).json({ error: 'Identifiants incorrects' });

  const hash = require('crypto').createHash('sha256').update(password).digest('hex');
  if (user.password_hash !== hash) return res.status(401).json({ error: 'Identifiants incorrects' });

  const token = jwt.sign(
    { id: user._id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
  res.json({ token, user: { id: user._id, email: user.email, role: user.role, nom: user.nom, prenom: user.prenom } });
});

// ── DASHBOARD ────────────────────────────────────────────────────────────────
app.get('/api/dashboard', auth, (req, res) => {
  const eleves = readDB('eleves');
  const profs = readDB('professeurs');
  const notes = readDB('notes');
  const absences = readDB('absences');
  const edt = readDB('emploi_du_temps');

  const actifs = eleves.filter(e => e.statut === 'actif');
  const classes = [...new Set(eleves.map(e => e.classe))];

  // Moyenne générale
  const totalNotes = notes.length;
  const somme = notes.reduce((acc, n) => acc + (n.note || 0), 0);
  const moy = totalNotes > 0 ? (somme / totalNotes).toFixed(2) : 0;

  // Absences non justifiées aujourd'hui (simulation)
  const nonJustif = absences.filter(a => !a.justifiee).length;

  // Top élèves par moyenne
  const moyByEleve = {};
  notes.forEach(n => {
    if (!moyByEleve[n.eleve_id]) moyByEleve[n.eleve_id] = { total: 0, count: 0 };
    moyByEleve[n.eleve_id].total += n.note;
    moyByEleve[n.eleve_id].count++;
  });
  const topEleves = Object.entries(moyByEleve)
    .map(([id, d]) => ({ id, moy: d.total / d.count }))
    .sort((a, b) => b.moy - a.moy)
    .slice(0, 5)
    .map(e => {
      const eleve = eleves.find(el => el._id === e.id);
      return eleve ? { ...eleve, moyenne: e.moy.toFixed(2) } : null;
    })
    .filter(Boolean);

  // Répartition par classe
  const parClasse = {};
  eleves.forEach(e => {
    parClasse[e.classe] = (parClasse[e.classe] || 0) + 1;
  });

  res.json({
    stats: {
      total_eleves: eleves.length,
      eleves_actifs: actifs.length,
      total_profs: profs.length,
      profs_actifs: profs.filter(p => p.statut === 'actif').length,
      total_classes: classes.length,
      moyenne_generale: parseFloat(moy),
      absences_non_justifiees: nonJustif,
      total_notes: totalNotes
    },
    top_eleves: topEleves,
    repartition_classes: parClasse,
    alertes: [
      { type: 'warning', message: `${nonJustif} absences non justifiées ce mois`, icon: 'alert-triangle' },
      { type: 'info', message: 'Bulletins T1 disponibles à générer', icon: 'file-invoice' },
      { type: 'success', message: `${eleves.filter(e=>e.statut==='actif').length} élèves actifs inscrits`, icon: 'user-check' }
    ]
  });
});

// ── ÉLÈVES ───────────────────────────────────────────────────────────────────
app.get('/api/eleves', auth, (req, res) => {
  let eleves = readDB('eleves');
  const notes = readDB('notes');
  const { classe, statut, search, page = 1, limit = 20 } = req.query;

  if (classe) eleves = eleves.filter(e => e.classe === classe);
  if (statut) eleves = eleves.filter(e => e.statut === statut);
  if (search) {
    const q = search.toLowerCase();
    eleves = eleves.filter(e =>
      e.nom.toLowerCase().includes(q) ||
      e.prenom.toLowerCase().includes(q) ||
      e.matricule.toLowerCase().includes(q)
    );
  }

  // Calcul moyenne par élève
  const moyByEleve = {};
  notes.forEach(n => {
    if (!moyByEleve[n.eleve_id]) moyByEleve[n.eleve_id] = { total: 0, count: 0, coef: 0 };
    moyByEleve[n.eleve_id].total += n.note * (n.coefficient || 1);
    moyByEleve[n.eleve_id].coef += (n.coefficient || 1);
    moyByEleve[n.eleve_id].count++;
  });

  const enriched = eleves.map(e => ({
    ...e,
    moyenne: moyByEleve[e._id]
      ? (moyByEleve[e._id].total / moyByEleve[e._id].coef).toFixed(2)
      : null
  }));

  const total = enriched.length;
  const start = (page - 1) * limit;
  const paginated = enriched.slice(start, start + parseInt(limit));

  res.json({ total, page: parseInt(page), limit: parseInt(limit), data: paginated });
});

app.get('/api/eleves/:id', auth, (req, res) => {
  const eleves = readDB('eleves');
  const notes = readDB('notes');
  const absences = readDB('absences');
  const eleve = eleves.find(e => e._id === req.params.id);
  if (!eleve) return res.status(404).json({ error: 'Élève non trouvé' });

  const elevNotes = notes.filter(n => n.eleve_id === req.params.id);
  const elevAbs = absences.filter(a => a.eleve_id === req.params.id);

  // Moyenne par matière
  const parMatiere = {};
  elevNotes.forEach(n => {
    if (!parMatiere[n.matiere]) parMatiere[n.matiere] = { total: 0, coef: 0 };
    parMatiere[n.matiere].total += n.note * (n.coefficient || 1);
    parMatiere[n.matiere].coef += (n.coefficient || 1);
  });

  const bulletinData = Object.entries(parMatiere).map(([matiere, d]) => ({
    matiere,
    moyenne: (d.total / d.coef).toFixed(2)
  }));

  const totalCoef = Object.values(parMatiere).reduce((s, d) => s + d.coef, 0);
  const totalPts = Object.values(parMatiere).reduce((s, d) => s + d.total, 0);
  const moyGen = totalCoef > 0 ? (totalPts / totalCoef).toFixed(2) : null;

  res.json({
    ...eleve,
    notes: elevNotes,
    absences: elevAbs,
    bulletin: bulletinData,
    moyenne_generale: moyGen
  });
});

app.post('/api/eleves', auth, adminOnly, (req, res) => {
  const eleves = readDB('eleves');
  const newEleve = {
    _id: genId('eleve'),
    matricule: `ELV2025${(eleves.length + 1).toString().padStart(4, '0')}`,
    statut: 'actif',
    date_inscription: new Date().toISOString().split('T')[0],
    ...req.body
  };
  eleves.push(newEleve);
  writeDB('eleves', eleves);
  res.status(201).json(newEleve);
});

app.put('/api/eleves/:id', auth, adminOnly, (req, res) => {
  const eleves = readDB('eleves');
  const idx = eleves.findIndex(e => e._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Élève non trouvé' });
  eleves[idx] = { ...eleves[idx], ...req.body, _id: req.params.id };
  writeDB('eleves', eleves);
  res.json(eleves[idx]);
});

app.delete('/api/eleves/:id', auth, adminOnly, (req, res) => {
  let eleves = readDB('eleves');
  eleves = eleves.filter(e => e._id !== req.params.id);
  writeDB('eleves', eleves);
  res.json({ success: true });
});

// ── PROFESSEURS ──────────────────────────────────────────────────────────────
app.get('/api/professeurs', auth, (req, res) => {
  const profs = readDB('professeurs');
  const { statut, search } = req.query;
  let result = profs;
  if (statut) result = result.filter(p => p.statut === statut);
  if (search) {
    const q = search.toLowerCase();
    result = result.filter(p =>
      p.nom.toLowerCase().includes(q) || p.prenom.toLowerCase().includes(q) || p.matiere.toLowerCase().includes(q)
    );
  }
  // Masquer les hashs
  res.json(result.map(p => ({ ...p, password_hash: undefined })));
});

app.post('/api/professeurs', auth, adminOnly, (req, res) => {
  const profs = readDB('professeurs');
  const crypto = require('crypto');
  const newProf = {
    _id: genId('prof'),
    statut: 'actif',
    date_embauche: new Date().toISOString().split('T')[0],
    password_hash: crypto.createHash('sha256').update(req.body.password || 'prof1234').digest('hex'),
    role: 'professeur',
    ...req.body
  };
  delete newProf.password;
  profs.push(newProf);
  writeDB('professeurs', profs);
  res.status(201).json({ ...newProf, password_hash: undefined });
});

app.put('/api/professeurs/:id', auth, adminOnly, (req, res) => {
  const profs = readDB('professeurs');
  const idx = profs.findIndex(p => p._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Professeur non trouvé' });
  profs[idx] = { ...profs[idx], ...req.body, _id: req.params.id };
  writeDB('professeurs', profs);
  res.json({ ...profs[idx], password_hash: undefined });
});

app.delete('/api/professeurs/:id', auth, adminOnly, (req, res) => {
  let profs = readDB('professeurs');
  profs = profs.filter(p => p._id !== req.params.id);
  writeDB('professeurs', profs);
  res.json({ success: true });
});

// ── NOTES ─────────────────────────────────────────────────────────────────────
app.get('/api/notes', auth, (req, res) => {
  const notes = readDB('notes');
  const { eleve_id, classe, matiere, trimestre } = req.query;
  let result = notes;

  if (eleve_id) result = result.filter(n => n.eleve_id === eleve_id);
  if (matiere) result = result.filter(n => n.matiere === matiere);
  if (trimestre) result = result.filter(n => n.trimestre === trimestre);

  if (classe) {
    const eleves = readDB('eleves');
    const ids = eleves.filter(e => e.classe === classe).map(e => e._id);
    result = result.filter(n => ids.includes(n.eleve_id));
  }

  res.json(result);
});

app.post('/api/notes', auth, (req, res) => {
  const notes = readDB('notes');
  const bulk = Array.isArray(req.body) ? req.body : [req.body];
  const newNotes = bulk.map(n => ({
    _id: genId('note'),
    date: new Date().toISOString().split('T')[0],
    prof_id: req.user.id,
    ...n
  }));
  notes.push(...newNotes);
  writeDB('notes', notes);
  res.status(201).json(newNotes);
});

app.put('/api/notes/:id', auth, (req, res) => {
  const notes = readDB('notes');
  const idx = notes.findIndex(n => n._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Note non trouvée' });
  notes[idx] = { ...notes[idx], ...req.body };
  writeDB('notes', notes);
  res.json(notes[idx]);
});

app.delete('/api/notes/:id', auth, adminOnly, (req, res) => {
  let notes = readDB('notes');
  notes = notes.filter(n => n._id !== req.params.id);
  writeDB('notes', notes);
  res.json({ success: true });
});

// ── BULLETIN (calcul automatique) ────────────────────────────────────────────
app.get('/api/bulletin/:eleve_id', auth, (req, res) => {
  const eleves = readDB('eleves');
  const notes = readDB('notes');
  const profs = readDB('professeurs');

  const eleve = eleves.find(e => e._id === req.params.eleve_id);
  if (!eleve) return res.status(404).json({ error: 'Élève non trouvé' });

  const { trimestre } = req.query;
  let elevNotes = notes.filter(n => n.eleve_id === req.params.eleve_id);
  if (trimestre) elevNotes = elevNotes.filter(n => n.trimestre === trimestre);

  const parMatiere = {};
  elevNotes.forEach(n => {
    if (!parMatiere[n.matiere]) {
      const prof = profs.find(p => p._id === n.prof_id);
      parMatiere[n.matiere] = {
        notes: [], totalPts: 0, totalCoef: 0,
        prof: prof ? `${prof.prenom} ${prof.nom}` : 'N/A'
      };
    }
    parMatiere[n.matiere].notes.push(n);
    parMatiere[n.matiere].totalPts += n.note * (n.coefficient || 1);
    parMatiere[n.matiere].totalCoef += (n.coefficient || 1);
  });

  const matieres = Object.entries(parMatiere).map(([mat, d]) => ({
    matiere: mat,
    prof: d.prof,
    notes: d.notes,
    moyenne: d.totalCoef > 0 ? (d.totalPts / d.totalCoef).toFixed(2) : null,
    appreciation: d.notes[d.notes.length - 1]?.appreciation || ''
  }));

  const totalPts = matieres.reduce((s, m) => s + (parseFloat(m.moyenne) || 0), 0);
  const moyGen = matieres.length > 0 ? (totalPts / matieres.length).toFixed(2) : null;

  let mention = '';
  const m = parseFloat(moyGen);
  if (m >= 16) mention = 'Félicitations';
  else if (m >= 14) mention = 'Très bien';
  else if (m >= 12) mention = 'Bien';
  else if (m >= 10) mention = 'Assez bien';
  else if (m >= 8) mention = 'Passable';
  else mention = 'Insuffisant';

  res.json({
    eleve,
    trimestre: trimestre || 'Tous',
    date_edition: new Date().toISOString().split('T')[0],
    matieres,
    moyenne_generale: moyGen,
    mention,
    absences: readDB('absences').filter(a => a.eleve_id === req.params.eleve_id).length
  });
});

// ── EMPLOI DU TEMPS ──────────────────────────────────────────────────────────
app.get('/api/emploi-du-temps', auth, (req, res) => {
  const edt = readDB('emploi_du_temps');
  const profs = readDB('professeurs');
  const { classe, prof_id, jour } = req.query;
  let result = edt;

  if (classe) result = result.filter(e => e.classe === classe);
  if (prof_id) result = result.filter(e => e.prof_id === prof_id);
  if (jour) result = result.filter(e => e.jour === jour);

  const enriched = result.map(e => {
    const prof = profs.find(p => p._id === e.prof_id);
    return { ...e, prof_nom: prof ? `${prof.prenom} ${prof.nom}` : 'N/A' };
  });

  res.json(enriched);
});

app.post('/api/emploi-du-temps', auth, adminOnly, (req, res) => {
  const edt = readDB('emploi_du_temps');
  const newSlot = { _id: genId('edt'), ...req.body };
  edt.push(newSlot);
  writeDB('emploi_du_temps', edt);
  res.status(201).json(newSlot);
});

app.delete('/api/emploi-du-temps/:id', auth, adminOnly, (req, res) => {
  let edt = readDB('emploi_du_temps');
  edt = edt.filter(e => e._id !== req.params.id);
  writeDB('emploi_du_temps', edt);
  res.json({ success: true });
});

// ── ABSENCES ──────────────────────────────────────────────────────────────────
app.get('/api/absences', auth, (req, res) => {
  const absences = readDB('absences');
  const eleves = readDB('eleves');
  const { eleve_id, classe } = req.query;
  let result = absences;

  if (eleve_id) result = result.filter(a => a.eleve_id === eleve_id);
  if (classe) {
    const ids = eleves.filter(e => e.classe === classe).map(e => e._id);
    result = result.filter(a => ids.includes(a.eleve_id));
  }

  const enriched = result.map(a => {
    const eleve = eleves.find(e => e._id === a.eleve_id);
    return { ...a, eleve_nom: eleve ? `${eleve.prenom} ${eleve.nom}` : 'N/A', eleve_classe: eleve?.classe };
  });

  res.json(enriched);
});

app.post('/api/absences', auth, (req, res) => {
  const absences = readDB('absences');
  const newAbs = {
    _id: genId('abs'),
    date: new Date().toISOString().split('T')[0],
    justifiee: false,
    ...req.body
  };
  absences.push(newAbs);
  writeDB('absences', absences);
  res.status(201).json(newAbs);
});

app.put('/api/absences/:id', auth, (req, res) => {
  const absences = readDB('absences');
  const idx = absences.findIndex(a => a._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Absence non trouvée' });
  absences[idx] = { ...absences[idx], ...req.body };
  writeDB('absences', absences);
  res.json(absences[idx]);
});

// ── PARAMÈTRES ────────────────────────────────────────────────────────────────
app.get('/api/parametres', auth, adminOnly, (req, res) => {
  const admin = readDB('admin');
  const a = Array.isArray(admin) ? admin[0] : admin;
  res.json(a?.ecole || {});
});

app.put('/api/parametres', auth, adminOnly, (req, res) => {
  const data = readDB('admin');
  const admin = Array.isArray(data) ? data : [data];
  admin[0].ecole = { ...admin[0].ecole, ...req.body };
  writeDB('admin', admin);
  res.json(admin[0].ecole);
});

// ── STATISTIQUES ──────────────────────────────────────────────────────────────
app.get('/api/stats/classes', auth, (req, res) => {
  const eleves = readDB('eleves');
  const notes = readDB('notes');
  const classes = [...new Set(eleves.map(e => e.classe))].sort();

  const result = classes.map(classe => {
    const classEleves = eleves.filter(e => e.classe === classe);
    const ids = classEleves.map(e => e._id);
    const classNotes = notes.filter(n => ids.includes(n.eleve_id));
    const moy = classNotes.length > 0
      ? (classNotes.reduce((s, n) => s + n.note, 0) / classNotes.length).toFixed(2)
      : null;
    return { classe, nb_eleves: classEleves.length, moyenne: moy, nb_notes: classNotes.length };
  });

  res.json(result);
});

// ── AUTOMATISATION CRON ───────────────────────────────────────────────────────
// Rapport quotidien à 18h
cron.schedule('0 18 * * *', () => {
  const eleves = readDB('eleves');
  const absences = readDB('absences');
  const today = new Date().toISOString().split('T')[0];
  const absToday = absences.filter(a => a.date === today && !a.justifiee);
  const log = { date: today, absences_non_justifiees: absToday.length, total_eleves: eleves.length };
  const logPath = path.join(DATA_DIR, 'logs_quotidiens.json');
  const logs = fs.existsSync(logPath) ? JSON.parse(fs.readFileSync(logPath)) : [];
  logs.push(log);
  fs.writeFileSync(logPath, JSON.stringify(logs.slice(-90), null, 2));
  console.log(`[CRON] Rapport quotidien enregistré: ${today}`);
});

// Archivage hebdomadaire le dimanche à 23h
cron.schedule('0 23 * * 0', () => {
  const timestamp = new Date().toISOString().split('T')[0];
  ['eleves','notes','professeurs'].forEach(db => {
    const data = readDB(db);
    fs.writeFileSync(path.join(DATA_DIR, `${db}_backup_${timestamp}.json`), JSON.stringify(data, null, 2));
  });
  console.log(`[CRON] Sauvegarde hebdomadaire effectuée: ${timestamp}`);
});

// ── INDEX ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', version: '1.0.0', uptime: process.uptime() });
});

app.listen(PORT, () => {
  console.log(`\n🏫 École Excellence — Serveur démarré`);
  console.log(`   API  : http://localhost:${PORT}/api`);
  console.log(`   App  : http://localhost:${PORT}`);
  console.log(`   Admin: admin@ecole.bj / admin1234\n`);
});
