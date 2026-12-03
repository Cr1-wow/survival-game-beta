# Survival Game — Архитектурный план v6 (Three.js + Node.js + PostgreSQL)

> Статус: **проектирование**. Реализация не начата. Каркас (`server.js`, `public/`)
> сохраняется. Никакого кода, SQL-файлов и миграций на этом этапе не создаётся.
> v6 = v5 + исправления по результатам **четвёртого аудита**: составные FK с
> `UNIQUE(world_id, id)`, `ON DELETE SET NULL (column)`, мировая принадлежность
> команд, переработанная идемпотентность инвентаря (действие + журнал), согласованные
> сессии/токены по устройствам, математика нагрузки опор, нормализованные права,
> отдельные типы ресурсов, ограничения `durability`, тесты.

---

## 0. Исследование репозиториев (выводы, подтверждённые кодом)

(см. v5 §0 — без изменений: NUVORA, realtime-game-server, survival-legends-reborn,
Gustave; лицензии MIT/без лицензии; брать только паттерны/данные, не код.)

---

## 1. Архитектура (без изменений)

Сервер — единственный авторитет. Комнаты = постоянные миры (`world_id`).
Тик 20/с; клиенту — начальный снапшот + дельты. Three.js + Node.js + ws + PostgreSQL.

---

## 2. Идентификация, авторизация, сессии (уточнено v6)

- `players` — глобальный аккаунт; токен хранится как SHA-256.
- Access (24 ч) + refresh (30 дн) токены; ротация; reuse → отзыв **цепочки
  данного устройства** (не всех миров/устройств).
- `sessions` — по миру и устройству; статус `ACTIVE/DISCONNECTED/ENDED`.
- Grace 45 с; реконнект переотправляет полный снапшот.

### 2.1 Токены

- Access: 128 бит, `sha256` в `players.auth_token_hash`; `token_version`
  инкрементируется при отзыве (инвалидация всех access-токенов).
- Refresh: запись в `refresh_tokens` с `device_id`, `session_id`,
  `token_hash`, `expires_at`, `revoked_at`, `replaced_by`.
- Ротация: при обмене выдаётся новый refresh, старый `revoked_at = now()`.
- Reuse-защита: если предъявлен уже отозванный refresh — отзыв всех
  refresh-токенов с тем же `(player_id, device_id)` (не других устройств).
- Отзыв: выход, смена пароля, подозрительная активность → `revoked_at`.

### 2.2 Сессии и реконнект

- При подключении создаётся `sessions` со статусом `ACTIVE`.
- Разрыв → `DISCONNECTED`, персонаж остаётся `reconnectGrace` (45 с).
- После 45 с → `ENDED`, персонаж удаляется/помечается мёртвым.
- **Дубликат активной сессии** запрещён частичным уникальным индексом:
  `UNIQUE (world_id, player_id, device_id) WHERE status='ACTIVE'`.
- Реконнект: `DISCONNECTED` → `ACTIVE`; `ENDED` → новая сессия + новый персонаж.
- Завершение сессии в одном мире **не** отзывает токены других миров/устройств:
  отзыв привязан к `session_id`/`device_id`.

---

## 3. SQL-схема PostgreSQL (аудит v6)

> Порядок создания: `worlds` → `players` → `item_defs` → `resource_types` →
> `teams` → `world_players` → дочерние. Составные FK требуют
> `UNIQUE(world_id, id)` на `teams` и `structures`.

