# Этап 3: Исследование готовых игровых проектов и систем на GitHub

> Статус: **исследование завершено**, реализация не начата.
> Дата: 2026-11-29
> Все данные получены через GitHub API (поиск репозиториев, чтение файлов, проверка лицензий).

---

## 1. Анализ текущего проекта

### Текущий стек
- **Клиент:** Three.js (r180), vanilla JS (ES modules), importmap без бандлера
- **Сервер:** Node.js, WebSocket (ws), HTTP-статика на одном порту
- **БД:** PostgreSQL (PGlite для dev/test, pg для прода)
- **Управление:** виртуальный джойстик (touch/mouse), pointer events
- **Авторитетная модель:** сервер владеет позициями, клиент отправляет input

### Что уже реализовано
- Комнаты по коду, тик 20/с, авторитетное движение
- DB-адаптер (pg + pglite), миграции, 23 таблицы по PLAN.md v6
- Загрузка/сохранение мира и игроков, graceful shutdown
- 15 тестов (DB adapter, World persistence, Server integration)

### Что НЕ реализовано (нужны готовые решения)
- Инвентарь, предметы, слоты, контейнеры, экипировка
- Строительство, размещение объектов, опоры, прочность
- Крафт, рецепты, ресурсы
- Выживание: здоровье, голод, жажда, температура
- Боевая система: оружие, попадания, урон
- Территории, владение, права доступа, команды
- 3D-модели, анимации, персонажи, здания, природа
- Генерация ландшафта (terrain)
- Мобильное управление (уже есть джойстик, нужны кнопки взаимодействия)

---

## 2. Найденные проекты на GitHub

### 2.1 Полноценные multiplayer survival-игры (Three.js + Node.js + WebSocket)

#### NUVORA — DarTGTtfd/NUVORA
- **URL:** https://github.com/DarTGTtfd/NUVORA
- **Технологии:** Three.js (r128, CDN), Node.js, Express, WebSocket (ws)
- **Лицензия:** ❌ Нет (license: null → All Rights Reserved)
- **Звёзды:** 3 | **Форки:** 1 | **Обновлён:** 2026-10-20
- **Размер:** 1.4 MB (17 файлов в public/)
- **Что реализовано:**
  - Процедурная генерация чанкового мира с биомами (равнины, горы, озёра, леса)
  - Выживание: здоровье, голод, воздух, день/ночь, зомби
  - Добыча, строительство, крафт (2×2 и 3×3), инструменты с прочностью
  - 36-слотовый инвентарь с drag-and-drop, хотбар, книга рецептов
  - Сундуки, факелы с динамическим освещением, овцы и шерсть
  - Мультиплеер с синхронизацией блоков и чатом
  - Десктоп и мобильное управление
- **Архитектура:** `server.js` (3.2 KB) — простой WS-сервер, `public/` — 17 модулей (game.js, terrain.js, items.js, physics.js, ui.js, survival.js, chest.js, entities.js, atmosphere.js, torch.js, hand.js, menu.js, textures.js)
- **Паттерны для заимствования:** инвентарь (drag-and-drop, стаки, durability), крафт (shapeless recipes), сундуки, мобильные контролы
- **Проблемы:** нет лицензии (нельзя копировать код), Three.js r128 (устаревшая, мы используем r180), данные хранятся в JSON-файлах (не PostgreSQL), нет авторитетной серверной модели (клиент отправляет позиции), нет территорий/прав доступа/команд
- **Возможность интеграции:** ⚠️ Только изучение паттернов, не копирование кода (нет лицензии)

#### BIPX — luccacerfz/BIPX
- **URL:** https://github.com/luccacerfz/BIPX
- **Технологии:** Three.js, Node.js WebSockets, Supabase (leaderboard)
- **Лицензия:** ❌ Нет
- **Звёзды:** 0 | **Обновлён:** 2026-09-20
- **Что реализовано:** 3D zombie survival, co-op до 4 игроков, leaderboard
- **Возможность интеграции:** ⚠️ Низкая — нет инвентаря/крафта/строительства, только боевая механика

#### Cube-Crafter — IliasMouatacim/Cube-Crafter
- **URL:** https://github.com/IliasMouatacim/Cube-Crafter
- **Технологии:** Three.js, procedural terrain, P2P multiplayer (WebRTC)
- **Лицензия:** ❌ Нет
- **Звёзды:** 1 | **Обновлён:** 2026-11-26
- **Что реализовано:** Minecraft-like voxel sandbox, survival, crafting, mobs, mobile touch controls, P2P multiplayer
- **Проблемы:** P2P (WebRTC) вместо серверной авторитетности — несовместимо с нашей архитектурой, нет лицензии
- **Возможность интеграции:** ⚠️ Только паттерны мобильных контролей и инвентаря

