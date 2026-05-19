
# 🏫 École Excellence — Système de gestion scolaire

Application web complète pour la gestion d'un établissement scolaire.
Backend Node.js + Frontend HTML/CSS/JS + Automatisation Python.

---

## 🚀 Démarrage rapide

### 1. Installer les dépendances Node.js
```bash
cd backend
npm install
```

### 2. Générer les données initiales (Python)
```bash
pip install faker
python3 scripts/seed_data.py
```

### 3. Lancer le serveur
```bash
node backend/server.js
```

### 4. Ouvrir l'application
```
http://localhost:3001
```

### Identifiants par défaut
| Rôle      | Email              | Mot de passe |
|-----------|--------------------|--------------|
| Directeur | admin@ecole.bj     | admin1234    |
| Professeur| (voir professeurs) | prof1234     |

---

## 📁 Structure du projet

```
school/
├── backend/
│   ├── server.js          ← API REST Node.js (Express)
│   └── package.json
├── frontend/
│   ├── index.html         ← Application SPA
│   ├── css/
│   │   └── style.css      ← Styles complets
│   └── js/
│       └── app.js         ← Logique JS / API client
├── scripts/
│   ├── seed_data.py       ← Génération de données initiales
│   └── automatisation.py ← Rapports, alertes, sauvegardes
├── data/                  ← Base de données JSON
│   ├── admin.json
│   ├── eleves.json
│   ├── professeurs.json
│   ├── notes.json
│   ├── absences.json
│   └── emploi_du_temps.json
├── reports/               ← Rapports générés
├── backups/               ← Sauvegardes automatiques
└── README.md
```

---

## ⚙️ Fonctionnalités

### 🎓 Gestion des élèves
- Inscription avec toutes les informations (personnel + parent)
- Recherche et filtres par classe, statut
- Profil complet avec notes et historique
- Matricule automatique

### 📝 Notes & Bulletins
- Saisie des notes par classe et matière
- Saisie en masse (toute une classe d'un coup)
- Calcul automatique des moyennes pondérées
- Génération de bulletins avec mention

### 👨‍🏫 Gestion des professeurs
- Fiche complète (contact, matière, heures, salaire)
- Authentification séparée
- Suivi du statut

### 📅 Emploi du temps
- Vue grille hebdomadaire par classe
- Génération automatique

### 🚨 Absences
- Enregistrement par cours
- Justification des absences
- Alertes automatiques

### ⚙️ Paramètres
- Informations de l'école
- Automatisations activables (bulletins, alertes SMS, sauvegardes)

---

## 🤖 Automatisation Python

```bash
# Toutes les actions
python3 scripts/automatisation.py --action all

# Rapport mensuel
python3 scripts/automatisation.py --action rapport

# Statistiques
python3 scripts/automatisation.py --action stats

# Alertes élèves en difficulté
python3 scripts/automatisation.py --action alertes

# Sauvegarde des données
python3 scripts/automatisation.py --action sauvegarde

# Bulletin d'un élève
python3 scripts/automatisation.py --action bulletin --eleve eleve_1
```

---

## 🔌 API REST (port 3001)

| Méthode | Route | Description |
|---------|-------|-------------|
| POST | /api/login | Authentification |
| GET | /api/dashboard | Statistiques générales |
| GET/POST | /api/eleves | Liste / création élèves |
| GET/PUT/DELETE | /api/eleves/:id | Détail élève |
| GET/POST | /api/notes | Notes |
| GET | /api/bulletin/:id | Bulletin calculé |
| GET/POST | /api/professeurs | Professeurs |
| GET/POST | /api/absences | Absences |
| GET | /api/emploi-du-temps | Emploi du temps |
| GET/PUT | /api/parametres | Paramètres école |
| GET | /api/stats/classes | Stats par classe |

---

## 🔄 Automatisations intégrées (Cron)

- **18h chaque jour** : Rapport quotidien des absences
- **Dimanche 23h** : Sauvegarde automatique des données
