# 🐉 Daily Boss Blitz

**Daily Boss Blitz** is a 60fps mythological boss-rush arcade game built natively for Reddit with **Devvit Web**, **React**, **TypeScript**, and **HTML5 Canvas**.

> *Trapped in a dream on the back of a dragon, you must defeat the legends of ancient mythology to wake up — a new day, a new culture to explore, and a new warrior to defeat.*

---

## 🎮 How to Play

- **Move (PC):** `WASD` / `Arrow Keys`, or click-and-drag with your mouse.
- **Move (Mobile):** 360° bottom-left **Virtual Analog Joystick** in Reddit's Expanded Fullscreen Mode (automatically opens on Play so touch drags never scroll the feed).
- **Attack:** **Auto-Fire is always ON** — aim at each boss's glowing **Head Weak Point** ring for **1.5× Crit damage** and faster Super charge.
- **Break Glowing Blocks:** Shatter destructible pillar blocks for a **15% chance** to drop power-up orbs:
  - **SPREAD:** 3-way fan fire
  - **OVERDRIVE:** 2× fire rate & faster projectiles
  - **SHIELD (Aegis):** Absorbs 1 hit with brief invulnerability frames
  - **REPAIR:** Restores `+1 HP` (or `+35% Super` if at full HP)
- **Super Blast:** When all 5 Super segments fill, press `Space` / `Shift` / `E` on PC or tap **⚡ SUPER BLAST** with your right thumb on mobile to fire a piercing Mega-Beam.
- **Pause / Mute:** `Esc` or `P` to pause, `M` to toggle mute (or open the `⚙️` Settings menu on the title screen).

---

## 🗓️ 5-Day Mythological Boss Cycle

Every UTC day features a globally synchronized boss across a **5-day cycle**:
- **Days 1–4:** Deterministic shuffle of all **4 two-phase bosses** with zero repeats per cycle.
- **Day 5 (Wildcard):** **Player's Choice Day** — pick any of the 4 mythological legends for a rematch and compete across all 4 boss leaderboards! *(During the hackathon showcase window through Dec 16 UTC, Open Choice Day is active so judges and players can try all 4 bosses immediately; automatic 5-day rotation resumes on Dec 16 UTC.)*

### The 4 Mythological Bosses (15,000 Total HP · 2 Phases Each)
1. **Ra** *(Egyptian — Sunlit Dune Ruins)*: Sand obelisks, combined Sun Flare & spinning Little Sun attacks, homing Rocket Hands, and a Solar Awakening Phase 2 (`5,000 HP → 10,000 HP`) that absorbs the Eye of Horus sun from the temple sky.
2. **Kitsune** *(Japanese — Moonlit Pine Shrine)*: Torii shrine gates, Tracking Small Moons, Wolf Bite, and a 9-Tailed Spirit Awakening with shootable tail-tip spirit orbs and Sequential Orb Lasers.
3. **Poseidon** *(Greek — Sunken Atlantis Abyss)*: Subaquatic buoyancy physics, Splitting Boomerang Trident, Diagonal Fish Swarms, Earthshaker Falling Ruins, Riptide Jets, and *Wrath of the Aegean* Phase 2.
4. **Thor** *(Norse — Storm Over Asgard)*: Articulated shoulder-arm Mjölnir Boomerang Throws, Skyfall Thunderbolts, advancing Storm Orb Shield Walls, Phase 2 Lightning Spears, and a Mjölnir-guided Bifrost Prismatic Beam.

---

## 🏆 Two Modes & Native Reddit Features

- **Boss Hunt (Speedrun):** Defeat both phases (`5,000 HP` + `10,000 HP`) as fast as possible.
- **Endless Fury (High Score):** Immortal boss with difficulty escalating every 15 seconds — deal maximum damage before your 3 HP runs out.
- **Shared Devvit Redis Leaderboards:** Live subreddit-wide daily leaderboards with server-side anti-cheat validation and Snoovatar avatars.
- **Automatic Reddit Identity & Daily Streaks:** Signed-in Redditors automatically save runs under their real `u/username`, build persistent UTC **Daily Streaks**, and contribute to the subreddit's live daily boss-slay counter.
- **One-Click Share to Comments:** Post a crisp, spoiler-free daily result card directly to the Reddit post comments (or copy to clipboard).

---

## 🛠️ Tech Stack & Devvit Architecture

- **Client:** React 19, TypeScript, Tailwind CSS v4, custom Canvas 2D renderer with multi-layer parallax, Web Audio API + custom SFX, self-hosted `.woff2` fonts (100% Devvit CSP compliant).
- **Devvit Server (`src/server/index.ts`):** `@devvit/server`, `@devvit/reddit`, `@devvit/redis`
  - `POST /internal/triggers/on-app-install` & `POST /internal/menu/post-create` — interactive custom post creation
  - `GET /api/me` — authenticated Reddit username, cached Snoovatar, daily streak, and community slay stats
  - `GET /api/leaderboard` & `POST /api/score` — Redis sorted-set daily leaderboards + server-side validation
  - `POST /api/share` — posts formatted daily score card directly to post comments (`runAs: 'USER'`)

### Commands
```bash
npm install
npm run dev             # Local Vite dev server
npm run build:devvit    # Typecheck + Vite client build + minified Devvit server bundle
npm run devvit:login    # Authenticate Devvit CLI with Reddit
npm run devvit:playtest # Live playtest in your private test subreddit
npm run devvit:upload   # Build & upload a new version to Reddit
```