#### survival-legends-reborn — asia099/survival-legends-reborn
- **URL:** https://github.com/asia099/survival-legends-reborn
- **Технологии:** Three.js, Node.js, WebSocket, zero dependencies
- **Лицензия:** ❌ Нет
- **Звёзды:** 0 | **Размер:** 341 KB
- **Что реализовано:** 3D multiplayer battle royale, авторитетный сервер, двойной клик для запуска
- **Возможность интеграции:** ⚠️ Минимальная — battle royale, не survival с крафтом

#### 3dvirtuallife — nortonsolutions/3dvirtuallife
- **URL:** https://github.com/nortonsolutions/3dvirtuallife
- **Технологии:** Three.js, Socket.IO, Mongo/Mongoose, Express, Node, Handlebars, Passport
- **Лицензия:** ❌ Нет
- **Звёзды:** 9 | **Обновлён:** 2026-01-13
- **Что реализовано:** 3D Multiplayer RPG/Adventure, песочница для обучения
- **Проблемы:** Socket.IO вместо ws, MongoDB вместо PostgreSQL, Passport auth — несовместимо
- **Возможность интеграции:** ❌ Низкая — слишком много несовместимых зависимостей

#### mini-voxel-craft — Rayy-404/mini-voxel-craft
- **URL:** https://github.com/Rayy-404/mini-voxel-craft
- **Технологии:** Three.js, vanilla JS
- **Лицензия:** ❌ Нет
- **Звёзды:** 0 | **Размер:** 25 KB
- **Что реализовано:** Voxel sandbox, procedural world generation, inventory system, PointerLock controls, audio, game state saving
- **Возможность интеграции:** ⚠️ Только паттерны инвентаря (очень маленький проект)

#### voxelcraft — luraselenehalo/voxelcraft
- **URL:** https://github.com/luraselenehalo/voxelcraft
- **Технологии:** TypeScript, Three.js, один файл co-op сервер
- **Лицензия:** ❌ Нет (проверить)
- **Звёзды:** 0
- **Что реализовано:** Voxel sandbox, chunks, meshing, lighting, physics, multiplayer
- **Возможность интеграции:** ⚠️ Паттерны чанков и мешинга, но нет инвентаря/крафта/выживания

#### crush-stream — aphix/crush-stream
- **URL:** https://github.com/aphix/crush-stream
- **Технологии:** Three.js, TypeScript, Rust/WASM, WebRTC
- **Лицензия:** ❌ Нет
- **Звёзды:** 3
- **Что реализовано:** Car-crash game, soft-body physics, demolition derby, WebRTC multiplayer
- **Возможность интеграции:** ❌ Несовместимо — другая игра, WebRTC, Rust/WASM

---

### 2.2 Библиотеки и компоненты с MIT-лицензией

#### THREE.Terrain — IceCreamYou/THREE.Terrain
- **URL:** https://github.com/IceCreamYou/THREE.Terrain
- **Технологии:** Three.js, JavaScript
- **Лицензия:** ✅ MIT
- **Звёзды:** 930 | **Форки:** 131
- **Что делает:** Процедурная генерация террейна (diamond-square, noise, heightmap)
- **Возможность интеграции:** ✅ Высокая — MIT, чистый JS, совместимо с Three.js r180 (нужно проверить API)
- **Применение:** Генерация ландшафта мира (высоты, биомы)

#### MonumentumJS — m1kor/MonumentumJS
- **URL:** https://github.com/m1kor/MonumentumJS
- **Технологии:** TypeScript, Node.js, WebSocket
- **Лицензия:** ✅ MIT
- **Звёзды:** 0 | **Обновлён:** 2017
- **Что делает:** Realtime game server backend
- **Возможность интеграции:** ⚠️ Устаревший (2017), но паттерны серверной авторитетности можно изучить

---

### 2.3 3D-ассеты и модели

#### 3dassets — 3dassets-dev/3dassets
- **URL:** https://github.com/3dassets-dev/3dassets
- **Технологии:** GLB/GLTF модели
- **Лицензия:** CC0 (Public Domain)
- **Звёзды:** 8
- **Что делает:** Бесплатные CC0 GLB-модели и пакеты ассетов для Three.js, Blender, Godot, Unity
- **Возможность интеграции:** ✅ Высокая — CC0, можно использовать без ограничений

