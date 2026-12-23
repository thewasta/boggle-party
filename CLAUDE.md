# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Boggle Party is a real-time multiplayer Boggle game in Spanish. Players find words by dragging their finger across a letter board. The game features real-time synchronization, instant word validation, and an animated scoring reveal phase.

**Tech Stack:**
- Next.js 16 with App Router and React 19
- TypeScript 5
- Tailwind CSS v4
- Framer Motion for animations
- Socket.io for real-time synchronization (self-hosted WebSocket server)
- In-memory Spanish dictionary (7.9MB) for server-side validation
- Biome for linting and formatting

**Key Architecture:**
- Centralized server with Next.js API routes handling room creation, board generation, and word validation
- Self-hosted Socket.io server for real-time events (player joined/left, game started/ended, word reveals)
- **Shared board per room** (traditional Boggle rules) - all players see the same board and compete to find words
- Server-side validation prevents cheating
- Room state stored in server memory (Map structure)

## Development Commands

**IMPORTANT: Use `pnpm` for all package management - never npm.**

**Toolchain versions are pinned:** Node.js `26.15.0` (`.nvmrc`, `engines`, Dockerfiles pinned by digest) and pnpm `12.29.0` (`packageManager`). `pnpm-workspace.yaml` sets `minimumReleaseAge: 10080`, so pnpm only resolves package versions published at least 7 days ago. Always commit `pnpm-lock.yaml`; images install with `--frozen-lockfile`. For an urgent security fix younger than 7 days, temporarily list it under `minimumReleaseAgeExclude` in `pnpm-workspace.yaml`.

```bash
# Local development (outside Docker)
pnpm dev              # Start development server
pnpm build            # Build for production
pnpm start            # Start production server
pnpm lint             # Run Biome linter
pnpm format           # Format code with Biome

# Database migrations
pnpm migrate          # Run database migrations (uses tsx)

# Package execution (use pnpm exec instead of npx)
pnpm exec tsx <file>  # Execute TypeScript files
pnpm exec <command>   # Run package binaries (instead of npx)
```

**Biome is used for linting and formatting**, not ESLint/Prettier. It automatically organizes imports on save.

## Docker Development

The application runs in Docker containers for local development:

```bash
# Start all services (web + db)
docker compose up -d

# View logs
docker compose logs -f web
docker compose logs -f db

# Stop services
docker compose down

# Restart web service after code changes
docker compose up -d --build web

# Run commands in web container
docker compose exec web pnpm <command>
docker compose exec web pnpm exec tsx src/server/db/migrate.ts

# Access PostgreSQL directly
docker compose exec db psql -U boggle_user -d boggle_party

# Clean slate (remove volumes)
docker compose down -v
```

**Services:**
- `web` - Next.js application on port 3000
- `websocket` - Socket.io server on ports 3001 (HTTP API) and 3002 (WebSocket); built from the repository root with `websocket-server/Dockerfile` so it uses the workspace lockfile
- `db` - PostgreSQL 16 on port 5432

## Package Manager

**ALWAYS use `pnpm`, never npm.**

- **Instead of `npx`**, use `pnpm exec` or `pnpm dlx`
- Example: `pnpm exec tsx file.ts` instead of `npx tsx file.ts`
- In Docker: Always use `docker compose exec web pnpm <command>`

## High-Level Architecture

### Game Flow

1. **Room Creation**: Server generates 6-character room code, creates initial state with host
2. **Waiting Room**: Players join via code, host selects grid size (4×4, 5×5, 6×6) and starts game
3. **Active Game**: Each player gets unique board, 2-4 minute timer depending on grid size, drag-to-select word input
4. **Results Phase**: Sequential reveal of all found words with animated scoring, unique words get ×2 bonus

### Real-Time Events (Socket.io)

Channel: `game-{roomCode}` where `{roomCode}` is the 6-character room code (e.g., `game-JX4XU3`)

WebSocket Server:
- Separate Node.js container running Socket.io
- HTTP API on port 3001 (internal, Next.js → WebSocket)
- WebSocket server on port 3002 (public, Client → WebSocket)
- Events: `player-joined`, `player-left`, `game-started`, `game-ended`, `word-found`, `reveal-word`, `results-complete`, `rematch-requested`

