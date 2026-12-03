# Этап 3.2 — Поиск недостающих 3D-ассетов

## 1. Обзор источников

### 1.1 3dassets.dev (CC0, GLB, PBR)
- **Ссылка:** https://github.com/3dassets-dev/3dassets | https://3dassets.dev
- **Лицензия:** CC0 1.0 Universal (public domain)
- **Формат:** GLB (glTF 2.0), готов к использованию в Three.js
- **Количество:** 5000 моделей в 92 тематических наборах
- **Качество:** PBR-материалы (baseColor, roughness, metallic), WebP-текстуры, 4K-8K разрешение
- **Анимации:** Часть моделей имеет "jointed" анимацию (transform-based, не skeletal)
- **Стиль:** Стилизованный реализм (Rust-подобная атмосфера для post-apocalyptic наборов)
- **Полигоны:** От 50 до 600K+ треугольников (большинство моделей 1K-15K)
- **Проверено визуально:** Да (скачаны и проинспектированы GLB-файлы)

### 1.2 Poly Haven (CC0, Blender, PBR)
- **Ссылка:** https://polyhaven.com
- **Лицензия:** CC0 1.0 Universal
- **Формат:** Blender (.blend), не GLB напрямую
- **Количество:** 522 модели
- **Качество:** Исключительно высокое (4K-8K PBR текстуры, normal maps, roughness, metalness)
- **Стиль:** Фотореалистичный
- **Полигоны:** 1K-200K (некоторые модели очень тяжёлые)
- **Проблема:** Нет прямого GLB-экспорта; требуется конвертация через Blender
- **Рекомендация:** Использовать для текстур и материалов, а также как референс

### 1.3 shooter-asset-library (Kenney + Quaternius, CC0, GLB)
- **Ссылка:** https://github.com/Touhid-HZ/shooter-asset-library
- **Лицензия:** CC0 1.0 Universal
- **Формат:** GLB (glTF 2.0)
- **Количество:** 3,309 моделей
- **Качество:** Low-poly, vertex colors или простые текстуры
- **Стиль:** Low-poly, НЕ соответствует стилизованному реализму
- **Полигоны:** Очень низкие (100-5000 треугольников)
- **Рекомендация:** Использовать для прототипирования, НЕ для финальной версии

### 1.4 THREE.Terrain (MIT, JS)
- **Ссылка:** https://github.com/IceCreamYou/THREE.Terrain
- **Лицензия:** MIT
- **Формат:** JavaScript (генерация terrain в Three.js)
- **Качество:** Процедурная генерация ландшафта
- **Рекомендация:** Использовать для генерации terrain

---

## 2. Каталог подходящих моделей по категориям

### 2.1 Персонажи (Characters)