#### Другие источники 3D-ассетов (не GitHub, но релевантны)
- **Kenney.nl** — CC0 ассеты (блоки, предметы, персонажи)
- **Sketchfab** — CC-BY / CC0 модели
- **Poly Haven** — CC0 HDR, текстуры, модели
- **Quaternius** — CC0 low-poly модели

---

### 2.4 Мобильное управление

#### Mini_Farm_Legends — marcjosephcortez-lab/Mini_Farm_Legends
- **URL:** https://github.com/marcjosephcortez-lab/Mini_Farm_Legends
- **Технологии:** Three.js
- **Лицензия:** ❌ Нет
- **Что делает:** Mobile-first 3D farming game, virtual joystick, touch camera, pause menu, save/load, crops
- **Возможность интеграции:** ⚠️ Только паттерны мобильного управления

#### 3d-mobile-shooter-game — aryankumardvj-afk/3d-mobile-shooter-game
- **URL:** https://github.com/aryankumardvj-afk/3d-mobile-shooter-game
- **Технологии:** Three.js
- **Лицензия:** ❌ Нет
- **Что делает:** 3D mobile shooter, touch controls, virtual joystick
- **Возможность интеграции:** ⚠️ Только паттерны touch-контролов

---

## 3. Сводная таблица кандидатов

| Система | GitHub-проект | Технологии | Лицензия | Звёзды | Качество | Интеграция |
|---|---|---|---|---|---|---|
| Игровой мир / terrain | IceCreamYou/THREE.Terrain | Three.js, JS | ✅ MIT | 930 | Высокое | ✅ Высокая |
| Инвентарь / крафт / сундуки | DarTGTtfd/NUVORA | Three.js, Node, ws | ❌ Нет | 3 | Среднее | ⚠️ Только паттерны |
| Мобильное управление | IliasMouatacim/Cube-Crafter | Three.js, WebRTC | ❌ Нет | 1 | Среднее | ⚠️ Только паттерны |
| Серверная авторитетность | asia099/survival-legends-reborn | Three.js, Node, ws | ❌ Нет | 0 | Низкое | ⚠️ Минимальная |
| 3D-ассеты (CC0) | 3dassets-dev/3dassets | GLB/GLTF | ✅ CC0 | 8 | Среднее | ✅ Высокая |
| Game server backend | m1kor/MonumentumJS | TS, Node, ws | ✅ MIT | 0 | Низкое (2017) | ⚠️ Устаревший |
| Voxel chunks / meshing | luraselenehalo/voxelcraft | TS, Three.js | ❌ Нет | 0 | Среднее | ⚠️ Паттерны |
| Здоровье / голод / день-ночь | DarTGTtfd/NUVORA (survival.js) | Three.js | ❌ Нет | 3 | Среднее | ⚠️ Только паттерны |

---

## 4. Лучшие кандидаты по системам

### 4.1 Игровой мир и ландшафт
- **Лучший:** THREE.Terrain (IceCreamYou) — MIT, 930 звёзд, diamond-square + noise
- **Альтернатива:** NUVORA (паттерны биомов) — но нет лицензии
- **Рекомендация:** Использовать THREE.Terrain для генерации высот карты; биомы реализовать самостоятельно

### 4.2 Сетевая система
- **Лучший:** Наша текущая архитектура (server.js + ws) — уже авторитетная, с тиком 20/с
- **Паттерны из:** NUVORA (блок-синхронизация), survival-legends-reborn (zero-deps авторитетный сервер)
- **Рекомендация:** Не менять стек, использовать паттерны из NUVORA для синхронизации объектов

### 4.3 Инвентарь
- **Лучший паттерн:** NUVORA (items.js, ui.js) — 36 слотов, drag-and-drop, хотбар, durability, стаки
- **Проблема:** Нет лицензии → нельзя копировать код, только изучать паттерны
- **Рекомендация:** Реализовать самостоятельно по паттернам из NUVORA, адаптировав под нашу БД-схему (inventory_items, inventory_ledger)

### 4.4 Строительство
- **Лучший паттерн:** NUVORA (block placement, chests) — простая система блоков
- **Проблема:** NUVORA — voxel-блоки, а у нас — структуры с опорами и нагрузкой (более сложная модель)
- **Рекомендация:** Наша модель строительства (structures, structure_supports, load_share) сложнее, чем voxel-блоки. Готовых решений нет. Реализовать самостоятельно по PLAN.md §3.9

