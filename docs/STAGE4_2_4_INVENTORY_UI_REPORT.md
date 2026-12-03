# Stage 4.2.4 — Inventory UI

## Changed files
- public/index.html: inventory panel, hotbar, drag ghost, toggle button, styles
- public/game.js: inventory UI rendering, drag-and-drop, split via long press, dropped item meshes, drop/pickup buttons
- public/net.js: inventory state, dropped items, send helpers
- server.js: dropped items in world, pickup distance/concurrency/full-inventory handling, state includes items
- AGENTS.md updated

## UI
- Toggle button opens 40-slot grid + 4 equipment slots + wallet display.
- Hotbar (10 slots) with selection.
- Drag-and-drop move/merge/swap; long-press splits stack.
- SVG icons by item type, quantities shown.
- Mobile-friendly overlay, touch events.

## World interaction
- Drop creates world item at player position with id/qty.
- Pickup validates distance <= 6 and inventory space; full inventory leaves item.
- Concurrent pickups: first wins, second gets not-found.
- Dropped items broadcast and synced in state.

## Tests
- 125 tests pass (no new failures).
- Manual WS test: drop and pickup succeeded; concurrency test passed.

## Remaining limitations
- No crafting/building.
- Dropped items not persisted across server restart.
- Equipment UI cosmetic only; durability not tracked.
- Icons are simple SVG placeholders.