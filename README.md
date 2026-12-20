# Pulse — DevOps Environment Dashboard

A small React + Vite frontend with an Express server for CI/CD deployment practice.

## Requirements
- Node.js 18 or newer
- npm

## Run locally (development)
```bash
npm install
npm run dev
```
Vite prints the local development URL. The frontend health request expects the Express server, so for a complete local test use the production steps below.

## Build and run the production app
```bash
npm install
VITE_APP_ENV=DEV npm run build
APP_ENV=DEV npm start
```
Open `http://localhost:3000`. Test the health endpoint:
```bash
curl http://localhost:3000/health
```

For QA:
```bash
VITE_APP_ENV=QA npm run build
APP_ENV=QA npm start
```

For PROD:
```bash
VITE_APP_ENV=PROD npm run build
APP_ENV=PROD npm start
```

**Important:** `VITE_APP_ENV` is embedded into the frontend at build time. `APP_ENV` is read by the Express server at runtime. Set both consistently for each environment.

## Useful scripts
- `npm run dev` — Vite development server
- `npm run build` — creates the production frontend in `dist/`
- `npm start` — Express serves `dist/` and exposes `/health`

The Express server listens on `0.0.0.0` and defaults to port `3000`.