### 4.5 Крафт
- **Лучший паттерн:** NUVORA (RECIPES, shapeless crafting, 2×2 и 3×3)
- **Рекомендация:** Реализовать самостоятельно по паттернам, адаптировав под нашу БД (craft_recipes, recipe_ingredients)

### 4.6 Выживание
- **Лучший паттерн:** NUVORA (survival.js) — здоровье, голод, воздух, день/ночь, смерть
- **Рекомендация:** Реализовать самостоятельно, используя паттерны из NUVORA

### 4.7 Боевая система
- **Готовых решений:** Нет подходящих проектов с MIT-лицензией
- **Паттерны из:** BIPX (зомби, стрельба), NUVORA (мечи, инструменты)
- **Рекомендация:** Реализовать самостоятельно (оружие, урон, дальность, ближний/дальний бой)

### 4.8 Территории и права доступа
- **Готовых решений:** Нет подходящих проектов
- **Рекомендация:** Реализовать самостоятельно по PLAN.md §3.10 (access_control, entity_permissions, teams)

### 4.9 Сохранение
- **Лучший паттерн:** Наша текущая реализация (PostgreSQL + adapter) — уже лучше, чем JSON-файлы
- **Паттерны из:** NUVORA (world.json, chests.json), survival-legends-reborn
- **Рекомендация:** Продолжать использовать PostgreSQL, не менять

### 4.10 3D-объекты и модели
- **Лучший источник:** 3dassets-dev/3dassets (CC0 GLB-модели)
- **Альтернативы:** Kenney.nl (CC0), Quaternius (CC0), Sketchfab (CC-BY/CC0), Poly Haven (CC0)
- **Рекомендация:** Использовать CC0-модели из Kenney.nl и Quaternius для персонажей, зданий, природы

### 4.11 Мобильное управление
- **Лучший паттерн:** NUVORA (мобильные контролы), Cube-Crafter (touch controls)
- **Текущее состояние:** Уже есть виртуальный джойстик в game.js
- **Рекомендация:** Добавить кнопки взаимодействия (break, place, inventory) по паттернам из NUVORA

---

## 5. Какие системы брать готовыми, а какие разрабатывать

### Брать готовыми (с MIT/CC0 лицензией):
1. **THREE.Terrain** (MIT) — генерация ландшафта
2. **3dassets** (CC0) — 3D-модели
3. **Kenney.nl / Quaternius** (CC0) — 3D-модели персонажей, зданий, природы

### Изучать паттерны (нет лицензии, нельзя копировать код):
1. **NUVORA** — инвентарь, крафт, сундуки, выживание, мобильные контролы
2. **Cube-Crafter** — touch controls, survival-механики
3. **BIPX** — боевая система, зомби

### Разрабатывать самостоятельно:
1. **Строительство с опорами и нагрузкой** — нет готовых решений, сложная модель по PLAN.md
2. **Территории и права доступа** — нет готовых решений
3. **Идемпотентность и транзакции** — уже реализовано (adapter, worlds)
4. **Боевая система** — нет подходящих открытых решений с лицензией
5. **Инвентарь и крафт** — паттерны из NUVORA, но реализация по нашей БД-схеме

---

## 6. Несовместимые решения

| Проект | Несовместимость |
|---|---|
| NUVORA | Нет лицензии (All Rights Reserved); Three.js r128 (устаревшая); JSON-файлы вместо БД; клиент отправляет позиции (не авторитетный); нет территорий/команд |
| BIPX | Supabase вместо PostgreSQL; нет инвентаря/крафта/строительства; нет лицензии |
| Cube-Crafter | P2P (WebRTC) вместо серверной авторитетности; нет лицензии |
| 3dvirtuallife | Socket.IO вместо ws; MongoDB вместо PostgreSQL; Passport auth; нет лицензии |
| crush-stream | WebRTC вместо TCP WebSocket; Rust/WASM; другая игра; нет лицензии |
| survival-legends-reborn | Battle royale, не survival; нет лицензии |

---

## 7. Рекомендуемый порядок интеграции

