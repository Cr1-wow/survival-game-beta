-- Survival Game — PostgreSQL Schema v6
-- Derived from PLAN.md v6, section 3.
-- Order: worlds → players → item_defs → resource_types → teams →
--        world_players → inventory_items → containers → container_items →
--        resource_nodes → resource_drops → structures → structure_supports →
--        doors → access_control → entity_permissions → territories →
--        craft_recipes → recipe_ingredients → sessions → refresh_tokens →
--        inventory_actions → inventory_ledger

-- 3.1 Worlds
CREATE TABLE IF NOT EXISTS worlds (
  id            BIGSERIAL PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,
  seed          INT NOT NULL DEFAULT 0,
  pvp_enabled   BOOLEAN NOT NULL DEFAULT true,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.1b World chunks (modified terrain data)
CREATE TABLE IF NOT EXISTS world_chunks (
  id          BIGSERIAL PRIMARY KEY,
  world_id    BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  cx          INT NOT NULL,
  cy          INT NOT NULL,
  modified    BOOLEAN NOT NULL DEFAULT false,
  heightmap   TEXT,
  last_saved  TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (world_id, cx, cy)
);

CREATE INDEX IF NOT EXISTS idx_world_chunks_world
  ON world_chunks (world_id, cx, cy);

-- 3.2 Players
CREATE TABLE IF NOT EXISTS players (
  id             BIGSERIAL PRIMARY KEY,
  display_name   TEXT NOT NULL DEFAULT 'Survivor',
  auth_token_hash TEXT UNIQUE,
  token_version  INT NOT NULL DEFAULT 0,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3.3 Item definitions
CREATE TABLE IF NOT EXISTS item_defs (
  item_type      TEXT PRIMARY KEY,
  category       TEXT NOT NULL,
  stack_max      INT NOT NULL DEFAULT 64 CHECK (stack_max > 0),
  damage         INT NOT NULL DEFAULT 0 CHECK (damage >= 0),
  armor          INT NOT NULL DEFAULT 0 CHECK (armor >= 0),
  durability_max INT NOT NULL DEFAULT 0 CHECK (durability_max >= 0),
  harvest_power  INT NOT NULL DEFAULT 0 CHECK (harvest_power >= 0),
  weight         FLOAT8 NOT NULL DEFAULT 1 CHECK (weight > 0),
  load_capacity  FLOAT8,
  is_stackable   BOOLEAN NOT NULL DEFAULT true
);

-- 3.4 Resource types (separate entity from items)
CREATE TABLE IF NOT EXISTS resource_types (
  r_type          TEXT PRIMARY KEY,
  harvest_tool    TEXT REFERENCES item_defs(item_type),
  respawn_seconds INT NOT NULL DEFAULT 300 CHECK (respawn_seconds >= 0)
);

-- 3.5 Teams and world players
CREATE TABLE IF NOT EXISTS teams (
  id        BIGSERIAL PRIMARY KEY,
  world_id  BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  UNIQUE (world_id, name),
  UNIQUE (world_id, id)
);

CREATE TABLE IF NOT EXISTS world_players (
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id       BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  team_id         BIGINT,
  x               FLOAT8 NOT NULL,
  y               FLOAT8 NOT NULL,
  z               FLOAT8 NOT NULL DEFAULT 0,
  health          INT NOT NULL DEFAULT 100 CHECK (health BETWEEN 0 AND 100),
  equipped_weapon TEXT REFERENCES item_defs(item_type),
  equipped_armor  TEXT REFERENCES item_defs(item_type),
  last_seen       TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (world_id, player_id),
  FOREIGN KEY (world_id, team_id) REFERENCES teams(world_id, id)
    ON DELETE SET NULL (team_id)
);

-- 3.5b Player wallet (coins)
ALTER TABLE world_players ADD COLUMN IF NOT EXISTS coins INT NOT NULL DEFAULT 0;

-- 3.3b Tool metadata columns (idempotent)
ALTER TABLE item_defs ADD COLUMN IF NOT EXISTS tool_kind TEXT;
ALTER TABLE item_defs ADD COLUMN IF NOT EXISTS tool_level INT NOT NULL DEFAULT 0 CHECK (tool_level >= 0);

-- 3.4b Resource hardness / tier columns (idempotent)
ALTER TABLE resource_types ADD COLUMN IF NOT EXISTS hardness INT NOT NULL DEFAULT 1 CHECK (hardness >= 0);
ALTER TABLE resource_types ADD COLUMN IF NOT EXISTS required_tier INT NOT NULL DEFAULT 0 CHECK (required_tier >= 0);

-- 3.5c Inventory item seed data (idempotent)
INSERT INTO item_defs (item_type, category, stack_max, damage, armor, durability_max, harvest_power, weight, is_stackable, tool_kind, tool_level) VALUES
  ('wood', 'resource', 99, 0, 0, 0, 0, 1, true, NULL, 0),
  ('stone', 'resource', 99, 0, 0, 0, 0, 1, true, NULL, 0),
  ('fiber', 'resource', 99, 0, 0, 0, 0, 1, true, NULL, 0),
  ('wooden_axe', 'tool', 1, 5, 0, 50, 2, 2, false, 'axe', 1),
  ('wooden_pickaxe', 'tool', 1, 2, 0, 59, 2, 2, false, 'pickaxe', 1),
  ('stone_axe', 'tool', 1, 9, 0, 131, 4, 3, false, 'axe', 2),
  ('stone_pickaxe', 'tool', 1, 8, 0, 131, 4, 3, false, 'pickaxe', 2),
  ('iron_axe', 'tool', 1, 9, 0, 250, 6, 4, false, 'axe', 3),
  ('iron_pickaxe', 'tool', 1, 4, 0, 250, 6, 4, false, 'pickaxe', 3)
ON CONFLICT (item_type) DO NOTHING;

UPDATE item_defs SET tool_kind = 'axe', tool_level = 1, harvest_power = 2, durability_max = 50 WHERE item_type = 'wooden_axe';
UPDATE item_defs SET tool_kind = 'pickaxe', tool_level = 1, harvest_power = 2, durability_max = 59 WHERE item_type = 'wooden_pickaxe';
UPDATE item_defs SET tool_kind = 'axe', tool_level = 2, harvest_power = 4, durability_max = 131 WHERE item_type = 'stone_axe';
UPDATE item_defs SET tool_kind = 'pickaxe', tool_level = 2, harvest_power = 4, durability_max = 131 WHERE item_type = 'stone_pickaxe';
UPDATE item_defs SET tool_kind = 'axe', tool_level = 3, harvest_power = 6, durability_max = 250 WHERE item_type = 'iron_axe';
UPDATE item_defs SET tool_kind = 'pickaxe', tool_level = 3, harvest_power = 6, durability_max = 250 WHERE item_type = 'iron_pickaxe';

-- 3.5d Resource type seed data (idempotent) — needed for resource_nodes FK
INSERT INTO resource_types (r_type, harvest_tool, respawn_seconds) VALUES
  ('tree', 'wooden_axe', 300),
  ('bush', NULL, 120),
  ('rock_small', 'stone_pickaxe', 180),
  ('rock_large', 'stone_pickaxe', 300),
  ('ore_iron', 'stone_pickaxe', 600),
  ('ore_stone', 'stone_pickaxe', 300)
ON CONFLICT (r_type) DO NOTHING;

UPDATE resource_types SET hardness = 5, required_tier = 1 WHERE r_type = 'tree';
UPDATE resource_types SET hardness = 2, required_tier = 0 WHERE r_type = 'bush';
UPDATE resource_types SET hardness = 3, required_tier = 2 WHERE r_type = 'rock_small';
UPDATE resource_types SET hardness = 8, required_tier = 2 WHERE r_type = 'rock_large';
UPDATE resource_types SET hardness = 10, required_tier = 3 WHERE r_type = 'ore_iron';
UPDATE resource_types SET hardness = 6, required_tier = 2 WHERE r_type = 'ore_stone';

-- 3.6 Inventory items
CREATE TABLE IF NOT EXISTS inventory_items (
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

-- 3.7 Containers
CREATE TABLE IF NOT EXISTS containers (
  id              BIGSERIAL PRIMARY KEY,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  c_type          TEXT NOT NULL,
  x               FLOAT8 NOT NULL,
  y               FLOAT8 NOT NULL,
  z               FLOAT8 NOT NULL,
  rot_y           FLOAT8 NOT NULL DEFAULT 0,
  health          INT NOT NULL DEFAULT 100 CHECK (health >= 0),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at      TIMESTAMPTZ,
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id)
);

-- 3.7b Containers loot/death additions (stage 4.7)
ALTER TABLE containers ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE containers ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS container_items (
  container_id BIGINT NOT NULL REFERENCES containers(id) ON DELETE CASCADE,
  slot         INT NOT NULL CHECK (slot BETWEEN 0 AND 23),
  item_type    TEXT NOT NULL REFERENCES item_defs(item_type),
  qty          INT NOT NULL CHECK (qty > 0),
  durability   INT CHECK (durability IS NULL OR durability >= 0),
  PRIMARY KEY (container_id, slot)
);

-- 3.8b Buildings (stage 4.4.2) — engine pieces persisted per world
CREATE TABLE IF NOT EXISTS buildings (
  id       TEXT NOT NULL,
  world_id BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  b_type   TEXT NOT NULL,
  tier     TEXT NOT NULL DEFAULT 'wood',
  x        FLOAT8 NOT NULL,
  y        FLOAT8 NOT NULL,
  z        FLOAT8 NOT NULL,
  yaw      FLOAT8 NOT NULL DEFAULT 0,
  hp       INT NOT NULL,
  max_hp   INT NOT NULL,
  owner_id TEXT,
  PRIMARY KEY (world_id, id)
);
CREATE INDEX IF NOT EXISTS idx_buildings_world_pos ON buildings (world_id, x, y, z);

-- 3.8c Tool cupboards / territories (stage 4.4.3)
CREATE TABLE IF NOT EXISTS tool_cupboards (
  id          TEXT NOT NULL,
  world_id    BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  building_id TEXT NOT NULL,
  owner_id    TEXT NOT NULL,
  radius      FLOAT8 NOT NULL DEFAULT 32,
  x           FLOAT8 NOT NULL,
  y           FLOAT8 NOT NULL,
  z           FLOAT8 NOT NULL,
  PRIMARY KEY (world_id, id)
);
CREATE INDEX IF NOT EXISTS idx_tc_world ON tool_cupboards (world_id);

CREATE TABLE IF NOT EXISTS cupboard_auth (
  world_id    BIGINT NOT NULL,
  cupboard_id TEXT NOT NULL,
  player_id   TEXT NOT NULL,
  perms       INT NOT NULL DEFAULT 0,
  is_owner    BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (world_id, cupboard_id, player_id),
  FOREIGN KEY (world_id, cupboard_id) REFERENCES tool_cupboards(world_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_auth_player ON cupboard_auth (world_id, player_id);

-- 3.8 Resource nodes and drops
CREATE TABLE IF NOT EXISTS resource_nodes (
  id         BIGSERIAL PRIMARY KEY,
  world_id   BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  r_type     TEXT NOT NULL REFERENCES resource_types(r_type),
  x          FLOAT8 NOT NULL,
  y          FLOAT8 NOT NULL,
  z          FLOAT8 NOT NULL,
  remaining  INT NOT NULL DEFAULT 100 CHECK (remaining >= 0),
  respawn_at TIMESTAMPTZ,
  UNIQUE (world_id, r_type, x, y)
);

CREATE TABLE IF NOT EXISTS resource_drops (
  id          BIGSERIAL PRIMARY KEY,
  node_type   TEXT NOT NULL REFERENCES resource_types(r_type),
  item_type   TEXT NOT NULL REFERENCES item_defs(item_type),
  min_qty     INT NOT NULL DEFAULT 1 CHECK (min_qty > 0),
  max_qty     INT NOT NULL DEFAULT 1 CHECK (max_qty >= min_qty),
  probability FLOAT8 NOT NULL DEFAULT 1.0 CHECK (probability BETWEEN 0 AND 1)
);

-- 3.9 Structures and support graph
CREATE TABLE IF NOT EXISTS structures (
  id              BIGSERIAL PRIMARY KEY,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  s_type          TEXT NOT NULL CHECK (s_type IN
                  ('foundation','wall','door','ceiling','roof','pillar')),
  x               FLOAT8 NOT NULL,
  y               FLOAT8 NOT NULL,
  z               FLOAT8 NOT NULL,
  rot_y           FLOAT8 NOT NULL DEFAULT 0,
  health          INT NOT NULL CHECK (health >= 0),
  max_health      INT NOT NULL CHECK (max_health > 0),
  weight          FLOAT8 NOT NULL DEFAULT 5 CHECK (weight > 0),
  parent_id       BIGINT,
  support_id      BIGINT,
  UNIQUE (world_id, id),
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id),
  FOREIGN KEY (world_id, parent_id)
    REFERENCES structures(world_id, id) ON DELETE SET NULL (parent_id),
  FOREIGN KEY (world_id, support_id)
    REFERENCES structures(world_id, id) ON DELETE SET NULL (support_id)
);

CREATE TABLE IF NOT EXISTS structure_supports (
  world_id       BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  structure_id   BIGINT NOT NULL,
  support_id     BIGINT NOT NULL,
  load_share     FLOAT8 NOT NULL DEFAULT 0.5
                 CHECK (load_share > 0 AND load_share <= 1),
  PRIMARY KEY (structure_id, support_id),
  FOREIGN KEY (world_id, structure_id) REFERENCES structures(world_id, id)
    ON DELETE CASCADE,
  FOREIGN KEY (world_id, support_id) REFERENCES structures(world_id, id)
    ON DELETE CASCADE,
  CHECK (structure_id <> support_id)
);

CREATE INDEX IF NOT EXISTS idx_structures_world_pos
  ON structures (world_id, x, y, z);
CREATE INDEX IF NOT EXISTS idx_structure_supports_support
  ON structure_supports (world_id, support_id);

-- 3.10 Doors, access control, normalized permissions
CREATE TABLE IF NOT EXISTS doors (
  id           BIGSERIAL PRIMARY KEY,
  world_id     BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  structure_id BIGINT NOT NULL,
  locked       BOOLEAN NOT NULL DEFAULT false,
  UNIQUE (world_id, structure_id),
  FOREIGN KEY (world_id, structure_id) REFERENCES structures(world_id, id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS access_control (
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

CREATE TABLE IF NOT EXISTS entity_permissions (
  id                BIGSERIAL PRIMARY KEY,
  world_id          BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  entity_type       TEXT NOT NULL,
  entity_id         BIGINT NOT NULL,
  grantee_type      TEXT NOT NULL CHECK (grantee_type IN ('player','team','public')),
  grantee_player_id BIGINT,
  grantee_team_id   BIGINT,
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

-- Unique index that handles NULLs correctly (COALESCE maps NULL to 0)
CREATE UNIQUE INDEX IF NOT EXISTS idx_entity_permissions_unique
  ON entity_permissions (world_id, entity_type, entity_id, grantee_type,
    COALESCE(grantee_player_id, 0), COALESCE(grantee_team_id, 0));

-- 3.11 Territories
CREATE TABLE IF NOT EXISTS territories (
  id              BIGSERIAL PRIMARY KEY,
  world_id        BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  owner_player_id BIGINT,
  team_id         BIGINT,
  x               FLOAT8 NOT NULL,
  y               FLOAT8 NOT NULL,
  z               FLOAT8 NOT NULL,
  radius          FLOAT8 NOT NULL DEFAULT 10 CHECK (radius > 0),
  is_public       BOOLEAN NOT NULL DEFAULT false,
  FOREIGN KEY (world_id, owner_player_id)
    REFERENCES world_players(world_id, player_id) ON DELETE SET NULL (owner_player_id),
  FOREIGN KEY (world_id, team_id)
    REFERENCES teams(world_id, id) ON DELETE SET NULL (team_id)
);

-- 3.12 Crafting
CREATE TABLE IF NOT EXISTS craft_recipes (
  recipe_id   BIGSERIAL PRIMARY KEY,
  result_type TEXT NOT NULL REFERENCES item_defs(item_type),
  result_qty  INT NOT NULL DEFAULT 1 CHECK (result_qty > 0),
  station     TEXT NOT NULL DEFAULT 'hand'
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  recipe_id BIGINT NOT NULL REFERENCES craft_recipes(recipe_id) ON DELETE CASCADE,
  item_type TEXT NOT NULL REFERENCES item_defs(item_type),
  qty       INT NOT NULL CHECK (qty > 0),
  PRIMARY KEY (recipe_id, item_type)
);

-- 3.13 Sessions and tokens
CREATE TABLE IF NOT EXISTS sessions (
  id         BIGSERIAL PRIMARY KEY,
  world_id   BIGINT NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
  player_id  BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  device_id  TEXT NOT NULL DEFAULT 'unknown',
  status     TEXT NOT NULL DEFAULT 'ACTIVE'
             CHECK (status IN ('ACTIVE','DISCONNECTED','ENDED')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at   TIMESTAMPTZ,
  FOREIGN KEY (world_id, player_id) REFERENCES world_players(world_id, player_id)
    ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_one_active
  ON sessions (world_id, player_id, device_id) WHERE status = 'ACTIVE';

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGSERIAL PRIMARY KEY,
  player_id   BIGINT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  session_id  BIGINT REFERENCES sessions(id) ON DELETE CASCADE,
  device_id   TEXT NOT NULL DEFAULT 'unknown',
  token_hash  TEXT NOT NULL UNIQUE,
  expires_at  TIMESTAMPTZ NOT NULL,
  revoked_at  TIMESTAMPTZ,
  replaced_by BIGINT REFERENCES refresh_tokens(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_player_device
  ON refresh_tokens (player_id, device_id);

-- 3.14 Inventory actions and ledger
CREATE TABLE IF NOT EXISTS inventory_actions (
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

CREATE TABLE IF NOT EXISTS inventory_ledger (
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

CREATE INDEX IF NOT EXISTS idx_ledger_action ON inventory_ledger (action_row_id);

-- Additional indexes for common queries
CREATE INDEX IF NOT EXISTS idx_inventory_items_world_player
  ON inventory_items (world_id, player_id);
CREATE INDEX IF NOT EXISTS idx_containers_world
  ON containers (world_id);
CREATE INDEX IF NOT EXISTS idx_resource_nodes_world
  ON resource_nodes (world_id);
CREATE INDEX IF NOT EXISTS idx_world_players_world
  ON world_players (world_id);
CREATE INDEX IF NOT EXISTS idx_sessions_world_player
  ON sessions (world_id, player_id);