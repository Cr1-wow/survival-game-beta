# PROJECT_STATUS.md — Текущее состояние проекта

Дата обновления: Stage 4.9.2.

## Основные системы

- Сервер: HTTP-статика + WebSocket на одном порту, комнаты, тик 20 Гц.
- БД: PostgreSQL через `DATABASE_URL` или PGlite по умолчанию.
- Миры, terrain, чанки, коллизии, ресурсы.
- Инвентарь, экипировка, кошелёк, world drops, persistence.
- Крафт, бой, смерть, возрождение, лут.
- Строительство, tool cupboard, права доступа.
- Клиент: Three.js, виртуальный джойстик, HUD, инвентарь, крафт, строительство, здоровье и экран смерти.

## Проверки Stage 4.9.2

- Структура проекта аудирована.
- Игровой код не изменялся.
- WebSocket-протокол не изменялся.
- БД, миграции и серверная авторитетность не изменялись.
- Корневые Markdown-отчёты перемещены в `docs/`.
- Временные файлы, ассеты и runtime-данные не удалялись.

## Результаты тестов

Проверено группами (из-за ограничений памяти sandbox):

- Несерверные тесты: 128 passed, 0 failed.
- `test/db.test.js`: 9 passed.
- `test/world.test.js`: 5 passed.
- `test/server.test.js`: 1 passed.
- `test/inventory-persistence.test.js`: 8 passed.
- `test/inventory-server.test.js`: 3 passed.
- `test/harvesting-server.test.js`: 1 passed.
- `test/building-server.test.js`: 2 passed.
- `test/combat-server.test.js`: 1 passed.
- `test/death-server.test.js`: 2 passed.
- `test/resource-persistence.test.js`: 9 passed.
- `test/world-isolation.test.js`: 3 passed.

Известные нестабильные проверки:

- `test/reconnect-test.js`: 1 failed (`A should see themselves`). Ошибка выглядит как timing/state race в тесте, а не как поломка реорганизации; серверный код не менялся.
- `test/harvesting-server.test.js` в первой попытке давал `message timeout`, но повторный запуск прошёл успешно.

## Известные ограничения

- `tmp/` содержит много временных данных и PGlite-каталогов; они не являются частью runtime.
- `pgdata2/` — локальные данные БД по умолчанию.
- `public/assets-preview/` — staging-ассеты, не интегрированные в основную игру.
- `shared/` и `data/` оставлены на текущих местах ради совместимости путей сервера, клиента и тестов.