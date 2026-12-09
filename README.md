# Lost Pet Neighbor

A mobile-first web app (PWA) that helps neighbors find lost pets. An owner marks a pet lost and pins where it was last seen. Neighbors see nearby lost pets, report sightings on a map, and the owner confirms or rejects each sighting until the pet is home.

Live app: https://lost-pet-app.vercel.app

CS 222 group project, University of Illinois Urbana-Champaign.

## What it does

| Feature                                                                   | Where                   |
| ------------------------------------------------------------------------- | ----------------------- |
| Sign up, sign in, sign out                                                | `/sign-up`, `/sign-in`  |
| Pet profiles: add, edit, delete, photo upload                             | `/my-pets`, `/pets/:id` |
| Mark a pet lost, with a map pin and time last seen                        | `/pets/:id`             |
| Home feed of open lost reports near your home location                    | `/`                     |
| Home location and alert radius                                            | `/profile`              |
| Report page with a live map of sightings                                  | `/reports/:id`          |
| Safety screen, then a sighting form (map pin, time, note, optional photo) | `/reports/:id`          |
| Owner confirms or rejects each sighting                                   | `/reports/:id`          |
| Owner marks the pet found, which closes the report                        | `/reports/:id`          |
| Installable PWA, push subscription and a test notification                | `/settings`             |

## Current state and limitations

Built and working, covered by tests: everything in the table above.

Not built:

- **Automatic alerts to nearby neighbors.** Push subscriptions and a test notification work. Sending an alert when a pet is reported lost does not exist yet, so neighbors find reports through the feed.
- **Realtime updates.** The report page refetches on reload and when the tab becomes visible again. Live pushes need Supabase Realtime enabled on the `sightings` table, which we have not done.
- **Search circle** on the report map and any "found" follow-up alerts.
- Not tested on a real iPhone. Push on iOS needs the app installed to the home screen.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Phone or browser (PWA)"]
    UI["React 19 + TypeScript UI<br/>React Router, Tailwind, zod"]
    MAP["Leaflet map<br/>react-leaflet, clustering"]
    SW["Service worker<br/>Workbox, push handler"]
    UI --- MAP
    UI --- SW
  end

  subgraph Supabase["Supabase"]
    AUTH["Auth<br/>email and password"]
    DB[("Postgres + PostGIS<br/>profiles, pets, lost_reports,<br/>sightings, push_subscriptions")]
    RLS["Row Level Security<br/>policies and triggers"]
    STORE["Storage<br/>pet-photos bucket"]
    FN["Edge Function<br/>send-test-push"]
    RLS --- DB
  end

  OSM["OpenStreetMap tiles"]
  VERCEL["Vercel<br/>hosting and PR previews"]
  GH["GitHub Actions CI<br/>lint, format, tsc, tests"]
  PUSH["Browser push service<br/>Web Push, VAPID"]

  UI -- "supabase-js (HTTPS)" --> AUTH
  UI -- "queries and RPC reports_near" --> RLS
  UI -- "photo upload" --> STORE
  MAP -- "tiles" --> OSM
  UI -- "invoke" --> FN
  FN -- "web-push" --> PUSH
  PUSH --> SW
  VERCEL -- "serves static build" --> Browser
  GH -- "checks every PR" --> VERCEL
