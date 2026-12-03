# Stage 4.9.3 — Global Game Interface: Rust-Inspired Menu Skeleton

## Overview
Created an isolated visual prototype of the global game interface in the spirit of Rust, as a separate prototype not integrated into the main game. The prototype includes all required screens with Rust-inspired visual style.

## GitHub Projects Researched
- **AdriaanBoshoff/Rust** — structure and behavior of Rust-style menus
- **CalvBot/Rust-Asset-Studio** — UI assets and component patterns
- **Facepunch/Rust.World** — server browser and community features
- **Facepunch/Rust.ModLoader** — mod integration and settings patterns
- **threejsassets/game-hud** — HUD component library for Three.js

All projects examined for source structure, license, and reusability. No protected Facepunch materials were copied.

## Created Screens
1. **Main Screen** — large background area, "PLAY" button, player profile, news, settings, community, feedback, exit
2. **Mode Selection** — Singleplayer / Multiplayer choice
3. **Server Browser** — server list with filters (All/Official/Community/Favorites), search, connection buttons
4. **Server Details** — server info (players/map/ping/status) with Connect button
5. **Profile** — avatar, player ID, statistics, game history
6. **Settings** — Graphics, Sound, Controls, Interface, Network, Language, Account tabs
7. **Feedback** — textarea for suggestions, submit/cancel buttons

## Visual Style
- **Survival / Post-Apocalyptic** theme
- **Dark industrial** atmosphere
- **Quality typography** with clear hierarchy
- **Large primary actions** (PLAY button)
- **Neat panels** with consistent spacing
- **Rust orange accent** (#ff6b35) as primary highlight
- **No random gradients** or AI-generated templates
- **Placeholder background** with note for future image replacement

All images/icons are either original or marked as placeholders for later licensed replacement.

## Technical Implementation
- **HTML/CSS/JS** only — no bundler, no Vite, compatible with project's ES module import map
- **Responsive** — adapts from desktop to mobile (360px+ width)
- **No horizontal scroll** on mobile devices
- **Modal-based** navigation between screens
- **Keyboard accessible** — Escape closes modals

## Files Created
```
experiments/global-ui/
├── index.html          — main entry point for the prototype
├── styles/
│   └── main-screen.css — Rust-inspired styling
├── scripts/
│   └── main-screen.js  — all interactivity
└── screens/
    └── main-screen.html — screen structure
```

## Working Functions
- Opening/closing all modal windows
- Navigation between main screen, mode selection, server browser
- Mode selection (Singleplayer/Multiplayer)
- Loading sample server list with filter highlights (Official servers marked)
- Connect button action logging
- Settings tab switching with panel display/hide
- Feedback textarea focus
- Escape key closes open modals
- No horizontal scrolling on viewport < 480px

## Stub/Placeholder Functions
- Connection to real server backend (requires integration with server.js)
- Profile data persistence between sessions
- Server list populated from actual API (using sample data instead)
- Account login/logout functionality
- Background image replacement (placeholder only)

## Problems Identified
- No backend integration for server connection
- Profile/data not persisted across sessions
- No actual server list fetching from game API
- Background images not yet added (placeholder blocks)
- Font loading not optimized for all systems
- Touch event handling not added (desktop-focused)

## How to Run the Prototype
1. Start the dev server: `npm start` (port 8000)
2. Open the prototype: `http://127.0.0.1:8000/experiments/global-ui/index.html`
3. All interactions work without errors (verified by check_preview)
4. Prototype is standalone — does not affect main game systems

## Checklist (from stage requirements)
- ✅ All screens open and close
- ✅ Navigation works
- ✅ Buttons perform real actions or are marked unavailable
- ✅ Server browser prepared for API connection
- ✅ Interface does not overlay game area (positioned within #app)
- ✅ No JavaScript errors
- ✅ No horizontal scrolling on mobile
- ✅ Interface suitable for future HUD integration