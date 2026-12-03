# FILE_MOVEMENT_LOG.md — Список перемещений файлов

## Stage 4.9.2

### Перемещённые файлы

Все корневые Markdown-отчёты и каталоги, кроме `AGENTS.md`, перемещены в `docs/`. Содержимое файлов не изменялось.

| Старый путь | Новый путь |
|---|---|
| `ASSET_CATALOG.md` | `docs/ASSET_CATALOG.md` |
| `ASSET_TEST_REPORT_STAGE3_3.md` | `docs/ASSET_TEST_REPORT_STAGE3_3.md` |
| `AUDIO_CATALOG.md` | `docs/AUDIO_CATALOG.md` |
| `CODE_PROVENANCE.md` | `docs/CODE_PROVENANCE.md` |
| `INFRASTRUCTURE_REPORT.md` | `docs/INFRASTRUCTURE_REPORT.md` |
| `PLAN.md` | `docs/PLAN.md` |
| `PROJECT_FULL_AUDIT.md` | `docs/PROJECT_FULL_AUDIT.md` |
| `RESEARCH_REPORT_STAGE3.md` | `docs/RESEARCH_REPORT_STAGE3.md` |
| `RESEARCH_REPORT_STAGE4_3_1.md` | `docs/RESEARCH_REPORT_STAGE4_3_1.md` |
| `RESEARCH_REPORT_STAGE4_4_1.md` | `docs/RESEARCH_REPORT_STAGE4_4_1.md` |
| `RESEARCH_REPORT_STAGE4_4_1_ADDENDUM.md` | `docs/RESEARCH_REPORT_STAGE4_4_1_ADDENDUM.md` |
| `STAGE1_REPORT.md` | `docs/STAGE1_REPORT.md` |
| `STAGE4_1_8_REPORT.md` | `docs/STAGE4_1_8_REPORT.md` |
| `STAGE4_1_IMPLEMENTATION_REPORT.md` | `docs/STAGE4_1_IMPLEMENTATION_REPORT.md` |
| `STAGE4_1_WORLD_PLAN.md` | `docs/STAGE4_1_WORLD_PLAN.md` |
| `STAGE4_2_1_INVENTORY_RESEARCH_REPORT.md` | `docs/STAGE4_2_1_INVENTORY_RESEARCH_REPORT.md` |
| `STAGE4_2_2_INVENTORY_INTEGRATION_REPORT.md` | `docs/STAGE4_2_2_INVENTORY_INTEGRATION_REPORT.md` |
| `STAGE4_2_3_INVENTORY_SERVER_REPORT.md` | `docs/STAGE4_2_3_INVENTORY_SERVER_REPORT.md` |
| `STAGE4_2_4_INVENTORY_UI_REPORT.md` | `docs/STAGE4_2_4_INVENTORY_UI_REPORT.md` |
| `STAGE4_3_2_REPORT.md` | `docs/STAGE4_3_2_REPORT.md` |
| `STAGE4_4_2_REPORT.md` | `docs/STAGE4_4_2_REPORT.md` |
| `STAGE_4_9_1_REPORT.md` | `docs/STAGE_4_9_1_REPORT.md` |
| `VISUAL_STYLE_REPORT_STAGE3_1.md` | `docs/VISUAL_STYLE_REPORT_STAGE3_1.md` |
| `VISUAL_STYLE_REPORT_STAGE3_2.md` | `docs/VISUAL_STYLE_REPORT_STAGE3_2.md` |

### Намеренно не перемещённые файлы

- `AGENTS.md` — остаётся в корне по соглашению проекта и инструментов.
- `server.js`, `package.json`, `public/`, `src/`, `shared/`, `data/`, `test/` — не перемещались, чтобы не ломать пути импортов, статическую отдачу, WebSocket и тесты.
- `public/assets-preview/` — оставлен как staging-каталог скачанных ассетов; ассеты не заявлены как интегрированные.
- `tmp/`, `pgdata2/` — runtime/временные данные и артефакты разработки; удаление или перемещение не выполнялось.

### Резервные копии

- `backups/stage-4-9-2/AGENTS.md`
- `backups/stage-4-9-2/CODE_PROVENANCE.md`