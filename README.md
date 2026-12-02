# Daily Boss Blitz

A vibrant 1930s cartoon / Cuphead-inspired 2D horizontal shoot-'em-up web game built for the **Reddit Hackathon (Devvit Web)** using **React, TypeScript, Tailwind CSS, and HTML5 Canvas 2D**.

---

## Features

- **1930s Cartoon Arcade Visuals**: `960x540` virtual 16:9 Canvas 2D renderer scaled cleanly for desktop and mobile Reddit iframes, featuring bold dark ink outlines, themed multi-layer parallax backgrounds, hit-flashes, screen shake, particle effects, and pulsing boss weak points.
- **Two Competitive Game Modes**:
  - **Boss Hunt (Slay Mode)**: Battle a finite-HP daily boss, dodge segmented pillars, spinning blades, and telegraphed beams, and compete for the fastest knockout clear time.
  - **Endless Fury (Score Mode)**: Face an **immortal** boss whose speed and obstacle cadence escalate every 15 seconds. Deal maximum total damage before losing all 3 HP.
- **Deterministic 7-Boss Daily Rotation (Zero Weekly Repeats)**:
  - Computes the current UTC ISO-8601 week (`YYYY-Www`) and day index (`0=Mon` to `6=Sun`).
  - Seeds a Mulberry32 PRNG via FNV-1a hash of the ISO week and Fisher-Yates shuffles all 7 bosses, guaranteeing every boss appears exactly once per week with a live UTC reset countdown.
  - Includes a **Dev** toggle button (in development mode) to preview and play any of the 7 bosses immediately.
- **Procedural Web Audio Retro SFX**: Zero-dependency Web Audio API synthesizer for shooting, hits, weak-point crits, block shatters, player damage, Super Ready fanfare, Super Mega-Beam blasts, boss defeat, and game over.
- **Leaderboard & Anti-Cheat Architecture**: Clean `LeaderboardService` contract (`getDaily`, `getLeaderboard`, `submitScore`) backed by a working `localStorage` mock + seeded Redditors and server-parity DPS / clear-time validation, ready to wire into **Supabase** or **Devvit Express + Redis**.

---

## The 7 Daily Bosses

| # | Boss | Title | Theme |
|---|---|---|---|
| 1 | **Pharaoh Pillar** | Sovereign of Shifting Sands | Sunlit Dune Ruins |
| 2 | **Baron von Zeppelin** | Ace of the Brass Skies | Crimson Cloud Armada |
| 3 | **Prof. Tick-Tock** | Grand Horologist of Doom | Victorian Belfry Sky |
| 4 | **El Saguaro Kid** | Outlaw of Red Rock Canyon | Red Rock Badlands |
| 5 | **Maestro Kraken** | Phantom of the Brass Deep | Midnight Jazz Harbor |
| 6 | **Chef Vesuvio** | Maestro of the Magma Kitchen | Caldera Kitchen |
| 7 | **Monsieur Lune** | Trickster of the Velvet Sky | Starlight Big-Top |

---

## Controls

- **Move (Desktop)**: `W A S D` or `Arrow Keys` (smooth 8-directional flight)
- **Move (Mobile / Mouse)**: Touch-drag or click-drag directly on the canvas (with comfortable thumb offset on touch screens)
- **Fire**: Auto-fire enabled during flight (`Space` also supported)
- **Super Blast (5-Segment Meter)**: `Shift`, `E`, or tap the on-screen **SUPER BLAST** button when fully charged
- **Pause**: `Esc` or `P`

---

## Project Structure

```text
src/
├── game/
│   ├── types.ts            # Entities, boss configs, modes, HUD snapshots & API contracts
│   ├── dailyScheduler.ts   # Deterministic UTC ISO-week non-repeating 7-boss scheduler
│   ├── bosses.ts           # Data-driven configs & palettes for all 7 bosses
│   ├── audio.ts            # Procedural Web Audio API retro SFX synthesizer
│   ├── renderer.ts         # 1930s cartoon Canvas 2D renderer & parallax engine
│   └── engine.ts           # Fixed-timestep 60fps loop, object pools & collision system
├── services/
│   └── leaderboard.ts      # LeaderboardService interface, LocalMock & API client + anti-cheat
├── components/
│   ├── GameCanvas.tsx      # Responsive 16:9 canvas + keyboard & touch-drag input handler
│   ├── HudOverlay.tsx      # HP, 5-segment Super Meter, Boss HP / Fury Score & pause menu
│   ├── ModeSelectMenu.tsx  # Daily boss spotlight, weekly rotation tracker & Dev boss switcher
│   ├── GameOverModal.tsx   # Post-run telemetry, Reddit handle score post & mini leaderboard
│   └── LeaderboardModal.tsx# Tabbed daily rankings (Boss Hunt time & Endless Fury damage)
├── App.tsx                 # Top-level view state & viewport framing
└── main.tsx                # Application entry point
```

---

## Getting Started

### Prerequisites
- Node.js 20+ (tested on Node 22 LTS)

### Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173/` in your browser. Click the **Dev** button in the top-right corner of the title screen to switch between all 7 bosses during development.

### Typecheck & Production Build

```bash
npm run typecheck
npm run build
```

---

## Roadmap

- [ ] **Pharaoh Pillar Vertical Slice**: Boss-specific obstacle director, shootable floating stone hands, and orbiting Ankh hazards
- [ ] **Risk-Reward Paths**: Dual-lane pillars with destructible Relic Blocks granting power-ups (+HP/Shield, Overdrive Twin-Shot, 2x Multiplier, Super Surge)
- [ ] **Dynamic 3-Phase Backgrounds**: Smooth Noon → Crimson Sandstorm → Solar Eclipse transitions during the fight
- [ ] **Custom Sprite Pipeline & Expanded SFX**: 1930s cartoon sprite sheets + rich interaction audio cues
- [ ] **Supabase Leaderboard Backend**: Persistent Postgres rankings with server-side RPC anti-cheat validation
