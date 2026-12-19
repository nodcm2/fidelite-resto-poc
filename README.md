# Fidélité Restaurant — POC

Application web de fidélité restaurant, entièrement en français.

## Parcours

- `/` : choix entre l'expérience client et l'espace restaurateur
- `/scan?token=...` : inscription unique 18+, création de la carte Wallet, puis redirection vers `/card/[token]`
- `/card/[token]` : carte Wallet mobile, QR à présenter en caisse, boutons Apple Wallet / Google Wallet, notifications
- `/admin` : QR d'inscription, statistiques, clients, offres Wallet, paramètres
- `/admin/scanner` : le caissier scanne le QR de la carte client pour créditer un tampon

Le client scanne le QR du restaurant une seule fois pour s'inscrire. Les visites suivantes sont créditées uniquement par le scanner caisse.

Les visites 1 à 10 remplissent la carte jusqu'à 10/10 et débloquent le repas 15 €, sans remettre les tampons à 0.
Le 11e passage affiche une confirmation caissier. « Confirmer la 11e visite et remettre à 0/10 » valide la récompense et relance une nouvelle carte.

## Données personnelles (RGPD)

Chaque client n'a que quatre champs personnels : prénom, nom, date de naissance, téléphone.
L'état de fidélité interne (tampons, visites, récompenses, avis Google, jeton de carte) est stocké à part.

## Lancer en local

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
npm run dev
```

Ouvrez ensuite [http://localhost:3000](http://localhost:3000).

L'application est une PWA mobile-first. Sur Android Chrome, une bannière propose l'installation native. Sur iPhone, utilisez Partager → Sur l'écran d'accueil.

Si `DATABASE_URL` n'est pas défini, le serveur utilise automatiquement la base embarquée PGlite dans `.pglite/`. Aucune installation PostgreSQL n'est nécessaire pour le POC local.

Pour pointer vers PostgreSQL (Supabase ou autre), copiez le fichier d'exemple puis renseignez les variables :

```bash
cp .env.example .env.local
```

Avec `DATABASE_URL`, l'application se connecte à PostgreSQL via `pg`, crée les tables et injecte les données de démo si besoin.

Mode Démo activé par défaut : aucun délai entre les scans caisse.

## Variables d'environnement

Toutes les variables ci-dessous sont optionnelles en local. Elles sont listées dans `.env.example`.

### Supabase / PostgreSQL

- `DATABASE_URL` : URI PostgreSQL. Sur Vercel, utilisez l'URI du **Transaction Pooler** Supabase (`Project Settings > Database`). Laissez vide en local pour PGlite.

### Apple Wallet

Sans ces valeurs, `/api/wallet/apple/[token]` ouvre un aperçu interactif.

- `APPLE_PASS_TYPE_ID`
- `APPLE_TEAM_ID`
- `APPLE_PASS_CERT`
- `APPLE_PASS_KEY`
- `APPLE_PASS_KEY_PASSPHRASE`
- `APPLE_WWDR_CERT`
- `APPLE_APNS_KEY_ID`
- `APPLE_APNS_KEY`

### Google Wallet

Sans ces valeurs, `/api/wallet/google/[token]` ouvre un aperçu interactif.

- `GOOGLE_WALLET_ISSUER_ID`
- `GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL`
- `GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY`

### Cloudflare R2

Pour le logo du restaurant et les images d'offres. Sans ces variables, l'application fonctionne normalement, sans téléversement d'images.

- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_URL`

### Cron (optionnel)

- `CRON_SECRET` : secret pour `POST`/`GET /api/cron/birthdays`. Laissez vide pour le POC local.

## Notifications Wallet

Les offres et l'anniversaire sont envoyés en push Wallet, sans SMS ni e-mail.
`POST /api/cron/birthdays` envoie l'offre d'anniversaire du jour, au plus une fois par client et par an.
Dans `/admin`, le bouton « Tester l'envoi anniversaires du jour » déclenche le même envoi.

## Déploiement Vercel + Supabase

1. Créez un projet Supabase et copiez l'URI du **Transaction Pooler**.
2. Importez ce dépôt dans Vercel.
3. Ajoutez la variable d'environnement `DATABASE_URL`.
4. Déployez. Au premier appel, les tables sont créées et les données de démo sont insérées si la base est vide.

Build Vercel : `npm run build` (`next build`).

## Apple Wallet et Google Wallet

Sans certificats, `/api/wallet/apple/[token]` et `/api/wallet/google/[token]` ouvrent un aperçu interactif.
Avec les variables Apple / Google de `.env.example`, l'application prépare un `.pkpass` ou un lien Save to Google Wallet.

Le verso Apple et le `linksModuleData` Google incluent le lien « Laisser un avis sur Google ».
