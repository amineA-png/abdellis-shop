# Mise en ligne d'Abdellis / Deploying Abdellis

[Français](#français) · [English](#english)

---

## Français

Ce guide est pour le propriétaire. Les commandes techniques (partie 2) sont lancées par Claude ou par un développeur : vous n'avez rien à taper.

### 1. Ce que vous faites (une seule fois)

1. Créez un compte gratuit sur <https://dash.cloudflare.com/sign-up> (e-mail + mot de passe, confirmez l'e-mail). Activez la double authentification.
2. Activez R2 (le stockage des photos) : *Tableau de bord Cloudflare → Stockage et bases de données → R2 → Vue d'ensemble*, puis terminez le parcours d'abonnement (« checkout ») pour ajouter un abonnement R2. Cloudflare peut demander un moyen de paiement. R2 est gratuit pour démarrer : au moment de la rédaction, 10 Go-mois de stockage, 1 million d'opérations de classe A et 10 millions de classe B par mois sont inclus, et les photos d'une boutique pilote restent largement dans ces limites. Sans cette étape, la création du bucket (partie 2, étape 3) échoue. Documentation : <https://developers.cloudflare.com/r2/get-started/>
3. Créez un jeton d'API : *Mon profil → Jetons d'API → Créer un jeton → modèle « Edit Cloudflare Workers »*. Ajoutez ensuite deux autorisations de compte : **D1 : Modifier** et **Workers R2 Storage : Modifier**. Gardez « Toutes les zones » et votre compte.
4. Donnez le jeton à Claude uniquement par le **formulaire sécurisé** que Claude affiche. Ne l'envoyez jamais dans le chat, par e-mail ou par WhatsApp. Après la mise en ligne, vous pouvez supprimer le jeton depuis le même écran.

### 2. Ce que Claude (ou un développeur) lance

Depuis le dossier du projet, avec le jeton dans la variable `CLOUDFLARE_API_TOKEN` :

1. `npm ci`
2. `npx wrangler d1 create abdellis` : copiez le `database_id` affiché dans `wrangler.jsonc` (à la place des zéros).
3. `npx wrangler r2 bucket create abdellis-photos`
4. `npx wrangler d1 migrations apply abdellis --remote`
5. `node scripts/upload-seed-photos.mjs --remote` (envoie les photos de départ).
6. Compte propriétaire (mot de passe de 10 caractères minimum) :
   ```
   node scripts/create-owner.mjs --email VOTRE_EMAIL --name "Votre nom" --password "MOT_DE_PASSE" > owner.sql
   npx wrangler d1 execute abdellis --remote --file owner.sql
   rm owner.sql
   ```
   Toujours avec `--file`, jamais `--command` : l'empreinte du mot de passe contient des `$` que le terminal déformerait. Relancer ces trois commandes avec le même e-mail remet ce compte en propriétaire actif avec le nouveau mot de passe (utile pour l'erreur 1102 ci-dessous).
