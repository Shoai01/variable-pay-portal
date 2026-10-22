# Frontend

React + Vite + JavaScript (ES modules, `.js`/`.jsx`; ESLint + Prettier). See `../docs/ARCHITECTURE.md` and `../docs/UI_DESIGN_SYSTEM.md`.

- `src/features/<name>/{components,hooks,api}` one folder per feature
- `src/components/ui` and `src/components/data-table` shared, accessible components
- `src/lib/api`, `src/lib/auth` API client and auth helpers (guards are UX only; the backend enforces access)
- `src/styles` centralized design tokens

Status: structure only. Nothing is scaffolded yet.
