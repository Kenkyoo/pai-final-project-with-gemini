# AI notes

## Decisions made by the student
- **Question:** "When will Kyoto's cherry trees bloom next spring?" — sharpened to: what day of the year will peak cherry blossom occur in Kyoto in spring 2027, and what is the probability it falls in April (day 91 or later)?
- **Data source:** Real public dataset from Our World in Data (*Day of the year with peak cherry tree blossom in Kyoto, Japan*, compiled by Yasuyuki Aono and Genki Katata).
- **Guess before looking:** 80% sure that peak cherry blossom next spring (2027) will be in April.
- **Locked test set:** Final 20% chronologically of valid observations (168 years, 1854–2026), separated before looking closely at the data.
- **Model:** Normal distribution with a linear trend over time, Day(t) ~ Normal(μ(t), σ²), with parameters μ₁₈₅₀ (reference mean in 1850), slope b (days per century), and spread σ (days).

## Work done by the AI assistant
- Explained the project rules, repository structure, and options for sharpening the question, choosing the locked test set, and choosing the probability model.
- Downloaded the Kyoto cherry blossom dataset and metadata from Our World in Data, removed missing-value rows (leaving 838 valid years from 812 to 2026), and split them chronologically into `app/kyoto-train.json` (670 years, 812–1853) and `app/kyoto-test-locked.json` (168 years, 1854–2026) without inspecting the test-set outcomes during model setup.
- Removed the example `app/flips.json` file, wrote the Normal linear-trend model story, and built `app/App.tsx` and `app/App.css` with interactive parameter sliders, training score ($\log_{10}$ likelihood), 2027 prediction, and a locked test set reveal button with calibration (average gap) check.
- Updated `SOURCES.md` and `AI-NOTES.md`.