### 3.1 Миры
```sql
CREATE TABLE worlds (
  id            BIGSERIAL PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  seed          INT NOT NULL DEFAULT 0,
  pvp_enabled   BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 3.2 Игроки
```sql
CREATE TABLE players (
  id             BIGSERIAL PRIMARY KEY,
  display_name   TEXT NOT NULL DEFAULT 'Survivor',
  auth_token_hash TEXT UNIQUE,
  token_version  INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

### 3.3 Каталог предметов
```sql
CREATE TABLE item_defs (
  item_type      TEXT PRIMARY KEY,
  category       TEXT NOT NULL,
  stack_max      INT NOT NULL DEFAULT 64 CHECK (stack_max > 0),
  damage         INT NOT NULL DEFAULT 0 CHECK (damage >= 0),
  armor          INT NOT NULL DEFAULT 0 CHECK (armor >= 0),
  durability_max INT NOT NULL DEFAULT 0 CHECK (durability_max >= 0),
  harvest_power  INT NOT NULL DEFAULT 0 CHECK (harvest_power >= 0),
  weight         FLOAT8 NOT NULL DEFAULT 1 CHECK (weight > 0),
  load_capacity  FLOAT8,                 -- для строительных элементов
  is_stackable   BOOLEAN NOT NULL DEFAULT true
);
```

### 3.4 Типы ресурсов (отдельная сущность от предметов)
```sql
CREATE TABLE resource_types (
  r_type          TEXT PRIMARY KEY,
  harvest_tool    TEXT REFERENCES item_defs(item_type),
  respawn_seconds INT NOT NULL DEFAULT 300 CHECK (respawn_seconds >= 0)
);
```

### 3.5 Команды и персонажи
```sql
CREATE TABLE teams (
  id        BIGSERIAL PRIMARY KEY,
  world_id  BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  UNIQUE (world_id, name),
  UNIQUE (world_id, id)                 -- для составных FK
);

CREATE TABLE world_players (
  world_id   BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id  BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id    BIGINT,
  x FLOAT8 NOT NULL, y FLOAT8 NOT NULL, z FLOAT8 NOT NULL DEFAULT 0,
  health     INT NOT NULL DEFAULT 100 CHECK (health BETWEEN 0 AND 100),
  equipped_weapon TEXT REFERENCES item_defs(item_type),
  equipped_armor  TEXT REFERENCES item_defs(item_type),
  last_seen  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, player_id),
  FOREIGN KEY (world_id, team_id) REFERENCES teams(world_id, id)
    ON DELETE SET NULL (team_id)
);
```

### 3.6 Инвентари (durability + world FK)
```sql
CREATE TABLE inventory_items (
  world_id   BIGINT NOT NULL,
  player_id  BIGINT NOT NULL,
  slot       INT NOT NULL CHECK (slot BETWEEN 0 AND 39),
  item_type  TEXT NOT NULL REFERENCES item_defs(item_type),
  qty        INT NOT NULL CHECK (qty > 0),
  durability INT CHECK (durability IS NULL OR durability >= 0),
  PRIMARY KEY (world_id, player_id, slot),
  FOREIGN KEY (world_id, player_id) REFERENCES world_players(world_id, player_id)
    ON DELETE CASCADE
);
```

**Правила durability:**
- Если `item_defs.durability_max = 0` → `durability IS NULL` (не изнашивается).
- Если `durability_max > 0` → `durability` ∈ `[0, durability_max]`, проверяется
  сервером при каждой мутации (БД CHECK только `>= 0`, верхняя граница —
  серверная валидация по `item_defs`).
- При `durability = 0` предмет удаляется (ломается) — серверная логика.
- При переносе (инвентарь↔сундук) `durability` переносится.
- Изнашиваемые предметы **не стакаются**: `is_stackable = false` при
  `durability_max > 0`; стак проверяется по `(item_type, durability)`.

### 3.7 Сундуки
```sql
CREATE TABLE containers (
  id              BIGSERIAL PRIMARY KEY,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  c_type          TEXT NOT NULL,
  x FLOAT8 NOT NULL, y FLOAT8 NOT NULL, z FLOAT8 NOT NULL,
  rot_y           FLOAT8 NOT NULL DEFAULT 0,
  health          INT NOT NULL DEFAULT 100 CHECK (health >= 0),
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id)
);

CREATE TABLE container_items (
  container_id BIGINT NOT NULL REFERENCES containers(id) ON DELETE CASCADE,
  slot      INT NOT NULL CHECK (slot BETWEEN 0 AND 23),
  item_type TEXT NOT NULL REFERENCES item_defs(item_type),
  qty      INT NOT NULL CHECK (qty > 0),
  durability INT CHECK (durability IS NULL OR durability >= 0),
  PRIMARY KEY (container_id, slot)
);
```

### 3.8 Ресурсные узлы и дропы
```sql
CREATE TABLE resource_nodes (
  id         BIGSERIAL PRIMARY KEY,
  world_id   BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  r_type     TEXT NOT NULL REFERENCES resource_types(r_type),
  x FLOAT8 NOT NULL, y FLOAT8 NOT NULL, z FLOAT8 NOT NULL,
  remaining  INT NOT NULL DEFAULT 100 CHECK (remaining >= 0),
  respawn_at TIMESTAMPTZ
);

CREATE TABLE resource_drops (
  id BIGSERIAL PRIMARY KEY,
  node_type TEXT NOT NULL REFERENCES resource_types(r_type),
  item_type TEXT NOT NULL REFERENCES item_defs(item_type),
  min_qty   INT NOT NULL DEFAULT 1 CHECK (min_qty > 0),
  max_qty   INT NOT NULL DEFAULT 1 CHECK (max_qty >= min_qty),
  probability FLOAT8 NOT NULL DEFAULT 1.0 CHECK (probability BETWEEN 0 AND 1)
);
```

### 3.9 Постройки и граф опор
```sql
CREATE TABLE structures (
  id        BIGSERIAL PRIMARY KEY,
  world_id  BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  s_type    TEXT NOT NULL CHECK (s_type IN
            ('foundation','wall','door','ceiling','roof','pillar')),
  x FLOAT8 NOT NULL, y FLOAT8 NOT NULL, z FLOAT8 NOT NULL,
  rot_y     FLOAT8 NOT NULL DEFAULT 0,
  health    INT NOT NULL CHECK (health >= 0),
  max_health INT NOT NULL CHECK (max_health > 0),
  weight    FLOAT8 NOT NULL DEFAULT 5 CHECK (weight > 0),
  parent_id BIGINT,
  support_id BIGINT,
  UNIQUE (world_id, id),                      -- для составных FK
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id),
  FOREIGN KEY (world_id, parent_id)
    REFERENCES structures(world_id, id) ON DELETE SET NULL (parent_id),
  FOREIGN KEY (world_id, support_id)
    REFERENCES structures(world_id, id) ON DELETE SET NULL (support_id)
);

CREATE TABLE structure_supports (
  world_id     BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  structure_id BIGINT NOT NULL,
  support_id   BIGINT NOT NULL,
  load_share   FLOAT8 NOT NULL DEFAULT 0.5
               CHECK (load_share > 0 AND load_share <= 1),
  PRIMARY KEY (structure_id, support_id),
  FOREIGN KEY (world_id, structure_id) REFERENCES structures(world_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (world_id, support_id)   REFERENCES structures(world_id, id)
    ON DELETE CASCADE,
  CHECK (structure_id <> support_id)
);
```

**Индексы:**
```sql
CREATE INDEX idx_structures_world_pos ON structures (world_id, x, y, z);
CREATE INDEX idx_structure_supports_support ON structure_supports (world_id, support_id);
```

### 3.10 Двери, права доступа, нормализованные разрешения
```sql
CREATE TABLE doors (
  id           BIGSERIAL PRIMARY KEY,
  world_id     BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  structure_id BIGINT NOT NULL,
  locked       BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (world_id, structure_id),
  FOREIGN KEY (world_id, structure_id) REFERENCES structures(world_id, id)
    ON DELETE CASCADE
);

CREATE TABLE access_control (
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  entity_type     TEXT NOT NULL CHECK (entity_type IN
                  ('structure','container','door','territory')),
  entity_id       BIGINT NOT NULL,
  owner_player_id BIGINT,
  is_public       BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY (world_id, entity_type, entity_id),
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id)
);

CREATE TABLE entity_permissions (
  world_id          BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  entity_type       TEXT NOT NULL,
  entity_id         BIGINT NOT NULL,
  grantee_type      TEXT NOT NULL CHECK (grantee_type IN ('player','team','public')),
  grantee_player_id BIGINT,
  grantee_team_id   BIGINT,
  id                BIGSERIAL,
  PRIMARY KEY (id),
  FOREIGN KEY (world_id, entity_type, entity_id)
    REFERENCES access_control(world_id, entity_type, entity_id) ON DELETE CASCADE,
  FOREIGN KEY (world_id, grantee_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE CASCADE,
  FOREIGN KEY (world_id, grantee_team_id)
    REFERENCES teams(world_id, id) ON DELETE CASCADE,
  CHECK (
    (grantee_type='public' AND grantee_player_id IS NULL AND grantee_team_id IS NULL) OR
    (grantee_type='player' AND grantee_player_id IS NOT NULL AND grantee_team_id IS NULL) OR
    (grantee_type='team'   AND grantee_team_id IS NOT NULL AND grantee_player_id IS NULL)
  )
);
-- UNIQUE INDEX idx_entity_permissions_unique ON (world_id, entity_type, entity_id, grantee_type,
--   COALESCE(grantee_player_id, 0), COALESCE(grantee_team_id, 0))
-- (суррогатный PK, т.к. grantee_* nullable; COALESCE для корректной обработки NULL)

> Нормализованная таблица `entity_permissions` заменяет массивы `allowed_players`/
> `allowed_teams`. Каждая строка — одно разрешение, принадлежность к миру
> гарантируется составными FK.

### 3.11 Территории
```sql
CREATE TABLE territories (
  id              BIGSERIAL PRIMARY KEY,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  team_id         BIGINT,
  x FLOAT8 NOT NULL, y FLOAT8 NOT NULL, z FLOAT8 NOT NULL,
  radius          FLOAT8 NOT NULL DEFAULT 10 CHECK (radius > 0),
  is_public       BOOLEAN NOT NULL DEFAULT false,
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id),
  FOREIGN KEY (world_id, team_id)
    REFERENCES teams(world_id, id) ON DELETE SET NULL (team_id)
);
```

### 3.12 Крафт
```sql
CREATE TABLE craft_recipes (
  recipe_id  BIGSERIAL PRIMARY KEY,
  result_type TEXT NOT NULL REFERENCES item_defs(item_type),
  result_qty  INT NOT NULL DEFAULT 1 CHECK (result_qty > 0),
  station     TEXT NOT NULL DEFAULT 'hand'
);

