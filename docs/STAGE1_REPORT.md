# Этап 1: Инфраструктура — Отчёт

## Выполнено

### Исследование альтернатив PostgreSQL
- PostgreSQL не может работать в песочнице (proot не поддерживает shmget/shared memory)
- Найдена рабочая альтернатива: PGlite (@electric-sql/pglite) — PostgreSQL 19.0 в WebAssembly
- Лицензия: Apache 2.0 — свободное использование
- PGlite работает без shared memory, без установки, в процессе Node.js

### Проверка schema.sql (23 таблицы)
- Все 23 таблицы создаются успешно через PGlite exec()
- Проверены: составные FK, ON DELETE CASCADE/SET NULL, UNIQUE, CHECK, индексы

### Найденная и исправленная ошибка
entity_permissions: составной PK включал nullable колонки (grantee_player_id, grantee_team_id), что делало их NOT NULL в PostgreSQL, противореча CHECK-ограничению.
Исправление: суррогатный BIGSERIAL PK + UNIQUE INDEX с COALESCE для корректной обработки NULL.

### Результаты тестирования (21 тест, все пройдены)
- 16 тестов из full-test.js (FK, UNIQUE, CHECK, CASCADE, SET NULL, partial index, FOR UPDATE)
- 4 теста из setnull-test.js (SET NULL для containers, structures, territories, access_control)
- 1 тест из pknull-test.js (entity_permissions COALESCE unique index)
- 2 теста из teamfk-test.js (cross-world team rejection, same-world team)

### Файлы
| Файл | Статус |
|---|---|
| .env.example | Создан |
| src/db/pool.js | Создан (pg.Pool) |
| src/db/schema.sql | Создан + исправлен (entity_permissions) |
| src/db/migrate.js | Создан |
| src/server/worlds.js | Создан |
| test/db.test.js | Создан (11 тестов, 5 passed, 6 skipped) |
| test/world.test.js | Создан (4 теста, все skip) |
| package.json | Обновлён (pg, scripts) |
| PLAN.md | Обновлён (entity_permissions fix) |
| INFRASTRUCTURE_REPORT.md | Создан |

### Ограничения
1. PostgreSQL не запускается в песочнице — используем PGlite для тестов
2. SQL не проверен на реальном PostgreSQL 17 (PGlite использует PG 19)
3. Конкурентные сценарии не тестируются (PGlite single-threaded)
4. worlds.js упрощён — нет аутентификации, токенов, сессий (следующие этапы)

### Рекомендации
1. Создать адаптер src/db/adapter.js (pg.Pool для прода, PGlite для dev/test)
2. Обновить migrate.js для поддержки обоих бэкендов
3. Подготовить Docker Compose для реального PostgreSQL
4. Обновить тесты для работы с PGlite

### Следующий этап (после подтверждения)
- Интеграция БД в server.js (загрузка мира при join, сохранение при close)
- Graceful shutdown
- Тесты с реальной БД (PGlite)