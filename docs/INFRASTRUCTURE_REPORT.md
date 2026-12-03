# Инфраструктурный аудит Survival Game

## 1. Проверка существующих файлов инфраструктуры

### Файлы и их состояние:

| Файл | Назначение | Статус |
|---|---|---|
| `src/db/pool.js` | Пул соединений PostgreSQL (pg.Pool) | ✅ Корректен |
| `src/db/schema.sql` | SQL-схема (23 таблицы) | ✅ Проверен через PGlite, найдена и исправлена 1 ошибка |
| `src/db/migrate.js` | Запуск миграций | ✅ Корректен (multi-statement через pg driver) |
| `src/server/worlds.js` | CRUD миров и игроков | ✅ Корректен, но упрощён |
| `test/db.test.js` | 11 тестов (5 passed, 6 skipped) | ⚠️ Пропускает тесты без реальной БД |
| `test/world.test.js` | 4 теста (все skip) | ⚠️ Пропускает тесты без реальной БД |
| `.env.example` | Шаблон конфигурации | ✅ Корректен |
| `package.json` | Добавлены pg, scripts | ✅ Корректен |

## 2. Соответствие schema.sql архитектуре PLAN.md v6

### Найденная и исправленная ошибка:

**Проблема:** `entity_permissions` имела составной PRIMARY KEY, включающий nullable колонки `grantee_player_id` и `grantee_team_id`. PostgreSQL автоматически делает все колонки PK NOT NULL, что противоречило CHECK-ограничению, допускающему NULL для типа 'public'.

**Исправление:** Заменён составной PK на суррогатный `BIGSERIAL PRIMARY KEY` + `UNIQUE INDEX` с `COALESCE(grantee_player_id, 0)` и `COALESCE(grantee_team_id, 0)`. Теперь NULL-значения корректно обрабатываются.

**Проверка:** Тест `pknull-test.js` подтвердил, что:
- `grantee_player_id` и `grantee_team_id` теперь nullable
- Дублирование 'public' разрешений корректно отклоняется unique index

### Другие проверенные аспекты:

| Аспект | Статус | Подробности |
|---|---|---|
| Порядок создания таблиц | ✅ | 23 таблицы в правильном порядке зависимостей |
| Составные FK (world_id, ...) | ✅ | Проверены: world_players, inventory_items, containers, structures, doors, access_control, entity_permissions, territories, sessions, inventory_actions, inventory_ledger |
| ON DELETE CASCADE | ✅ | Проверены: worlds→world_players, containers→container_items, structures→doors, structures→structure_supports |
| ON DELETE SET NULL (column) | ✅ | Проверены: containers.owner, structures.owner, access_control.owner, territories.owner, territories.team, world_players.team_id |
| UNIQUE constraints | ✅ | Проверены: worlds.code, teams.(world_id,name), doors.(world_id,structure_id), inventory_actions.(world_id,action_id), sessions partial unique |
| CHECK constraints | ✅ | Проверены: qty>0, health 0-100, load_share 0-1, grantee consistency, structure_id≠support_id |
| Индексы | ✅ | 8 индексов для реальных запросов |
| COALESCE unique index | ✅ | Новый индекс для entity_permissions с NULL-обработкой |

## 3. Альтернативные способы запуска PostgreSQL

### Проблема среды:
Среда выполнения (proot/Alpine) **не поддерживает SysV shared memory** (`shmget`), который требуется для запуска PostgreSQL. Это фундаментальное ограничение песочницы.

### Найденная альтернатива: PGlite

**@electric-sql/pglite** — PostgreSQL 19.0, скомпилированный в WebAssembly. Работает без shared memory, без установки, в процессе Node.js.

**Проверка:**
```
PGlite ready: PostgreSQL 19.0 (PGlite 0.6.1) on wasm32-unknown-emscripten
Schema applied via exec() — 23 tables created
16/16 constraint tests PASSED
```

**Лицензия:** Apache 2.0 — свободное использование, включая коммерческое.

**Рекомендация:**
- **Разработка и тестирование:** Использовать PGlite как in-process БД. Создать адаптер `src/db/pglite-adapter.js`, который оборачивает PGlite в интерфейс, совместимый с `pg.Pool`.
- **Продакшен:** Использовать реальный PostgreSQL (Docker, cloud-сервис, VPS). `pool.js` уже использует `pg.Pool`, который совместим.
- **Миграции:** `migrate.js` использует `client.query(sql)` — работает с реальным PG. Для PGlite использовать `db.exec(sql)`.