```

### Components

| Component             | Role                                                                          | Talks to                                       | Languages and libraries                    | Built by |
| --------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------- | ------------------------------------------ | -------- |
| App shell and routing | Layout, protected routes, auth session                                        | Supabase Auth                                  | TypeScript, React 19, React Router 7       | Joy      |
| Sign up and sign in   | Account creation and login                                                    | Supabase Auth                                  | React, zod                                 | Joy      |
| Pets and photos       | Pet CRUD, photo upload and resize                                             | Postgres, Storage                              | React, supabase-js                         | Joy      |
| Home feed             | Lists open lost reports near the user's home                                  | `reports_near` RPC                             | React, PostGIS function                    | Joy      |
| Profile               | Home location and alert radius                                                | `profiles` table                               | React, Leaflet pin picker                  | Alan     |
| Report lost           | Mark a pet lost with a pin and time                                           | `lost_reports` table                           | React, zod                                 | Alan     |
| Sightings             | Safety screen, sighting form, live report map, confirm and reject, mark found | `sightings` and `lost_reports` tables, Storage | React, Leaflet, react-leaflet-cluster, zod | Alan     |
| Map foundation        | Leaflet setup and map pin picker                                              | OpenStreetMap tiles                            | Leaflet, react-leaflet                     | Prachi   |
| PWA and push          | Manifest, service worker, push subscribe, test notification                   | Browser push service, Edge Function            | Workbox, vite-plugin-pwa, Web Push         | Joseph   |
| Database              | Tables, PostGIS, policies, triggers, `reports_near`, seed data                | all of the above                               | SQL, Supabase CLI                          | Joy      |
| CI and hosting        | Lint, format, type check, tests on every PR; deploys                          | GitHub, Vercel                                 | GitHub Actions, Vercel                     | Joy      |

### Data model

- `profiles`: one row per user, with display name, home location and alert radius.
- `pets`: owned by a user, with a name, species, breed, description and photo paths.
- `lost_reports`: one per lost pet, with `status` (`open` or `found`), last seen point and time, and `closed_at`. A unique partial index allows only one open report per pet.
- `sightings`: a neighbor's sighting of a pet on a report, with a point, time, optional note and photo, and `status` (`unconfirmed`, `confirmed` or `rejected`).
- `push_subscriptions`: browser push endpoints per user.

Security lives in the database. Row Level Security policies decide who can read and write each table: you can only edit your own pets, only open a report for a pet you own, and only the report owner can change a sighting's status (and nothing else on it). The UI hides buttons, but the policies are what enforce it.

## Run it yourself

You need Node.js (LTS) and a free [Supabase](https://supabase.com) project.

```bash
git clone https://github.com/ningjoy/lost-pet-app.git
cd lost-pet-app
npm ci
cp .env.example .env
```

1. In Supabase, open Project Settings, then API. Put the project URL and the anon key into `.env` as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
2. Apply the database schema. With the [Supabase CLI](https://supabase.com/docs/guides/cli) (installed by `npm ci`):

   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   ```

3. Optional, for push notifications: `npm run vapid` prints a key pair. Put the public key in `.env` as `VITE_VAPID_PUBLIC_KEY` and set the `VAPID_KEYS` (the JSON it prints) and `VAPID_SUBJECT` (a `mailto:` address) secrets on the `send-test-push` Edge Function.
4. Optional, demo data: run `supabase/seed.sql` against a local Supabase (`npx supabase start`, then `npx supabase db reset`). It creates three users, `alice@example.com`, `bob@example.com` and `carol@example.com`, all with the password `password123`. Only use it locally.
5. Start the app:

   ```bash
   npm run dev
   ```

   Open the printed URL. Create two accounts to try the owner and neighbor sides.

### Checks

```bash
npm run lint          # ESLint
npm run format:check  # Prettier
npx tsc -b            # type check
npm run coverage      # Vitest with coverage
```

CI runs the same four checks on every pull request. `main` is protected: changes land through a pull request with one approval and passing CI.

## Tech stack

React 19, TypeScript, Vite, Tailwind CSS 4, React Router 7, Leaflet and react-leaflet, zod, Supabase (Postgres, PostGIS, Auth, Storage, Edge Functions), vite-plugin-pwa and Workbox, Vitest and Testing Library, ESLint, Prettier, GitHub Actions, Vercel.

## Team

| Member          | GitHub                                             | Role                                                                                                        |
| --------------- | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Joy Ning        | [@ningjoy](https://github.com/ningjoy)             | Backend and data: schema, security rules, auth, pets, feed, CI                                              |
| Alan Xie        | [@alanxie27](https://github.com/alanxie27)         | Map and sightings: profile location, report lost, sighting flow, report map, confirm and reject, mark found |
| Prachi Marfatia | [@f3licitysm0ak](https://github.com/f3licitysm0ak) | Maps: Leaflet foundation and pin picker                                                                     |
| Joseph Ngo      | [@josephngo1204](https://github.com/josephngo1204) | PWA and push: install, service worker, notifications                                                        |
