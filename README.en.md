# AuNote

[简体中文](README.md) · **English**

**Collect field research data on your phone, even offline.**

AuNote is a lightweight progressive web app for user research. Create a survey with an AI assistant, collect responses one at a time, inspect results as they come in, and export the data to Excel. No account or server setup is required.

**[Open AuNote ↗](https://harryauu999.github.io/field-research-data-tool/)** · [Survey guide](docs/quick-start.en.md) · [Try an English survey](examples/headphone-fit.en.json)

AuNote uses Simplified Chinese when the browser’s preferred language is Chinese, and English otherwise. Reopen the app after changing your language. Imported questions and participant answers stay in their original language.

## From a research question to a dataset

1. **Describe your study.** Tell your AI assistant what you want to learn, or provide a questionnaire you already have. Agree on the questions, the measurements and the comparisons you plan to make.
2. **Check the survey.** Ask for an AuNote JSON file and an HTML preview. Review the flow on your computer, then import the JSON on your phone.
3. **Collect and review.** Start a survey for each participant. Open **Quick analysis** to review the metrics configured for the study.
4. **Export the results.** Use **Export data** for an Excel workbook. For further analysis, use your own tools or share an approved dataset with your AI assistant.

### A prompt to copy

```text
Read the AuNote README, English survey guide and questionnaire format at
https://github.com/HarryAuu999/field-research-data-tool

I’ll describe my study or provide a questionnaire. Help me choose the questions,
answer formats and analyses. Tell me about any unsupported requirements before
generating files. After I confirm the plan, deliver a validated AuNote JSON survey
in English and a matching offline HTML preview. Keep private material out of GitHub.
```

## Features

### Surveys for fieldwork

Combine text, numbers, repeated measurements, single and multiple choices, ratings, timed tasks, area annotations and angle measurements. Group related questions on a page, save drafts and review individual responses.

If a survey already has responses, editing questions prompts you to save a new version. To revisit earlier responses, open **Surveys**, tap the information button, pick a version and select **Use this survey**. Each version has its own responses, analyses and exports.

### Usability testing

Time a task, mark success or failure, and record observations such as hesitation, an accidental tap or a request for help. Restarting adds to elapsed time. Resetting clears the timer and outcome while keeping notes.

Compare first attempts with tasks completed after training. For paired studies, alternate A → B and B → A on the same device. For independent groups, record the sample on the first page and review each group separately.

<img src="docs/images/timed-task-example.png" width="320" alt="Chinese interface showing a timed task with a fan remote, outcome controls and observation notes">

### Contact and pain maps

Mark points or draw areas on a reference image. Use one or two levels to capture contact, pressure or discomfort. Heatmaps count each participant at most once at a given location for the selected level, even when strokes overlap.

Use a built-in reference image or embed your own in the survey JSON. Keep a copy of the survey alongside the workbook so you can reconstruct annotations on the correct image. See the [heatmap guide in Chinese](docs/image-range-heatmap-analysis.md).

<img src="docs/images/contact-heatmap-example.jpg" width="360" alt="Ear contact heatmap with a scale from zero to nine participants">

*Illustration with nine simulated annotations. The color scale shows the number of participants marking an area.*

### Angle measurements

Rotate a line over a reference image to record a product orientation or wearing angle. View the distribution as a polar histogram with a mean line, sample size, median and standard deviation.

<img src="docs/images/demo-angle-analysis.png" width="430" alt="Polar histogram of simulated ear clip angles over a side view of an ear">

*Illustration with 14 simulated angles. The example charts do not represent research findings.*

### Analysis during a study

Combine descriptive statistics, numeric distributions, ratings, choice frequencies, task summaries, angle charts and heatmaps in one survey. A paired t-test is available when explicitly configured for suitable paired data. Each metric uses valid responses for the relevant question or pair.

### Local storage and privacy

Surveys, drafts, responses and built-in analyses stay on your device. AuNote does not upload research data. Exporting or sharing files with another service is a separate action.

**Back up regularly.** Devices do not sync automatically. A browser tab and a home-screen installation may have different storage. Use the same entry point throughout a study. Keep full JSON backups somewhere safe. Excel exports are for analysis and cannot restore the app.

## Quick start

1. Open [AuNote](https://harryauu999.github.io/field-research-data-tool/) online once and add it to your home screen.
2. Try a built-in survey or [download the English example](https://raw.githubusercontent.com/HarryAuu999/field-research-data-tool/main/examples/headphone-fit.en.json). Under **Surveys**, choose **Import JSON**, select the survey, then tap **Use this survey**.
3. Tap **Start survey**. Save a response and open **Quick analysis**.
4. Export Excel for analysis. Use **Backup & restore** to save the full database as JSON.

## Guides and examples

| Topic | Resource |
| --- | --- |
| Prepare a survey with AI | [English guide](docs/quick-start.en.md) · [Detailed AI workflow (中文)](docs/questionnaire-ai-guide.md) |
| Survey fields and analysis settings | [JSON reference (中文)](docs/questionnaire-template.md) · [Validator](tools/validate-questionnaire.mjs) |
| Usability studies | [Paired A/B example (中文)](examples/fan-remote-ab-usability.json) · [Independent groups (中文)](examples/fan-remote-independent-usability.json) |
| Statistical planning | [Human factors research guide (中文)](docs/statistical-analysis-guide.md) |
| Image annotation | [Design guide (中文)](docs/image-annotation-ai-guide.md) · [Contact and pain example (中文)](examples/ear-image-range-test.json) |
| Reference images | [Library (中文)](assets/base-images/README.md) · [Contributing (中文)](CONTRIBUTING.md) · [Image design prompt (中文)](prompts/annotation-base-image.md) |
| Angle collection and analysis | [Angle guide (中文)](docs/image-angle-preview.md) · [Example (中文)](examples/ear-image-angle-test.json) |
| Reproduce heatmaps | [Offline workflow (中文)](docs/image-range-heatmap-analysis.md) |
| Development | [Local setup](docs/quick-start.en.md#local-development) · [Handoff (中文)](docs/HANDOFF.md) · [Project rules (中文)](AGENTS.md) |

---

*AuNote · Field Research Data Tool*