1. **Сначала:** 3D-модели (CC0 из Kenney.nl / Quaternius) — заменить примитивы на модели
2. **Затем:** THREE.Terrain (MIT) — генерация ландшафта вместо плоского пола
3. **Затем:** Инвентарь и крафт (по паттернам NUVORA, реализация по нашей БД-схеме)
4. **Затем:** Выживание (здоровье, голод, день/ночь по паттернам NUVORA)
5. **Затем:** Строительство (по PLAN.md §3.9, сложная модель)
6. **Затем:** Боевая система (по паттернам BIPX/NUVORA)
7. **Затем:** Территории и права доступа (по PLAN.md §3.10)
8. **Последнее:** Мобильные контролы (кнопки взаимодействия по паттернам NUVORA)

---

## 8. Прямые ссылки на репозитории

| Проект | URL | Лицензия |
|---|---|---|
| NUVORA | https://github.com/DarTGTtfd/NUVORA | ❌ Нет |
| NUVORA server.js | https://github.com/DarTGTtfd/NUVORA/blob/main/server.js | ❌ Нет |
| NUVORA items.js (инвентарь) | https://github.com/DarTGTtfd/NUVORA/blob/main/public/items.js | ❌ Нет |
| NUVORA ui.js (UI инвентаря) | https://github.com/DarTGTtfd/NUVORA/blob/main/public/ui.js | ❌ Нет |
| NUVORA survival.js (выживание) | https://github.com/DarTGTtfd/NUVORA/blob/main/public/survival.js | ❌ Нет |
| NUVORA chest.js (сундуки) | https://github.com/DarTGTtfd/NUVORA/blob/main/public/chest.js | ❌ Нет |
| BIPX | https://github.com/luccacerfz/BIPX | ❌ Нет |
| Cube-Crafter | https://github.com/IliasMouatacim/Cube-Crafter | ❌ Нет |
| survival-legends-reborn | https://github.com/asia099/survival-legends-reborn | ❌ Нет |
| THREE.Terrain | https://github.com/IceCreamYou/THREE.Terrain | ✅ MIT |
| 3dassets (CC0 модели) | https://github.com/3dassets-dev/3dassets | ✅ CC0 |
| MonumentumJS | https://github.com/m1kor/MonumentumJS | ✅ MIT |
| voxelcraft | https://github.com/luraselenehalo/voxelcraft | ❌ Нет |
| mini-voxel-craft | https://github.com/Rayy-404/mini-voxel-craft | ❌ Нет |
| 3dvirtuallife | https://github.com/nortonsolutions/3dvirtuallife | ❌ Нет |

---

## 9. Критические замечания

1. **Ни один из найденных проектов не имеет MIT/Apache лицензии**, кроме THREE.Terrain (MIT) и 3dassets (CC0). Это означает, что код нельзя копировать — только изучать паттерны.

2. **NUVORA — лучший кандидат для изучения паттернов**, но:
   - Нет лицензии → нельзя копировать код
   - Three.js r128 → несовместимо с нашим r180
   - JSON-файлы вместо PostgreSQL → нужно переписать под нашу БД
   - Клиент отправляет позиции → не авторитетный сервер
   - Нет территорий, команд, прав доступа

3. **Наша архитектура (PLAN.md v6) сложнее**, чем у всех найденных проектов:
   - Составные FK, идемпотентность, ledger
   - Нормализованные права доступа
   - Строительство с опорами и нагрузкой
   - Сессии, токены, реконнект
   - Ни один проект не реализует эти паттерны

4. **Рекомендация:** Использовать найденные проекты как **справочник паттернов**, а не как источник кода. Реализовывать системы самостоятельно по PLAN.md v6, адаптируя паттерны из NUVORA (инвентарь, крафт, выживание) и используя CC0-модели из Kenney.nl/Quaternius.

---

## 10. Ограничения исследования

- Поиск выполнен через GitHub API (ограничение 10 результатов на запрос, rate limiting)
- Лицензии проверены через API (license field), но не все проекты имеют LICENSE-файл
- Код проектов прочитан выборочно (server.js, items.js, ui.js, survival.js, chest.js)
- Не проверены: производительность, качество кода, активность разработки (большинство проектов — 0 звёзд, 1 автор)
- Не проверены альтернативные источники: GitLab, Bitbucket, itch.io, Sketchfab, Kenney.nl, Quaternius, Poly Haven

---

## 11. Следующий шаг (после подтверждения)

- Выбрать конкретные проекты/паттерны для интеграции
- Начать реализацию первой игровой системы (рекомендуется: инвентарь + крафт по паттернам NUVORA)
- Подготовить CC0-модели из Kenney.nl/Quaternius
- Интегрировать THREE.Terrain для генерации ландшафта