Server Integration:
- `src/server/websocket-client.ts` - HTTP client for emitting events
- `src/server/event-emitter.ts` - Typed event emitters

Client Integration:
- `src/lib/socket.ts` - Socket.io client singleton
- `src/hooks/useSocketRoom.ts` - React hook for room subscriptions

### Database & Persistence (Epic 1 & 2 - Completed)

**PostgreSQL Database:**
- Database: `boggle_party` (PostgreSQL 16)
- Connection pooling configured (max 20 clients)
- **Active game state**: In-memory on server (Map structure) for performance
- **Historical data**: Persisted to database for analytics

**Database Tables:**
- `games` - Game metadata (room_code, grid_size, duration, status, **shared board**, timestamps)
- `game_players` - Players in each game with final scores
- `game_words` - All words found during games with scores and uniqueness
- `schema_migrations` - Migration tracking

**Repository Pattern:**
All database access goes through repository classes in `src/server/db/repositories/`:
- `gamesRepository` - CRUD operations for games
- `playersRepository` - CRUD operations for players
- `wordsRepository` - CRUD operations for words

**Migrations:**
- SQL-based migrations in `src/server/db/migrations/`
- Run with: `pnpm migrate` or `docker compose exec web pnpm migrate`
- Custom migration runner in `src/server/db/migrate.ts`

### Word Validation & Board Generation

**Board Generation System:**
- Uses **specialized Spanish dice** instead of letter frequency formulas
- Dice designed with Spanish letter frequencies in mind
- Each grid size has its own set of dice (16 for 4×4, 25 for 5×5, 36 for 6×6)
- Boards are validated to ensure minimum word count before starting game

**Dice Configuration:**
- Vowel-heavy dice (A, E, I, O, U appear frequently)
- Common consonants (R, L, S, T, D, N)
- Special treatment for **QU** as single unit
- One die per grid size includes **Ñ**

**Server-side:** Spanish dictionary loaded into Trie structure for O(1) prefix lookup, validates adjacency rules (DFS), prevents duplicate submissions

**Dictionary:**
- **Original:** `data/dictionary.json` (636,598 words, 7.9MB)
- **Cleaned:** `data/dictionary_clean.json` (153,894 words, ~2MB) - 76% reduction
- Source: `an-array-of-spanish-words` npm package
- Cleaning script: `scripts/clean-dictionary.js`

**Board Generation Functions:**
- `generateBoard(gridSize)` - Simple random board from dice
- `generateGoodBoard(gridSize)` - Quality-guaranteed board (min 20-40 words, max 100 attempts)
- Returns `{ board, allWords }` with total possible word count

**Word Validation:**
- Trie-based dictionary for efficient prefix checking
- DFS solver with 8-directional movement
- Minimum word length: 3 characters
- Handles QU as two letters in one cell

### Key Data Structures

```typescript
Room = {
  id: string
  code: string              // 6-character room code
  host: string
  players: Map<string, Player>
  gridSize: 4 | 5 | 6
  status: 'waiting' | 'playing' | 'finished'
  startTime?: number
  duration: number          // 120s (4×4), 180s (5×5), 240s (6×6)
}

Player = {
  id: string
  name: string
  avatar: string
  score: number
  foundWords: string[]
}
```

### Spanish Dictionary

Located at `data/dictionary.json` (7.9MB), loaded into server memory on startup. Source: `an-array-of-spanish-words` npm package.

Letter distribution follows Spanish frequency (E, A, O most common; W, K, X rare).

## Environment Variables Required

```env
# Database
POSTGRES_DB=boggle_party
POSTGRES_USER=boggle_user
POSTGRES_PASSWORD=dev_password_change_me
DATABASE_URL=postgresql://boggle_user:dev_password_change_me@db:5432/boggle_party

# WebSocket Server
WS_HTTP_URL=http://websocket:3001
NEXT_PUBLIC_WS_URL=ws://localhost:3002
CORS_ORIGIN=http://localhost:3000
```

## Project Structure

