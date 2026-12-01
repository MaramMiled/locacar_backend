# LocaCar API

API REST de gestion d'une agence de location de véhicules : authentification avec rôles, agences, véhicules, clients, réservations avec protection contre les chevauchements, et statistiques.

**Stack :** Node.js (modules ES), Express 5, Prisma 7 + MySQL, Zod, Argon2, JWT, Helmet, CORS, express-rate-limit, Swagger UI, Vitest + Supertest.

---

## 1. Prérequis

- Node.js 20 ou supérieur (`node -v`)
- MySQL 8 en cours d'exécution, avec deux bases vides : `locacar` et `locacar_test`
- Git
- Postman, Insomnia ou l'extension REST Client de VS Code (pour `tests.http`)

## 2. Installation

```bash
git clone <repository-url>
cd locacar
npm install
```

## 3. Configuration de la base de données

Créer les bases et un utilisateur dédié (lancer `sudo mysql` sous Linux/WSL) :

```sql
CREATE DATABASE locacar;
CREATE DATABASE locacar_test;

CREATE USER 'locacar'@'localhost'
  IDENTIFIED WITH caching_sha2_password BY 'locacar123';

GRANT ALL PRIVILEGES ON locacar.*      TO 'locacar'@'localhost';
GRANT ALL PRIVILEGES ON locacar_test.* TO 'locacar'@'localhost';
GRANT ALL PRIVILEGES ON `prisma_migrate_shadow_db%`.* TO 'locacar'@'localhost';
FLUSH PRIVILEGES;
```

Le dernier `GRANT` permet à `prisma migrate dev` de créer sa base temporaire (« shadow database »). Ces droits sont prévus pour le **développement uniquement**.

Puis configurer l'environnement :

```bash
cp .env.example .env        # puis modifier les valeurs
cp .env.test.example .env.test
```

| Variable | Description |
|---|---|
| `PORT` | Port HTTP (3000 par défaut) |
| `DATABASE_URL` | `mysql://USER:PASSWORD@localhost:3306/locacar` |
| `JWT_ACCESS_SECRET` | Secret de signature des access tokens |
| `JWT_REFRESH_SECRET` | Secret de signature des refresh tokens (différent du précédent) |
| `CLIENT_ORIGIN` | Origine autorisée par CORS (`http://localhost:5173`) |
| `NODE_ENV` | `development`, `test` ou `production` |

Générer un secret :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

L'application refuse de démarrer si une variable obligatoire est absente. Les fichiers `.env` et `.env.test` ne sont jamais versionnés.

## 4. Commandes Prisma

```bash
npx prisma migrate dev --name init   # créer et appliquer une migration (développement)
npx prisma generate                  # régénérer le client Prisma
npx prisma migrate deploy            # appliquer les migrations existantes (test / production)
npx prisma studio                    # consulter les données dans le navigateur
```

> **Remarque (MySQL 8 + Prisma 7) :** l'adaptateur de pilote nécessite `allowPublicKeyRetrieval: true` pour se connecter avec la méthode `caching_sha2_password` sans TLS. Cette option est définie dans `src/database/prisma.js`, pour le développement local uniquement. En production, utiliser une connexion TLS.

## 5. Lancement de l'application

```bash
npm run seed    # crée les comptes ADMIN et AGENT de développement
npm run dev     # serveur de développement avec redémarrage automatique
npm start       # démarrage de type production
```

Comptes de développement créés par le seed (à ne jamais utiliser en production) :

| Rôle | E-mail | Mot de passe |
|---|---|---|
| ADMIN | admin@locacar.com | Admin123! |
| AGENT | agent@locacar.com | Agent123! |

Une inscription publique crée toujours un `CLIENT` : les administrateurs et agents ne peuvent donc venir que du seed ou de la base de données.

- API : `http://localhost:3000`
- Documentation Swagger : `http://localhost:3000/api-docs`
- Document OpenAPI brut : `http://localhost:3000/api-docs.json`
- Vérification de disponibilité : `http://localhost:3000/api/health`