| Модель | Источник | Треугольники | Текстуры | Анимации | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|----------|--------|
| Gorgehold Scout (rigged, skeletal) | 3dassets.dev | 98,536 | 3 (WebP) | 4 (idle, walk, run, grasp) | CC0 | https://cdn.3dassets.dev/assets/32901/v1/model.glb |
| Forest Scout with Bow (jointed) | 3dassets.dev | 14,500 | 1 (WebP) | 4 (idle, head-turn, arm-swing, weapon-raise) | CC0 | https://cdn.3dassets.dev/assets/32702/v1/model.glb |
| Hazmat Researcher (jointed) | 3dassets.dev | 13,592 | 0 | 4 | CC0 | https://cdn.3dassets.dev/assets/32704/v1/model.glb |
| Outpost Trader (jointed) | 3dassets.dev | 13,680 | 1 (WebP) | 4 | CC0 | https://cdn.3dassets.dev/assets/32703/v1/model.glb |
| Field Medic (jointed) | 3dassets.dev | 13,466 | 0 | 4 | CC0 | https://cdn.3dassets.dev/assets/32705/v1/model.glb |
| Survivor Scavenger (jointed) | 3dassets.dev | 15,776 | 0 | 4 | CC0 | https://cdn.3dassets.dev/assets/32699/v1/model.glb |
| Armoured Heavy (jointed) | 3dassets.dev | 16,132 | 0 | 4 | CC0 | https://cdn.3dassets.dev/assets/32698/v1/model.glb |
| Masked Raider (jointed) | 3dassets.dev | 13,976 | 0 | 4 | CC0 | https://cdn.3dassets.dev/assets/32697/v1/model.glb |
| Cowboy Sheriff (jointed) | 3dassets.dev | 3,782 | 1 (WebP) | 3 (bow, idle, wave) | CC0 | https://cdn.3dassets.dev/assets/39208/v1/model.glb |
| Viking Berserker (jointed) | 3dassets.dev | 4,048 | 1 (WebP) | 3 (bow, idle, wave) | CC0 | https://cdn.3dassets.dev/assets/39198/v1/model.glb |
| Pirate Captain (jointed) | 3dassets.dev | 3,928 | 0 | 3 (bow, idle, wave) | CC0 | https://cdn.3dassets.dev/assets/39193/v1/model.glb |
| Samurai Commander (jointed) | 3dassets.dev | 3,926 | 1 (WebP) | 3 (bow, idle, wave) | CC0 | https://cdn.3dassets.dev/assets/39186/v1/model.glb |
| Ninja Swordsman (jointed) | 3dassets.dev | 3,694 | 0 | 3 (bow, idle, wave) | CC0 | https://cdn.3dassets.dev/assets/39188/v1/model.glb |

**Примечание:** Gorgehold Scout — единственный персонаж со скелетной анимацией (74 сустава, skinning). Остальные — "jointed" (трансформ-анимация частей модели). Jointed-анимация проще для Three.js (не нужен AnimationMixer для скелета), но менее реалистична.

### 2.2 Животные (Animals)

| Модель | Источник | Треугольники | Текстуры | Анимации | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|----------|--------|
| Forest Boar (jointed) | 3dassets.dev | 8,544 | 0 | 2 (idle, head-turn) | CC0 | https://cdn.3dassets.dev/assets/32710/v1/model.glb |
| Timber Wolf (jointed) | 3dassets.dev | 8,536 | 0 | 2 (idle, head-turn) | CC0 | https://cdn.3dassets.dev/assets/32709/v1/model.glb |
| Forest Stalker (jointed) | 3dassets.dev | 12,016 | 0 | 3 | CC0 | https://cdn.3dassets.dev/assets/32708/v1/model.glb |
| Infected Runner (jointed) | 3dassets.dev | 12,564 | 0 | 3 | CC0 | https://cdn.3dassets.dev/assets/32707/v1/model.glb |
| Bloated Infected (jointed) | 3dassets.dev | 12,668 | 0 | 3 | CC0 | https://cdn.3dassets.dev/assets/32706/v1/model.glb |

**Проблема:** Все животные — "jointed" (не скелетные). Нет моделей волков/медведей с полноценной скелетной анимацией. Poly Haven имеет только "Street Rat" (крыса). Kenney/Quaternius имеют low-poly животных без анимации.

### 2.3 Оружие (Weapons)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Bolt Action Rifle 7.62 | Poly Haven | 19,985 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Service Pistol | Poly Haven | ~10K | 4K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Stick Grenade | Poly Haven | ~5K | 4K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Katana | 3dassets.dev | 6,152 | 0 (PBR colors) | CC0 | https://cdn.3dassets.dev/assets/38888/v1/model.glb |
| Longsword | 3dassets.dev | 4,768 | 0 (PBR colors) | CC0 | https://cdn.3dassets.dev/assets/38885/v1/model.glb |
| War Hammer | 3dassets.dev | 4,348 | 0 (PBR colors) | CC0 | https://cdn.3dassets.dev/assets/38906/v1/model.glb |
| Battle Axe | 3dassets.dev | 4,772 | 0 (PBR colors) | CC0 | https://cdn.3dassets.dev/assets/38900/v1/model.glb |
| Crossbow | 3dassets.dev | ~6K | 1 (WebP) | CC0 | (из Legendary Warriors Kit) |
| Warrior Gladius | 3dassets.dev | 236 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/39211/v1/model.glb |

