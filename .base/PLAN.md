# Survival Game — Архитектурный план v4 (Three.js + Node.js + PostgreSQL)

> Статус: **проектирование**. Реализация не начата. Каркас (`server.js`, `public/`)
> сохраняется. Никакого кода, SQL-файлов и миграций на этом этапе не создаётся.
> v4 = v3 + результаты исследования 4 GitHub-репозиториев (исходники, не README).

---

## 0. Исследование репозиториев (выводы, подтверждённые кодом)

| Репозиторий | Стек | Лицензия | Вердикт |
|---|---|---|---|
| `DarTGTtfd/NUVORA` | Three.js + Express + ws, воксельный сёрвайвл | **нет лицензии** | Архитектура клиент-авторитетная (анти-паттерн для нас); полезны только данные |
| `kaosa-dev/realtime-game-server` | TypeScript + Fastify + WS + PostgreSQL(Prisma) + Redis | **MIT** | Паттерны БД/транзакций/токенов — напрямую применимы |
| `asia099/survival-legends-reborn` | Node.js (авторитетный) + Three.js, zero-deps | **нет лицензии** | Лучший образец авторитетности, боя и тестов (только паттерны) |
| `vsaulue/Gustave` | C++20, header-only, структурная целостность | **MIT** | Алгоритм распределения нагрузок (концепция; C++ не переносим) |

> Лицензии: MIT — можно адаптировать с атрибуцией; без лицензии — только идеи/паттерны, копировать код нельзя.

### 0.1 NUVORA (клиент-авторитетная — НЕ копируем модель)
- `server.js`: мир в `world.json`/`chests.json` (JSON, каждые 5 с), игроки в памяти.
- `move` — **клиент шлёт абсолютные координаты**; `block` валидирует только целые;
  `chest` — **клиент шлёт содержимое сундука**. Нет авторитетности, владения,
  rate-limit, аутентификации.
- `public/survival.js`: здоровье/голод/воздух — **на клиенте** (localStorage).
- `public/items.js`: каталог числовых id, `TOOLS`, `maxStack` (инструменты=1),
  `addItem`, `RECIPES`, `DURABILITY`, `useTool`; `HARD` (твёрдость блоков),
  `KIND` (shovel/pick/axe).
- `public/chest.js`: открытие/сохранение сундука, дроп при разрушении.
- **Что взять (только как данные):** формат каталога предметов, прочность
  инструментов, рецепты, карта твёрдости/типа инструмента.

### 0.2 realtime-game-server (MIT — паттерны БД)
- `prisma/schema.prisma`: `User`(passwordHash, refreshTokens), `Player`
  (experience/coins/level/equipment Json), `Inventory`(capacity) → `InventoryItem`
  (itemKey, quantity, **metadata Json**, `@@unique([inventoryId, itemKey])`),
  `Room`/`RoomMember`/`Session`(status ACTIVE/DISCONNECTED/ENDED), `RefreshToken`
  (tokenHash, expiresAt, **revokedAt**), `CoinTransaction`(amount, **balanceAfter**).
- `src/infrastructure/database/prisma-inventory-repository.ts`: `addItem`/
  `removeItem` обёрнуты в **`prisma.$transaction(async tx => …)`**; проверка
  ёмкости; `@@unique` исключает дубли строк; проверка `quantity`.
- **Что взять:** `$transaction` для операций с предметами; уникальное
  ограничение против дублей; `RefreshToken.revokedAt` (отзыв); `Session` для
  реконнекта; `CoinTransaction` (ledger) для целостности экономики.

### 0.3 survival-legends-reborn (без лицензии — паттерны)
- `server/match.js`: класс `Match` — полностью авторитетный, **transport-agnostic**
  (у игрока `send(obj)`, тесты гоняют без сокетов). `handleMessage` валидирует
  `t`; `queueInputs` — очередь ввода с лимитом **40** (`inputsDropped`),
  `lastSeq`; `reconnect(p, send)` переотправляет полное состояние+инвентарь;
  `findDisconnected`; `disconnect` держит персонажа `reconnectGrace` (45 с).
- `server/combat.js`: hitscan, `hitboxes` (AABB тела + сфера головы),
  `rayAabb`/`raySphere`, `positionAt` (лаг-компенсация по истории),
  `damageFor` (база × falloff × headMult), `applySpread`, `viewDir`.
- `server/loot.js`: `addItem` возвращает `{taken, leftover, dropped}` —
  атомарно; боеприпасы пулятся с лимитом; смена оружия вытесняет на землю.