## 6. Structure du projet

```
src/
├── app.js                 # construit l'application Express (importée par les tests)
├── server.js              # démarre le serveur HTTP
├── config/env.js          # lit et valide les variables d'environnement
├── database/prisma.js     # instance unique de PrismaClient
├── docs/openapi.js        # spécification OpenAPI
├── routes/                # endpoints + middlewares + contrôleur
├── controllers/           # entrée/sortie HTTP, aucune logique métier
├── services/              # règles métier
├── repositories/          # seul endroit où Prisma est utilisé
├── validators/            # schémas Zod (body, params, query)
├── middlewares/           # validate, errorHandler, auth, authorize, rate-limit
└── utils/                 # password, jwt, refresh-token, dates, app-error, constants
prisma/
├── schema.prisma
├── migrations/
└── seed.js
tests/                     # Vitest + Supertest
tests.http                 # collection de requêtes pour la démonstration
```

Le trajet d'une requête :

```
Requête → Route → Middlewares → Contrôleur → Service → Repository → Prisma / MySQL
```

- Les **routes** déclarent l'endpoint et enchaînent `auth`, `authorize` et `validate` avant le contrôleur.
- Les **middlewares** vérifient l'identité, le rôle et les données avant tout code métier.
- Les **contrôleurs** lisent la requête, appellent un service et construisent la réponse.
- Les **services** contiennent les règles métier (chevauchement, prix, transitions de statut, propriété des ressources).
- Les **repositories** sont les seuls fichiers qui contiennent des requêtes Prisma.

## 7. Routes et rôles autorisés

### Authentification

| Méthode | URL | Accès |
|---|---|---|
| POST | `/api/auth/register` | Public. Crée toujours un `CLIENT` |
| POST | `/api/auth/login` | Public. Limité en débit (voir section 11) |
| POST | `/api/auth/refresh` | Cookie de rafraîchissement |
| POST | `/api/auth/logout` | Cookie de rafraîchissement |
| POST | `/api/auth/logout-all` | Tout utilisateur authentifié |
| GET | `/api/auth/me` | Tout utilisateur authentifié |

### Agences

| Méthode | URL | Rôles |
|---|---|---|
| GET | `/api/agencies`, `/api/agencies/:id` | ADMIN, AGENT, CLIENT |
| POST, PUT, PATCH, DELETE | `/api/agencies`, `/api/agencies/:id` | ADMIN |

### Véhicules

| Méthode | URL | Rôles |
|---|---|---|
| GET | `/api/vehicles`, `/api/vehicles/:id` | Tout utilisateur authentifié |
| POST, PUT, PATCH | `/api/vehicles`, `/api/vehicles/:id` | ADMIN, AGENT |
| DELETE | `/api/vehicles/:id` | ADMIN |

Paramètres de la liste : `brand`, `category`, `maxPrice`, `available`, `sortBy` (`brand`, `dailyPrice`, `year`), `order` (`asc`, `desc`), `page`, `limit` (100 maximum). La réponse a la forme `{ "data": [...], "pagination": { page, limit, total, totalPages } }`.

### Clients

| Méthode | URL | Rôles |
|---|---|---|
| GET | `/api/customers` | ADMIN, AGENT |
| GET | `/api/customers/me` (endpoint ajouté) | CLIENT |
| GET | `/api/customers/:id` | ADMIN, AGENT (tous) ; CLIENT (son propre profil uniquement) |
| POST | `/api/customers` | ADMIN (doit fournir `userId`) ; CLIENT (son propre compte) |
| PUT, PATCH | `/api/customers/:id` | ADMIN (tous) ; CLIENT (son propre profil uniquement) |
| DELETE | `/api/customers/:id` | ADMIN |

### Réservations

