# Audio Catalog — Stage 4.9.2 (Audio Prep)

Дата: 2025-12-01  
Статус: подготовка ресурсов, без интеграции в игру.

## 1. Проверенные источники

| Источник | Ссылка | Лицензия | Результат |
|---|---|---|---|
| SFXMint — Survival Crafting | https://sfxmint.com/sets/survival-crafting | CC0 1.0 Public Domain (страница лицензии: https://sfxmint.com/license) | Набор из 17 звуков найден. Прямая загрузка через API/MCP заблокирована требованием бесплатного API-ключа SFXMint. Попытка скачать 4 WAV вернула JSON `download_limit`. Файлы из этого набора **не добавлены**. |
| Kenney — Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 (https://creativecommons.org/publicdomain/zero/1.0/) | ZIP скачан, выбрано 10 OGG-файлов. |
| Kenney — Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 1.0 | ZIP скачан, выбрано 10 OGG-файлов. |
| GitHub — fps-asset-kit | https://github.com/petroulacl/fps-asset-kit | CC0 / public domain по README (раздел License Summary) | Выбрано 2 OGG-файла шагов. Файл `game_gunshot.wav` в репозитории оказался HTML-страницей Freesound, поэтому не включён. |

## 2. Лицензионные условия

- Kenney: CC0, атрибуция не обязательна.
- SFXMint: CC0, атрибуция не обязательна, но прямая загрузка требует бесплатный API-ключ.
- fps-asset-kit: CC0 / public domain, атрибуция не обязательна.
- Платные зависимости не использовались.

## 3. Скачанные и проверенные аудиофайлы

Все файлы ниже проверены на существование. OGG-файлы проверены по заголовку Vorbis: sample rate и каналы.

### 3.1. Kenney Impact Sounds — шаги и удары

| Файл | Размер | Формат | Частота / каналы | Категория | Назначение |
|---|---:|---|---|---|---|
| `public/assets-preview/audio/kenney-impact/footstep_grass_000.ogg` | 8290 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Трава |
| `public/assets-preview/audio/kenney-impact/footstep_concrete_000.ogg` | 5808 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Камень / бетон / земля (условный эффект) |
| `public/assets-preview/audio/kenney-impact/footstep_wood_000.ogg` | 5949 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Дерево |
| `public/assets-preview/audio/kenney-impact/footstep_snow_000.ogg` | 7880 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Снег |
| `public/assets-preview/audio/kenney-impact/impactMining_000.ogg` | 12035 bytes | OGG Vorbis | 44100 Hz, stereo | Добыча | Добыча камня / руды |
| `public/assets-preview/audio/kenney-impact/impactWood_heavy_000.ogg` | 6233 bytes | OGG Vorbis | 44100 Hz, stereo | Рубка | Удар по дереву / рубка |
| `public/assets-preview/audio/kenney-impact/impactMetal_heavy_000.ogg` | 6110 bytes | OGG Vorbis | 44100 Hz, stereo | Оружие | Удар металлом / оружие по металлу |
| `public/assets-preview/audio/kenney-impact/impactPunch_heavy_000.ogg` | 11617 bytes | OGG Vorbis | 44100 Hz, stereo | Бой | Получение урона / удар в ближнем бою |
| `public/assets-preview/audio/kenney-impact/impactSoft_heavy_000.ogg` | 6570 bytes | OGG Vorbis | 44100 Hz, stereo | Смерть | Условный звук падения / смерти (прокси) |
| `public/assets-preview/audio/kenney-impact/impactPlank_medium_000.ogg` | 12016 bytes | OGG Vorbis | 44100 Hz, stereo | Строительство | Установка / удар деревянного элемента |

### 3.2. Kenney Interface Sounds — интерфейс

| Файл | Размер | Формат | Частота / каналы | Категория | Назначение |
|---|---:|---|---|---|---|
| `public/assets-preview/audio/kenney-interface/click_001.ogg` | 4876 bytes | OGG Vorbis | 44100 Hz, stereo | UI | Клик по кнопке |
| `public/assets-preview/audio/kenney-interface/open_001.ogg` | 9834 bytes | OGG Vorbis | 44100 Hz, stereo | Инвентарь | Открытие инвентаря / меню |
| `public/assets-preview/audio/kenney-interface/close_001.ogg` | 9915 bytes | OGG Vorbis | 44100 Hz, stereo | Инвентарь | Закрытие инвентаря / меню |
| `public/assets-preview/audio/kenney-interface/drop_001.ogg` | 5859 bytes | OGG Vorbis | 44100 Hz, stereo | Предметы | Перемещение / бросок предмета |
| `public/assets-preview/audio/kenney-interface/pluck_001.ogg` | 6317 bytes | OGG Vorbis | 44100 Hz, stereo | Предметы | Подбор предмета |
| `public/assets-preview/audio/kenney-interface/confirmation_001.ogg` | 8968 bytes | OGG Vorbis | 44100 Hz, stereo | Крафт / UI | Успешный крафт / подтверждение |
| `public/assets-preview/audio/kenney-interface/error_001.ogg` | 7373 bytes | OGG Vorbis | 44100 Hz, stereo | UI | Ошибка действия |
| `public/assets-preview/audio/kenney-interface/maximize_001.ogg` | 12111 bytes | OGG Vorbis | 44100 Hz, stereo | UI | Открытие панели / развёртывание |
| `public/assets-preview/audio/kenney-interface/minimize_001.ogg` | 11924 bytes | OGG Vorbis | 44100 Hz, stereo | UI | Сворачивание панели |
| `public/assets-preview/audio/kenney-interface/bong_001.ogg` | 4848 bytes | OGG Vorbis | 44100 Hz, stereo | UI | Короткий сигнал / уведомление |

### 3.3. fps-asset-kit — шаги

| Файл | Размер | Формат | Частота / каналы | Категория | Назначение |
|---|---:|---|---|---|---|
| `public/assets-preview/audio/fps-kit/Fantozzi-SandL1.ogg` | 10440 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Песок |
| `public/assets-preview/audio/fps-kit/Fantozzi-StoneL1.ogg` | 8889 bytes | OGG Vorbis | 44100 Hz, stereo | Шаги | Камень |

## 4. Что отсутствует

Следующие категории не закрыты найденными источниками или не удалось скачать:

- Реалистичные шаги по траве из fps-asset-kit: в наборе Fantozzi есть только Sand и Stone; трава взята из Kenney как условный игровой эффект.
- Звуки окружения: ветер, лес, птицы, дождь, костёр, вода. SFXMint содержит `ambience-wind-31`, `ambience-fireplace-33`, `water-splash-25`, но прямая загрузка заблокирована API-ключом.
- Звуки смерти, возрождения, открытия дверей/сундуков, разрушения построек: точных записей нет; используются прокси-эффекты Kenney.
- Огнестрельное оружие: `game_gunshot.wav` в fps-asset-kit оказался HTML-страницей Freesound, не аудиофайлом.
- Крафт и рубка/добыча: SFXMint содержит подходящие звуки, но они не скачаны из-за ограничения API.

## 5. Реалистичные и условные звуки

### Реалистичные / записанные
- `fps-kit/Fantozzi-SandL1.ogg`
- `fps-kit/Fantozzi-StoneL1.ogg`
- Потенциально SFXMint WAV (не скачаны): `ambience-wind-31`, `ambience-fireplace-33`, `water-splash-25`, `wood-snap-01`, `pickaxe-01`, `hammer-01`, `hand-saw-01`, `crafting-01`, `stone-block-01`, `forge-fire-01`, `impact-anvil-01`, `wooden-crate-drag-01`, `door-chest-open-01`, `footsteps-gravel-19`, `footsteps-snow-36`.

### Условные игровые эффекты (Kenney)
- Все файлы `kenney-impact/*`
- Все файлы `kenney-interface/*`
- `kenney-impact/footstep_grass_000.ogg`, `footstep_concrete_000.ogg`, `footstep_wood_000.ogg`, `footstep_snow_000.ogg`

## 6. Проверки

Выполнено:
- Проверены страницы и лицензии всех четырёх указанных источников.
- Скачаны и распакованы Kenney Interface Sounds и Kenney Impact Sounds.
- Выбраны representative-файлы без дублей.
- Проверено существование всех файлов.
- Проверены OGG-заголовки: sample rate 44100 Hz, stereo.
- Проверен fps-asset-kit: 2 OGG-файла шагов скачаны, `game_gunshot.wav` оказался невалидным HTML.

Не выполнено:
- Визуальная/слуховая проверка звуков в браузере не проводилась.
- Прямая загрузка SFXMint не выполнена из-за API-ключа.
- Длительность и пиковые уровни не измерялись, так как в среде нет аудиоанализатора.

## 7. Созданные / изменённые файлы

- `public/assets-preview/audio/kenney-impact/` — 10 OGG-файлов.
- `public/assets-preview/audio/kenney-interface/` — 10 OGG-файлов.
- `public/assets-preview/audio/fps-kit/` — 2 OGG-файла.
- `AUDIO_CATALOG.md` — этот отчёт.
- `public/assets-preview/audio/sfxmint/` содержит служебные JSON-ответы об ошибке загрузки; они не являются аудиофайлами и не включены в каталог.

## 8. Следующие шаги (не выполнены)

- Получить бесплатный API-ключ SFXMint и скачать недостающие WAV-файлы.
- Найти CC0-источники для окружения: ветер, лес, птицы, дождь, костёр, вода.
- Найти CC0-звуки смерти/возрождения и открытия дверей/сундуков.
- После отдельного решения интегрировать звуки в игру через Web Audio API / Howler, не меняя сервер и игровые системы.