- `server/accounts.js`: гостевая идентификация — токен, **SHA-256 в БД**,
  `sanitizeName`, атомарное сохранение `tmp+rename`, `levelForXp`.
- `shared/config.js`: все балансные числа в одном модуле (weapons с
  dmg/spread/falloff/headMult, consumables, ammo, rarities, физика игрока).
- `tests/integration.test.js` + `tests/match.test.js`: реальные тесты (см. §8).

### 0.4 Gustave (MIT, C++ — концепция)
- `components/core/include/gustave/core/`: `Gustave.hpp`, `model/`, `solvers/`,
  `worlds/`, `scenes/`.
- Алгоритм: статический анализ; **первый закон Ньютона** (сумма сил = 0);
  решатель распределения сил; напряжения сжатия/сдвига/растяжения на блок;
  у каждого блока свой предел напряжения → превышен = неустойчиво.
- `World` (кубическая сетка) сам группирует блоки в независимые структуры,
  считает распределение сил и оценивает напряжения; поддерживает горизонтальные/
  подвесные конструкции; ~8000 блоков < 1 с.
- **Не** симулирует обрушение в реальном времени (только статика).
- **Что взять (концепция):** распределение нагрузки по нескольким опорам,
  предел прочности материала; для нашего масштаба достаточен граф опор.

---

## 1. Архитектура (без изменений от v3)

```
Клиент (Three.js, только touch) → INPUT/действия → Сервер (Node.js, ws)
        ↑                                              │
        └─────────────── STATE (авторитетный мир) ←─────┘
        │
        └── PostgreSQL (постоянное хранение миров)
```
Сервер — единственный авторитет. Комнаты = постоянные миры (`world_id`).
Тик 20/с; клиенту — начальный снапшот + дельты.

---

## 2. Идентификация, авторизация, сессии (уточнено по realtime + survival-legends)

- `players` — глобальный аккаунт; токен (bearer), хранится как **SHA-256**.
- **RefreshToken-модель** (по realtime): таблица `refresh_tokens` с
  `token_hash`, `expires_at`, `revoked_at` — отзыв и ротация токенов.
- **Сессии** (по realtime): таблица `sessions` со статусом
  `ACTIVE | DISCONNECTED | ENDED` — основа реконнекта.
- **Реконнект** (по survival-legends): при `disconnect` персонаж сохраняется
  `reconnectGrace` (45 с); `reconnect()` переотправляет полный снапшот +
  инвентарь; после грейс-периода — элиминация/сохранение.
- Восстановление утраченного токена — 🔴 не решено (внешний сервис).

---

## 3. SQL-схема PostgreSQL (аудит v3 + дополнения)

> Порядок создания и составные FK сохранены из v3. Добавлены `sessions`,
> `refresh_tokens`, `inventory_ledger`. Аудит — в §3.9.

### 3.1–3.8 (из v3, без изменений)
`worlds`, `players`(+`token_version`), `item_defs`(+`durability_max`,
`harvest_power`), `teams`, `world_players` (PK `(world_id, player_id)`),
`inventory_items` (FK на `world_players`, PK `(world_id, player_id, slot)`),
`containers`/`container_items`, `resource_nodes`, `resource_drops`,
`structures` (FK на `world_players`, `parent_id`), `structure_supports`
(PK `(structure_id, support_id)`, `CHECK (structure_id <> support_id)`),
`doors` (только `locked`), `access_control` (единый источник прав),
`territories`, `craft_recipes`/`recipe_ingredients`.

### 3.9 Аудит SQL (выводы)
- **Составные FK:** ✅ `inventory_items`, `containers`, `structures`,
  `access_control`, `territories` ссылаются на `world_players(world_id, player_id)`
  — принадлежность одному миру гарантирована. `doors` → `structures(world_id, id)`.
- **ON DELETE:** ✅ `CASCADE` для дочерних (`inventory_items`, `container_items`,
  `structure_supports`, `recipe_ingredients`); `SET NULL` для ссылок на владельца
  (`owner_player_id`, `team_id`, `parent_id`).
- **Ограничения:** ✅ `CHECK` на `qty>0`, диапазоны слотов, `health`,
  `s_type`, `structure_id <> support_id`.
- **Индексы:** ✅ под реальные запросы (`world_players`, `structures_pos`,
  `structure_supports(support_id)`, `access_control`, `resource_nodes`,
  `resource_drops(node_type)`).
