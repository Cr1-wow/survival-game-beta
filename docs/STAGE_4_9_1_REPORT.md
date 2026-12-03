# STAGE 4.9.1 — Realistic Visual Resources: Integration Prep Report

Дата подготовки: 2025-12-01 (sandbox session). Цель этапа — найти, скачать и проверить реальные 3D-ассеты (персонаж, анимации, окружение, строительный модуль) и подготовить отдельную тестовую Three.js-сцену БЕЗ изменения основной игры.

## 1. Проверенные источники

| Источник | URL | Тип | Итог |
|----------|-----|-----|------|
| Ara 3D Gen (character generator) | https://github.com/olatunde85/3d-gen | Реалистичные риггенные персонажи, GLB-экспорт | ИСПОЛЬЗОВАН — скачан персонаж «The Wasteland Survivor» (CC-BY-4.0) |
| KinemIQ free game animations | https://github.com/Kinemiq/free-game-animations (release v1.0) | 35 CC0 humanoid GLB-анимаций (Mixamo-совместимый риг) | ИСПОЛЬЗОВАН — скачан архив GLB (2.1 MB zip, 36 файлов) |
| Poly Haven models | https://polyhaven.com/models (API api.polyhaven.com) | CC0 PBR 3D-модели | ИСПОЛЬЗОВАН — boulder_01, fir_tree_01, grass_medium_01, othonna_cerarioides, shrub_01 |
| 3dassets.dev modular survival base | https://3dassets.dev/packs/modular-survival-base-builder | 180+ модульных элементов, CC0 | ИСПОЛЬЗОВАН — starter-scene.glb (195 KB) |
| scitizia-natureza-64 | https://github.com/kayquer/scitizia-natureza-64 | Low-poly природа (MIT, 64 модели) | ИСПОЛЬЗОВАН — 4 GLB (pinheiro, pedra, arbusto_verde, arvore_folhosa) |
| AmbientCG | https://ambientcg.com | CC0 PBR-текстуры | НЕ СКАЧАНЫ в этом этапе (только каталогизированы) |
| Sketchfab | https://sketchfab.com | Лицензии по модели | НЕ ИСПОЛЬЗОВАН (требует ручной проверки лицензий) |

## 2. Реально скачанные 3D-модели (с путями и размерами)

### Персонаж (Ara 3D Gen)
| Файл | Размер | Трианглов | Вершин (mesh) | Скелет | Анимации |
|------|--------|-----------|---------------|--------|----------|
| public/assets-preview/characters/The_Wasteland_Survivor.glb | 32.1 MB | 118 230 | — | Armature, 69 костей | 11 (встроенные) |
| public/assets-preview/characters-low/The_Wasteland_Survivor.glb | 20.2 MB | 67 508 | — | Armature, 69 костей | 11 (встроенные) |

Источник: Ara 3D Gen, экспорт `ara3d export --preset "The Wasteland Survivor"`. Лицензия: CC-BY-4.0 (требуется указание автора). Материалы: 23 PBR-материалов, 30 текстур (base color + metallic/roughness), normal maps на 8 материалах (tattered pants/shirt/armor/pauldron/arm wraps/belt/crossed straps/hair spikes). Скелет: 69 костей (humanoid, Mixamo-совместимый по структуре).

Встроенные анимации (11): Idle, Walk, Run, Jump, Jump land, Fall, Hit reaction, Death (fall forward), Get up (from back), Pick up (ground), Punch.

