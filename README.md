# LLMAP

Prompt-first nearby place discovery app.

## Stack

- Mobile: Expo (React Native + Expo Router), NativeWind (Tailwind), shadcn-style component primitives, TanStack Query + persisted cache, MapLibre React Native
- API: Bun + Hono + Zod
- Data source: OpenStreetMap (Nominatim + Overpass)
- Shared types: workspace package with Zod schemas

## Monorepo layout

- `apps/mobile` React Native app
- `apps/api` Bun API
- `packages/shared` shared contracts and schemas

## Quick start

0. Install Bun (required for API runtime): [bun.sh](https://bun.sh)

1. Install dependencies:

```bash
npm install
```

2. Configure env files:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env
```

3. Run backend:

```bash
npm run dev:api
```

4. Run mobile app:

```bash
npm run dev:mobile
```

## Prompt search behavior

- Prompt is parsed for category and optional location phrase (`in`, `near`, `around`)
- If location phrase exists, API geocodes it via Nominatim
- Otherwise API uses user device coordinates (sent by app)
- API searches Overpass for matching places and ranks with prompt terms

## Notes

- For physical devices, set `EXPO_PUBLIC_API_URL` to your machine LAN IP (for example `http://192.168.1.25:8787`).
- Add `OSM_CONTACT` in `apps/api/.env` so requests include a contact in `User-Agent`.
- API includes a built-in fixed-window limiter for `/search`:
  - `SEARCH_RATE_LIMIT_MAX` (default `40`)
  - `SEARCH_RATE_LIMIT_WINDOW_MS` (default `60000`)
- MapLibre is a native module. Build a dev client after dependency changes:

```bash
npx expo prebuild --project-dir apps/mobile
npm run ios -w @llmap/mobile
# or
npm run android -w @llmap/mobile
```

- Expo Go will not load MapLibre; use the dev build.