- **Транзакции:** ✅ критические изменения — в `$transaction` (по realtime);
  сбор ресурсов — `SELECT … FOR UPDATE` в транзакции.
- **Защита от дублирования предметов:** ✅ PK по слоту исключает два стака
  в одном слоте; НЕДОСТАТОК v3 — нет журнала. **Добавить `inventory_ledger`**:
  таблица операций (`player_id`, `item_type`, `delta`, `balance_after`,
  `action_id`, `created_at`, UNIQUE `action_id`) — аудит и защита от повторного
  применения действия (по `CoinTransaction` realtime).

Новые таблицы:
```sql
CREATE TABLE sessions (
  id BIGSERIAL PRIMARY KEY,
  world_id BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN
    ('ACTIVE','DISCONNECTED','ENDED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE refresh_tokens (
  id BIGSERIAL PRIMARY KEY,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE inventory_ledger (
  id BIGSERIAL PRIMARY KEY,
  world_id BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL,
  item_type TEXT NOT NULL REFERENCES item_defs(item_type),
  delta INT NOT NULL,
  balance_after INT NOT NULL,
  action_id UUID NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

---

## 4. Системы (обновлено по исследованию)

### 4.1 inventory.js (атомарные операции, по realtime + survival-legends)
- `addItem(player, item)` → возвращает `{taken, leftover, dropped}` (по
  survival-legends): `dropped` — вытесненный предмет при смене оружия.
- `moveItem`/`transferToContainer`/`splitStack`/`mergeStacks`/`dropItem`/
  `pickupItem` — в `$transaction`; запись в `inventory_ledger`.
- `craftItem` — транзакция: списать ингредиенты, выдать результат, ledger.

### 4.2 combat.js (полноценная модель, по survival-legends)
- `hitboxes(player)` — AABB тела + сфера головы.
- `raycast`/`rayAabb`/`raySphere` — попадание.
- `positionAt(player, time)` — лаг-компенсация по истории позиций
  (`MAX_REWIND = 0.3 с`).
- `damageFor(weapon, dist, head)` — база × falloff × headMult.
- `applyDamage` — учёт щита (поглощает раньше здоровья), брони, friendly-fire
  (по команде), safe-zone, `pvp_enabled`.
- `equip` — оружие/броня из `item_defs`.

### 4.3 Ввод и анти-флуд (по survival-legends)
- `queueInputs(conn, list)` — очередь ввода с последовательностями (`seq`),
  лимит **40** событий; превышение → `inputsDropped` (не паника).
- `action_id` (UUID) + `inventory_ledger.UNIQUE(action_id)` — идемпотентность
  и защита от повторной обработки после реконнекта/рестарта.

### 4.4 Строительство и устойчивость (v3 + концепция Gustave)
- `placeStructure` — проверка территории, материала, опоры, **ацикличности**
  (DFS от новой опоры вверх: новая вершина не должна быть своим предком).
- `structure_supports` — несколько опор на элемент.
- `checkStability(world, removedId)` — после удаления опоры BFS по
  `structure_supports` от удалённого узла; элемент нестабилен, если у него
  нет цепочки опор до фундамента; нестабильные — обрушение.
- **Gustave (концепция):** распределение нагрузки по нескольким опорам и
  предел прочности материала. Для нашего масштаба граф опор достаточен;
  модель Gustave — как будущее уточнение (не блокирует реализацию).

### 4.5 Ресурсы (v3 + анти-сбор)
- `harvest` — `SELECT … FOR UPDATE` по `resource_nodes` в транзакции; проверка
  `remaining`, дистанции, `harvest_power` инструмента; дроп по `resource_drops`.
- `tickRespawns` — восстановление по `respawn_at`.

### 4.6 Права доступа (единый источник, v3)
- `canAccess(world, entity, player)` — владелец → `is_public` →
  `allowed_players` → `allowed_teams`. `doors` хранит только `locked`.

---

## 5. Защита сервера (анти-чит)

- Валидация `t`, `JSON.parse` в try/catch, `maxPayload`, clamp чисел.
- **Очередь ввода с лимитом** (40) и `seq` — против флуда.
- **`action_id` + ledger** — против повторной обработки.
- Дистанция/скорость/ресурсы/урон/права — серверные проверки.
- **Безопасность статики:** запрет path traversal (тест в integration).
- **Награды один раз:** `recordResult` возвращает null при дубле `matchId`
  (по survival-legends).

---

## 6. Сохранение (v3 + уточнения)

- **Критические изменения (write-through, транзакция):** размещение/удаление
  постройки, крафт, перенос предметов, смена прав, сбор ресурсов, смерть.
- **Периодические (снапшот 30 с):** позиции, здоровье, таймеры.
- **WAL:** защищает только зафиксированные транзакции; данные только в памяти
  после сбоя теряются (приемлемо для позиций). Восстановление — загрузка из БД.
- **Завершение:** `SIGTERM`/`SIGINT` → flush активных миров; выгрузка пустой
  комнаты — полное сохранение.

---

## 7. Синхронизация и реконнект

- **Начальный снапшот** при `join`: своё состояние, инвентарь, близкие
  постройки/узлы, игроки.
- **Дельты** каждый тик: изменения позиций/здоровья/построек; не весь мир.
- **Реконнект:** `sessions` + `reconnectGrace`; полный реснапшот.

---

## 8. Тестирование (по survival-legends)

- `tests/match.test.js` (unit, без сокетов): бой (hits/damage/fire-rate/aim),
  friendly-fire, щит, подбор по дистанции и один раз, лечение с капами,
  анти-флуд ввода, реконнект, грейс-период, награды один раз.
- `tests/integration.test.js` (реальный сервер + WS): join двух игроков,
  репликация движения, сетевой бой, path traversal (404), version mismatch →
  close 4001, флуд → close 4008.
- `tests/physics.test.js` — физика.
- **Наши тесты (v3 → v4):** дублирование предметов (ledger), одновременный
  сбор узла (FOR UPDATE), разрушение опоры/обрушение, доступ к чужим постройкам,
  аварийное завершение/восстановление, награды один раз.

---

## 9. Сравнение v3 с исследованием

| Область | Уже в v3 | Не хватает | Упрощено | Стоит перенести |
|---|---|---|---|---|
| Инвентарь | атомарно, слоты | журнал (ledger) | — | `$transaction` + `@@unique` + ledger (realtime) |
| Анти-дубль | PK по слоту, action_id | ledger, reward-once | — | `inventory_ledger`, `recordResult` |
| Бой | applyDamage | hitboxes/лаг-компенсация/falloff/headshot/щит | сильно | combat.js (survival-legends) |
| Ввод/анти-чит | rate limit | очередь с seq и лимитом 40 | — | `queueInputs` |
| Ресурсы | FOR UPDATE, drops | — | — | `SELECT FOR UPDATE` |
| Строительство | граф опор | распределение нагрузки (Gustave) | приемлемо | концепция Gustave |
| Владение | единый источник | — | — | — |
| Токены | token_version | refresh_tokens/отзыв | — | `RefreshToken` (realtime) |
| Реконнект | last_seen | sessions + grace | — | `Session` + `reconnect` |
| Синхронизация | снапшот+дельты | — | — | — |
| Тесты | список | реальные unit+integration | — | match.test.js / integration.test.js |

---

## 10. Порядок разработки (зависимости)

| Фаза | Содержание | Зависит от |
|---|---|---|
| 0 | `config.js`, `db.js`, `schema.sql` (вкл. sessions/refresh_tokens/ledger) | — |
| 1 | `saver.js` + транзакции + тесты | 0 |
| 2 | Идентификация/токены/refresh_tokens; комнаты↔worlds | 1 |
| 3 | `world.js` + `world_players` + авторитетное движение | 2 |
| 4 | Каталог + `inventory.js` (ledger, атомарные) + тесты | 3 |
| 5 | `resources.js` (FOR UPDATE, drops) | 3 |
| 6 | `building.js` + устойчивость/обрушение + ремонт | 4,5 |
| 7 | `ownership.js` + двери/замки/территории | 6 |
| 8 | `combat.js` (hitboxes/лаг-компенсация) + PvP | 7 |
| 9 | Протокол (снапшот+дельты) + реконнект + UI | 8 |
| 10 | Сквозные тесты (unit+integration) | 1–9 |

---

## 11. Оставшиеся ограничения (🔴)

1. Восстановление утраченного токена (нет e-mail/внешнего сервиса).
2. Физика/коллизии — нужны для валидации пролётов.
3. Размер мира/чанкинг; политика эвикции кэша.
4. Анти-гриф: рейд-таймеры, деградация (decay).
5. Безопасные зоны PvP — параметры не зафиксированы.
6. Лимит одновременных миров в памяти не задан.
7. `access_control.entity_id` — полиморфная ссылка без FK (осознанно).
8. Модель Gustave (распределение напряжений) — только концепция, не переносится.
