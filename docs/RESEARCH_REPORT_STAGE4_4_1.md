# Этап 4.4.1 — Исследование готовых систем строительства

> Статус: **исследование завершено**, реализация не начата.
> Ограничения соблюдены: код не изменялся, зависимости не устанавливались, существующие системы не переписывались.

---

## 1. Цель исследования

Найти готовые open-source решения для системы строительства в survival-игре на стеке Three.js + Node.js + WebSocket + PGlite/PostgreSQL:

1. Размещение построек (фундаменты, стены, полы, потолки, крыши, двери; snap points; поворот; проверка столкновений и допустимости).
2. Структурная устойчивость (опоры, связи, проверка фундамента, обнаружение потерявших поддержку конструкций).
3. Разрушение (прочность, урон, разрушение, влияние разрушения опор).
4. Владение и доступ (владелец, разрешения, совместное строительство, доступ союзников).

Приоритет лицензий: MIT, Apache-2.0, BSD. Источники: GitHub, npm. Изучались реальные README/LICENSE/исходники, а не только описания.

---

## 2. Анализ текущей архитектуры проекта (что уже есть)

- Открытый мир 4096×4096, чанки 64×64, террейн, ресурсы, добыча, инвентарь.
- Серверная авторитетность: состояние, позиции, урон, таймеры — на сервере; клиент отправляет только ввод.
- БД: PGlite/PostgreSQL, схема `worlds`, `world_players`, `resource_nodes`, `inventory_items`, `containers`, `container_items`, `structure_*` отсутствуют.
- Рендер: Three.js r180, процедурная геометрия, InstancedMesh для ресурсов.
- Коллизии: собственный `canMoveTo` (AABB, высота, вода, slope).

**Вывод:** строительства в проекте пока нет. Нужен новый модуль, не ломающий чанки/террейн/ресурсы/инвентарь.

---

## 3. Найденные решения

### 3.1. bridge-mind/voxelcraft — MIT, одиночный HTML, Minecraft-клон

- **URL:** https://github.com/bridge-mind/voxelcraft
- **Лицензия:** MIT (Copyright 2026 BridgeMind) — LICENSE проверен.
- **Технологии:** Three.js r128, vanilla JS, один HTML-файл (288 KB), без сервера.
- **Что реализовано (релевантное):**
  - Размещение блоков (voxel grid), двери, сундуки, факелы, печь.
  - Инвентарь, крафт 2×2/3×3.
  - Базовый raycast/выбор блока для размещения/удаления.
- **Чего НЕТ:** snap points для строительных элементов (фундамент/стена/пол/крыша как отдельные типы), структурная устойчивость, владение/разрешения, сервер-авторитет.
- **Совместимость:** средняя. Vanilla JS совместим, но r128 (мы r180), одиночный файл (мы модульная архитектура), voxel-блоки (мы — ресурс-ноды/объекты), нет сервера.
- **Вердикт:** ✅ Можно адаптировать **паттерны размещения** (raycast → grid snap, проверка коллизий, валидация соседней опоры). Не прямая интеграция — код переносится вручную.

### 3.2. Mohith26/epic-voxel-structural-stability — лицензия не указана

- **URL:** https://github.com/Mohith26/epic-voxel-structural-stability
- **Лицензия:** ❌ LICENSE отсутствует (license: null). Копировать код нельзя.
- **Технологии:** C++20, CMake, GoogleTest, без движка.
- **Что реализовано (релевантное):**
  - Сетка кирпичей, snap на целочисленную сетку.
  - Якоря: кирпич — якорь, если любая его клетка на земле (`z == 0`).
  - Связь: кирпичи связаны, если клетки гране-смежны (неориентированный граф).
  - Reachability: multi-source BFS от якорей, hop-distance `d`; без пути — Unsupported.
  - Support: `support(anchor)=strength(material)`; `support(p)=max over parents q of floor((support(q)-ATTEN)/branch(q))`, ATTEN=4, branch≥1.
  - Load: `load(p)=weight(p)+sum over children c of floor(load(c)/parents(c))`.
  - Классификация: Supported (connected, support≥load), Failing (connected, support<load), Unsupported (не connected).
  - Материалы: Wood weight 2/strength 60, Stone 5/200, Metal 8/400.
  - Collapse: detach Unsupported/Failing, gravity 1 клетка/тик bottom-up, settle() до покоя.
  - Детерминизм: целочисленное состояние, bit-identical replay, worldHash.
- **Совместимость:** низкая (C++ vs JS/Node), но алгоритм полностью переносим.
- **Вердикт:** ⚠️ Отличный **справочник алгоритма** структурной устойчивости. Лицензия не позволяет копировать код — только изучение и собственная реализация алгоритма.

### 3.3. bonsairobo/building-blocks — MIT, Rust, voxel-библиотека

- **URL:** https://github.com/bonsairobo/building-blocks
- **Лицензия:** MIT (проверен LICENSE).
- **Технологии:** Rust, maintenance mode; извлечён в отдельные crates (core/storage/mesh/search).
- **Что реализовано (релевантное):**
  - 2D/3D хранение данных (Array, ChunkTree octree/quadtree).
  - ChunkDb — сжатое персистентное хранение чанков (sled).
  - LOD, greedy meshing, Surface Nets.
  - Пространственные запросы: ray casting, ball casting, pathfinding.
  - CSG (sdfu).
