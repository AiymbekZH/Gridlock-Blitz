# GRIDLOCK BLITZ — 90s Tactical Node Conquest

![Gridlock Blitz Cover](docs/cover.png)

**Play Live in Browser (itch.io):** **[https://aiymbekzh.itch.io/gridlock-blitz](https://aiymbekzh.itch.io/gridlock-blitz)**

**Gridlock Blitz** is a fast-paced, 90-second real-time strategy (RTS) node-conquest web game engineered for instant browser play across 144 Hz desktop monitors and one-handed mobile touchscreens.

Built around a tactile **Wargame Cartography & Industrial Hardware** aesthetic (**Signal Vermilion** vs. **Baltic Steel**), zero external audio/image runtime dependencies, a deterministic 20 Hz simulation core (`src/core`), procedural Web Audio synthesis (`src/audio`), and dual-mode 1v1 multiplayer (**WebRTC P2P** for static itch.io/Vercel deployments + a dedicated authoritative **Node/WebSocket** room server in `/server`).

---

## Core Tactical Mechanics

Every match runs on a strict **90.0-second** combat clock:

- **Knockout or Territory Dominance:** Eliminate all enemy nodes and in-flight squadrons for an instant **Knockout Victory**, or hold the highest combined **Territory + Force Score** when the clock hits `00:00`.
- **Final 20s Overdrive (`1.75x`):** At `00:20` remaining, **Overdrive** engages across the sector—accelerating all node troop generation by **1.75x** and transit velocity by **1.15x** to force decisive endgame clashes.
- **Mid-Lane Squadron Interception:** Opposing troop squadrons traveling head-on along the same lane collide mid-transit in `1:1` combat, allowing skilled commanders to intercept enemy surges before they strike vulnerable nodes.
- **Multi-Node Swipe & Smart Corridor Routing:** Swipe across multiple friendly nodes in a single drag gesture and release on any target. Frontline nodes strike adjacent targets directly while interior backline nodes automatically stream reserves forward along your friendly supply network.

### Node Archetypes

| Archetype | Cap | Base Prod | Special Tactical Property |
| :--- | :---: | :---: | :--- |
| **Command Core (`HQ`)** | `120` | `+2.10/s` | High-capacity faction anchor with `1.10x` inherent hull armor. |
| **Bastion Choke (`FORTRESS`)** | `110` | `+0.65/s` | **`1.45x` Defensive Multiplier** — absorbs 45% more incoming attackers, creating true frontline choke points. |
| **Munitions Forge (`FORGE`)** | `85` | `+1.15/s` | **Supply Aura** — boosts troop generation by **`+25%`** for all directly connected friendly nodes. |
| **Vector Relay (`RELAY`)** | `70` | `+0.85/s` | **Transit Accelerator** — boosts outbound squadron speed by **`+45%`** for itself and connected friendly nodes. |
| **Tactical Outpost (`OUTPOST`)** | `65` | `+0.90/s` | Balanced territorial node. Dormant (`0/s`) while Neutral; requires an initial garrison investment to claim. |

---

## Controls (Desktop & One-Hand Mobile)

- **Click / Tap & Drag (or Multi-Node Swipe):** Drag across one or more friendly nodes and release on a target node to dispatch **50%** of stationed troops (`50% SPLIT`).
- **100% Blitz Surge (`All-In`):** Commit full garrison strength (leaving `1` holding unit) via any of:
  - Toggling **`100% SURGE`** on the bottom tactical bar (ideal for one-thumb mobile play)
  - **Double-clicking / Double-tapping** a target node
  - **Right-click dragging** or holding **`Shift`** on Desktop
- **Select All Friendly Nodes:** Press **`A`** / **`Space`**, double-tap any friendly node, or tap **`ALL NODES [A]`**.
- **Toggle Split / Surge Mode:** Press **`S`** or **`Tab`**.
- **Live Simulation Telemetry Overlay:** Press **`F3`** or **`T`** (or click the telemetry icon in the top-right HUD).
- **Responsive Orientation Projection:** Automatically projects the canonical `1.6 : 1.0` arena horizontally on Desktop/Landscape and rotates `90°` cleanly on Mobile Portrait viewports (placing your Command Core at the bottom under your thumb with zero aspect distortion).

---

## Game Modes

1. **Instant Solo Blitz vs. Tactical AI:**
   - **3 Heuristic AI Profiles:**
     - `RECRUIT`: Measured single-lane expansion and opportunistic neutral captures.
     - `TACTICIAN`: Prioritizes Forge/Relay hubs, respects `1.45x` Fortress armor math, pre-emptively reinforces threatened choke points, and coordinates 2-node pincer strikes.
     - `OVERLORD`: High-APM commander that projects incoming transit threats, stages backline supply chains via BFS routing, intercepts enemy streams mid-lane, and executes 4-node `100% SURGE` knockouts.
   - **5 Handcrafted Symmetric Sectors** (*Iron Corridor*, *The Crucible*, *Shattered Bulwark*, *Twin Spires*, *Blackout Grid*) + a **Seeded Procedural Symmetric Sector Generator** enforcing 180° rotational symmetry, strict lane planarity (zero crossing edges), and guaranteed graph connectivity.
2. **Live 1v1 Multiplayer Rooms (4-Character Room Code):**
   - Create a room to generate a 4-character tactical callsign (e.g., `K7X4`) and shareable `?room=K7X4` deep-link invite URL.
   - **Dual-Mode Networking (`AUTO` / `WS` / `P2P`):**
     - Automatically connects to the authoritative 20 Hz WebSocket room server (`/ws`) when available.
     - Seamlessly falls back to **WebRTC P2P** (via PeerJS + public STUN) when hosted statically on Vercel, itch.io, or GitHub Pages—requiring zero backend setup for cross-device 1v1 matches.
3. **AI Playtest Arena & Headless Balance Simulator:**
   - Spectate autonomous Bot-vs-Bot battles live at `1x`, `2x`, `4x`, or `8x` speed with real-time APM and tick telemetry, or execute a **20-Match Headless Balance Tournament** directly in the UI or via CLI (`npm run playtest`) in `< 100ms`.

---

## Architecture

```text
Gridlock Blitz/
├── src/
│   ├── core/                  # Pure TypeScript deterministic 20Hz engine (zero DOM/Canvas deps)
│   │   ├── types.ts           # Archetype specs, simulation constants, state & telemetry schemas
│   │   ├── rng.ts             # Mulberry32 deterministic PRNG & FNV-1a seed hashing
│   │   ├── maps.ts            # 5 handcrafted sectors + planar 180°-symmetric procedural generator
│   │   ├── engine.ts          # Fixed-timestep simulation, Dijkstra friendly-corridor routing, clashes
│   │   ├── ai.ts              # Recruit / Tactician / Overlord heuristic AI controller
│   │   └── headless.ts        # High-speed headless match & batch tournament runner
│   ├── renderer/
│   │   └── battlefieldRenderer.ts  # High-DPI 144Hz interpolated Canvas renderer, particles & shake
│   ├── audio/
│   │   └── soundEngine.ts     # Native Web Audio API tactical synthesizer (zero external audio files)
│   ├── network/
│   │   ├── protocol.ts        # Shared 1v1 room & state-sync wire protocol
│   │   └── multiplayerClient.ts    # Unified Authoritative WS + WebRTC P2P transport client
│   ├── components/            # Command-deck overlays, HUD, SVG mini-map & post-match trajectory chart
│   └── styles/
│       └── commandDeck.css    # Tactile obsidian-glass hardware styling & responsive mobile rules
├── server/
│   ├── roomHub.ts             # Authoritative 20Hz Node/WebSocket 1v1 room coordinator
│   └── index.ts               # Standalone production WebSocket room server
├── scripts/
│   └── playtest.ts            # CLI headless AI balance & procedural map verification runner
└── tests/
    ├── core.test.ts           # Deterministic mechanics, map symmetry/planarity & AI tier tests
    ├── server.test.ts         # End-to-end authoritative WebSocket 1v1 room & dispatch test
    └── ui-integration.test.tsx # Full UI, Canvas landscape/portrait, pointer & Web Audio tests
```

---

## Local Development & Verification

### Prerequisites
- **Node.js** `>= 20` and **npm**

### Commands

```bash
# Install dependencies
npm install

# Start Vite dev server (includes integrated authoritative /ws multiplayer plugin on port 5190)
npm run dev

# Run TypeScript strict typecheck
npm run typecheck

# Run automated unit, authoritative server, and UI/Canvas integration tests (Vitest)
npm test

# Run 60-match CLI headless AI balance tournament across all maps
npm run playtest

# Build optimized production static bundle into /dist
npm run build

# Optional: Run dedicated standalone authoritative WebSocket server (default port 8787)
npm run server
```

---

## Deployment

### itch.io HTML5 Embed (Sandboxed Iframe Ready)
The Vite configuration uses `base: './'`, outputs `index.html` directly at the root of `dist/`, sizes the viewport fluidly to `100vw x 100vh` (`overflow: hidden`) with compact `960x540` embed adaptation, and wraps all browser storage access in [safeStorage.ts](src/utils/safeStorage.ts) with an in-memory fallback so strict third-party cookie / sandboxed iframe policies never crash the game.

```bash
# Build production bundle and package POSIX-safe gridlock-blitz-itch.zip in one command:
npm run build:itch
```
Upload `gridlock-blitz-itch.zip` to **itch.io** (`Kind of project: HTML`, check *"This file will be played in the browser"*, recommended embed viewport `960 × 540` or `1024 × 576` with *Fullscreen button* and *Mobile friendly* enabled).

### Static Hosting (Vercel / Netlify / GitHub Pages)
1. Deploy the repository directly to **Vercel** (`vercel.json` is pre-configured) or any static host serving `dist/`.
2. Solo Blitz, AI Playtest Lab, and **1v1 Multiplayer Rooms** work immediately on pure static hosting via the built-in **WebRTC P2P** transport (`AUTO` mode detects static hosts like `*.itch.zone`, `*.vercel.app`, and `*.github.io` and establishes direct WebRTC DataChannels keyed by the 4-character room code).

### Dedicated Authoritative Multiplayer Server (Optional)
1. Deploy `npm run server` (`server/index.ts`) on any Node host (Fly.io, Render, Railway, VPS).
2. Set `VITE_WS_URL=wss://your-server-domain.example/ws` when building the frontend so `AUTO` transport routes 1v1 rooms through your dedicated 20 Hz authoritative server.