| Méthode | URL | Rôles |
|---|---|---|
| GET | `/api/reservations` (filtres `customerId`, `vehicleId`, `status`) | ADMIN, AGENT (toutes) ; CLIENT (les siennes uniquement) |
| GET | `/api/reservations/recent?limit=5` | ADMIN, AGENT (toutes) ; CLIENT (les siennes uniquement) |
| GET | `/api/reservations/:id` | ADMIN, AGENT ; CLIENT (les siennes uniquement) |
| POST | `/api/reservations` | CLIENT (pour lui-même) ; ADMIN, AGENT (doivent fournir `customerId`) |
| PATCH | `/api/reservations/:id/cancel` | ADMIN, AGENT (toutes) ; CLIENT (les siennes uniquement) |
| PATCH | `/api/reservations/:id/confirm` | ADMIN, AGENT |
| PATCH | `/api/reservations/:id/complete` | ADMIN, AGENT |

### Statistiques

| Méthode | URL | Rôles |
|---|---|---|
| GET | `/api/statistics/general` | ADMIN |
| GET | `/api/statistics/reservations?year=2026` | ADMIN |

## 8. Codes HTTP utilisés

| Code | Signification dans cette API |
|---|---|
| 200 | Succès (lecture ou modification) |
| 201 | Ressource créée |
| 204 | Succès sans contenu (suppression, déconnexion) |
| 400 | Données invalides (validation Zod du body, des params ou de la query) ou JSON invalide |
| 401 | Non authentifié : token absent, invalide ou expiré ; identifiants incorrects |
| 403 | Authentifié mais non autorisé (mauvais rôle, ou ressource appartenant à un autre utilisateur) |
| 404 | Ressource introuvable |
| 409 | Conflit : valeur déjà existante, réservation qui chevauche, véhicule indisponible, changement de statut illégal, ou suppression d'un élément encore utilisé |
| 429 | Trop de tentatives de connexion |
| 500 | Erreur serveur inattendue (détails journalisés, jamais renvoyés au client) |

Toutes les erreurs ont la même forme : `{ "error": { "message": "...", "details": [...] } }`.

## 9. Règles métier des réservations

### Calcul du prix (règle de facturation)

```
jours      = endDate − startDate          (en jours calendaires)
totalPrice = jours × dailyPrice
```

Les dates sont des jours calendaires (`AAAA-MM-JJ`) sans heure. **Le jour de retour n'est pas facturé.** Une location du 10 au 15 décembre dure 5 jours. `startDate` doit être strictement antérieure à `endDate` : une location dure donc au moins un jour. Les prix utilisent l'arithmétique `Decimal` pour éviter les erreurs de virgule flottante.

### Règle de chevauchement

Une réservation est **active** lorsque son statut est `PENDING` ou `CONFIRMED`. Seules les réservations actives bloquent un véhicule. Les réservations `CANCELLED` et `COMPLETED` libèrent la période.

Deux réservations du même véhicule sont incompatibles lorsque :

```
nouveauDébut < ancienneFin   ET   nouvelleFin > ancienDébut
```

Les périodes sont des **intervalles semi-ouverts** `[début, fin)` : le jour de fin est le jour où le véhicule revient, une autre location peut donc commencer ce même jour. Exemple avec une réservation existante du 10 au 15 décembre :

| Nouvelle réservation | Résultat | Raison |
|---|---|---|
| 12 → 14 déc. | 409 | À l'intérieur de la période existante |
| 14 → 18 déc. | 409 | Commence avant la fin de l'ancienne |
| 8 → 11 déc. | 409 | Finit après le début de l'ancienne |
| 15 → 18 déc. | Acceptée | Commence le jour où l'ancienne se termine |
| 16 → 20 déc. | Acceptée | Aucune intersection |

### Transitions de statut

```
PENDING ──confirm──► CONFIRMED ──complete──► COMPLETED
   │                     │
   └───────cancel────────┴──────────► CANCELLED
```