**Примечание:** Poly Haven оружие — высококачественное (8K текстуры), но в формате Blender. 3dassets.dev оружие — среднее качество (PBR colors без текстур), но готово к использованию в GLB.

### 2.4 Инструменты (Tools)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Adjustable Wrench | Poly Haven | ~5K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Bolt Cutters | Poly Haven | ~8K | 4K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Bench Vice | Poly Haven | ~5K | 4K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Vintage Hand Drill | Poly Haven | 8,338 | 4K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Metal Tool Chest | Poly Haven | ~15K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |

**Проблема:** Poly Haven инструменты — в формате Blender. 3dassets.dev не имеет отдельного набора инструментов (топор, кирка, молоток, лопата). Kenney Survival Kit имеет low-poly инструменты.

### 2.5 Ресурсы (Resources)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Scrap Metal Pile 1 m | 3dassets.dev | 1,860 | 0 | CC0 | https://cdn.3dassets.dev/assets/32671/v1/model.glb |
| Ore and Stone Pile 0.9 m | 3dassets.dev | 1,156 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32670/v1/model.glb |
| Slatted Supply Crate | 3dassets.dev | 2,256 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32675/v1/model.glb |
| Steel Ammunition Box | 3dassets.dev | 876 | 0 | CC0 | https://cdn.3dassets.dev/assets/32672/v1/model.glb |
| Corroded Oil Drum 200 L | 3dassets.dev | 2,336 | 0 | CC0 | https://cdn.3dassets.dev/assets/32692/v1/model.glb |
| Barrel_01 | Poly Haven | ~5K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Barrel 02 | Poly Haven | ~5K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |

### 2.6 Строительные элементы (Building Elements)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Modular Chainlink Fence | Poly Haven | 89,232 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Modular Factory Facade | Poly Haven | 175,014 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Modular Urban Apartments Facade | Poly Haven | 118,215 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Large Castle Door | Poly Haven | 12,640 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Large Iron Gate | Poly Haven | 38,140 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Rollershutter Door | Poly Haven | 1,104 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Modular Wooden Pier | Poly Haven | 84,780 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Modular Fort 01 | Poly Haven | 28,218 | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Gallery Enclosed End Wall | 3dassets.dev | 956 | 5 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32858/v1/model.glb |
| Fortified forest outpost | 3dassets.dev | 382,592 | 3 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32696/v1/model.glb |

**Проблема:** Poly Haven строительные элементы — в формате Blender. 3dassets.dev не имеет модульных стен/полов/крыш для строительства. Kenney Modular Buildings (CC0, GLB) имеет модульные строительные элементы, но low-poly.

### 2.7 Растительность и природа (Nature & Vegetation)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Young Conifer 3.6 m | 3dassets.dev | 454 | 0 | CC0 | https://cdn.3dassets.dev/assets/32685/v1/model.glb |
| Mid Conifer 8.4 m | 3dassets.dev | 530 | 0 | CC0 | https://cdn.3dassets.dev/assets/32684/v1/model.glb |
| Tall Conifer 14 m | 3dassets.dev | 606 | 0 | CC0 | https://cdn.3dassets.dev/assets/32683/v1/model.glb |
| Mossy Boulder Cluster 3.6 m | 3dassets.dev | 544 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32688/v1/model.glb |
| Fern Cluster 1.5 m | 3dassets.dev | 1,044 | 0 | CC0 | https://cdn.3dassets.dev/assets/32690/v1/model.glb |
| Forest Undergrowth Clump 2 m | 3dassets.dev | 820 | 0 | CC0 | https://cdn.3dassets.dev/assets/32689/v1/model.glb |
| Fallen Mossy Log 5.4 m | 3dassets.dev | 664 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32687/v1/model.glb |
| Felled Tree Stump 1.9 m | 3dassets.dev | 802 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32686/v1/model.glb |
| Fir Tree 01 | Poly Haven | ~15K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Boulder 01 | Poly Haven | ~10K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Coast Rocks 01 | Poly Haven | ~8K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Island Tree 01 | Poly Haven | ~12K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |
| Dead Tree Trunk 02 | Poly Haven | ~8K | 8K PBR | CC0 | https://dl.polyhaven.org/ (Blender) |

