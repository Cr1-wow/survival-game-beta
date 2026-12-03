# Этап 3.1 — Визуальный стиль и проверка 3D-ассетов

## 1. Рекомендуемый визуальный стиль

### Основное направление: "Стилизованный реализм" (Stylized Realism)

**Ориентир:** Rust (лицензионно чистая интерпретация, без копирования ассетов)

**Характеристики:**
- **PBR-материалы** с текстурами: diffuse/albedo, normal, roughness, metallic, AO
- **Естественная цветовая палитра**: земляные тона (коричневый, зелёный, серый, бежевый), приглушённые цвета
- **Реалистичное освещение**: directional light (солнце) + ambient + hemisphere, мягкие тени
- **Детализированная геометрия**: средний уровень полигонов (не low-poly, не hyper-realistic)
- **Материалы**: металл (roughness 0.3-0.5, metallic 0.8-1.0), дерево (roughness 0.7-0.9, metallic 0), камень (roughness 0.8-0.95), ткань (roughness 0.9), вода (roughness 0.1-0.3, прозрачность)
- **Атмосфера**: немного суровая, постапокалиптическая, но не мрачная

**Что исключаем:**
- Мультяшные пропорции и стилистика
- Детская стилистика (яркие цвета, округлые формы)
- Случайный Low Poly (Kenney-стиль)
- Flat shading без PBR
- Pixel art

**Цветовая палитра:**
| Категория | Основной цвет | Дополнительный |
|---|---|---|
| Земля/почва | #5a4a3a (тёплый коричневый) | #3a3028 (тёмный) |
| Трава | #4a6a3a (приглушённый зелёный) | #3a5a2a (тёмный) |
| Камень | #6a6a6a (нейтральный серый) | #4a4a4a (тёмный) |
| Дерево | #6a4a2a (тёплый коричневый) | #4a3018 (тёмный) |
| Металл | #7a7a8a (холодный серый) | #4a4a5a (тёмный) |
| Вода | #2a5a7a (глубокий синий) | #1a3a5a (тёмный) |
| Небо | #7fb8ea (светло-голубой) | #4a7ab0 (глубокий) |

---

## 2. Источники 3D-ассетов

### 2.1. 3dassets.dev (CC0, AI-generated)

**Репозиторий:** https://github.com/3dassets-dev/3dassets
**Сайт:** https://3dassets.dev
**API:** https://3dassets.dev/api/v1
**Лицензия:** CC0 1.0 Universal (все ассеты)
**Формат:** GLB (glTF 2.0)
**Генератор:** Claude Opus 5.5, Claude Opus 5, Muse Spark

**Характеристики моделей:**
- PBR-материалы: baseColorFactor, roughnessFactor, metallicFactor
- 33 из 240 моделей имеют текстуры (13.75%) — WebP (EXT_texture_webp)
- НЕТ normal maps, occlusion maps, emissive maps
- Расширения: KHR_mesh_quantization (квантизация позиций/нормалей), EXT_texture_webp
- Анимации: 32 из 240 (13.33%) — в основном простые (wave, open, close)
- Triangle count: от ~90 до ~258 000
- Все модели AI-сгенерированные (Claude Opus 5.5, Muse Spark)
- Единый генератор → единый стиль (консистентность)

**Проверенные модели (GLB-инспекция):**

| Модель | Треугольники | Материалы | Текстуры | PBR params | Вердикт |
|---|---|---|---|---|---|
| Warrior Gladius | 236 | 5 (steel, wood, brass, leather, darkmetal) | 1 (wood, WebP) | roughness 0.35-0.9, metallic 0-0.9 | ✅ Хорошо |
| Surf Cove Base | 15 752 | 7 (sand, water, foam, drift, grass, timber, coral) | 0 | roughness 0.35-0.95 | ⚠️ Без текстур, но PBR params |
| Astronaut Standing | 18 700 | 8 | 0 | roughness/metallic заданы | ⚠️ Без текстур |

**Категории и примеры:**