- `cancel` : depuis `PENDING` ou `CONFIRMED`.
- `confirm` : depuis `PENDING` uniquement. Vérifie à nouveau que le véhicule est toujours disponible et libre sur la période.
- `complete` : depuis `CONFIRMED` uniquement (choix de notre part, le sujet ne définit pas cette règle).
- `CANCELLED` et `COMPLETED` sont des statuts finaux. Tout changement illégal renvoie `409`.

## 10. Stratégie de transactions et de concurrence

Le problème : deux clients qui réservent le même véhicule au même instant peuvent tous deux lire « aucun chevauchement » puis insérer, ce qui produit une double réservation.

La solution est un **verrouillage pessimiste dans une transaction Prisma**. La création, la confirmation, l'annulation et la fin d'une réservation s'exécutent dans `prisma.$transaction` :

1. Verrouiller la ligne du véhicule : `SELECT id FROM Vehicle WHERE id = ? FOR UPDATE`.
2. Relire la réservation et revérifier son statut **après** avoir obtenu le verrou.
3. Vérifier la disponibilité et les chevauchements.
4. Insérer ou modifier.
5. Valider la transaction (commit), ce qui libère le verrou. Si une erreur survient, tout est annulé (rollback).

Les opérations sur un même véhicule sont donc exécutées l'une après l'autre, tandis que celles sur des véhicules différents restent parallèles. La seconde de deux requêtes simultanées attend le verrou, voit ensuite les données de la première et reçoit `409`.

Autres protections :

- **Les contraintes de la base sont la dernière barrière.** `@unique` sur les e-mails, immatriculations et permis de conduire, et `onDelete: Restrict` sur les relations. Le service vérifie d'abord pour renvoyer un message clair, et la contrainte garantit la cohérence même en cas de concurrence.
- **La rotation du refresh token** utilise une transaction avec une mise à jour conditionnelle (`WHERE revokedAt IS NULL`) : si le même refresh token est utilisé deux fois au même instant, une seule requête réussit.

## 11. Sécurité

- **Helmet** est activé.
- **CORS** autorise uniquement `http://localhost:5173`, avec `credentials: true`.
- **Limitation de débit** sur `/api/auth/login` : 5 échecs maximum par période de 15 minutes, puis `429`. Seules les tentatives échouées sont comptées.
- **Mots de passe** hachés avec Argon2, jamais renvoyés dans une réponse.
- **Access token** : JWT valable 15 minutes, envoyé dans `Authorization: Bearer <token>`.
- **Refresh token** : JWT stocké dans un cookie `HttpOnly`, `SameSite=Strict`, limité au chemin `/api/auth`. Chaque session est une ligne de la table `RefreshToken` : `logout` et `logout-all` peuvent donc la révoquer. Le token est renouvelé à chaque rafraîchissement.
- **Rôle à l'inscription** : toujours `CLIENT`. Zod supprime tout champ supplémentaire comme `role` (protection contre le mass-assignment).
- **Propriété des ressources** : les identifiants de client envoyés par le navigateur ne sont jamais crus. L'identité d'un CLIENT vient toujours du token, et le service la compare à la ressource demandée. Les ressources d'autrui renvoient `403`, qu'elles existent ou non, ce qui empêche de deviner les identifiants.
- **Messages de connexion** identiques pour un e-mail erroné et un mot de passe erroné, ce qui empêche l'énumération des comptes.
- **Secrets** stockés dans des variables d'environnement. Utiliser HTTPS en production (le cookie de rafraîchissement devient `Secure` quand `NODE_ENV=production`).

## 12. Tests

Les tests s'exécutent sur une **base séparée** (`locacar_test`), configurée dans `.env.test`. Une protection dans `tests/setup.js` refuse de s'exécuter si le nom de la base ne contient pas `test`.

```bash
npm test                              # migrations sur la base de test, puis tous les tests
npm run test:watch                    # mode surveillance
npx vitest run tests/reservations.test.js   # un seul fichier
npx vitest run --coverage             # rapport de couverture (nécessite @vitest/coverage-v8)
```

Les fichiers de test partagent une même base : ils s'exécutent donc l'un après l'autre (`--no-file-parallelism`).