- **Чего НЕТ:** игровая логика строительства, snap, владение, устойчивость, разрушение.
- **Совместимость:** низкая (Rust vs JS). Архитектурные паттерны (chunk tree, spatial queries) можно адаптировать, но код переписывать.
- **Вердикт:** ⚠️ Полезен как **справочник по структурам данных** (octree, spatial indexing, raycast). Лицензия позволяет адаптацию, но язык другой.

### 3.4. Luanti (Minetest) — LGPL 2.1+, C++/Lua, voxel-платформа

- **URL:** https://github.com/luanti-org/luanti
- **Лицензия:** LGPL 2.1+ (код), CC BY-SA (медиа). Не приоритетная (MIT/Apache/BSD).
- **Что реализовано:** voxel-движок, размещение нод, защита областей (area protection), моды на строительство/владение, инвентарь, крафт.
- **Совместимость:** низкая (C++/Lua, движок). Лицензия не соответствует приоритету.
- **Вердикт:** ⚠️ Только как **справочник концепций** (защита областей, ownership, модульность). Не интегрировать.

### 3.5. noa-engine — MIT, voxel-движок

- **URL:** https://github.com/fenomas/noa
- **Лицензия:** MIT (Copyright 2015-2022 Andy Hall).
- **Что делает:** voxel-движок (чанки, мешинг, физика AABB, террейн). **Игровой логики строительства нет.**
- **Совместимость:** низкая-средняя. Интеграция заменит наши чанки/физику/рендер.
- **Вердикт:** ❌ Не использовать (уже отклонён в этапе 4.3.1). Слишком инвазивно.

### 3.6. NUVORA — DarTGTtfd/NUVORA — без лицензии

- **URL:** https://github.com/DarTGTtfd/NUVORA
- **Лицензия:** ❌ нет (All Rights Reserved).
- **Что реализовано:** voxel survival, строительство, крафт, сундуки, факелы, инструменты.
- **Вердикт:** ⚠️ Только изучение паттернов (drag-and-drop, durability, сундуки). Код копировать нельзя. Уже изучен в RESEARCH_REPORT_STAGE3.md.

### 3.7. hytopia — hytopiagg/sdk — лицензия неясна

- **URL:** https://github.com/hytopiagg/sdk
- **Лицензия:** "SEE LICENSE IN LICENSE.md" — не стандартная OSS.
- **Вердикт:** ❌ Не использовать (лицензия не соответствует приоритету).

### 3.8. npm-пакеты (строительство/voxel)

| Пакет | Лицензия | Роль | Рекомендация |
|---|---|---|---|
| `noa-engine` 0.33.0 | MIT | voxel-движок | ❌ слишком инвазивно |
| `fast-voxel-raycast` 0.1.1 | MIT | raycast по вокселям | ⚠️ можно использовать для размещения (raycast) |
| `@greenborn/mapa-voxel` 0.6.0 | MIT | greedy meshing чанков | ⚠️ только meshing, не строительство |
| `isosurface` 1.0.0 | MIT | marching cubes | ❌ не для блочного строительства |
| `@poqpoq/voxel-skinner` 0.1.0 | MIT | skinning | ❌ не релевантно |

**Вывод: готового npm-пакета для строительной системы (placement + structural + destruction + ownership) нет.**

---

## 4. Сравнение возможностей

| Возможность | bridge-mind/voxelcraft | epic-voxel-structural-stability | bonsairobo/building-blocks | Luanti | Наш проект (4.4.1) |
|---|---|---|---|---|---|
| Размещение блоков/элементов | ✅ базовое | ✅ (кирпичи) | ❌ (только данные) | ✅ | ❌ нет |
| Snap points (фундамент/стена/пол/крыша) | ❌ (voxel grid) | ❌ (grid) | ❌ | ❌ (node grid) | ❌ нет |
| Поворот элементов | ❌ | ❌ | ❌ | ✅ (node param) | ❌ нет |
| Проверка коллизий при размещении | ✅ (базовая) | ✅ | ❌ | ✅ | ❌ нет (есть canMoveTo для игроков) |
| Структурная устойчивость | ❌ | ✅ (BFS+support/load) | ❌ | ⚠️ (через моды) | ❌ нет |
| Разрушение/прочность | ❌ | ✅ (collapse) | ❌ | ✅ (node HP) | ❌ нет (есть HP ресурсов) |
| Владение/разрешения | ❌ | ❌ | ❌ | ✅ (area protection) | ❌ нет |
| Совместное строительство | ❌ | ❌ | ❌ | ✅ | ❌ нет |
| Сервер-авторитет | ❌ (клиент) | ❌ (симуляция) | N/A | ✅ | ✅ |
| БД-персистентность | ❌ | ❌ | ✅ (sled) | ✅ | ✅ (PGlite/PostgreSQL) |

---

## 5. Рекомендация по интеграции

