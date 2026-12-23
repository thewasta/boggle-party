# deps-node26 — Unify Node 26 runtime, pin pnpm, security patches and dependency upgrades

Branch `chore/deps-node26`. Release-age cutoff: only versions published at least 7 days before resolution (2026-12-16T13:17Z at start).
Workers read until `## Log`.

## Specs

- S1 (runtime): "Vamos unifiar Node para ambas imagenes y pnpm fijado, si es necesario incluyamos le lock al commit para evitar que se descarguen otras versiones."
- S2 (updates): "También aplicar los parches de seguridad y actualizar las dependencias. En general vamos a actualizar a la versión más reciente y compatible posible. Por poner un ejemplo, node su versión 24 ya está disponible pero nanoid solo tiene hasta node 23 pues mientras sea compatible y seguro nos mantenemos en la 23 y actualizados nanoid a su versión más reciente disponible."
- S3 (release age): "IMPORTANTE. No vamos a actualizar a una versión que no lleve por lo menos 1 semana ya publicada. Para evitar así que si el día de hoy se publicó alguna versión, evitar que esa este vulnerable."
- S4 (scope): "Vamos hacer los 5 puntos que has propuesto." — the 5 points: (1) runtime: unify Node, pnpm pinned, websocket built from workspace root with lockfile and without devDependencies, `engines` + `.nvmrc`; (2) security patches: minor/patch updates; (3) websocket zod 3 → 4; (4) test stack: vitest 5, jsdom, testing-library; (5) UI deps: framer-motion and lucide, separately, with visual check.
- S5 (docker): "Si necesitas que levante Docker, pídemelo antes de iniciar y así podemos probar todo el build de la imagen."
- S6 (decision): Node line = "Node 26.15.0 (LTS activa)".

## Tasks

- T1 [S1,S3,S5,S6] runtime: Node 26.15.0-alpine pinned by digest in all Dockerfiles; pnpm pinned (packageManager + images); websocket image built from root with frozen lockfile and prod deps only; `engines` + `.nvmrc`; `minimumReleaseAge` in pnpm-workspace.yaml; @types/node 26. Risk item 5. — commit: cde1522 + 9746f29 (review advisories) — DONE
- T2 [S2,S3] security patches + minor/patch updates in both packages (next, react, pg, socket.io, tailwind, biome, playwright, …) plus small majors (nanoid 6, dotenv 18, dotenv-cli). — commit: (see git log "chore(deps): apply security patches") — DONE
- T3 [S2,S3,S4] websocket majors: zod 3 → 4, express 4 → 5 (+@types/express 5), tsup 9. — commit: pending
- T4 [S2,S3,S4] test stack: vitest 5, @vitest/ui 5, @vitejs/plugin-react 6, jsdom 31, @testing-library/jest-dom 8. — commit: pending
- T5 [S2,S3,S4] UI deps: framer-motion 15, lucide-react 1.x; visual check. — commit: pending
- T6 [S2,S3] typescript: newest compatible major (7 → 6 → 5 fallback by build evidence). — commit: pending

## Log

- L1 (user, original request): "Vamos unifiar Node para ambas imagenes y pnpm fijado, si es necesario incluyamos le lock al commit para evitar que se descarguen otras versiones.
También aplicar los parches de seguridad y actualizar las dependencias. En general vamos a actualizar a la versión más reciente y compatible posible. Por poner un ejemplo, node su versión 24 ya está disponible pero nanoid solo tiene hasta node 23 pues mientras sea compatible y seguro nos mantenemos en la 23 y actualizados nanoid a su versión más reciente disponible.

IMPORTANTE. No vamos a actualizar a una versión que no lleve por lo menos 1 semana ya publicada. Para evitar así que si el día de hoy se publicó alguna versión, evitar que esa este vulnerable.

Vamos hacer los 5 puntos que has propuesto.