| Fichier | Couvre |
|---|---|
| `health.test.js` | Disponibilité de l'API, 404 en JSON, JSON mal formé |
| `auth.test.js` | Inscription (scénarios 1, 2), connexion (3), sessions, déconnexion (17) |
| `ratelimit.test.js` | La 6e connexion échouée renvoie 429 (scénario 4) |
| `vehicles.test.js` | Contrôle d'accès, validation, immatriculation en double (scénarios 5 à 9) |
| `customers.test.js` | Règles de propriété (scénario 16) |
| `reservations.test.js` | Création, chevauchements, annulation, récentes, concurrence (scénarios 10 à 15, 18) |
| `statistics.test.js` | Accès et valeurs des statistiques |

## 13. Choix de conception

- `register` crée uniquement un `User`. Le profil client (permis, téléphone) est créé ensuite avec `POST /api/customers`.
- `GET /api/customers/me` est un endpoint ajouté pour qu'un client retrouve son propre profil.
- Un AGENT n'est pas rattaché à une agence dans le modèle de données imposé : un agent voit donc toutes les réservations.
- « Réservation en cours » signifie statut `CONFIRMED` avec la date du jour comprise dans la période de location.
- Les statistiques rattachent une réservation à l'année de sa `startDate`. La durée moyenne et le « véhicule le plus réservé » ignorent les réservations annulées. Le chiffre d'affaires ne compte que les réservations terminées.
- Un véhicule ou un client ayant **au moins une** réservation (même passée) ne peut pas être supprimé, ce qui protège l'historique. Il vaut mieux marquer un véhicule comme indisponible.
- Les montants sont renvoyés sous forme de chaînes (`Decimal` de Prisma) pour éviter toute perte de précision.

## 14. Questions et réponses

### Question du TP : pourquoi utiliser un utilisateur MySQL dédié plutôt que `root` ?

Le compte `root` peut tout faire sur l'ensemble du serveur : supprimer n'importe quelle base, lire toutes les données, créer ou supprimer des utilisateurs. Si l'application est compromise (injection SQL, fuite du fichier `.env`, bug), l'attaquant hérite de tous ces droits. Un utilisateur dédié applique le **principe du moindre privilège** : il ne peut agir que sur la base `locacar`, ce qui limite les dégâts à cette seule base. Cela permet aussi de changer ou de révoquer le mot de passe de l'application sans toucher au compte administrateur, et de mieux identifier dans les journaux qui a fait quoi.

### Comment une requête traverse-t-elle les couches ?

Route (URL + méthode) → middlewares (`auth` vérifie le token, `authorize` vérifie le rôle, `validate` vérifie les données) → contrôleur (lit `req`, appelle le service, envoie la réponse) → service (règles métier) → repository (requête Prisma) → MySQL. La réponse remonte par le même chemin.

### Pourquoi stocker une ligne de session pour le refresh token ?

La signature d'un JWT prouve que nous l'avons émis, mais nous ne pouvons pas l'annuler avant son expiration. La ligne en base nous donne un interrupteur : `logout` renseigne `revokedAt` sur une session et `logout-all` le fait sur toutes. Sans cette table, un refresh token volé resterait valide pendant ses 7 jours.

### Pourquoi le même message pour un e-mail erroné et un mot de passe erroné ?