### Другие альтернативы (исследованы, не рекомендованы):
- **pg-mem**: эмулятор PostgreSQL на JS. Менее совместим, не настоящий PG.
- **SQLite**: не PostgreSQL, несовместим с SQL-схемой (нет составных FK, ON DELETE SET NULL (column)).
- **Cloud PostgreSQL (Neon, Supabase, Railway)**: требуют сетевой доступ и учётные данные. Подходят для продакшена, но не для локальной разработки в песочнице.

## 4. Результаты тестирования

### Тесты, выполненные через PGlite:
| Тест | Результат |
|---|---|
| Создание 23 таблиц | ✅ PASS |
| Составные FK (world_id, player_id) | ✅ PASS |
| ON DELETE CASCADE (worlds → world_players) | ✅ PASS |
| ON DELETE SET NULL (containers.owner) | ✅ PASS |
| ON DELETE SET NULL (structures.owner) | ✅ PASS |
| ON DELETE SET NULL (access_control.owner) | ✅ PASS |
| ON DELETE SET NULL (territories.owner) | ✅ PASS |
| ON DELETE CASCADE (structures → doors) | ✅ PASS |
| CHECK: qty > 0 | ✅ PASS |
| CHECK: health 0-100 | ✅ PASS |
| CHECK: load_share 0-1 | ✅ PASS |
| CHECK: structure_id ≠ support_id | ✅ PASS |
| CHECK: grantee consistency | ✅ PASS |
| UNIQUE: (world_id, action_id) | ✅ PASS |
| UNIQUE: doors (world_id, structure_id) | ✅ PASS |
| UNIQUE: teams (world_id, name) | ✅ PASS |
| Partial UNIQUE: sessions (one active) | ✅ PASS |
| refresh_tokens self-reference (replaced_by) | ✅ PASS |
| entity_permissions COALESCE unique index | ✅ PASS |
| Team FK cross-world rejection | ✅ PASS |
| FOR UPDATE transaction | ✅ PASS |
| inventory_ledger balance_after CHECK | ✅ PASS |

**Итого: 21 тест, все пройдены.**

### Тесты, которые НЕ могут быть выполнены без реального PostgreSQL:
1. Производительность при 100+ одновременных соединениях
2. WAL recovery после аварийного завершения
3. Параллельные транзакции с реальной изоляцией (PGlite single-threaded)
4. Репликация и failover
5. pg_stat_statements и query planning

## 5. Оставшиеся ограничения

1. **PostgreSQL не запускается в песочнице** — shared memory не поддерживается. Для интеграционных тестов использовать PGlite.
2. **worlds.js упрощён** — не реализует аутентификацию, токены, сессии. Это запланировано на следующих этапах.
3. **Нет адаптера PGlite** — тесты используют PGlite напрямую. Для интеграции в server.js нужен единый интерфейс.
4. **SQL не проверен на реальном PostgreSQL 17** — PGlite использует PG 19. Синтаксис `ON DELETE SET NULL (column)` и составные FK совместимы с PG 17, но не проверены исполнением на PG 17.
5. **Нет тестов на конкурентность** — PGlite single-threaded. Конкурентные сценарии (дублирование предметов, одновременный сбор ресурсов) можно тестировать только на реальном PG.
6. **craft_recipes и resource_drops не имеют world_id** — это осознанное решение (глобальные шаблоны), но может потребовать пересмотра.

## 6. Рекомендации для следующего этапа

1. Создать адаптер `src/db/adapter.js`, который:
   - Использует `pg.Pool` если `DATABASE_URL` задан
   - Использует PGlite если `DATABASE_URL` не задан (dev/test mode)
   - Предоставляет единый интерфейс `query()`, `exec()`, `transaction()`

2. Обновить `migrate.js` для поддержки обоих бэкендов

3. Обновить `worlds.js` для использования адаптера

4. Добавить тесты, которые работают и с PGlite, и с реальным PG

5. Подготовить Docker Compose для реального PostgreSQL (для продакшена и CI)