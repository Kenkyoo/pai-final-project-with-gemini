# When will Kyoto's cherry trees bloom next spring?

![Illustrated Kyoto cherry blossom branches (Prunus jamasakura)](app/kyoto-blossoms.jpg)

Final project for Stanford's **Probability for AI** online course. This interactive React app models the historical peak cherry blossom dates of *Prunus jamasakura* in Kyoto, Japan, predicts the spring **2027** bloom window, and tests the model against a chronologically **locked test set**.

## Question & prior guess

- **Question:** What day of the year will peak cherry blossom occur in Kyoto in spring 2027, and what is the probability it falls in **April** (day 91 or later)?
- **Guess before looking:** **80% sure** peak cherry blossom next spring (2027) will be in April.

## Data & locked test set

- **Source:** [Our World in Data — Day of the year with peak cherry tree blossom in Kyoto, Japan](https://ourworldindata.org/grapher/date-of-the-peak-cherry-tree-blossom-in-kyoto), compiled originally by Yasuyuki Aono and Genki Katata (CC BY 4.0). See [`SOURCES.md`](./SOURCES.md) for full details.
- **Chronological split (80% / 20% before exploring the data):**
  - `app/kyoto-train.json`: **670 years** (`812–1853`) used to explore and fit parameters.
  - `app/kyoto-test-locked.json`: **168 years** (`1854–2026`) kept as a **locked test set** and opened once at the end.

## Probability model & results

- **Model story:** Each year $t$, the peak blossom day follows a **Normal** distribution around a linear trend over time:
  $$\text{Day}(t) \sim \text{Normal}(\mu(t), \sigma^2), \qquad \mu(t) = \mu_{1850} + \frac{b}{100}(t - 1850)$$
- **Training fit (`812–1853`):** $\mu_{1850} = 106.4$, slope $b = +0.30$ days/century, $\sigma = 6.4$ days; training score $= -951.8$ ($\log_{10}$ likelihood, average $-1.421$/year), predicting day `106.9` (April 17, 2027) and `99.5%` probability of April.
- **Locked test evaluation (`1854–2026`):** Test score $= -263.1$ (average $-1.566$/year), calibration **average gap** $= 3.3$ percentage points (`11.3 pp` in `1985–2026`), and 80% interval coverage $= 66.1\%$ (**overconfident**). In the most recent 30 years (`1997–2026`), peak bloom averaged **day 94.2 (April 4)** with **26 of 30 (86.7%)** in April and 4 in March.
- **Conclusion:** April remains the most likely outcome for spring 2027, **but March is now a real risk**, making an ~80%–87% probability far more realistic than a near-100% forecast.

## Run locally & check rules

```bash
npm install
npm run dev
```

Verify all course upload rules for `app/`:

```bash
node tools/check.mjs
```

## Project files

| Path | Description |
| --- | --- |
| `app/` | Interactive website (`App.tsx`, `App.css`, datasets, and cherry blossom artwork). |
| `SOURCES.md` | Data and artwork citations and licenses. |
| `AI-NOTES.md` | Running record of student decisions and AI assistance (see `AI-POLICY.md`). |
| `writeup/WRITEUP-DRAFT.md` | Draft 2-page PDF writeup based on `writeup/WRITEUP-TEMPLATE.md`. |
| `video/VIDEO-SCRIPT-DRAFT.md` | 60-second video script based on `video/VIDEO-SCRIPT.md`. |
| `thumbnail/` | 16:9 thumbnail templates for submission. |
| `tools/check.mjs` | Local validator for the `app/` upload rules. |