| Категория | Примеры моделей | Кол-во (из 240) | Стиль |
|---|---|---|---|
| Nature & Landscape | Surf Cove Base, Coral Head, Bubble Column | ~30 | Stylized/Realistic |
| Buildings & Architecture | Palm Shade Shelter, Surf Hire Hut, Pop Up Tent | ~30 | Stylized/Realistic |
| Characters & Creatures | Astronaut (floating/standing/waving), | ~30 | Realistic |
| Weapons & Tools | Warrior Gladius, Yumi Bow, Round Shield | ~30 | Realistic (PBR) |
| Props & Furniture | Stocked Surfboard Rack, Warning Flag Pole | ~30 | Stylized/Realistic |
| Animals | Jellyfish (lagoon, bloom, lion's mane) | ~30 | Realistic |
| Environments & Scenes | Surf Beach Cove (208k tris), Chapel, Reef Cove | ~30 | Realistic |
| Food & Drink | Produce Basket, Fish Box | ~30 | Realistic |

**Совместимость с Three.js:**
- GLTFLoader поддерживает KHR_mesh_quantization (с r118)
- GLTFLoader поддерживает EXT_texture_webp (с r142)
- Three.js 0.180.0 — оба расширения поддерживаются
- PBR-материалы автоматически маппятся на MeshStandardMaterial

**Проблемы:**
1. **Нет текстур на 86% моделей** — только baseColorFactor (цвет материала), без diffuse-текстуры. Это означает плоский вид без деталей поверхности.
2. **Нет normal maps** — нет рельефа поверхности, всё выглядит гладко.
3. **AI-генерация** — качество геометрии варьируется, некоторые модели имеют артефакты.
4. **Нет анимаций** на большинстве моделей (только 13% имеют анимации).
5. **WebP-текстуры** требуют поддержки браузера (все современные браузеры поддерживают).

**Вердикт:** Хороший источник для **прототипирования** и **базового набора ассетов**. PBR-параметры обеспечивают консистентный вид. Но для достижения "стилизованного реализма" Rust-уровня потребуется **дополнительная работа** (текстурирование, normal maps).

---

### 2.2. Kenney (CC0, human-made, low-poly)

**Репозитории:**
- https://github.com/shorepine/kenney (18 звёзд, CC0)
- https://github.com/eturner58/game-assets (каталог, CC0)

**Сайт:** https://kenney.nl
**Лицензия:** CC0 1.0 (все ассеты)
**Формат:** GLB, GLTF, FBX, OBJ, DAE, STL (все форматы)
**Стиль:** Low-poly, flat colors, без текстур (vertex colors)

**Характеристики:**
- 54 3D-пакета, ~4 975 GLB-моделей
- Единый стиль: low-poly, яркие цвета, плоское затенение (flat shading)
- НЕТ текстур (только vertex colors / material colors)
- НЕТ PBR-параметров (только base color)
- НЕТ normal maps
- Единый художественный стиль (Kenney signature)

**Подходящие пакеты:**

| Пакет | Файлов | Предметы | Вердикт |
|---|---|---|---|
| Survival Kit | 409 | Деревья, камни, верстаки, инструменты, костры | ⚠️ Low-poly, не реализм |
| Nature Kit | 1 979 | Камни, деревья, руины, заборы, палатки | ⚠️ Low-poly, стилизованный |
| Weapon Pack | 287 | Пистолеты, винтовки, ракеты, гранаты, ножи | ⚠️ Low-poly, игрушечный вид |
| Modular Buildings | 551 | Стены, крыши, башни (tan/blue) | ⚠️ Low-poly, городской стиль |
| Modular Cave Kit | 211 | Пещерные модули (терракотовый камень) | ⚠️ Low-poly |
| Retro Urban Kit | 690 | Здания, контейнеры, заборы, грузовики | ⚠️ Low-poly, постапокалиптический |
| Pirate Kit | 367 | Корабли, острова, пальмы, форты | ⚠️ Low-poly |
| Watercraft Pack | 236 | Лодки, корабли | ⚠️ Low-poly |

**Совместимость с Three.js:**
- GLB формат — GLTFLoader поддерживает
- Flat colors → MeshBasicMaterial или MeshLambertMaterial
- Нет PBR → не используем MeshStandardMaterial

**Проблемы:**
1. **Стиль не совпадает** — Kenney low-poly слишком мультяшный/игрушечный для "стилизованного реализма"
2. **Нет текстур** — только vertex colors, выглядит плоско
3. **Нет PBR** — нет metallic/roughness, выглядит как 2010-е
4. **Единый Kenney-стиль** — все модели выглядят как "Kenney", не как Rust

**Вердикт:** **Не рекомендуется** для визуального стиля "стилизованный реализм". Kenney-ассеты слишком стилизованы и low-poly. Могут использоваться только как **временные заглушки** для прототипирования, но не для финальной версии.

---

### 2.3. NUVORA (Voxel game, MIT? — лицензия не указана)

**Репозиторий:** https://github.com/DarTGTtfd/NUVORA
**Описание:** Multiplayer voxel survival game (Three.js + Node.js + WebSocket)
**Лицензия:** Файл LICENSE не найден (404) — лицензия неизвестна
**Формат:** Код (JS), не ассеты

**Содержимое:**
- server.js: авторитетный сервер, WebSocket, сохранение в JSON
- items.js: инвентарь, крафт, рецепты, прочность инструментов
- ui.js: UI инвентаря, хотбар, виталы (здоровье/голод), крафт-интерфейс
- game.js: Three.js сцена, аватары (box geometry, MeshBasicMaterial)
- survival.js: здоровье, голод, жажда, температура, регенерация

**Паттерны для изучения:**
- Инвентарь: 36 слотов, стаки, курсор, перемещение предметов
- Крафт: рецепты с ингредиентами, сетка 2x2/3x3, выходной слот
- Прочность инструментов: durability, maxDur, useTool
- Виталы: здоровье, голод, жажда, регенерация
- Сундуки: 27 слотов, сетевая синхронизация
- Мобильные контролы: виртуальный джойстик, кнопки

**Вердикт:** **Только для изучения паттернов.** Лицензия неизвестна — нельзя копировать код. Визуально не подходит (voxel, MeshBasicMaterial). Но архитектура инвентаря/крафта/выживания — хорошая референция.

---

### 2.4. THREE.Terrain (MIT)

**Репозиторий:** https://github.com/IceCreamYou/THREE.Terrain
**Лицензия:** MIT
**Формат:** JS библиотека (ES module)
**Требования:** Three.js r160+

**Возможности:**
- 20+ алгоритмов генерации: Perlin, Simplex, Diamond-Square, Worley, Fault lines, Particle deposition, и др.
- Блендинг текстур по высоте/уклону
- ScatterMeshes — расстановка объектов (деревья, камни) по поверхности
- ScatterGrass — инстансированный газон с ветром
- Экспорт/импорт heightmap (PNG)
- Детерминированная генерация (seeded random)
- Демо: https://icecreamyou.github.io/THREE.Terrain/

**Совместимость:** Three.js r160+ (у нас 0.180.0 — совместимо)

**Вердикт:** **Рекомендуется** для генерации ландшафта. MIT-лицензия, активная разработка, хорошая документация. Идеально для создания terrain с текстурами и растительностью.

---

### 2.5. @dgreenheck/ez-tree (MIT)

**Упоминается в:** THREE.Terrain README
**Лицензия:** MIT
**Описание:** Процедурная генерация деревьев

**Вердикт:** **Рекомендуется** для генерации деревьев. MIT-лицензия. Используется в демо THREE.Terrain.

---

## 3. Предварительный каталог ассетов

### 3.1. Персонаж

| Источник | Модель | Треугольники | Анимации | Вердикт |
|---|---|---|---|---|
| 3dassets.dev | Astronaut Standing | 18 700 | Нет | ⚠️ Скафандр, не подходит для выживания |
| 3dassets.dev | Astronaut Waving | 18 700 | wave | ⚠️ Скафандр, не подходит |

**Проблема:** В 3dassets.dev НЕТ подходящего персонажа для survival-игры. Астронавт — единственный humanoid, но в скафандре.

**Рекомендация:** Нужно искать отдельно или создавать. Kenney имеет Mini Characters (low-poly). Для "стилизованного реализма" нужен отдельный источник (Mixamo, Sketchfab CC0).

---

### 3.2. Деревья и растительность

| Источник | Модель/Пакет | Треугольники | Текстуры | Вердикт |
|---|---|---|---|---|
| 3dassets.dev | Surf Cove Base (terrain) | 15 752 | 0 | ⚠️ Нет отдельных деревьев |
| Kenney Nature Kit | Деревья, кусты, камни | low-poly | 0 (vertex colors) | ⚠️ Low-poly, не реализм |
| THREE.Terrain + ez-tree | Процедурные деревья | Настраиваемо | Текстуры | ✅ Рекомендуется |

**Рекомендация:** Использовать THREE.Terrain + ez-tree для процедурной генерации деревьев. Это даст консистентный стиль и контроль над качеством.

---

### 3.3. Камни и земля

| Источник | Модель/Пакет | Треугольники | Текстуры | Вердикт |
|---|---|---|---|---|
| 3dassets.dev | Surf Cove Base (terrain) | 15 752 | 0 | ⚠️ Terrain, не отдельные камни |
| Kenney Nature Kit | Камни, валуны | low-poly | 0 | ⚠️ Low-poly |
| THREE.Terrain | Процедурный terrain | Настраиваемо | Блендинг текстур | ✅ Рекомендуется |

**Рекомендация:** THREE.Terrain для terrain (с текстурами). Отдельные камни/валуны — из 3dassets или Kenney как временные.

---

### 3.4. Здания и строительные элементы

| Источник | Модель/Пакет | Треугольники | Текстуры | Вердикт |
|---|---|---|---|---|
| 3dassets.dev | Palm Shade Shelter | 2 648 | 0 | ⚠️ Пляжный стиль, не выживание |
| 3dassets.dev | Surf Hire Hut | 27 548 | 0 | ⚠️ Пляжный стиль |
| Kenney Modular Buildings | Стены, крыши, башни | low-poly | 0 (vertex colors) | ⚠️ Low-poly, городской |
| Kenney Modular Cave Kit | Пещерные модули | low-poly | 0 | ⚠️ Low-poly |
| Kenney Retro Urban Kit | Здания, контейнеры, заборы | low-poly | 0 | ⚠️ Low-poly, постапокалиптический |

**Проблема:** Нет строительных элементов в стиле "стилизованный реализм". 3dassets имеет здания, но они пляжные (surf theme). Kenney — low-poly.

**Рекомендация:** Для строительства (walls, floors, roofs, doors) придётся **создавать модели самостоятельно** или искать на Sketchfab/Poly Haven (CC0). Это **недостающая категория**.

---

### 3.5. Оружие

| Источник | Модель | Треугольники | Текстуры | Вердикт |
|---|---|---|---|---|
| 3dassets.dev | Warrior Gladius | 236 | 1 (wood, WebP) | ✅ Хорошее PBR |
| 3dassets.dev | Warrior Yumi Bow | 92 | 1 (wood, WebP) | ✅ Хорошее PBR |
| 3dassets.dev | Warrior Round Shield | 304 | 1 (wood, WebP) | ✅ Хорошее PBR |
| Kenney Weapon Pack | Пистолеты, винтовки | low-poly | 0 | ⚠️ Low-poly, игрушечный |

**Рекомендация:** 3dassets.dev Warrior Kit — хороший источник для оружия ближнего боя (мечи, луки, щиты). Для огнестрельного оружия (пистолеты, винтовки) — Kenney или отдельный источник.

---

### 3.6. Инструменты

| Источник | Модель/Пакет | Вердикт |
|---|---|---|
| Kenney Survival Kit | Топоры, кирки, лопаты | ⚠️ Low-poly |
| 3dassets.dev | Нет инструментов | ❌ Отсутствует |

**Проблема:** Нет инструментов (кирка, топор, лопата) в стиле "стилизованный реализм".

**Рекомендация:** Нужно создавать или искать отдельно. Kenney Survival Kit — временная заглушка.

---

### 3.7. Ресурсы (дерево, камень, металл)

| Источник | Модель/Пакет | Вердикт |
|---|---|---|
| 3dassets.dev | Нет отдельных ресурсов | ❌ Отсутствует |
| Kenney Survival Kit | Бревна, камни | ⚠️ Low-poly |

**Проблема:** Нет ресурсов (бревно, камень, железная руда, уголь) в стиле "стилизованный реализм".

**Рекомендация:** Создавать самостоятельно или искать на Poly Haven/Sketchfab.

---

### 3.8. Предметы инвентаря

| Источник | Модель/Пакет | Вердикт |
|---|---|---|
| 3dassets.dev | Нет предметов инвентаря | ❌ Отсутствует |
| Kenney | Нет подходящих | ❌ Отсутствует |

**Проблема:** Нет предметов инвентаря (аптечка, бинты, еда, вода) в 3D.

**Рекомендация:** Предметы инвентаря обычно отображаются как 2D-иконки, не 3D-модели. Использовать 2D-спрайты (Kenney UI Pack, CC0).

---

## 4. Несовместимые модели и источники

### Исключить из проекта:

1. **Kenney 3D-ассеты (все пакеты)** — слишком low-poly и стилизованные. Не совпадают с "стилизованным реализмом". Использовать только как временные заглушки.

2. **NUVORA визуальные ассеты** — voxel-стиль, MeshBasicMaterial. Полностью несовместим с PBR-подходом.

3. **3dassets.dev "Stylized" тег** — модели с тегом "Stylized" (Surf Cove, Surf Hire Hut, Pop Up Tent) имеют более мультяшный вид. Предпочитать модели с тегом "Realistic".

4. **3dassets.dev модели без PBR-параметров** — некоторые модели имеют `roughnessFactor: undefined` (например, Surf Cove "sand" material). Нужно проверять каждый материал.

---

## 5. Недостающие категории ассетов

Следующие категории **не покрыты** ни одним из найденных источников:

| Категория | Статус | Рекомендация |
|---|---|---|
| **Персонаж (humanoid)** | ❌ Нет подходящего | Искать на Mixamo (CC0 анимации), Sketchfab (CC0 модели) |
| **Строительные элементы** (стены, полы, крыши, двери) | ❌ Нет | Создавать самостоятельно или искать на Poly Haven |
| **Инструменты** (кирка, топор, лопата) | ❌ Нет | Kenney Survival Kit (временная) или создавать |
| **Ресурсы** (бревно, камень, руда, уголь) | ❌ Нет | Создавать самостоятельно |
| **Предметы инвентаря** (аптечка, еда, вода) | ❌ Не нужны в 3D | Использовать 2D-иконки (Kenney UI) |
| **Животные** (волки, медведи, олени) | ❌ Нет подходящих | Искать на Sketchfab/Poly Haven (CC0) |
| **Транспорт** (лодки, машины) | ⚠️ Только Kenney (low-poly) | Искать отдельно |

---

## 6. Рекомендации по единой цветовой палитре, материалам и освещению

### Освещение
- **Directional light** (солнце): цвет #fff5e6, интенсивность 1.0-1.5, мягкие тени (PCFSoftShadowMap)
- **Ambient light**: цвет #8a9ab0, интенсивность 0.3-0.5
- **Hemisphere light**: sky #7fb8ea, ground #5a4a3a, интенсивность 0.3
- **Fog**: цвет #7fb8ea, near 50, far 200 (для открытого мира)

### Материалы (MeshStandardMaterial)
- **Металл**: color #7a7a8a, roughness 0.3-0.5, metalness 0.8-1.0
- **Дерево**: color #6a4a2a, roughness 0.7-0.9, metalness 0.0
- **Камень**: color #6a6a6a, roughness 0.8-0.95, metalness 0.0
- **Ткань/кожа**: color #4a3a2a, roughness 0.85-0.95, metalness 0.0
- **Земля**: color #5a4a3a, roughness 0.95, metalness 0.0
- **Трава**: color #4a6a3a, roughness 0.9, metalness 0.0
- **Вода**: color #2a5a7a, roughness 0.1-0.3, metalness 0.0, transparent, opacity 0.7

### Текстуры
- Использовать CC0-текстуры с Poly Haven (polyhaven.com) для terrain и материалов
- Для моделей без текстур (3dassets) — добавлять procedurally или использовать vertex colors с PBR-параметрами
- Рекомендуемое разрешение: 512x512 или 1024x1024 (для мобильных)

### Рендеринг
- `renderer.setPixelRatio(Math.min(devicePixelRatio, 2))`
- `renderer.shadowMap.enabled = true`
- `renderer.shadowMap.type = THREE.PCFSoftShadowMap`
- `renderer.toneMapping = THREE.ACESFilmicToneMapping`
- `renderer.toneMappingExposure = 1.0`
- `renderer.outputColorSpace = THREE.SRGBColorSpace`

---

## 7. Предварительный набор ассетов для первого прототипа

### Минимальный набор (MVP)

| Категория | Источник | Модель/Пакет | Статус |
|---|---|---|---|
| Terrain | THREE.Terrain | Процедурная генерация | ✅ Готово |
| Деревья | ez-tree + THREE.Terrain | Процедурные | ✅ Готово |
| Камни | Kenney Nature Kit | Low-poly (временная) | ⚠️ Заглушка |
| Оружие (меч) | 3dassets.dev | Warrior Gladius | ✅ PBR |
| Оружие (лук) | 3dassets.dev | Warrior Yumi Bow | ✅ PBR |
| Щит | 3dassets.dev | Warrior Round Shield | ✅ PBR |
| Здания | Kenney Modular Buildings | Low-poly (временная) | ⚠️ Заглушка |
| Инструменты | Kenney Survival Kit | Low-poly (временная) | ⚠️ Заглушка |
| Ресурсы | Kenney Survival Kit | Low-poly (временная) | ⚠️ Заглушка |
| Персонаж | ❌ Нет | Нужно искать | ❌ Отсутствует |
| Инвентарь UI | Kenney UI Pack | 2D-спрайты (CC0) | ✅ Готово |

### Приоритеты для прототипа

1. **Terrain** (THREE.Terrain) — фундамент мира
2. **Деревья** (ez-tree) — растительность
3. **Оружие** (3dassets Warrior Kit) — боевая система
4. **Камни/ресурсы** (Kenney, временные) — сбор ресурсов
5. **Здания** (Kenney, временные) — строительство
6. **Персонаж** — искать отдельно (Mixamo/Sketchfab)
7. **Инвентарь UI** (Kenney UI) — интерфейс

---

## 8. Прямые ссылки на ключевые ресурсы

### 3dassets.dev (CC0, AI-generated, PBR)

**API:** https://3dassets.dev/api/v1
**Поиск:** https://3dassets.dev/assets

**Ключевые модели:**
- Warrior Gladius: https://cdn.3dassets.dev/assets/39211/v1/model.glb
- Warrior Yumi Bow: https://cdn.3dassets.dev/assets/39214/v1/model.glb
- Warrior Round Shield: https://cdn.3dassets.dev/assets/39215/v1/model.glb
- Astronaut Standing: https://cdn.3dassets.dev/assets/39245/v1/model.glb
- Astronaut Waving: https://cdn.3dassets.dev/assets/39244/v1/model.glb
- Surf Cove Base (terrain): https://cdn.3dassets.dev/assets/39464/v1/model.glb

### Kenney (CC0, low-poly, human-made)

**Каталог:** https://github.com/eturner58/game-assets
**Браузер:** https://eturner58.github.io/game-assets/
**Survival Kit:** kenney/3D assets/Survival Kit (409 files, GLB)
**Nature Kit:** kenney/3D assets/Nature Kit (1979 files, GLB)
**Weapon Pack:** kenney/3D assets/Weapon Pack (287 files, GLB)

### THREE.Terrain (MIT)

**Репозиторий:** https://github.com/IceCreamYou/THREE.Terrain
**Демо:** https://icecreamyou.github.io/THREE.Terrain/
**npm:** three.terrain.js

### ez-tree (MIT)

**Репозиторий:** https://github.com/dgreenheck/ez-tree
**npm:** @dgreenheck/ez-tree

### Poly Haven (CC0 textures)

**Сайт:** https://polyhaven.com/textures
**Формат:** JPG/PNG/EXR, PBR (diffuse, normal, roughness, AO, displacement)

### Mixamo (CC0 animations)

**Сайт:** https://www.mixamo.com
**Формат:** FBX
**Лицензия:** CC0 (Adobe)
**Примечание:** Требует аккаунт Adobe (бесплатный)

---

## 9. Итоговые рекомендации

### Что брать готовым:
1. **Terrain** — THREE.Terrain (MIT) — процедурная генерация
2. **Деревья** — ez-tree (MIT) — процедурная генерация
3. **Оружие** — 3dassets.dev Warrior Kit (CC0) — PBR-модели
4. **Текстуры** — Poly Haven (CC0) — PBR-текстуры
5. **Анимации** — Mixamo (CC0) — готовые анимации для humanoid
6. **UI-иконки** — Kenney UI Pack (CC0) — 2D-спрайты

### Что создавать самостоятельно:
1. **Персонаж** — нет подходящего источника, нужна кастомная модель
2. **Строительные элементы** — нет подходящего источника
3. **Инструменты** (кирка, топор, лопата) — нет в "стилизованном реализме"
4. **Ресурсы** (бревно, камень, руда) — нет подходящего источника
5. **Животные** (волки, медведи) — нет подходящего источника

### Что НЕ использовать:
1. **Kenney 3D-ассеты** — слишком low-poly, не "стилизованный реализм"
2. **NUVORA визуальные ассеты** — voxel-стиль, несовместим
3. **3dassets.dev "Stylized" модели** — слишком мультяшные

### Ограничения:
1. 3dassets.dev модели AI-сгенерированные — качество варьируется
2. 86% моделей 3dassets без текстур — только PBR-параметры
3. Нет normal maps ни в одном источнике
4. Персонаж, строительство, инструменты, ресурсы, животные — недостающие категории
5. Для достижения Rust-уровня качества потребуется дополнительная работа (текстурирование, normal maps, кастомные модели)

---

## 10. Проверка GLB-совместимости с Three.js 0.180.0

### Проверенные расширения:

| Расширение | Поддержка Three.js | Статус |
|---|---|---|
| KHR_mesh_quantization | ✅ (r118+) | Поддерживается |
| EXT_texture_webp | ✅ (r142+) | Поддерживается |
| KHR_materials_transmission | ✅ | Поддерживается (для воды/стекла) |
| KHR_draco_mesh_compression | ✅ | Не используется (hasDraco: false) |
| KHR_meshopt_compression | ✅ | Не используется (hasMeshopt: false) |

### Проверенные материалы:

| Тип материала | glTF | Three.js MeshStandardMaterial | Статус |
|---|---|---|---|
| baseColorFactor | ✅ | color | ✅ |
| roughnessFactor | ✅ | roughness | ✅ |
| metallicFactor | ✅ | metalness | ✅ |
| baseColorTexture (WebP) | ✅ | map | ✅ |
| normalTexture | ❌ (нет в моделях) | normalMap | N/A |
| occlusionTexture | ❌ (нет в моделях) | aoMap | N/A |
| emissiveTexture | ❌ (нет в моделях) | emissiveMap | N/A |

### Вывод: GLB-модели 3dassets.dev полностью совместимы с Three.js 0.180.0 GLTFLoader.

---

*Отчёт подготовлен на основе исследования GitHub, API 3dassets.dev, и GLB-инспекции реальных моделей.*
*Не изменены существующие файлы проекта.*
*Не установлены новые зависимости.*
*Не начата реализация.*