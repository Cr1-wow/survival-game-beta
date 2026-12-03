# Этап 4.4.2 — Отчёт об интеграции строительного движка

## Перенесённые файлы готового движка
- `shared/building-engine.js` — единый UMD-модуль (сервер CJS + клиент). Источник: `dyevlakhov/rust-base-builder/engine/*.ts`.
- `src/server/buildings.js` — серверная обёртка.
- `src/db/schema.sql` — таблица `buildings`.
- `public/game.js`, `public/net.js`, `public/index.html` — клиент.
- `test/building-engine.test.js`, `test/building-server.test.js`.

## Алгоритмы без изменений
SpatialHash, polygonsOverlap (SAT), raycast (slab), evaluatePlacement, freeFoundation, solvePlacement (sockets/snapping), findSupports/stabilityOf/computeStability/findDependents, placeCommand/removeCommand/clearCommand, serialize/deserialize, PIECES/TIERS.

## Адаптировано
- Координаты server Z-up ↔ engine Y-up (`serverToEngine`/`engineToServer`).
- `intersectGround` принимает `groundHeightFn` (наш террейн).
- `pieceCost` пересчитан под ресурсы (wood) с базовыми ценами по типам.
- `newPieceId` строковый.
- Удалён Next.js/React/R3F/UI.

## Написано самостоятельно
- `src/server/buildings.js`: in-memory state per world, load/save, серверная валидация, списание ресурсов, атомарная транзакция, broadcast.
- Таблица `buildings`, миграция.
- Клиент: ghost preview, build mode UI, рендер, place/remove.
- Тесты.

## Результаты тестов
- `test/building-engine.test.js`: 7/7 pass.
- `test/building-server.test.js`: 2/2 pass (place+persist+reload, world isolation).
- Существующие тесты: без регрессий (проверены unit + server).

## Ограничения
- Ownership/permissions, каскадное разрушение — отложены на 4.4.3.
- Ghost preview — визуальная подсказка; сервер выполняет все проверки.
- Стоимость в wood; другие ресурсы (stone) пока не расходуются.
- Устойчивость (support) подготовлена, но каскадное обрушение не подключено.