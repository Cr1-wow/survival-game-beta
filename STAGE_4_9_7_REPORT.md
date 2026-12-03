# Stage 4.9.7 — Professional Survival HUD Assembly

## Итог

Пересобран **профессиональный HUD** в `experiments/game-hud/` на основе проверенных
готовых компонентов. Изолированный прототип, все данные демонстрационные.

## Preview

```
http://127.0.0.1:8000/experiments/game-hud/index.html
```
- HTTP 200 для index.html, hud.css, hud.js и всех иконок.
- Headless-проверка: без JavaScript-ошибок.
- `node --check` — синтаксис JS корректен.
- ⚠ Скриншоты не предоставлены: среда не поддерживает реальный визуальный просмотр
  браузера (только headless). Реальное отображение на ПК/POCO F4 не проверялось.

## Реально перенесённые компоненты

| Компонент | Источник | Лицензия |
|-----------|----------|----------|
| Панели с уголками, бары vitals (ghost/fill), хотбар, мини-карта, компас, кнопки | [threejsassets/game-hud](https://github.com/threejsassets/game-hud) | MIT |
| Сетка инвентаря, слоты экипировки (8: голова/плечи/грудь/руки/ноги/ступни/шея/оружие), тултипы, drag-and-drop | [anton-mirazchiyski/Inventory-Management-UI](https://github.com/anton-mirazchiyski/Inventory-Management-UI) | MIT |
| Все игровые иконки (78 SVG) | [game-icons.net](https://game-icons.net/) | CC BY 3.0 |
| Визуальный референс rust-палитры (без копирования кода) | [MickMickMick73/Rust-Mod-UI-Kit](https://github.com/MickMickMick73/Rust-Mod-UI-Kit) | нет лицензии (референс) |

## Использованные иконки (game-icons.net)

heart, meat, water-drop, lightning, wood, stone, fiber, axe, pickaxe, rifle,
bandage, backpack, compass, map, hammer, campfire, torch, rope, cloth, leather,
bone, skull, vial, crate, knife, spear, bread, egg, mushroom, gold, gem, flask,
leaf, seed, bow, arrow, potion, helmet, boot, shield, sword, chest, coin, apple,
fish, eye, gear, lock, check, warning, info, question, star, clock, close, plus,
minus, crosshair, target, spark, smoke, barrel, bottle, can, cheese, crystal,
iron, steel, brick, plant, tree, berry, pouch, sack, claw, paw, feather, tent.

## Созданные файлы

- `experiments/game-hud/index.html` — игровой экран + окна инвентаря/контейнера/крафта.
- `experiments/game-hud/styles/hud.css` — индустриальный rust-стиль, адаптив (портрет/альбом/ПК).
- `experiments/game-hud/scripts/hud.js` — логика, демо-состояние, drag-and-drop, тултипы, окна, симуляция.
- `experiments/game-hud/assets/icons/` — 78 SVG-иконок.
- `experiments/game-hud/LICENSE` — MIT + атрибуция.
- `experiments/game-hud/README.md` — описание.
- `backups/stage-4-9-7-hud-v1/` — прежний прототип сохранён для сравнения.

## Функции на демо-данных

Все функции работают на демонстрационных данных (баннер DEMO на экране):
- Vitals (здоровье/голод/жажда/выносливость) — убывают/растут в симуляции.
- Хотбар 10 слотов, выбор активного слота, количество предметов.
- Компас (вращение), мини-карта (зум, движение игрока), ping/соединение.
- Подсказка взаимодействия.
- Инвентарь: категории, сетка, тултипы, drag-and-drop (обмен с контейнером).
- Экипировка: 8 слотов (заполнены демо-предметами).
- Контейнер: сетка 20 слотов.
- Крафт: 12 рецептов, категории, требования, доступность, создание.

## Ограничения

- Не изменены: `server.js`, `public/game.js`, `public/net.js`, WebSocket-протокол, БД, игровые системы.
- HUD не интегрирован в основную игру.
- К серверу не подключено (нет серверных данных для HUD).
- Реальные скриншоты не сделаны (нет поддержки визуального просмотра в среде).