```
src/
├── app/                    # Next.js App Router pages
│   ├── api/               # API routes
│   │   ├── health/        # Health check endpoint
│   │   └── rooms/         # Room management endpoints
│   └── ...
├── components/             # React components
├── hooks/                  # Custom React hooks
│   └── useSocketRoom.ts   # Socket.io subscription hook
├── lib/                    # Shared utilities
│   └── socket.ts          # Socket.io client utilities
├── server/                 # Server-side code
│   ├── db/                # Database layer
│   │   ├── connection.ts   # PostgreSQL connection pool
│   │   ├── schema.ts       # TypeScript schema types
│   │   ├── migrate.ts      # Migration runner
│   │   ├── migrations/     # SQL migration files
│   │   └── repositories/   # Repository pattern
│   ├── board-generator.ts # Spanish Boggle dice & board generation
│   ├── dictionary.ts      # Spanish dictionary + Trie structure
│   ├── solver.ts          # Board solving algorithm (DFS)
│   ├── event-emitter.ts   # Typed Socket.io event emitters
│   ├── websocket-client.ts # WebSocket HTTP client
│   ├── rooms-manager.ts   # In-memory room state management
│   └── types.ts           # Shared TypeScript types
├── types/                  # TypeScript type definitions
└── styles/                 # Global styles (if needed)

websocket-server/          # Self-hosted Socket.io server
├── src/
│   ├── index.ts           # Entry point
│   ├── websocket.ts       # Socket.io server
│   ├── http.ts            # Express HTTP API
│   ├── types.ts           # Event validation schemas
│   └── config.ts          # Configuration
├── Dockerfile             # Container build
└── package.json           # Dependencies

data/
├── dictionary.json         # Spanish words dictionary (636K words, 7.9MB)
└── dictionary_clean.json   # Cleaned dictionary (154K words, ~2MB)

docs/
├── plans/                  # Epic implementation plans
│   ├── 2025-12-29-boggle-party-epics.md
│   ├── 2025-12-29-epic-1-docker-infrastructure.md
│   ├── 2025-12-29-epic-2-database-schema.md
│   └── 2026-01-06-websocket-migration-plan.md
└── technical/              # Technical documentation
    ├── board-generator-architecture.md
    └── dictionary-cleaning-script.md

scripts/
└── clean-dictionary.js     # Dictionary cleaning utility
```

## Important Implementation Notes

- **Grid size determines game duration**: 4×4=2min, 5×5=3min, 6×6=6min
- **Shared board per room** - All players see the same board and compete to find words (traditional Boggle rules)
- **Minimum 2 players required** to start a game
- **Word submission includes path**: Array of {row, col} coordinates to validate adjacency
- **Sequential word reveal**: Server emits `reveal-word` events one by one with 1-2s delay for dramatic effect
- **Touch interaction**: Touch-drag-release to select letters, visual line shows current selection

## Current Implementation Status

**Completed Epics:**
- ✅ **Epic 1: Docker & Infrastructure** - Docker Compose setup with web, websocket, and db services, health check endpoint
- ✅ **Epic 2: Database Schema** - PostgreSQL schema, migrations, and repositories
- ✅ **Epic 3: Room Management System** - In-memory room state, join/leave/start/end game
- ✅ **Epic 4: Dictionary & Word Validation** - Spanish dictionary (636K→154K words), Trie structure, DFS solver
- ✅ **Epic 5: Socket.io Integration** - Self-hosted WebSocket server, real-time events, typed emitters, React hooks
- ✅ **Epic 6: Landing & Waiting Room UI** - Landing page, waiting room with real-time player updates
- ✅ **Epic 7: Active Game Phase** - Interactive game board with drag-to-select, countdown, timer, word validation, and found words list
- ✅ **Epic 8: Results Phase** - Sequential word reveal with animated scoring and final rankings
- ✅ **Epic 9: Polish & Animations** - Visual polish, micro-interactions, accessibility improvements, performance optimizations, error boundaries
- ✅ **Epic 10: Rematch Feature** - Players can stay together after game ends and play again without recreating room

**In Progress:**
- 🔄 **Epic 11: Testing & Deployment** (~60-70% complete) - Vitest unit tests, Playwright E2E tests, deployment config pending