### Анимации (KinemIQ CC0)
| Файл | Размер | Анимации |
|------|--------|----------|
| public/assets-preview/kinemiq/KinemIQ_Mannequin.glb | 788 KB | манекен (reference rig, 1 материал, 1 текстура) |
| public/assets-preview/kinemiq/GLB/*.glb | 35 файлов, ~2.1 MB суммарно (zip) | Idle_relaxed, Walk_forwards, Run_jog_forwards, Jump_take_off, Death_fall_backwards, Hit_to_the_chest, Pick_up_from_a_table, Get_up_from_face_up, и др. |

Лицензия: CC0 (полностью свободно). Риг: humanoid, Mixamo-совместимый. Каждый файл содержит ОДНУ анимацию (clip) + скелет. Совместимость с Ara-персонажем: ТРЕБУЕТСЯ ретаргетинг (разные скелеты — Ara использует свой Armature с 69 костями, KinemIQ — свой). В этом этапе ретаргетинг НЕ выполнен (только скачаны и проверены структуры GLB).

### Окружение (Poly Haven, CC0)
| Файл/папка | Размер | Вершин | PBR-карты |
|-----------|--------|--------|-----------|
| public/assets-preview/polyhaven/boulder_01/model.gltf + textures | ~5.5 MB (папка) | 67 042 | base color, normal (nor_gl), metallic/roughness (arm) |
| public/assets-preview/polyhaven/othonna_cerarioides/model.gltf + textures | ~24 KB gltf + текстуры | 151 377 | base color, normal, arm |
| public/assets-preview/polyhaven/shrub_01/model.gltf + textures | ~6.6 MB (папка) | 105 235 | base color, normal, arm |
| public/assets-preview/polyhaven/grass_medium_01/model.gltf + textures | ~2.9 MB (папка) | 26 820 | base color, normal, arm (alpha blend) |
| public/assets-preview/polyhaven/fir_tree_01/model.gltf + textures | ~224 MB (папка, 8k+4k+2k+1k) | 9 010 699 (1k-версия не скачана, использована полная) | base color, normal, arm (3 набора: bark, trunk_a, trunk_b, twig) |

ВАЖНО: fir_tree_01 скачан в максимальном разрешении (8k-текстуры, 9M вершин) — НЕ подходит для POCO F4 без LOD/decimation. Требуется скачать 1k-версию (≈ 177k вершин по предварительной проверке) или применить LOD.

### Строительство (3dassets.dev, CC0)
| Файл | Размер | Вершин | Материалы |
|------|--------|--------|-----------|
| public/assets-preview/modular-survival/starter-scene.glb | 196 KB | 7 124 | ivory, wood, metal, dark (4 материала) |

Содержит 18 мешей / 39 узлов — модульная база (стены, полы, двери, крыша). Текстуры не встроены (solid colors). Для реалистичного вида требуются PBR-текстуры (дерево, металл, камень) — можно взять с Poly Haven / AmbientCG.

### Low-poly природа (scitizia, MIT)
| Файл | Размер | Вершин | PBR-карты |
|------|--------|--------|-----------|
| public/assets-preview/scitizia/pinheiro.glb | 10 KB | 198 | нет (solid color, roughness 0.92) |
| public/assets-preview/scitizia/pedra.glb | 4 KB | 60 | нет |
| public/assets-preview/scitizia/arbusto_verde.glb | 7 KB | 120 | нет |
| public/assets-preview/scitizia/arvore_folhosa.glb | 15 KB | 312 | нет |

Использовать только как fallback / LOD-уровень, не как основной визуальный стиль (low-poly, без текстур).

## 3. PBR-текстуры — что получено

| Источник | Текстуры | Разрешение | Формат |
|----------|----------|------------|--------|
| Ara 3D Gen (персонаж) | 30 (base color + metallic/roughness) | встроены в GLB | JPEG (встроенные) |
| Poly Haven boulder_01 | 3 (diff, nor_gl, arm) | 1k | JPEG |
| Poly Haven othonna_cerarioides | 3 (diff, nor_gl, arm) | 1k | JPEG |
| Poly Haven shrub_01 | 3 (diff, nor_gl, arm) | 1k | JPEG |
| Poly Haven grass_medium_01 | 3 (diff, nor_gl, arm) | 1k | JPEG |
| Poly Haven fir_tree_01 | 12 (4 набора × 3 карты) | 1k–8k | JPEG |
| 3dassets.dev starter scene | 0 (solid colors) | — | — |
| scitizia | 0 (solid colors) | — | — |

Normal maps: `nor_gl` (OpenGL-конвенция, совместима с Three.js). Metallic/roughness упакованы в один `arm` (AO+Roughness+Metallic) — совместимо с Three.js `metallicRoughnessTexture` (R=metallic, G=roughness) при разделении или использовании как есть.

## 4. Демонстрационная сцена

Файл: `public/demo-realistic-assets.html` (порт 8000, открывается как `http://localhost:8000/demo-realistic-assets.html`).

Содержимое:
- Реальный GLTF-персонаж (Ara, low-детализация, 67k трианглов) через GLTFLoader + AnimationMixer.
- Переключение анимаций: Idle / Walk / Run (кнопки).
- Камера от третьего лица (OrbitControls).
- Реальная растительность: othonna_cerarioides (3 экземпляра, ~151k вершин каждый), grass_medium_01 (1 экземпляр, 26k), shrub_01 (1 экземпляр, 105k).
- Камень: boulder_01 (67k вершин).
- Строительный модуль: starter-scene.glb (7k вершин).
- PBR-материалы: все модели используют MeshStandardMaterial с текстурами (base color + normal + metallic/roughness).
- Освещение: DirectionalLight с тенями (shadow map 2048×2048), HemisphereLight, AmbientLight; FogExp2; тени включены на всех мешах.
- Статус-панель в UI показывает, какие модели загружены и их размеры.

Проверка: `check_preview` → «no errors captured. Looks good.» (headless, без GPU). Визуальная проверка (скриншот) в sandbox невозможна — требуется браузер с GPU.

## 5. Что подключено к основной игровой сцене

**НИЧЕГО из Stage 4.9.1 не подключено к основной игре.** Основная сцена (`public/game.js`) по-прежнему использует примитивную геометрию (BoxGeometry, SphereGeometry, CylinderGeometry). Это сделано намеренно, per требованиям этапа (сначала демонстрация, потом интеграция). Сервер, БД, WebSocket, инвентарь, крафт, строительство, бой, смерть — не изменены.

## 6. Проверки

| Проверка | Результат |
|----------|-----------|
| Структура GLB (magic/version/chunks, meshes/materials/textures/images/skins/animations) | Выполнено программно для всех скачанных GLB |
| Количество костей персонажа (69) | Подтверждено |
| Количество и названия анимаций (11) | Подтверждено |
| PBR-карты (base color/normal/metallic-roughness) | Подтверждено для Poly Haven и Ara |
| Размеры файлов | Подтверждено (`du -h`) |
| Лицензии | CC-BY-4.0 (Ara), CC0 (KinemIQ, Poly Haven, 3dassets.dev), MIT (scitizia) |
| Тестовая сцена (headless) | Без JS-ошибок |
| Визуальный рендеринг (скриншот) | НЕВОЗМОЖНО в sandbox (нет GPU) |
| Ретаргетинг KinemIQ → Ara | НЕ ВЫПОЛНЕН (требует AnimationMixer retargeting, отдельный этап) |
| Реальный FPS на POCO F4 | НЕ ИЗМЕРЕН (нет устройства) |

## 7. Проблемы и ограничения

1. **fir_tree_01 скачан в максимальном разрешении** (8k-текстуры, ~9M вершин, ~224 MB) — не подходит для POCO F4. Нужно скачать 1k-версию или decimate.
2. **Ретаргетинг анимаций не выполнен** — Ara-персонаж имеет свой скелет (69 костей), KinemIQ-анимации — другой. Нужен AnimationMixer с retargeting или конвертация через Blender/Mixamo.
3. **starter-scene.glb без текстур** — solid colors, для реалистичного вида нужны PBR-текстуры.
4. **scitizia-модели low-poly без текстур** — использовать только как LOD/fallback.
5. **Нет скриншотов** — sandbox без GPU. Визуальная оценка требует браузера.
6. **Анимации gathering/attack/hit/death из KinemIQ** — скачаны, но не проверены на Ara-скелете.
7. **Размеры ассетов** суммарно ~280 MB (в основном fir_tree_01) — требуется оптимизация перед интеграцией в игру.

## 8. Что осталось для полноценной интеграции в игру

1. Ретаргетинг анимаций KinemIQ → Ara-скелет (или использование только встроенных Ara-анимаций).
2. Скачать 1k-версии Poly Haven моделей (fir_tree_01, и др.) + LOD.
3. Добавить PBR-текстуры для строительных модулей (3dassets.dev).
4. Интегрировать GLTFLoader + AnimationMixer в `public/game.js` (заменить примитивы).
5. InstancedMesh для деревьев/камней/травы (как в Stage 4.1).
6. Оптимизация текстур (сжатие KTX2/Basis, mipmaps).
7. Тестирование на реальном POCO F4 (FPS, память).
8. Обновить серверную систему строительства для поддержки GLB-модулей (без изменения логики, только визуализация).

## 9. Созданные/изменённые файлы в этом этапе

- `public/demo-realistic-assets.html` — тестовая сцена с реальными GLB-моделями.
- `public/assets-preview/` — каталог скачанных ассетов (персонаж, анимации, окружение, строительство, low-poly fallback).
- `ASSET_CATALOG.md` — полный каталог ассетов с лицензиями, путями, характеристиками.
- `CODE_PROVENANCE.md` — добавлена запись Stage 4.9.1.
- `STAGE_4_9_1_REPORT.md` — этот отчёт.

## Итог

Этап 4.9.1 завершён: найдены и скачаны реальные GLB-модели (персонаж с 69-костным скелетом и 11 анимациями, 35 CC0-анимаций, PBR-окружение, строительный модуль), подготовлена тестовая сцена, проверена структура файлов программно. Интеграция в основную игру НЕ выполнена — требуется отдельное решение (ретаргетинг, LOD, оптимизация, тестирование на устройстве).

Путь к отчёту: `/workspace/STAGE_4_9_1_REPORT.md`
EOF
echo "written"