Des messages différents permettraient à un attaquant de tester quels e-mails possèdent un compte (énumération d'utilisateurs).

### Pourquoi `authorize` vient-il avant `validate` ?

Un utilisateur sans le bon rôle doit recevoir `403` et rien d'autre. Un `400` avec une liste d'erreurs révélerait à un utilisateur non autorisé exactement ce que l'API attend.

### Quelle différence entre PUT et PATCH ici ?

Uniquement le validateur. `PUT` utilise le schéma complet (tous les champs obligatoires). `PATCH` utilise un schéma partiel (n'importe quel sous-ensemble, au moins un champ). Après validation, les deux appellent la même méthode de service.

### Pourquoi `Promise.all` pour `findMany` et `count`, et pourquoi `count` ?

Les deux requêtes sont indépendantes : les lancer ensemble coûte le temps de la plus lente. `count` est nécessaire car une page ne contient que `limit` lignes : le client a besoin du total pour savoir combien de pages existent.

### Pourquoi `@unique` dans le schéma si le service vérifie déjà ?

La vérification du service est de type « lire puis écrire » : deux requêtes simultanées peuvent toutes deux lire « libre » puis insérer. La contrainte de la base est atomique et rejette la seconde. La vérification du service ne sert qu'à produire un message clair.

### Pourquoi `403` et non `404` pour le profil inexistant d'un autre client ?

Si les identifiants inexistants renvoyaient `404` et les profils d'autrui `403`, un client pourrait parcourir les identifiants pour découvrir quels profils existent. Une réponse identique dans les deux cas ne révèle rien.

### Pourquoi `/me` doit-il être déclaré avant `/:id` ?

Express associe les routes dans l'ordre de déclaration. Avec `/:id` en premier, l'URL `/customers/me` correspondrait à cette route et `"me"` serait lu comme un identifiant.

### Pourquoi verrouiller la ligne du véhicule plutôt que seulement vérifier les chevauchements dans une transaction ?

Une transaction rend les écritures atomiques mais n'empêche pas d'autres transactions de lire en même temps. Deux transactions peuvent voir « aucun chevauchement » et insérer toutes les deux. Le verrou les oblige à passer chacune à son tour.

### Pourquoi une réservation du 15 au 18 est-elle acceptée alors qu'une autre se termine le 15 ?

Les intervalles sont semi-ouverts `[début, fin)`. Le jour de fin est le jour de retour, il n'est pas facturé et le véhicule est de nouveau libre ce jour-là. Les comparaisons strictes (`<` et `>`) de la condition de chevauchement font que des dates qui se touchent ne comptent pas comme un conflit.

### Pourquoi `confirm` revérifie-t-il la disponibilité ?

Les choses peuvent changer entre la création et la confirmation. Par exemple, un administrateur marque le véhicule comme indisponible parce qu'il est au garage. Confirmer promettrait alors un véhicule impossible à remettre.

### Pourquoi `409` et non `400` pour un changement de statut illégal ?

`400` signifie que la requête elle-même est invalide. Ici, la requête est valide mais entre en conflit avec l'état actuel de la ressource, ce que signifie `409 Conflict`.

### Pourquoi la recherche du véhicule dans les statistiques ne peut-elle pas être dans `Promise.all` ?

`Promise.all` lance toutes les requêtes en même temps. La recherche a besoin du `vehicleId` produit par le `groupBy` : elle doit donc attendre ce résultat. Seules des requêtes indépendantes peuvent s'exécuter en parallèle.

### Pourquoi les tests utilisent-ils leur propre base de données ?

Les tests suppriment toutes les lignes avant chaque test. Les lancer sur la base de développement effacerait ses données.

### Pourquoi le test du rate limiter est-il dans son propre fichier ?

Le limiteur compte les tentatives en mémoire pour toute l'instance de l'application. Dans `auth.test.js`, les mauvais mots de passe des autres tests seraient comptés aussi et feraient apparaître le 429 trop tôt.

### Pourquoi déclarer les réponses d'erreur une seule fois dans `components.responses` ?

Une seule définition réutilisée partout : une modification se fait à un seul endroit, et chaque endpoint indique seulement les codes qu'il peut renvoyer.

### Pourquoi `refresh` utilise-t-il le schéma cookie et non `bearerAuth` dans la documentation ?

Au moment du rafraîchissement, l'access token a déjà expiré. Le cookie de rafraîchissement est le seul justificatif qui reste.

## 15. Documentation et fichiers de démonstration

- Swagger / OpenAPI : `/api-docs`
- Collection de requêtes : `tests.http`