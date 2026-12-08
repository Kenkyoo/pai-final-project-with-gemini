# AI notes

## Decisions made by the student
- **Question:** "When will Kyoto's cherry trees bloom next spring?" — sharpened to: what day of the year will peak cherry blossom occur in Kyoto in spring 2027, and what is the probability it falls in April (day 91 or later)?
- **Data source:** Real public dataset from Our World in Data (*Day of the year with peak cherry tree blossom in Kyoto, Japan*, compiled by Yasuyuki Aono and Genki Katata).
- **Guess before looking:** 80% sure that peak cherry blossom next spring (2027) will be in April.
- **Locked test set:** Final 20% chronologically of valid observations (168 years, 1854–2026), separated before looking closely at the data.
- **Model:** Normal distribution with a linear trend over time, Day(t) ~ Normal(μ(t), σ²), with parameters μ₁₈₅₀ (reference mean in 1850), slope b (days per century), and spread σ (days).
- **Interpretation of results (Option C):** April is still the most likely outcome for 2027, but March is now a real risk (26 of the last 30 years in April and 4 in March, 86.7%), so an 80%–87% probability reflects current uncertainty better than a near-100% forecast.

## Work done by the AI assistant
- Explained the project rules, repository structure, and offered options for sharpening the question, choosing the locked test set, choosing the probability model, and interpreting the results.
- Downloaded the Kyoto cherry blossom dataset and metadata from Our World in Data, removed missing-value rows (leaving 838 valid years from 812 to 2026), and split them chronologically into `app/kyoto-train.json` (670 years, 812–1853) and `app/kyoto-test-locked.json` (168 years, 1854–2026) without inspecting the test-set outcomes during model setup.
- Removed the example `app/flips.json` file, wrote the Normal linear-trend model story, and built `app/App.tsx` and `app/App.css` with interactive parameter sliders, training score ($\log_{10}$ likelihood), 2027 prediction, locked test set reveal button, calibration (average gap) check, and final conclusion section.
- Drafted `writeup/WRITEUP-DRAFT.md` (following `writeup/WRITEUP-TEMPLATE.md`) and `video/VIDEO-SCRIPT-DRAFT.md` (following `video/VIDEO-SCRIPT.md`).
- Redesigned the frontend with a Kyoto cherry blossom ("sakura") visual theme in `app/App.css` and `app/App.tsx`, generated `app/kyoto-blossoms.jpg` via the image-generator subagent, created `app/sakura-emblem.svg`, and added a gentle falling cherry-blossom petals CSS animation with an accessible On/Off toggle.
- Updated `README.md` with the project summary, model results, local run commands, and the `app/kyoto-blossoms.jpg` banner image.
- Updated `SOURCES.md` and `AI-NOTES.md`.