CREATE TABLE recipe_ingredients (
  recipe_id BIGINT NOT NULL REFERENCES craft_recipes(recipe_id) ON DELETE CASCADE,
  item_type TEXT NOT NULL REFERENCES item_defs(item_type),
  qty       INT NOT NULL CHECK (qty > 0),
  PRIMARY KEY (recipe_id, item_type)
);
```

### 3.13 Сессии и токены (по устройствам)
```sql
CREATE TABLE sessions (
  id        BIGSERIAL PRIMARY KEY,
  world_id  BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL DEFAULT 'unknown',
  status    TEXT NOT NULL DEFAULT 'ACTIVE'
            CHECK (status IN ('ACTIVE','DISCONNECTED','ENDED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ,
  FOREIGN KEY (world_id, player_id) REFERENCES world_players(world_id, player_id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX idx_sessions_one_active
  ON sessions (world_id, player_id, device_id) WHERE status = 'ACTIVE';

CREATE TABLE refresh_tokens (
  id          BIGSERIAL PRIMARY KEY,
  player_id   BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  session_id  BIGINT REFERENCES sessions(id) ON DELETE CASCADE,
  device_id   TEXT NOT NULL DEFAULT 'unknown',
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by BIGINT REFERENCES refresh_tokens(id) ON DELETE SET NULL
);

CREATE INDEX idx_refresh_tokens_player_device
  ON refresh_tokens (player_id, device_id);
```

### 3.14 Журнал инвентаря (действие + записи)
```sql
CREATE TABLE inventory_actions (
  id          BIGSERIAL PRIMARY KEY,
  world_id    BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id   BIGINT NOT NULL,
  action_id   UUID NOT NULL,
  action_type TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending'
              CHECK (status IN ('pending','committed','failed')),
  result_json JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (world_id, player_id) REFERENCES world_players(world_id, player_id)
    ON DELETE CASCADE,
  UNIQUE (world_id, action_id)
);

CREATE TABLE inventory_ledger (
  id              BIGSERIAL PRIMARY KEY,
  action_row_id   BIGINT NOT NULL REFERENCES inventory_actions(id) ON DELETE CASCADE,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id       BIGINT NOT NULL,
  item_type       TEXT NOT NULL REFERENCES item_defs(item_type),
  delta           INT NOT NULL,
  balance_after   INT NOT NULL CHECK (balance_after >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  FOREIGN KEY (world_id, player_id) REFERENCES world_players(world_id, player_id)
    ON DELETE CASCADE
);

CREATE INDEX idx_ledger_action ON inventory_ledger (action_row_id);
```

> **Идемпотентность**: `action_id` уникален в рамках `(world_id, action_id)` в
> `inventory_actions`. Одно действие может порождать **несколько** строк ledger
> (разные `item_type`). Повторное выполнение с тем же `action_id` возвращает
> `result_json` без повторной мутации. Параллельное выполнение сериализуется
> через `SELECT … FOR UPDATE` по строке `inventory_actions`.

---

## 4. Системы

### 4.1 inventory.js (атомарные операции)

**Алгоритм выполнения действия (транзакция):**
```
BEGIN;
  -- 1. Регистрация/поиск действия
  SELECT * FROM inventory_actions
    WHERE world_id=$1 AND action_id=$2 FOR UPDATE;
  if found and status='committed': return result_json (без мутации);
  if found and status='pending':  -- параллельное выполнение
     rollback; return {error:'action_in_progress'};
  if not found:
     INSERT inventory_actions(... status='pending');

  -- 2. FOR UPDATE по затронутым строкам inventory_items/container_items
  -- 3. Валидация ресурсов, ёмкости, durability
  -- 4. Мутация (UPDATE/INSERT/DELETE)
  -- 5. Запись ledger (одна строка на каждый item_type)
  -- 6. Обновление status='committed', result_json=...
COMMIT;  -- при ошибке ROLLBACK, status='failed'
```

- `addItem` → `{taken, leftover, dropped}` (по survival-legends).
- `moveItem`/`transferToContainer`/`splitStack`/`mergeStacks`/`dropItem`/
  `pickupItem`/`craftItem` — все через эту схему.
- `craftItem`: списать ингредиенты, выдать результат, несколько ledger-строк.

**Защита от дублирования:**
1. `UNIQUE(world_id, action_id)` в `inventory_actions`.
2. `SELECT … FOR UPDATE` сериализует параллельные запросы.
3. Серверная проверка до мутации + кэшированный `result_json`.
4. Транзакция откатывается при любой ошибке.

### 4.2 combat.js

- `hitboxes` — AABB тела + сфера головы.
- `raycast`/`rayAabb`/`raySphere` — попадание.
- `positionAt(player, time)` — лаг-компенсация по кольцевому буферу.
- `damageFor(weapon, dist, head)` — база × falloff × headMult.
- `applyDamage` — щит, броня, friendly-fire, safe-zone, `pvp_enabled`.
- `equip` — проверка наличия в инвентаре + `durability > 0`.

**Кольцевой буфер истории (в памяти, не в БД):**
- 6 слотов (300 мс при 20 Гц); структура `{timestamp, x, y, z}`.
- `positionAt`: линейная интерполяция; clamp при выходе за 300 мс.
- Очищается при выходе; не сохраняется.

**Серверная валидация атак:**
- Экипировка: `equipped_weapon` ссылается на предмет в инвентаре.
- Прочность: `durability > 0` или `NULL`; после атаки `durability -= 1`;
  при 0 — предмет удаляется.
- Дистанция ≤ дальность оружия.
- Скорость: не чаще `fire_rate`.
- Урон вычисляется сервером; клиент не шлёт урон.
- Friendly-fire по команде (если `friendly_fire=false` — отклонение).
- Safe-zone → отклонение.

### 4.3 Ввод и анти-флуд

- `queueInputs(conn, list)` — очередь с `seq`, лимит **40**.
- `action_id` + `inventory_actions` — идемпотентность.
- Rate limit: 10 действий/сек → `rate_limited`.

### 4.4 Строительство и устойчивость

- `placeStructure` — проверка территории, материала, опор, **ацикличности**
  (DFS: новая вершина не должна быть своим предком).
- До **4 опор** на элемент (`structure_supports`).
- `checkStability(world, removedId)` — BFS по `structure_supports`.

**Математика нагрузки:**
- Элемент E: вес `w_E`, опоры S(E) с долями `λ_{E,s}` ∈ (0,1],
  `Σ λ = 1`.
- Нагрузка на опору s от E: `L_{E,s} = w_E · λ_{E,s}`.
- Суммарная нагрузка на s: `L_s = Σ_{E: s∈S(E)} L_{E,s}`.
- Допустимость: `L_s ≤ C_s` (load_capacity) для всех s.
- Размещение: если хотя бы одна опора превышает capacity → `overloaded`,
  отклонение.
- Разрушение опоры X:
  1. Для каждого E, где X∈S(E): удалить ребро (E,X).
  2. Если S(E) пусто → E нестабилен (обрушение).
  3. Иначе перераспределить: `λ'_{E,s} = λ_{E,s} / (1 - λ_{E,X})`
     для оставшихся s (ренормализация).
  4. Пересчитать `L_s`; если превышение → зависимые E обрушиваются каскадом.
  5. Повторять до стабилизации.
- Ацикличность: граф зависимостей (элемент→опоры) должен быть DAG.
  Проверка при размещении: DFS от кандидата-опоры; если достигаем
  размещаемый элемент → цикл → отклонение.

### 4.5 Ресурсы

- `harvest`: `SELECT … FOR UPDATE` по `resource_nodes`; проверка `remaining`,
  дистанции, `harvest_power`; дроп по `resource_drops` (node_type →
  resource_types, item_type → item_defs).
- `tickRespawns`: восстановление по `respawn_at`.
- Защита от одновременного сбора: `FOR UPDATE` сериализует; второй видит
  обновлённый `remaining`.

### 4.6 Права доступа

- `canAccess(world, entity, player)`: владелец → `is_public` →
  `entity_permissions` (player/team). `doors` хранит только `locked`.
- Единый источник — `access_control` + `entity_permissions`.

---

## 5. Защита сервера (анти-чит)

- Валидация `t`, `JSON.parse` try/catch, `maxPayload`, clamp.
- Очередь ввода (лимит 40) + `seq`.
- `action_id` + `inventory_actions` — идемпотентность.
- Дистанция/скорость/ресурсы/урон/права — серверные.
- Path traversal → 404.
- Награды один раз (по survival-legends).

---

## 6. Сохранение

- **Критические (write-through, транзакция):** размещение/удаление постройки,
  крафт, перенос предметов, смена прав, сбор ресурсов, смерть.
- **Периодические (30 с):** позиции, здоровье, таймеры — батч-запись
  (`UPDATE … WHERE world_id AND player_id` в одной транзакции).
- **WAL:** защищает зафиксированные транзакции; данные только в памяти
  после сбоя теряются (приемлемо для позиций). Восстановление из БД.
- **Завершение:** `SIGTERM`/`SIGINT` → flush; **таймаут 10 с** → принудительный
  выход. Выгрузка пустой комнаты — полное сохранение.
- **Восстановление:** сервер стартует → загружает миры из БД → восстанавливает
  `world_players`, `structures`, `inventory_items`, `resource_nodes` → принимает
  подключения.

---

## 7. Синхронизация и реконнект

### 7.1 Снапшот (initial)
```json
{ "t":"snapshot","seq":12345,
  "world":{"id":1,"code":"ABCD","pvp":true},
  "self":{"id":42,"x":100,"y":200,"z":0,"hp":100,"weapon":"rifle","armor":"vest"},
  "inventory":[{"slot":0,"type":"wood","qty":50,"dur":null}],
  "players":[{"id":7,"name":"Bob","x":50,"y":60,"z":0,"hp":80,"team":3}],
  "structures":[{"id":1,"type":"wall","x":10,"y":20,"z":0,"hp":100,"maxHp":100,"owner":42}],
  "resources":[{"id":5,"type":"tree","x":30,"y":40,"z":0,"remaining":80,"respawnAt":null}],
  "containers":[{"id":2,"type":"chest","x":15,"y":25,"z":0,"items":[{"slot":0,"type":"stone","qty":10}]}]
}
```

### 7.2 Дельта (каждый тик)
```json
{ "t":"delta","seq":12346,"baseSeq":12345,
  "players":{"7":{"x":51,"y":61,"hp":75}},
  "structures":{"1":{"hp":90}},
  "resources":{"5":{"remaining":75}},
  "removed":{"players":[],"structures":[],"resources":[]}
}
```
- `seq` — глобальный номер дельты (монотонно).
- `baseSeq` — номер снапшота/дельты, на основе которой вычислена.
- Клиент применяет дельту только если `baseSeq == lastAppliedSeq`; иначе
  запрашивает полный снапшот.

### 7.3 Восстановление после пропуска
1. Клиент отслеживает `lastAppliedSeq`.
2. Дельта с `baseSeq ≠ lastAppliedSeq` → клиент шлёт `{t:"resync"}`.
3. Сервер отвечает полным снапшотом с текущим `seq`.
4. Клиент сбрасывает состояние и применяет снапшот.

### 7.4 Реконнект
- Клиент шлёт `{t:"join", token, room, device}`.
- Сервер: сессия `DISCONNECTED` → `ACTIVE` или создаёт новую.
- Сервер отправляет полный снапшот с текущим `seq`.

---

## 8. Тестирование

### 8.1 Unit (без сокетов)
1. Бой: hits/damage/fire-rate/aim, friendly-fire, щит, подбор.
2. Анти-флуд ввода: очередь >40 → `inputsDropped`.
3. Реконнект: грейс 45 с, восстановление, награды один раз.
4. Инвентарь: `addItem` → `{taken,leftover,dropped}`; split/merge/transfer.
5. Крафт: списание, выдача, откат при нехватке.
6. Строительство: ацикличность, несколько опор, обрушение.
7. Нагрузка: превышение capacity → отклонение.
8. Права: владелец/публичный/игрок/команда.
9. Токены: ротация, отзыв, reuse → отзыв цепочки устройства.
10. Durability: уменьшение, ломка при 0, перенос между инвентарём/сундуком.
11. Нормализованные разрешения: grantee принадлежит миру.

### 8.2 Integration (реальный сервер + WS)
1. Join двух игроков, репликация движения.
2. Сетевой бой.
3. Path traversal → 404.
4. Version mismatch → close 4001.
5. Флуд → close 4008.
6. Дублирование предметов: два параллельных `moveItem` с одним `action_id`
   → один успех, один `duplicate_action`.
7. Несколько предметов в одном действии: крафт 3 ингредиентов → 3 строки
   ledger, один `action_id`; повтор → `duplicate_action`, без повторной мутации.
8. Одновременный сбор узла: два игрока → `FOR UPDATE` сериализует.
9. Разрушение опоры: обрушение зависимых → проверка в БД.
10. Множественные опоры: 2/3/4 опоры, перегрузка, перераспределение.
11. Доступ к чужим постройкам → `access_denied`.
12. Аварийное завершение: kill → рестарт → восстановление.
13. Graceful shutdown: SIGTERM → flush → ≤10 с.
14. Несколько устройств: токен устройства A не отзывается при отзыве B.
15. Несколько миров: один игрок в двух мирах — независимые персонажи.

### 8.3 Ожидаемые результаты (критические)
| Сценарий | Ожидаемый результат |
|---|---|
| Два `moveItem` с одним `action_id` | Один успех, второй — `duplicate_action` |
| Крафт с 3 ингредиентами, повтор с тем же `action_id` | Один успех; повтор — `duplicate_action`, без повторной мутации |
| Два игрока собирают один узел (remaining=10) | Первый получает 10, второй — 0/остаток |
| Удаление опоры под стеной | Стена обрушается, запись удалена из `structures` |
| 4 опоры, одна удаляется | Нагрузка перераспределяется; если превышение — обрушение |
| Игрок без прав открывает чужой сундук | `access_denied` |
| Kill сервера + рестарт | Все данные восстановлены из БД |
| Graceful shutdown | Данные сохранены, завершение ≤10 с |
| Reuse отозванного refresh (устройство A) | Отзыв цепочки устройства A; устройство B не затронуто |
| Изнашиваемый предмет durability=0 | Предмет удаляется |

---

## 9. Сравнение v5 с v6

| Область | v5 | v6 (исправлено) |
|---|---|---|
| structures/teams UNIQUE | нет (world_id,id) | добавлено `UNIQUE(world_id, id)` |
| ON DELETE SET NULL | составной FK целиком | `SET NULL (column)` — только nullable колонка |
| team_id принадлежность миру | одиночный FK | составной FK (world_id, team_id) → teams |
| инвентарь идемпотентность | один action_id на всю операцию | `inventory_actions` + `inventory_ledger` (N строк на действие), status/result_json, FOR UPDATE |
| сессии/токены | глобальный отзыв | по устройству/сессии; частичный уникальный индекс активной сессии |
| нагрузка опор | качественно | математика: λ, L_s, C_s, ренормализация |
| права доступа | массивы | нормализованная `entity_permissions` |
| ресурсы | node_type → item_defs | отдельный `resource_types` |
| durability | поле + правила | CHECK + серверная валидация + ломка при 0 |
| тесты | список | конкретные сценарии + ожидаемые результаты |

---

## 10. Порядок разработки

| Фаза | Содержание | Зависит от |
|---|---|---|
| 0 | `config.js`, `db.js`, `schema.sql` (вкл. все таблицы v6) | — |
| 1 | `saver.js` + транзакции + тесты | 0 |
| 2 | Идентификация/токены/refresh; комнаты↔worlds | 1 |
| 3 | `world.js` + `world_players` + движение | 2 |
| 4 | Каталог + `inventory.js` (actions/ledger) + тесты | 3 |
| 5 | `resources.js` (FOR UPDATE, drops, resource_types) | 3 |
| 6 | `building.js` + нагрузка/обрушение + ремонт | 4,5 |
| 7 | `ownership.js` + двери/замки/территории + entity_permissions | 6 |
| 8 | `combat.js` (hitboxes/лаг-компенсация/durability) + PvP | 7 |
| 9 | Протокол (снапшот+дельты) + реконнект + UI | 8 |
| 10 | Сквозные тесты | 1–9 |

---

## 11. Оставшиеся ограничения

1. Восстановление утраченного токена (нет внешнего сервиса).
2. Физика/коллизии для валидации пролётов.
3. Размер мира/чанкинг; эвикция кэша.
4. Анти-гриф: рейд-таймеры, деградация.
5. Безопасные зоны PvP — параметры.
6. Лимит миров в памяти.
7. `access_control.entity_id` — полиморфная ссылка без FK (осознанно).
8. Модель Gustave — только концепция.
9. SQL не проверен исполнением (нет PostgreSQL).
10. Эффективность массивов/индексов при больших списках.

---

## 12. Проверка совместимости с PostgreSQL (статический аудит)

> **Честное замечание:** живой PostgreSQL в песочнице отсутствует (`psql`/
> `pg_ctl` не установлены). SQL проверен статически по документации
> PostgreSQL 17. Выводы — результат чтения документации, не исполнения.

- **Порядок создания таблиц**: ✅ `worlds` → `players` → `item_defs` →
  `resource_types` → `teams` → `world_players` → дочерние. Составные FK
  ссылаются на уже созданные таблицы с `UNIQUE(world_id, id)`.
- **Составные FK**: ✅ `inventory_items(world_id, player_id)` →
  `world_players`; `structures(world_id, owner/parent/support)` →
  `world_players`/`structures`; `doors/structure_supports` → `structures`;
  `territories(world_id, owner/team)` → `world_players`/`teams`;
  `entity_permissions` → `access_control`/`world_players`/`teams`.
- **ON DELETE SET NULL (column)**: ✅ синтаксис `ON DELETE SET NULL (col)`
  поддерживается PostgreSQL 9+; `world_id` (NOT NULL) сохраняется, обнуляется
  только nullable колонка владельца.
- **ON DELETE CASCADE**: ✅ для дочерних/зависимых.
- **CHECK**: ✅ слоты, здоровье, qty, s_type, `structure_id <> support_id`,
  `load_share ∈ (0,1]`, `durability >= 0`, `balance_after >= 0`,
  grantee consistency.
- **UNIQUE**: ✅ `worlds.code`, `teams(world_id,name)` + `(world_id,id)`,
  `structures(world_id,id)`, `doors(world_id,structure_id)`,
  `inventory_actions(world_id,action_id)`, `refresh_tokens.token_hash`,
  `sessions` частичный уникальный индекс.
- **Транзакции**: ✅ описаны как BEGIN…COMMIT с `SELECT FOR UPDATE`.
- **Защита от дублирования**: ✅ `UNIQUE(world_id, action_id)` +
  `FOR UPDATE` + серверная проверка + кэшированный `result_json`.
- **Восстановление после сбоя**: ✅ WAL защищает зафиксированные транзакции;
  данные только в памяти теряются; восстановление из БД при старте.

---

## 13. Перечень исправлений (4-й аудит)

1. `structures` и `teams`: добавлены `UNIQUE(world_id, id)` для составных FK.
2. `ON DELETE SET NULL`: переведены на `SET NULL (column)` — `world_id`
   (NOT NULL) сохраняется.
3. Команды: `world_players.team_id` и `territories.team_id` → составные FK
   `(world_id, team_id) → teams(world_id, id)`.
4. Инвентарь: разделены `inventory_actions` (регистрация действия, status,
   result_json) и `inventory_ledger` (N строк на действие); идемпотентность
   по `(world_id, action_id)`; защита от параллельного повторного выполнения
   через `FOR UPDATE`.
5. Сессии: `sessions` + `refresh_tokens` согласованы через `device_id`/
   `session_id`; частичный уникальный индекс активной сессии; отзыв scoped
   по устройству.
6. Строительство: математика нагрузки (λ, L_s, C_s, ренормализация),
   до 4 опор, проверка суммы долей, перераспределение после разрушения.
7. Права: нормализованная `entity_permissions` вместо массивов; grantee
   принадлежит миру через составные FK.
8. Ресурсы: отдельная сущность `resource_types`; `resource_drops.node_type`
   → `resource_types`, `item_type` → `item_defs`.
9. Durability: CHECK `>= 0`, серверная валидация `≤ durability_max`, ломка
   при 0, перенос между контейнерами.
10. Тесты: добавлены сценарии (concurrent, несколько предметов в действии,
    несколько устройств, несколько миров) и ожидаемые результаты.

---

## 14. Оставшиеся нерешённые вопросы

1. Восстановление утраченного токена (нет внешнего сервиса).
2. Физика/коллизии для валидации пролётов.
3. Размер мира/чанкинг; эвикция кэша.
4. Анти-гриф: рейд-таймеры, деградация.
5. Безопасные зоны PvP — параметры.
6. Лимит миров в памяти.
7. `access_control.entity_id` — полиморфная ссылка без FK (осознанно).
8. Модель Gustave — только концепция.
9. SQL не проверен исполнением (нет PostgreSQL).
10. Эффективность индексов при больших списках разрешений.