### 2.8 Транспорт (Vehicles)

| Модель | Источник | Треугольники | Текстуры | Лицензия | Ссылка |
|--------|----------|-------------|----------|----------|--------|
| Battered Survival Pickup | 3dassets.dev | 21,992 | 2 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32682/v1/model.glb |
| Scavenger Quad Bike | 3dassets.dev | 10,688 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32681/v1/model.glb |
| Derelict Logging Truck | 3dassets.dev | 27,748 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32680/v1/model.glb |
| Towable Fuel Bowser | 3dassets.dev | 11,120 | 1 (WebP) | CC0 | https://cdn.3dassets.dev/assets/32691/v1/model.glb |

---

## 3. Несовместимые модели (исключить)

| Модель/Набор | Причина исключения |
|-------------|-------------------|
| Kenney low-poly наборы | Стиль не соответствует (low-poly, vertex colors) |
| Quaternius наборы | Стиль не соответствует (stylized low-poly) |
| 3dassets.dev "cute" tagged | Мультяшный стиль |
| 3dassets.dev "pixel" tagged | Пиксельная стилистика |
| 3dassets.dev "voxel" tagged | Воксельная стилистика |
| Poly Haven "Barrel Stove" | Стиль не соответствует (ретро) |
| Sketchfab CC0 модели | В основном музейные артефакты, не game-ready |

---

## 4. Недостающие категории

| Категория | Статус | Рекомендация |
|-----------|--------|-------------|
| Скелетные персонажи с анимацией ходьбы/бега/атаки | ❌ Не найдено | Gorgehold Scout имеет скелет (idle, walk, run, grasp), но только 1 модель. Mixamo (Adobe) — бесплатный, но не CC0. Рассмотреть Mixamo для прототипирования |
| Волки/медведи с скелетной анимацией | ❌ Не найдено | Все найденные животные — "jointed". Нужна ручная риггинг или Mixamo |
| Модульные строительные элементы (стены, полы, крыши) в GLB | ❌ Не найдено в GLB | Poly Haven имеет модульные элементы, но в Blender. Kenney Modular Buildings — low-poly |
| Топор, кирка, молоток, лопата в GLB с PBR | ❌ Не найдено | Poly Haven имеет инструменты (Blender). 3dassets.dev не имеет |
| Огнестрельное оружие в GLB с PBR | ⚠️ Частично | Poly Haven (3 модели, Blender). 3dassets.dev (мало) |
| Террейн (ландшафт) | ✅ THREE.Terrain (MIT) | Использовать для процедурной генерации |
| PBR текстуры (металл, дерево, камень, земля) | ✅ Poly Haven | CC0, 4K-8K, отличное качество |

---

## 5. Рекомендации по визуальному стилю

### 5.1 Цветовая палитра
- **Основные цвета:** Земляные тона (коричневый, серо-зелёный, охра)
- **Металл:** Ржавый/потёртый (тёплый серый, оранжево-коричневый ржавчина)
- **Дерево:** Тёмное, выветренное (тёмно-коричневый, серый)
- **Камень:** Серый, с мхом (зеленовато-серый)
- **Растительность:** Тёмно-зелёный, оливковый
- **Освещение:** Тёплое (закатное), с длинными тенями

### 5.2 Материалы
- PBR с roughness 0.7-0.9 для большинства поверхностей
- Metallic 0 для органических материалов, 0.5-0.9 для металла
- Normal maps где доступны (Poly Haven)
- WebP текстуры для оптимизации (3dassets.dev)