7. **SheetJS** (import Excel de l'admin) : déjà vérifié le 2026-12-05, la copie de `public/admin/vendor/xlsx.mjs` est identique octet pour octet au fichier officiel <https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz> (voir `public/admin/vendor/xlsx.PROVENANCE.md`). Rien à faire, sauf pour une mise à jour de version.
8. `npx wrangler deploy` : affiche l'adresse `https://abdellis-shop.<compte>.workers.dev`.
9. Tests de fumée sur cette adresse (Playwright doit être installé) :
   - `node scripts/check-storefront.mjs https://abdellis-shop.<compte>.workers.dev` : il faut au moins un produit publié avec du stock (saisissez-en dans l'admin d'abord). La partie « couleur personnalisée » écrit dans la base locale, elle est donc sautée (SKIP) sur une adresse en ligne.
   - `node scripts/check-admin.mjs <url> <email-proprio> <mot-de-passe> <email-photographe> <mot-de-passe>` : crée (ou réactive) un compte photographe de test et le **désactive à la fin**. Vérifiez ensuite dans *admin → Équipe* qu'il est bien inactif (si le script s'est arrêté avant la fin, désactivez-le à la main).
   - `node scripts/check-checkout.mjs <url>` : attention, ce script prépare et remet à zéro le stock du produit 26 avec des commandes `wrangler d1 execute ... --local` ; il est conçu pour le serveur local. En production, faites plutôt une commande test à la main (paiement à la livraison), puis annulez-la dans l'admin : le stock revient.
   - À la main : ouvrir `/`, `/collection.html`, `/mamlakat-asaka`, `/api/health`, puis se connecter sur `/admin/`.
   - **Si la connexion échoue avec l'erreur Cloudflare 1102 (limite de CPU dépassée)** : le calcul du mot de passe (PBKDF2, 100 000 itérations) est trop lourd pour le plan gratuit. Baissez **les deux** valeurs à 50 000 : `ITERATIONS` dans `src/lib/auth.ts` et `PBKDF2_ITERATIONS` dans `scripts/password-hash.mjs`. Redéployez (`npx wrangler deploy`), puis recréez le compte propriétaire (étape 6, même e-mail : le mot de passe est réenregistré avec le nombre réduit) ; faites de même pour chaque membre du personnel (*admin → Équipe*, nouveau mot de passe). Les empreintes existantes continuent de fonctionner : la vérification accepte toute empreinte de 1 à 100 000 itérations.

### 2b. Mises à jour : publication automatique depuis GitHub (en place depuis le 2026-12-05)

- Le code est sur GitHub, dépôt privé `amineA-png/abdellis-shop`. Cloudflare (*Workers & Pages → abdellis-shop → Paramètres → Build*) est relié à ce dépôt : chaque enregistrement sur la branche `master` est construit puis publié automatiquement (`npx wrangler deploy`), en une à deux minutes.
- Une nouvelle migration de base de données (`migrations/00NN_*.sql`) n'est **pas** appliquée par cette publication : lancez `npx wrangler d1 migrations apply abdellis --remote` **avant** d'enregistrer le code qui en dépend.
- Depuis une session Claude dans le cloud, `wrangler deploy` échoue à l'envoi des fichiers (le réseau de la session remplace le jeton d'envoi par la clé API enregistrée). C'est pourquoi la publication passe par GitHub. Les commandes `wrangler d1 …` et `r2 …` fonctionnent, elles.
- Adresse de test : <https://abdellis-shop.abdellis.workers.dev>.

### 3. Alertes Telegram (nouvelles commandes, reçus de paiement)

1. Dans Telegram, parlez à **@BotFather** : `/newbot`, choisissez un nom et un identifiant, copiez le **jeton**.
2. Créez un groupe pour l'équipe et ajoutez-y le bot (et le personnel).
3. Envoyez un message dans le groupe, puis ouvrez `https://api.telegram.org/bot<JETON>/getUpdates` : repérez `message.chat.id` (nombre négatif, ex. `-100123…`).
4. `npx wrangler secret put TELEGRAM_TOKEN` et collez le jeton (jamais dans le chat).
5. Dans l'admin : *Réglages → Telegram → Identifiant du chat Telegram*, collez le nombre, enregistrez.
6. Passez une commande test : le message doit arriver dans le groupe. Un deuxième message arrive quand un client envoie un reçu CCP / BaridiMob. Sans jeton ou sans identifiant, rien n'est envoyé (aucune erreur côté client).

### 4. Brancher abdellis.com sur la boutique

> **Fait le 2026-12-05.** `abdellis.com` et `www.abdellis.com` sont des domaines personnalisés du Worker `abdellis-shop` ; « Always Use HTTPS » est activé. Les anciens enregistrements DNS Netlify (A/AAAA) ont été remplacés ; une copie est dans `backup/abdellis.com-dns-before-cutover-2026-12-05.json` (hors git). Reste à faire : l'étape 4 (supprimer les sites Netlify).

