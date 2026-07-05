# WSF3 — API REST 

Une API REST construite avec **Node.js**, **Express** et **Sequelize (SQLite)** reproduisant les fonctionnalités essentielles d'Instagram : posts, commentaires, réactions, abonnements, hashtags et recherche.

---

## Stack technique

- **Runtime** : Node.js
- **Framework** : Express
- **ORM** : Sequelize
- **Base de données** : SQLite (`mydatabase.sqlite`)
- **Tests** : Mocha + Chai + Supertest
- **Couverture** : nyc

---

## Installation

```bash
# 1. Installer les dépendances
npm install

# 2. Créer toutes les tables en base
node migrate.js
```

---

## Commandes disponibles

| Commande | Description |
|---|---|
| `npm start` | Démarre le serveur sur le port 80 |
| `npm test` | Lance la suite de tests |
| `npm run coverage` | Tests + rapport de couverture (HTML dans `coverage/`) |
| `node migrate.js` | Recrée toutes les tables (⚠️ supprime les données existantes) |

---

## Structure des fichiers

```
wsf3/
├── app.js            # Serveur Express — toutes les routes
├── app.test.js       # Suite de tests complète
├── migrate.js        # Script de création des tables
├── sequelize.js      # Configuration de la connexion SQLite
├── User.js           # Modèle utilisateur
├── Session.js        # Modèle session (token d'authentification)
├── Post.js           # Modèle post
├── Comment.js        # Modèle commentaire
├── Reaction.js       # Modèle réaction (like)
├── Follow.js         # Modèle abonnement
├── Hashtag.js        # Modèle hashtag
├── PostHashtag.js    # Table de jointure post ↔ hashtag
└── package.json
```

---

## Authentification

L'authentification repose sur un **token** généré à la connexion et transmis dans le header de chaque requête protégée.

```
Authorization: <token>
```

Toute route protégée retourne `401` si le token est absent, invalide ou si l'utilisateur associé n'existe pas.

---

## Endpoints

### Auth

| Méthode | Route | Auth | Description |
|---|---|---|---|
| POST | `/signup` | — | Créer un compte |
| POST | `/login` | — | Se connecter, retourne un token |
| POST | `/logout` | — | Invalider sa session |

**POST /signup**
```json
{ "name": "Alice", "email": "alice@example.com", "password": "motdepasse" }
```

**POST /login**
```json
{ "email": "alice@example.com", "password": "motdepasse" }
```
Retourne `{ "token": "...", "expirationDate": "..." }`.

---

### Utilisateurs

| Méthode | Route | Auth | Description |
|---|---|---|---|
| GET | `/users` | — | Liste tous les utilisateurs |
| GET | `/users/:id` | — | Profil public avec followers, following et posts |
| PUT | `/users/me` | ✅ | Modifier son propre nom |

**GET /users/:id** retourne :
```json
{
  "id": 1,
  "name": "Alice",
  "email": "alice@example.com",
  "followersCount": 12,
  "followingCount": 5,
  "posts": [...]
}
```

---

### Posts

| Méthode | Route | Auth | Description |
|---|---|---|---|
| POST | `/posts` | ✅ | Créer un post (hashtags extraits automatiquement) |
| GET | `/posts` | ✅ | Ses propres posts |
| GET | `/posts/feed` | ✅ | Posts des utilisateurs suivis, du plus récent |
| GET | `/posts/:id` | — | Détail d'un post avec commentaires et nombre de réactions |
| DELETE | `/posts/:id` | ✅ | Supprimer son post |

**POST /posts**
```json
{ "title": "Mon post", "content": "Découvrez #nodejs et #express !" }
```
Les hashtags présents dans le contenu (`#mot`) sont automatiquement indexés.

---

### Commentaires

| Méthode | Route | Auth | Description |
|---|---|---|---|
| POST | `/comments` | ✅ | Commenter un post |
| GET | `/comments/:postId` | — | Tous les commentaires d'un post |
| DELETE | `/comments/:id` | ✅ | Supprimer son commentaire |

**POST /comments**
```json
{ "postId": 1, "text": "Super article !" }
```

Les commentaires contenant un mot de la **blacklist** (`spam`, `insulte`, `interdit`) sont refusés avec un code `422`.

---

### Réactions (likes)

| Méthode | Route | Auth | Description |
|---|---|---|---|
| POST | `/reactions` | ✅ | Liker / unliker un commentaire (toggle) |
| GET | `/reactions` | ✅ | Posts auxquels l'utilisateur a réagi |

**POST /reactions**
```json
{ "postId": 1, "commentId": 3 }
```
- Premier appel → crée la réaction (`201`)
- Deuxième appel → supprime la réaction (`200 { "message": "Reaction removed" }`)

---

### Abonnements (follows)

| Méthode | Route | Auth | Description |
|---|---|---|---|
| POST | `/follow/:id` | ✅ | Suivre un utilisateur |
| DELETE | `/follow/:id` | ✅ | Se désabonner |
| GET | `/followers` | ✅ | Liste de ses followers |
| GET | `/following` | ✅ | Liste des utilisateurs suivis |

Règles :
- On ne peut pas se suivre soi-même (`400`)
- On ne peut pas suivre quelqu'un déjà suivi (`400`)

---

### Hashtags

| Méthode | Route | Auth | Description |
|---|---|---|---|
| GET | `/hashtags/:name` | — | Tous les posts associés à un hashtag |

```
GET /hashtags/nodejs
```

---

### Recherche

| Méthode | Route | Auth | Description |
|---|---|---|---|
| GET | `/search?q=terme` | — | Recherche dans les noms d'utilisateurs et les posts |

Retourne :
```json
{
  "users": [...],
  "posts": [...]
}
```