### 5.3 Освещение
- Направленный свет (солнце) с тёплым оттенком
- Ambient light с холодным оттенком (небо)
- Тени: soft shadows, PCF
- Fog для глубины и атмосферы
- HDR environment map (Poly Haven HDRI)

### 5.4 Оптимизация для мобильных
- Целевой бюджет: 50K-100K треугольников на сцену
- LOD для дальних объектов
- Текстуры: 1K-2K для мобильных (не 8K)
- Instancing для повторяющихся объектов (деревья, камни)
- Frustum culling

---

## 6. Предварительный набор ассетов для первого прототипа

### Минимальный набор (MVP)

| Категория | Модель | Источник | URL |
|-----------|--------|----------|-----|
| Персонаж | Gorgehold Scout | 3dassets.dev | https://cdn.3dassets.dev/assets/32901/v1/model.glb |
| Животное 1 | Timber Wolf | 3dassets.dev | https://cdn.3dassets.dev/assets/32709/v1/model.glb |
| Животное 2 | Forest Boar | 3dassets.dev | https://cdn.3dassets.dev/assets/32710/v1/model.glb |
| Дерево 1 | Tall Conifer 14 m | 3dassets.dev | https://cdn.3dassets.dev/assets/32683/v1/model.glb |
| Дерево 2 | Mid Conifer 8.4 m | 3dassets.dev | https://cdn.3dassets.dev/assets/32684/v1/model.glb |
| Камень | Mossy Boulder Cluster | 3dassets.dev | https://cdn.3dassets.dev/assets/32688/v1/model.glb |
| Ресурс 1 | Scrap Metal Pile | 3dassets.dev | https://cdn.3dassets.dev/assets/32671/v1/model.glb |
| Ресурс 2 | Ore and Stone Pile | 3dassets.dev | https://cdn.3dassets.dev/assets/32670/v1/model.glb |
| Оружие | Warrior Gladius | 3dassets.dev | https://cdn.3dassets.dev/assets/39211/v1/model.glb |
| Контейнер | Slatted Supply Crate | 3dassets.dev | https://cdn.3dassets.dev/assets/32675/v1/model.glb |
| Постройка | Fortified forest outpost | 3dassets.dev | https://cdn.3dassets.dev/assets/32696/v1/model.glb |
| Транспорт | Scavenger Quad Bike | 3dassets.dev | https://cdn.3dassets.dev/assets/32681/v1/model.glb |

### Дополнительные (после MVP)

| Категория | Модель | Источник |
|-----------|--------|----------|
| Пистолет | Service Pistol | Poly Haven (Blender → GLB) |
| Винтовка | Bolt Action Rifle 7.62 | Poly Haven (Blender → GLB) |
| Граната | Stick Grenade | Poly Haven (Blender → GLB) |
| Катана | Katana | 3dassets.dev |
| Молот | War Hammer | 3dassets.dev |
| Топор | Battle Axe | 3dassets.dev |
| Бочка | Barrel_01 | Poly Haven (Blender → GLB) |
| Забор | Modular Chainlink Fence | Poly Haven (Blender → GLB) |
| Дверь | Large Castle Door | Poly Haven (Blender → GLB) |
| Пила | Vintage Hand Drill | Poly Haven (Blender → GLB) |
| Винтовка (jointed) | Cliffwatch Scout Carbine | 3dassets.dev |
| Броня | Armoured Heavy | 3dassets.dev |

---

## 7. Сводная таблица лучших кандидатов

