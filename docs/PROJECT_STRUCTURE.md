# PROJECT_STRUCTURE.md — Актуальная структура проекта

Дата обновления: Stage 4.9.2.

## Корень проекта

- `AGENTS.md` — project notes, соглашения, состояние этапов.
- `package.json` / `package-lock.json` — зависимости и скрипты.
- `server.js` — HTTP-сервер статики + WebSocket-сервер + игровая серверная логика.
- `.env.example` — пример переменных окружения.
- `backups/` — резервные копии изменённых файлов.
- `data/` — игровые данные и конфигурации (`recipes.json`, `combat-config.json`, `death-config.json`).
- `docs/` — вся проектная документация и отчёты этапов.
- `public/` — клиент, статические ресурсы, тестовые сцены, preview-ассеты.
- `shared/` — общие модули, используемые и сервером, и клиентом (`building-engine.js`).
- `src/` — серверная и DB-логика.
- `test/` — автоматические тесты Node.js.
- `tmp/` — временные скрипты, загрузки, PGlite-данные, черновики. Не является частью runtime.
- `pgdata2/` — локальные данные PGlite по умолчанию.

## `src/`

- `src/db/adapter.js` — абстракция DB-адаптера (PostgreSQL / PGlite).
- `src/db/pool.js` — создание пула соединений.
- `src/db/migrate.js` — применение миграций.
- `src/db/schema.sql` — схема БД.
- `src/server/worlds.js` — миры, игроки, сохранение состояния.
- `src/server/terrain.js` — генерация terrain.
- `src/server/chunks.js` — чанки и ресурсы чанков.
- `src/server/collisions.js` — коллизии.
- `src/server/resources.js` — добыча ресурсов.
- `src/server/inventory.js` — инвентарь, экипировка, кошелёк.
- `src/server/buildings.js` — строительство и постройки.
- `src/server/crafting.js` — крафт.
- `src/server/combat.js` — бой.
- `src/server/death.js` — смерть, лут, возрождение.

## `public/`

- `public/index.html` — главная игровая страница.
- `public/game.js` — клиентская 3D-сцена, рендер, управление.
- `public/net.js` — сетевой слой WebSocket.
- `public/terrain.js` — клиентская копия terrain-алгоритма.
- `public/demo-*.html` — демонстрационные сцены ассетов.
- `public/asset-test/` — изолированная тестовая сцена GLB-моделей.
- `public/assets-preview/` — скачанные preview-ассеты (3D, аудио). Не подключены к основной игре.
- `public/vendor/` не хранится в репозитории; сервер монтирует `/vendor/three/` и `/vendor/phaser/` из `node_modules`.

## `test/`

- Unit-тесты и интеграционные WebSocket/DB-тесты.
- Тесты не должны изменять runtime-код без отдельной задачи.

## `docs/`

- Все отчёты этапов и каталоги ресурсов.
- `AGENTS.md` остаётся в корне по соглашению проекта.

## Примечания по реорганизации

- Игровой код, WebSocket-протокол, БД и игровые системы не изменялись.
- `shared/building-engine.js` оставлен в корне `shared/`, потому что сервер монтирует `/shared/`, а `src/server/buildings.js` и `public/index.html` используют этот путь.
- `data/` оставлен в корне, потому что серверные модули читают его через относительные пути `../../data/...`.
- `public/assets-preview/` оставлен как staging-каталог preview-ассетов; ассеты не заявлены как интегрированные в игру.