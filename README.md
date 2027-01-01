# FuelTrack Garnus (Petrol-Record-Manager)

A personal, offline-first Progressive Web App for recording vehicle fuel fill-ups, tracking petrol expenses, monitoring fuel prices, and calculating full-to-full mileage.

Originally built as a simple vanilla JavaScript replacement for keeping petrol notes by hand, modernized to **Vue 3 + Vite + Pinia + Vue Router + IndexedDB + Workbox PWA**.

## Features

- **Dashboard** — Period spending overview (`Month`, `30d`, `6m`, `Year`, `All`) with previous-period comparison, supporting metrics, 6-month spending chart, full-to-full efficiency trend, recent activity ledger, and frequent stations.
- **Add / Edit Fill-up** — Fast entry focused on amount paid, volume, odometer, and date/time, with live bidirectional unit-price calculation, previous odometer reference, full/partial tank toggle, and collapsible optional details (station chips, fuel type, notes).
- **Records** — Chronological fuel logbook with search, date presets (`This Month`, `Last 30 Days`, `This Year`), tank filters, sort order, Cards/Table toggle (with compact mobile rows), pagination, filtered summaries, and full record details modal.
- **Insights** — Dedicated analytics for fuel expenses, unit price history (latest/avg/min/max + trend chart), vehicle efficiency (overall, average leg, best/worst, intervals), and station breakdown.
- **Settings & Data** — Local-first trust indicator, Dark/Light/System themes (dark-first), currency symbol presets or custom symbol, Metric (`km · L`) / Imperial (`mi · gal`) display conversion, `km/L` / `L/100km` / `MPG`, optional single-vehicle details, real storage usage/persistence/backup info, JSON v2 backup & import preview (Merge / Overwrite), RFC 4180 CSV export, sample demo data, separate delete-records / reset-prefs / complete-reset controls, and revisit introduction.
- **First-Launch Onboarding & Legal Pages** — Concise 3-screen versioned onboarding (welcome, full-to-full efficiency, local-first privacy + optional vehicle/unit setup, skippable, skipped automatically for existing/migrated users) plus dedicated `/privacy`, `/data-storage`, `/terms`, and `/about` pages.
- **Offline-first PWA** — Pre-cached production build via Workbox (`vite-plugin-pwa`), install prompts (Android/desktop + iOS Safari instructions), update notifications, and persistent storage requests.
- **Keyboard Shortcuts** — `1` Dashboard, `2` Records, `3` / `n` Add Fill-up, `4` Insights, `5` Settings, `/` focus Records search, `Esc` close dialog.

## Tech Stack

- **Vue 3** (Composition API, `<script setup>`)
- **Vite 6** + **vite-plugin-pwa** (Workbox service worker generation)
- **Vue Router 4** (clean HTML5 history URLs with legacy `#add`/`#records` shortcut redirects)
- **Pinia 3** (state management)
- **IndexedDB** (custom versioned wrapper in `src/services/db.js`, zero extra dependency)
- **Custom CSS** with centralized design tokens (`src/styles/tokens.css`)
- **Lucide Icons** (`lucide-vue-next`)
- **Custom SVG Charts** (no chart library)
- **Vitest** (calculation & migration unit tests)

No backend, authentication, cloud database, or external API is required.

## Project Structure

```text
├── index.html
├── vite.config.js
├── public/icons/                 # PWA icons & Apple touch icon
├── src/
│   ├── main.js                   # App bootstrap
│   ├── App.vue                   # Root layout, modals, toasts, migration notice
│   ├── router/index.js           # History routes + legacy #add/#records shortcut redirects
│   ├── stores/                   # Pinia stores (fuel, settings, ui)
│   ├── services/                 # Pure logic: units, calculator, db, migration, backup
│   ├── composables/              # usePwa, useKeyboardShortcuts
│   ├── components/               # AppShell, modals, SVG charts, empty state, toasts
│   ├── views/                    # Dashboard, Records, AddFillup, Insights, Settings
│   └── styles/                   # tokens.css, main.css
└── tests/                        # Vitest unit tests (calculator, backup, migration)
```

## Development

```bash
npm install
npm run dev
```

## Testing

```bash
npm test
```

## Production Build & Preview

```bash
npm run build
npm run preview
```

The built static site is output to `dist/` with root-relative asset paths (`base: '/'`) and clean history URLs (`/records`, `/add`, `/insights`, `/settings`). Configure your static host to fall back unknown routes to `index.html` (e.g., Netlify `_redirects`, Vercel `rewrites`, or Nginx `try_files $uri /index.html;`). If deploying under a subpath, update `base` in `vite.config.js`.

## Data Storage & Legacy Migration

- Records are stored canonically in **kilometres (`km`)** and **litres (`L`)** inside IndexedDB (`fueltrack_db`, v1).
- Switching to **Imperial (`mi · gal`)** converts values for display and CSV export without altering stored records.
- On first launch after upgrading from the legacy vanilla JS version, existing `localStorage` keys are migrated automatically and safely:
  - `petrol_tracker_data`
  - `petrol_tracker_prefs` (read first so legacy imperial values are accurately converted to metric)
  - `fueltrack_records_view_mode`
- Migration is verified before marking complete and leaves original `localStorage` keys intact as a safety fallback.
- JSON v2 backups export `schemaVersion`, `exportedAt`, `units`, `prefs`, `recordsViewMode`, and `records`. Legacy v1 raw-array JSON backups remain importable.

## Browser / PWA Notes

- Service worker registration runs in production builds (`npm run build` / `npm run preview`).
- PWA shortcuts open `/add`, `/records`, and `/insights` directly; legacy `#add`, `#records`, and `#/...` hashes are automatically redirected.