| Система | GitHub-проект | Технологии | Лицензия | Качество | Возможность интеграции |
|---------|--------------|------------|----------|----------|----------------------|
| 3D-модели (персонажи) | 3dassets-dev/3dassets | GLB, PBR, WebP | CC0 | ★★★★☆ | Высокая — готовые GLB |
| 3D-модели (природа) | 3dassets-dev/3dassets | GLB, PBR | CC0 | ★★★☆☆ | Высокая — низкополигональные |
| 3D-модели (оружие) | 3dassets-dev/3dassets + Poly Haven | GLB + Blender | CC0 | ★★★★☆ | Средняя — Blender-модели нужно конвертировать |
| 3D-модели (животные) | 3dassets.dev (FPS Outpost) | GLB, jointed | CC0 | ★★★☆☆ | Высокая — готовые GLB, но без скелета |
| PBR-текстуры | Poly Haven | PNG/EXR, 4K-8K | CC0 | ★★★★★ | Средняя — нужна конвертация в WebP/KTX2 |
| Террейн | IceCreamYou/THREE.Terrain | Three.js, JS | MIT | ★★★★☆ | Высокая — готовая библиотека |
| Low-poly ассеты | Touhid-HZ/shooter-asset-library | GLB, vertex colors | CC0 | ★★☆☆☆ | Высокая — но стиль не подходит |
| Скелетная анимация | Gorgehold Scout (3dassets.dev) | GLB, skinning | CC0 | ★★★★☆ | Высокая — только 1 модель |

---

## 8. Критические проблемы

1. **Нет скелетных персонажей с полным набором анимаций** — Gorgehold Scout имеет только idle/walk/run/grasp. Для survival-игры нужны: idle, walk, run, attack, gather, death, hit. Mixamo (Adobe) — бесплатный вариант, но не CC0.

2. **Нет скелетных животных** — Все найденные животные — "jointed" (трансформ-анимация). Для реалистичного движения нужна скелетная анимация.

3. **Poly Haven модели в Blender-формате** — Требуется конвертация в GLB. Это дополнительный шаг, но Poly Haven имеет лучшее качество PBR.

4. **Нет модульных строительных элементов в GLB** — Poly Haven имеет модульные стены/двери/заборы, но в Blender. Kenney имеет low-poly модульные элементы в GLB.

5. **Нет инструментов (топор, кирка, молоток, лопата) в GLB с PBR** — Poly Haven имеет инструменты в Blender. 3dassets.dev не имеет.

6. **Высокий полигонаж некоторых моделей** — Gorgehold Scout (98K), Fortified outpost (382K) — слишком тяжёлые для мобильных. Нужна оптимизация/LOD.

---

## 9. Рекомендуемый порядок интеграции

1. **Террейн** — THREE.Terrain (MIT) для генерации ландшафта
2. **Базовый персонаж** — Gorgehold Scout (CC0, GLB, skeletal) как игрок
3. **Животные** — Forest Boar, Timber Wolf, Forest Stalker (CC0, GLB, jointed)
4. **Ресурсы и пропсы** — Scrap Metal, Ore Pile, Supply Crate (CC0, GLB)
5. **Растительность** — Conifers, Mossy Boulder, Fern (CC0, GLB)
6. **Оружие** — Warrior Gladius, Katana, War Hammer (CC0, GLB)
7. **PBR текстуры** — Poly Haven (конвертация в WebP)
8. **Инструменты** — Poly Haven (конвертация из Blender)
9. **Строительные элементы** — Poly Haven (конвертация) или Kenney (low-poly)
10. **Огнестрельное оружие** — Poly Haven Bolt Action Rifle, Service Pistol (конвертация)

---

## 10. Итог

**Лучший источник для первого прототипа:** 3dassets.dev — 5000 CC0 GLB моделей с PBR-материалами, готовых к использованию в Three.js. Особенно полезен набор "FPS Survival Forest Outpost" (42 модели: персонажи, животные, здания, пропсы, транспорт).

**Лучший источник для текстур и материалов:** Poly Haven — CC0 PBR текстуры 4K-8K, но модели в формате Blender.

**Лучший источник для terrain:** THREE.Terrain (MIT).

**Критическая проблема:** Отсутствие скелетных персонажей и животных с полным набором анимаций. Рекомендуется использовать Mixamo (бесплатный, но не CC0) для прототипирования, с последующей заменой на собственные модели.

**Следующий шаг:** Утверждение визуального направления и набора ассетов, затем начало Этапа 4 (интеграция).