**Прямой интеграции готового кода не будет** — подходящей библиотеки/модуля нет. Рекомендуется **адаптация паттернов**:

### 5.1. Что можно адаптировать (паттерны)
1. **Размещение (из bridge-mind/voxelcraft + наш raycast):**
   - Raycast от камеры/курсора → точка на поверхности → snap к сетке/якорю.
   - Валидация: коллизия с террейном/игроками/другими постройками, проверка опоры.
   - Поворот элемента (4 направления) — добавить `rotation` в состояние.
   - Типы элементов: foundation, wall, floor, ceiling, roof, door, window, stairs.
2. **Структурная устойчивость (алгоритм из epic-voxel-structural-stability, собственная реализация):**
   - Граф связей между элементами (face-adjacency).
   - Multi-source BFS от фундаментов (якорей).
   - Support/load расчёт (упрощённая версия: support≥load).
   - Обнаружение Unsupported/Failing → пометка на разрушение.
   - Collapse: каскадное отключение при потере опоры.
3. **Разрушение (по паттерну HP ресурсов + durability инструментов):**
   - HP элементов в БД (`structure_elements.hp`).
   - Урон от инструментов/взрывов → уменьшение HP → при 0 удаление элемента.
   - Удаление опоры → пересчёт структурной устойчивости → каскадное разрушение.
4. **Владение и доступ (концепции из Luanti/mods):**
   - Таблица `structures` (owner_player_id, world_id, created_at).
   - Таблица `structure_permissions` (structure_id, player_id, can_build, can_destroy).
   - Проверка на сервере при `build_place`/`build_remove`: владелец или союзник с правами.
   - Совместное строительство: whitelist союзников.

### 5.2. Что придётся написать самостоятельно
- **Snap system:** якоря/точки привязки для каждого типа элемента (foundation→wall, wall→floor, floor→wall, wall→roof).
- **Meshing/рендер:** генерация мешей построек (процедурные box/cylinder или GLTF-модели). InstancedMesh по типам.
- **Коллизии:** расширение `canMoveTo` для AABB построек.
- **Сетевая синхронизация:** `build_place`, `build_remove`, `build_rotate` WS-сообщения, broadcast `structure_update`/`structure_removed`.
- **Персистентность:** таблицы `structures`, `structure_elements`, `structure_permissions`; upsert при изменениях.
- **Визуализация прогресса/разрушения:** анимация (трещины, частицы) — опционально.

### 5.3. Что НЕ использовать
- NUVORA, Cube-Crafter, mini-voxel-craft — нет лицензии.
- noa-engine — слишком инвазивно.
- Luanti — LGPL, не приоритет.
- hytopia — лицензия неясна.

---

## 6. Сложность адаптации (оценка)

| Компонент | Сложность | Причина |
|---|---|---|
| БД-схема (structures, elements, permissions) | Низкая | Паттерн из resource_nodes/inventory_items |
| WS-обработчики (place/remove/rotate) | Средняя | Паттерн из inventory/harvesting |
| Snap-система | Средняя-высокая | Нет готового; проектировать с нуля |
| Коллизии построек | Средняя | Расширение canMoveTo |
| Рендер построек | Средняя | Процедурная геометрия или GLTF |
| Структурная устойчивость | Высокая | Алгоритм BFS/support/load, каскад |
| Разрушение + каскад | Высокая | Интеграция с HP и устойчивостью |
| Владение/разрешения | Средняя | Паттерн из Luanti, но реализация своя |

---

## 7. Источники (ссылки)

- https://github.com/bridge-mind/voxelcraft (MIT) — паттерны размещения
- https://github.com/Mohith26/epic-voxel-structural-stability (no license) — алгоритм устойчивости (только изучение)
- https://github.com/bonsairobo/building-blocks (MIT) — структуры данных/чанки
- https://github.com/luanti-org/luanti (LGPL 2.1+) — концепции владения/защиты
- https://github.com/fenomas/noa (MIT) — voxel-движок (не использовать)
- https://github.com/DarTGTtfd/NUVORA (no license) — паттерны (только изучение)
- https://github.com/hytopiagg/sdk (SEE LICENSE) — не использовать
- https://www.npmjs.com/package/fast-voxel-raycast (MIT) — raycast
- https://www.npmjs.com/package/@greenborn/mapa-voxel (MIT) — meshing

---

## 8. Итог

**Готового модуля/библиотеки для строительной системы, совместимой с нашим стеком (Three.js + Node.js + WS + PGlite/PostgreSQL) и лицензией MIT/Apache/BSD, не найдено.** Рекомендуется собственная реализация с адаптацией паттернов:

- Размещение: из bridge-mind/voxelcraft (MIT) + наш raycast.
- Структурная устойчивость: алгоритм из epic-voxel-structural-stability (только изучение, собственная реализация).
- Структуры данных: из bonsairobo/building-blocks (MIT, Rust) — концепции.
- Владение: концепции из Luanti (только справочник).

**Следующий шаг (требует разрешения):** этап 4.4.2 — проектирование схемы БД и WS-протокола для строительства. Код не изменять до разрешения.