1. Dans Cloudflare : *Ajouter un domaine* → `abdellis.com` → plan **Free**. Cloudflare affiche deux serveurs de noms.
2. Chez le registraire du domaine, remplacez les serveurs de noms par ces deux-là. La propagation peut prendre de quelques minutes à 24 h.
3. Quand Cloudflare indique « Actif » : *Workers & Pages → abdellis-shop → Paramètres → Domaines et routes → Ajouter → Domaine personnalisé* → `abdellis.com` (puis `www.abdellis.com`).
4. **Gardez Netlify en marche** jusqu'à ce que `https://abdellis.com` affiche la nouvelle boutique. Ensuite seulement, supprimez les sites Netlify (`abdellis`, `abdelli-shoes` et les `remove-netlify-badge-*`). Cela supprime aussi définitivement le bandeau « Powered by Netlify ».

### 5. Plus tard

- **abdellis.com.dz** : enregistrement auprès d'un registraire algérien avec le registre de commerce (RC) de l'entreprise, puis même procédure (ajouter le domaine, l'ajouter comme domaine personnalisé du même Worker).
- **Paiement par carte (Chargily : Edahabia / CIB)** : nécessite RC + NIF. C'est le plan 2.

### 6. Avant d'ouvrir au public

- [ ] **Mentions légales** : dans `src/routes/catalog.ts`, objet `CONFIG_STATIC.company` : raison sociale, forme juridique, RC, NIF, NIS, adresse, e-mail, hébergeur. Ces valeurs entre crochets apparaissent dans le pied de page et la page légale. (Modification du code puis redéploiement.)
- [ ] **Comptes CCP / BaridiMob** : admin → Réglages (titulaire, numéro de compte, clé, RIP). Activer seulement quand tout est rempli.
- [ ] **Frais de livraison par wilaya** : admin → Réglages → « Frais de livraison par wilaya » (domicile / bureau), plus livraison gratuite à partir de X DA et jours d'échange.
- [ ] **Les 11 nouvelles wilayas** (`data/wilayas-69.json`, marquées `"verified": false`) : confirmer noms et codes : 59 Aflou, 60 Barika, 61 El Kantara, 62 Bir El Ater, 63 El Aricha, 64 Ksar Chellala, 65 Ain Oussara, 66 Messaad, 67 Ksar El Boukhari, 68 Bou Saada, 69 El Abiodh Sidi Cheikh.
- [ ] **Marque Mamlakat Asaka** : rattacher les produits concernés à cette marque (fiche produit → Marque).
- [ ] **Stock réel** : saisir le stock de chaque magasin (écran Stock ou import Excel).
- [ ] Créer les comptes du personnel (admin → Équipe) et leur remettre le [guide du personnel](STAFF-GUIDE.md).

### 7. Coûts

Au moment de la rédaction, le plan gratuit de Cloudflare suffit pour un démarrage : Workers 100 000 requêtes par jour ; D1 5 Go de stockage, 5 millions de lectures par jour, 100 000 écritures par jour ; R2 10 Go-mois de stockage, 1 million d'opérations de classe A et 10 millions de classe B par mois (abonnement R2 à activer, voir partie 1). Vérifiez les limites actuelles sur la page de tarifs de Cloudflare. Le nom de domaine reste payant chez le registraire.

---

## English

This guide is for the owner. The technical commands (part 2) are run by Claude or a developer; you do not have to type them.

### 1. What you do (once)

1. Create a free account at <https://dash.cloudflare.com/sign-up> (email + password, confirm the email). Turn on two-factor authentication.
2. Turn on R2 (photo storage): *Cloudflare Dashboard → Storage & databases → R2 → Overview*, then complete the checkout flow to add an R2 subscription. Cloudflare may ask for a payment method. R2 is free to get started: at the time of writing, 10 GB-month of storage, 1 million Class A and 10 million Class B operations per month are included, and a pilot shop's photos stay well inside that. Without this step, creating the bucket (part 2, step 3) fails. Docs: <https://developers.cloudflare.com/r2/get-started/>
3. Create an API token: *My Profile → API Tokens → Create Token → template "Edit Cloudflare Workers"*. Then add two account permissions: **D1: Edit** and **Workers R2 Storage: Edit**. Keep "All zones" and your account.
4. Give the token to Claude only through the **secure form** Claude shows you. Never paste it in chat, email or WhatsApp. After launch you can delete the token from the same screen.

### 2. What Claude (or a developer) runs

From the project folder, with the token in `CLOUDFLARE_API_TOKEN`:

1. `npm ci`
2. `npx wrangler d1 create abdellis`: copy the printed `database_id` into `wrangler.jsonc` (replacing the zeros).
3. `npx wrangler r2 bucket create abdellis-photos`
4. `npx wrangler d1 migrations apply abdellis --remote`
5. `node scripts/upload-seed-photos.mjs --remote` (uploads the starter photos).
6. Owner account (password at least 10 characters):
   ```
   node scripts/create-owner.mjs --email YOUR_EMAIL --name "Your name" --password "PASSWORD" > owner.sql
   npx wrangler d1 execute abdellis --remote --file owner.sql
   rm owner.sql
   ```
   Always `--file`, never `--command`: the password hash contains `$` characters the shell would mangle. Running these three commands again with the same email resets that account to an active owner with the new password (useful for error 1102 below).
7. **SheetJS** (admin Excel import): already verified on 2026-12-05: `public/admin/vendor/xlsx.mjs` is byte-identical to the official <https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz> (see `public/admin/vendor/xlsx.PROVENANCE.md`). Nothing to do unless upgrading.
8. `npx wrangler deploy`: prints `https://abdellis-shop.<account>.workers.dev`.
9. Smoke tests against that URL (Playwright must be installed):
   - `node scripts/check-storefront.mjs https://abdellis-shop.<account>.workers.dev`: needs at least one published product with stock (enter some in the admin first). The custom-colour part writes to the local database, so it is skipped (SKIP) against a live URL.
   - `node scripts/check-admin.mjs <url> <owner-email> <owner-password> <uploader-email> <uploader-password>`: creates (or reactivates) a test uploader account and **deactivates it at the end**. Afterwards check in *admin → Team* that it is inactive (if the script stopped early, deactivate it by hand).
   - `node scripts/check-checkout.mjs <url>`: note that this script resets the stock of product 26 using `wrangler d1 execute ... --local` commands, so it is designed for the local dev server. In production, place a test cash-on-delivery order by hand and cancel it in the admin: the stock comes back.
   - By hand: open `/`, `/collection.html`, `/mamlakat-asaka`, `/api/health`, then log in at `/admin/`.
   - **If login fails with Cloudflare error 1102 (CPU limit exceeded)**: the password hashing (PBKDF2, 100,000 iterations) is too heavy for the free plan. Lower **both** values to 50,000: `ITERATIONS` in `src/lib/auth.ts` and `PBKDF2_ITERATIONS` in `scripts/password-hash.mjs`. Redeploy (`npx wrangler deploy`), then recreate the owner account (step 6, same email: the password is stored again with the lower count), and do the same for each staff member (*admin → Team*, new password). Existing hashes keep working: verification accepts any stored hash from 1 to 100,000 iterations.

### 2b. Updates: automatic publishing from GitHub (in place since 2026-12-05)

- The code is on GitHub, private repository `amineA-png/abdellis-shop`. Cloudflare (*Workers & Pages → abdellis-shop → Settings → Build*) is connected to it: every commit on the `master` branch is built and published automatically (`npx wrangler deploy`) within a minute or two.
- A new database migration (`migrations/00NN_*.sql`) is **not** applied by this publishing: run `npx wrangler d1 migrations apply abdellis --remote` **before** pushing code that depends on it.
- From a Claude cloud session, `wrangler deploy` fails at the asset upload (the session's network replaces the upload token with the saved API key), which is why publishing goes through GitHub. `wrangler d1 …` and `r2 …` commands do work there.
- Test address: <https://abdellis-shop.abdellis.workers.dev>.

### 3. Telegram alerts (new orders, payment receipts)

1. In Telegram, talk to **@BotFather**: `/newbot`, pick a name and username, copy the **token**.
2. Create a staff group and add the bot (and the staff).
3. Send a message in the group, then open `https://api.telegram.org/bot<TOKEN>/getUpdates` and find `message.chat.id` (a negative number, e.g. `-100123...`).
4. `npx wrangler secret put TELEGRAM_TOKEN` and paste the token (never in chat).
5. In the admin: *Settings → Telegram → chat id*, paste the number, save.
6. Place a test order: the alert should arrive in the group. A second alert arrives when a customer uploads a CCP / BaridiMob receipt. Without the token or the chat id nothing is sent (the customer never sees an error).

### 4. Pointing abdellis.com at the shop

> **Done on 2026-12-05.** `abdellis.com` and `www.abdellis.com` are Custom Domains of the `abdellis-shop` Worker, and "Always Use HTTPS" is on. The old Netlify DNS records (A/AAAA) were replaced; a copy is in `backup/abdellis.com-dns-before-cutover-2026-12-05.json` (not in git). Still to do: step 4 (delete the Netlify sites).

1. In Cloudflare: *Add a domain* → `abdellis.com` → **Free** plan. Cloudflare shows two nameservers.
2. At the domain registrar, replace the nameservers with those two. Propagation takes minutes to 24 hours.
3. When Cloudflare shows "Active": *Workers & Pages → abdellis-shop → Settings → Domains & Routes → Add → Custom Domain* → `abdellis.com` (then `www.abdellis.com`).
4. **Keep Netlify running** until `https://abdellis.com` shows the new shop. Only then delete the Netlify sites (`abdellis`, `abdelli-shoes`, the `remove-netlify-badge-*` ones). This also removes the "Powered by Netlify" badge for good.

### 5. Later

- **abdellis.com.dz**: register through an Algerian registrar using the company's commercial register (RC), then repeat the same steps (add the domain, add it as a Custom Domain on the same Worker).
- **Card payments (Chargily: Edahabia / CIB)** need RC + NIF. This is Plan 2.

### 6. Before going live checklist

- [ ] **Legal details**: in `src/routes/catalog.ts`, object `CONFIG_STATIC.company`: legal name, legal form, RC, NIF, NIS, address, email, host. The bracketed placeholders currently show in the footer and the legal page. (A code change, then redeploy.)
- [ ] **CCP / BaridiMob account numbers**: admin → Settings (holder, account number, key, RIP). Only switch on when complete.
- [ ] **Delivery fees per wilaya**: admin → Settings → "Delivery fees by wilaya" (home / desk), plus free-delivery threshold and exchange days.
- [ ] **The 11 new wilayas** (`data/wilayas-69.json`, marked `"verified": false`): confirm names and codes: 59 Aflou, 60 Barika, 61 El Kantara, 62 Bir El Ater, 63 El Aricha, 64 Ksar Chellala, 65 Ain Oussara, 66 Messaad, 67 Ksar El Boukhari, 68 Bou Saada, 69 El Abiodh Sidi Cheikh.
- [ ] **Mamlakat Asaka brand**: assign the relevant products to the brand (product page → Brand).
- [ ] **Real stock**: enter each store's stock (Stock screen or Excel import).
- [ ] Create staff accounts (admin → Team) and give them the [staff guide](STAFF-GUIDE.md).

### 7. Costs

At the time of writing, Cloudflare's free plan is enough to start: Workers 100,000 requests per day; D1 5 GB storage, 5 million reads per day, 100,000 writes per day; R2 10 GB-month storage, 1 million Class A and 10 million Class B operations per month (the R2 subscription must be turned on, see part 1). Check Cloudflare's pricing page for current limits. The domain name itself is paid at the registrar.