Si necesitas que levante Docker, pídemelo antes de iniciar y así podemos probar todo el build de la imagen."
- L2 (decision): Node 26 is Active LTS since 2026-10-28 (24 is maintenance). User chose "Node 26.15.0 (LTS activa)". 26.15.1 (2026-12-17) excluded by S3.
- L3 (decision): Docker is not available in WSL; user chose "Lo habilito ahora". Image builds wait for the user's signal.
- L4 (evidence): candidates at cutoff: pnpm 12.29.0, next 16.5.2, lucide-react 1.93.0, biome 2.6.11, playwright 1.66.0, @vitejs/plugin-react 6.3.1, typescript 7.0.2 (6.0.3 / 5.9.3 fallbacks), express 5.3.0, zod 4.6.7, nanoid 6.0.2 (engines ^22 || ^24 || >=26), jsdom 31.3.0, vitest 5.1.2, tsup 9.0.0, framer-motion 15.0.3, node:26.15.0-alpine sha256:df75aada7d777a1df91caffb68473c444bd6c9704280d878e6d66b4f638a58d3.
- L5 (evidence T1): Node 26.15.0 tarball verified against SHASUMS256; pnpm 12.29.0. `pnpm install --frozen-lockfile` OK; `pnpm build` (Next) exit 0 on Node 26; websocket `pnpm deploy --prod` ships only express/socket.io/zod and `/health` answers `{"status":"healthy",...}` on Node 26. Vitest on Node 26: 12 failed / 336 passed / 18 skipped (20 files failed) — baseline comparison vs Node 24 pending. `pnpm lint` fails with 227 errors (mostly pre-existing formatting/import order; baseline pending).
- L6 (decision): websocket image now builds from repo root (`-f websocket-server/Dockerfile .`), `pnpm deploy --prod` for runtime deps; `USER node` hardening deliberately NOT added (out of agreed scope, proposed separately). Historical plan docs under docs/ left untouched; COOLIFY.md and CLAUDE.md updated.
- L7 (evidence T3 prep): characterization tests `websocket-server/test/http.test.ts` (node:test via tsx) pass 8/8 on express 4 + zod 3.
- L8 (user): "Vamos a anotar esas dos mejoras para los tests que has mencionado. Me parece demasiado excesivo el tiempo que nos toman los tests para un proyecto tan 'pequeño'."
- L9 (follow-up backlog, out of this feature's scope; vitest takes ~11 min per run: 270 s tests + 77 s jsdom environment, tests with 30 s / 60 s timeouts loading the full 154K dictionary and solving boards):
  - F1: split integration tests (DB + full dictionary/board solving) into a separate vitest project/script (`test:integration`) so `pnpm test` stays fast.
  - F2: make Postgres-dependent tests (`src/server/db/__tests__/repositories.integration.test.ts`, `src/server/__tests__/rooms-manager.unit.test.ts`, `src/app/api/rooms/[code]/results/__tests__/route.test.ts`) skip cleanly when no DB is reachable instead of waiting for timeouts.
- L10 (evidence T1): full vitest on Node 24.24.0 vs Node 26.15.0 over the same tree: identical results (files 198, pass 336, fail 12, skip 18); `diff` of failing tests is empty → failures are pre-existing, Node 26 adds none. Lint baseline at HEAD: 239 errors vs 227 with T1 → pre-existing.
- L11 (finding, feeds F1): vitest collects a full project copy under `.pnpm-store/v10/projects/<hash>/` (747 MB, root-owned, created 2025-12-29 by the dev container writing its pnpm store into the bind-mounted /app), so every test runs twice; it also collects Playwright `e2e/*.spec.ts`. F0: exclude `.pnpm-store/**` and `e2e/**` in vitest.config.ts and delete the root-owned `.pnpm-store` (needs sudo; user action). Websocket node:test files are excluded from vitest as part of T3 (they would otherwise fail with "No test suite found").
- L12 (evidence T1, Docker 29.7.2): all three images build from repo root. boggle-ws node v26.15.0, 66.7 MB, node_modules = express/socket.io/zod only, `/health` healthy. boggle-web node v26.15.0, 140 MB, `GET /` 200, ready in 123 ms, `/api/health` degraded (no DB in the smoke test, expected). boggle-dev node v26.15.0, pnpm 12.29.0, `--frozen-lockfile` install OK.
- L13 (evidence T1 review): native review lineage review-358c97e62e9bb76d approved and acknowledged (lenses risk/resilience/reliability). Advisories R3 (nested websocket env files and logs not excluded by the root-anchored .dockerignore), R4-001 (document the minimumReleaseAgeExclude emergency path), R4-002 (call out the root build context in COOLIFY.md setup) addressed in a follow-up commit. Independent verifier: S1/S3/S5/S6 met, no blockers.
- L14 (user): "En Coolify, el deploy se hace con `docker-compose.prod.yml` no con el Dockerfile." → no Coolify reconfiguration needed: docker-compose.prod.yml already builds the websocket with `context: .` and `dockerfile: websocket-server/Dockerfile` (verified by `docker compose config --quiet`). The COOLIFY.md Option C note only applies to a standalone Dockerfile resource.
- L15 (evidence T2, worker my07fry4-2-anlz + parent): direct bumps pinned exactly, all published <= now-7d: next 16.5.2, react/react-dom 19.3.1, pg 8.23.1, socket.io(-client) 4.8.4, tailwind-merge 3.7.3, zod (root) 4.6.7, clsx 2.1.1, nanoid 6.0.2, dotenv 18.0.10, biome 2.6.11, playwright 1.66.0, tailwindcss + @tailwindcss/postcss 4.3.5, @testing-library/react 16.3.3, @types/pg 8.23.1, @types/react 19.3.4, @types/react-dom 19.3.0, dotenv-cli 11.1.0, tsx 4.23.16. Lockfile-only transitive refresh (cross-spawn, browserslist, postcss, engine.io, socket.io-parser, ws, …; parent added engine.io-client 6.6.9 + socket.io-adapter 2.5.9 → ws 8.23.3, no overrides needed). `biome migrate` → schema 2.6.11, `preset: "recommended"`. Fixed pre-existing broken imports in src/server/__tests__/predefined-board-validation.integration.test.ts (`../../` → `../`); Next 16.5.2 type-checks them during build. Audit: 108 (today's DB: 8L/42M/50H/8C) → 29 (2L/14M/10H/3C); every remaining high/critical comes via T3 (express, ws zod, tsup→rollup) or T4 (vitest, vite, jsdom). Vitest (excluding .pnpm-store, e2e, websocket-server): 0 new failures vs baseline; predefined-board-validation suite now passes. Lint 227 → 267: biome 2.6 now also checks .md and .svg files; no new .ts/.tsx error.
- L16 (T2 review): lineage review-f2bfe1f89b8398df approved. R1-001 (express/zod advisories) → T3/T4. R3-001: biome.json now excludes `**/*.md` and `**/*.svg`, restoring the pre-2.6 lint scope (lint 267 → 226, baseline 227). R3-002: nanoid room-code format already pinned by `src/server/__tests__/rooms-manager.test.ts:40` (`/^[A-Z0-9]{6}$/`, passing); dotenv is only used by vitest.setup.ts (no runtime contract) → no new tests.