**Recent Improvements:**
- **WebSocket Migration:** Replaced Pusher Channels with self-hosted Socket.io server for real-time events
- **Board Generation:** Migrated from letter frequency formula to specialized Spanish dice
- **Dictionary Cleaning:** Reduced from 636,598 to 153,894 words (~76%) while maintaining quality
- **Quality Guaranteed Boards:** Boards validated for minimum word count (20-40 depending on grid size)
- **Landing Page:** Playful design with warm cream background (#FDF8F3), gradient titles, decorative floating letters
- **Waiting Room:** Real-time Socket.io integration, host controls (grid selector, start game), high-contrast indigo theme
- **Active Game:** Drag-to-select word input, 3-2-1 countdown overlay, synchronized timer, visual path rendering, validation feedback
- **Results Phase:** Animated word reveal with staggered delays, score animations, podium with bouncing trophy
- **Animations:** Framer Motion integration for smooth transitions, hover states, and micro-interactions
- **Accessibility:** ARIA labels, skip links, focus traps, keyboard navigation support
- **Performance:** React Compiler enabled, lazy loading, optimized Docker build
- **Rematch Feature:** Host can trigger "Jugar otra vez" to reset room and return to waiting room together with all players
- **Testing Infrastructure:** Vitest unit tests (26+ files), Playwright E2E tests (14 tests), coverage for core game flows

**Next Epic:**
- Ready for production deployment

See `docs/plans/2025-12-29-boggle-party-epics.md` for full project roadmap.

## Path Aliases

`@/*` maps to `./src/*` - use this for imports (e.g., `@/components/GameBoard`)

## React Compiler

The project uses React Compiler (`reactCompiler: true` in next.config.ts) - optimize for automatic memoization.

## Epic 9 Features: Polish & Animations

### Animation Components (Framer Motion)

**Core Animation Components:**
- `AnimatedButton` - Base button with hover/tap animations (src/components/ui/AnimatedButton.tsx)
- `PageTransition` - Page transition wrapper with fade/slide effects
- `ValidationFeedback` - Success/error feedback animations with shake effects
- `ScoreAnimation` - Score change animations with unique bonus indicator
- `CopyFeedback` - Copy success feedback with checkmark animation

**Game-Specific Animations:**
- `WordPath` - Animated SVG line showing word selection path
- `FloatingLetters` - Background decoration letters on landing page
- `PlayerAvatar` - Animated player avatars with spin entrance effects
- `WordReveal` - Staggered word reveal with scale/fade animations
- `FinalRanking` - Podium animations with bouncing trophy

### Accessibility Features

**Keyboard Navigation:**
- Skip link allows jumping to main content
- Focus traps for modal dialogs
- Logical tab order through interactive elements
- ARIA labels and roles throughout

**Screen Reader Support:**
- Game state announcements
- Word validation feedback
- Player join/leave announcements
- Results reading order

### Performance Optimizations

**Build Configuration:**
- React Compiler enabled for automatic memoization
- Package import optimization for framer-motion
- Console removal in production builds
- SWC minification
- Multi-stage Docker build with standalone output

**Lazy Loading:**
- `LazyImage` component with loading skeleton
- Image format optimization (WebP/AVIF)

### Error Handling

**Error Boundaries:**
- `ErrorBoundary` class component wrapping the app
- `ErrorMessage` with animated error display
- Graceful fallbacks and retry mechanisms

## Database Development Workflow

**Running Migrations:**
```bash
# Inside Docker container
docker compose exec web pnpm migrate

# Or via psql directly
docker compose exec db psql -U boggle_user -d boggle_party -f - < src/server/db/migrations/001_initial_schema.sql

# Check migration status
docker compose exec db psql -U boggle_user -d boggle_party -c "SELECT * FROM schema_migrations;"
```

**Direct Database Access:**
```bash
# Access psql shell
docker compose exec db psql -U boggle_user -d boggle_party

# List tables
\dt

# Describe table
\d games

# Run query and exit
docker compose exec db psql -U boggle_user -d boggle_party -c "SELECT * FROM games LIMIT 5;"
```

**Repository Usage:**
```typescript
import { gamesRepository, playersRepository, wordsRepository } from '@/server/db/repositories';

// Create a game
const game = await gamesRepository.create({
  room_code: 'ABC123',
  grid_size: 4,
  duration: 120,
  status: 'waiting',
});

// Add players
const player = await playersRepository.create({
  game_id: game.id,
  player_name: 'Alice',
  avatar: '🎮',
});

// Record found words
await wordsRepository.create({
  game_id: game.id,
  player_id: player.id,
  word: 'HOLA',
  score: 4,
  is_unique: true,
});
```

**Note:** Active game room state is managed in-memory (server-side Map). The database is only for historical records and analytics after games complete.

## Board Generation & Dictionary Workflow

### Dictionary Cleaning

To regenerate the cleaned dictionary from the original:

```bash
# Run cleaning script (outside Docker)
node scripts/clean-dictionary.js

# Output: data/dictionary_clean.json
# Expected: ~153K words (76% reduction from 636K)
```

**The cleaning script applies:**
- Length filter (3-8 characters)
- Spanish-specific rules (Q always with U)
- Rare verb endings removal
- Technical prefix/suffix filtering
- Consonant pattern validation
- Frequency scoring (threshold: 10)

### Board Generation Usage

```typescript
import { generateBoard, generateGoodBoard } from '@/server/board-generator';

// Simple random board (fast)
const board = generateBoard(4); // 4x4 grid
// Returns: string[][] (e.g., [['A', 'R', 'T', 'S'], ...])

// Quality-guaranteed board (recommended)
const { board, allWords } = await generateGoodBoard(5);
// Returns: { board: string[][], allWords: string[] }
// Ensures: min 40 words, max 100 generation attempts
```

### Board Solving

```typescript
import { solveBoard } from '@/server/solver';
import { buildTrie, getDictionary } from '@/server/dictionary';

// Load dictionary and build Trie
const dictSet = await getDictionary();
const trieRoot = buildTrie(dictSet);

// Solve a board
const result = solveBoard(board, trieRoot);
// Returns: { words: string[], maxLen: number }
```

### Dice Configuration

Spanish dice are defined in `src/server/board-generator.ts`:

```typescript
// 4x4 = 16 dice, 5x5 = 25 dice, 6x6 = 36 dice
export const SPANISH_BOGGLE_DICE_4x4 = [
  ['A', 'E', 'O', 'I', 'U', 'N'],
  ['R', 'L', 'S', 'T', 'D', 'N'],
  ['QU', 'E', 'I', 'A', 'O', 'U'],
  // ... 13 more dice
];
```

## Testing Workflow

The project uses Vitest for unit/integration tests and Playwright for E2E tests.

### Unit/Integration Tests (Vitest)

```bash
# Run all tests
pnpm test

# Run tests in watch mode
pnpm test --watch

# Run tests with coverage
pnpm test --coverage

# Run specific test file
pnpm test src/server/__tests__/rooms-manager.test.ts
```

**Test Structure:**
- `src/server/__tests__/` - Server-side unit/integration tests
- `src/app/api/**/__tests__/` - API route tests
- `src/components/**/__tests__/` - Component tests

### E2E Tests (Playwright)

```bash
# Run all E2E tests (headless)
pnpm test:e2e

# Run E2E tests with UI
pnpm test:e2e:ui

# Run E2E tests in headed mode (visible browser)
pnpm test:e2e:headed

# Run specific test file
pnpm exec playwright test e2e/game-flow.spec.ts
```

**E2E Test Suites:**
- `e2e/game-flow.spec.ts` - Full game loop, room validation, host controls
- `e2e/multiplayer.spec.ts` - Multi-player scenarios, real-time sync
- `e2e/mobile.spec.ts` - Mobile viewport, touch interactions

**E2E Test Requirements:**
- Tests run on `http://localhost:3322` (configured in `playwright.config.ts`)
- Uses `pnpm dev:test` script to start dev server on port 3322
- Requires `.env.test` file with test environment variables

### Test Coverage

Current coverage (Epic 11, ~60-70% complete):
- ✅ RoomsManager: creation, joining, leaving, game state
- ✅ Word validation: dictionary lookup, adjacency checking
- ✅ Board generation: Spanish dice, quality validation
- ✅ API routes: rooms, games, words, results
- ✅ Database: repository integration tests
- ✅ WebSocket: event emission (mocked)
- ⏳ Load testing: pending
- ⏳ Code coverage reporting: pending