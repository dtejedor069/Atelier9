# Atelier 9 – Gestion des rendez-vous

Application web (React + Vite + Supabase) pour l'équipe du salon.
Agenda par coiffeuse, créneaux de 15 min, vendredi 09h00–19h00 pour le test.

## Fonctions

- Créer un rendez-vous : nom, prénom, téléphone, e-mail (optionnel), coiffeuse, heure, durée (multiples de 15 min)
- Modifier / supprimer un rendez-vous (clic sur le rendez-vous)
- Décalage facile :
  - boutons ▲ / ▼ sur chaque rendez-vous (±15 min)
  - glisser-déposer vers un autre créneau ou une autre coiffeuse
  - dans la fiche : ±15 / ±30 min pour ce rendez-vous, ou pour lui + les suivants (retard de la journée)
- Choix des coiffeuses présentes chaque jour
- Anti-chevauchement garanti par la base de données
- Accès protégé par e-mail + mot de passe

## Mise en route

### 1. Supabase (base de données)
1. Créer un projet sur https://supabase.com
2. SQL Editor → coller le contenu de `supabase/schema.sql` → Run
3. Authentication → Users → *Add user* : créer le compte du salon (e-mail + mot de passe)
4. Authentication → Sign In / Providers : désactiver « Allow new users to sign up »
5. Project Settings → API : noter l'URL et la clé `anon public`

### 2. Vercel (hébergement)
1. https://vercel.com → *Add New Project* → importer le dépôt GitHub
2. Ajouter les variables d'environnement :
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. Deploy. Chaque `git push` redéploie automatiquement.

### En local
```
cp .env.example .env   # puis renseigner les valeurs
npm install
npm run dev
```

## Ouvrir d'autres jours
Dans `src/config.ts`, ajouter une ligne à `OPENING_HOURS`, par exemple :
```ts
6: { start: "09:00", end: "18:00" }, // samedi
```
Rien d'autre à changer.

## Modifier les coiffeuses
Liste `STYLISTS` dans `src/config.ts`.
