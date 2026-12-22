# Getting started with AuNote

[English README](../README.en.md) · [简体中文](../README.md) · [Open AuNote](https://harryauu999.github.io/field-research-data-tool/)

## Run a first session

1. Open AuNote online once. Add it to your home screen if you plan to use it in the field. Try reopening it offline before the session.
2. Tap the survey card to open **Surveys**. Tap the information icon to review questions. Select a survey and tap **Use this survey**.
3. Tap **Start survey**. One completed response represents one participant or session. Returning home while filling saves a draft. Use **Resume survey** to continue.
4. Open **Responses** to review saved records. **Quick analysis** appears for surveys that have analysis settings. **Export data** downloads or shares an Excel workbook.
5. Use **Backup & restore** to export a full JSON backup. Restoring a backup replaces the database in that installation. Check your safety copy before continuing.

The installed app and a browser tab may have separate storage. Keep using the same entry point. If another tab has changed the same draft, copy unsaved input before refreshing.

## Try an English example

[Download the headphone fit survey](https://raw.githubusercontent.com/HarryAuu999/field-research-data-tool/main/examples/headphone-fit.en.json) or open [its source](../examples/headphone-fit.en.json) and choose **Download raw file**. Save it as a JSON file. In **Surveys**, tap **Import JSON**, select the new survey, then tap **Use this survey**.

Rate comfort, clamping pressure and stability on integer scales from 1 to 5. Higher pressure means stronger pressure, which is not necessarily better. Mark painful areas on the ear image if applicable, then add an optional comment. The summary shows scores and a heatmap. A skipped map is an unmarked response. Add a separate question if you need to distinguish “no pain” from missing information.

## Build a survey with an AI assistant

Share the study goal, participant instructions, intended comparisons and any existing questions. Agree on the analysis before generating the survey. The assistant should check the [schema](../js/questionnaire-schema.js) and [format reference in Chinese](questionnaire-template.md), flag unsupported requirements and return a JSON file and an offline HTML preview. A survey file and a full backup have different structures.

| Study need | Field types | Analysis |
| --- | --- | --- |
| Measurements | `number`, `repeatedNumber` | `descriptiveDistribution` or `distribution` |
| Ratings and options | `rating`, `singleChoice`, `multiChoice` | `categoricalFrequency` |
| Numeric scores | `rating`, `number` | `scoreSummary` |
| Regions on an image | `imageRange` | `imageRangeHeatmap` |
| Direction on a fixed image | `imageAngle` | `angleDistribution` |
| Time and task outcome | `timedTask` | `timedTaskSummary` |
| Two measurements per participant | Two matching numeric or rating fields | `pairedTTest` when explicitly requested and appropriate |
| Context and comments | `section`, `shortText`, `longText` | Review responses directly |

Use numeric `schemaVersion: 1`, a stable survey ID and a string version. Keep question IDs unique and use string option IDs. Configure multiple analyses with `analyses`. The older `analysis` field supports one analysis. Never include both keys. Ratings have whole-number steps. Use numeric entry for decimals and check any required range or precision constraints against current capabilities.

For independent groups, use `sampleGroupField` with a required single-choice question on the first page. For paired A/B tasks, `comparisonOrder: "alternate"` alternates order by new draft on the same device. Discarding a draft still uses its assigned order.

## Protect research data

- Built-in images use the paths `./assets/ear-side.png`, `./assets/ear-side-section.png` and `./assets/ear-back.png`. Embed private images in the survey JSON as image data URIs. Do not upload them to the public repository.
- Keep the original survey with the Excel workbook. The `Annotations` and `AngleFields` sheets use stable field IDs and geometry. Embedded image bytes remain in the survey.
- Changing the browser language changes the interface and unmodified built-in examples. User-authored text stays in the original language. For a translated study, prepare a separate version and review the wording before collecting responses.
- AuNote processes research data locally. Sharing materials with an external AI is your decision. Only share information approved for that service.

## Local development

AuNote uses native HTML, CSS and JavaScript. There is no build step. From the repository root, run the following commands as needed.

```sh
node tools/validate-questionnaire.mjs examples/headphone-fit.en.json
node tools/preview-questionnaire.mjs examples/headphone-fit.en.json
python -m http.server 4173 --bind 127.0.0.1
```

Open [the local app](http://127.0.0.1:4173/). For tests use isolated browser storage and synthetic data. The language test needs Playwright, JSZip and a Chromium browser. Set `AUNOTE_CHROME_PATH` to the browser executable when using an installed copy of Chrome. With the server running, run `node tests/language-e2e.mjs`. See the [project rules](../AGENTS.md) for additional tests.
