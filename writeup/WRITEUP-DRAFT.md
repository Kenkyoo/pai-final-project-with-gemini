# When will Kyoto's cherry trees bloom next spring?

[Your name] · Probability for AI, Fall 2026

## The question

I wanted to know: **what day of the year will Kyoto's cherry trees reach peak blossom next spring (2027), and what is the probability that peak bloom falls in April (day 91 or later)?** Travelers, local event planners, and climate researchers all care about the timing of Kyoto's cherry blossom season. Before looking at the data, my guess was **80% sure that peak cherry blossom in spring 2027 will be in April**.

## The data

I used the dataset *Day of the year with peak cherry tree blossom in Kyoto, Japan* from Our World in Data, originally compiled by Yasuyuki Aono and Genki Katata from historical diaries and modern phenological records (*Prunus jamasakura*). After removing years with missing values, the dataset contains **838 valid years** spanning **812 to 2026**, measured as the day of the year (where April 1 is day 91 in non-leap years like 2027, and day 92 in leap years). I left out no valid observations, except dividing the series chronologically into training and test sets before exploring the numbers.

## The model

My model's story is that each year $t$, the day of peak cherry blossom in Kyoto follows a **Normal distribution** around a linear trend over time, with random year-to-year weather variation around that line:

$$\text{Day}(t) \sim \text{Normal}(\mu(t), \sigma^2), \qquad \mu(t) = \mu_{1850} + \frac{b}{100}(t - 1850)$$

It has three parameters:
1. $\mu_{1850}$: the average peak blossom day in the reference year 1850.
2. $b$: the long-term linear shift in days per century.
3. $\sigma$: the standard deviation of yearly blossom fluctuations in days.

I found the parameters on the training set (812–1853) by maximizing the $\log_{10}$ likelihood **score** (closed-form maximum likelihood, which can also be explored interactively with sliders in the app). On the training set, the best parameters were $\mu_{1850} = 106.4$, $b = +0.30$ days per century, and $\sigma = 6.4$ days, giving a training score of **$-951.8$** (average **$-1.421$** per year) and predicting **day 106.9 (April 17, 2027)** with **$P(\text{April 2027}) = 99.5\%$**.

## The test

Before looking closely at the data, I locked away the final **20% chronologically**—**168 years (1854–2026)**—as a **locked test set**, and opened it once at the end after fitting the model on the first **670 years (812–1853)**. On the locked test set, the model's score dropped to **$-263.1$** (average **$-1.566$** per year, worse than $-1.421$ in training). Across all 168 unseen years, **163 of 168 (97.0%)** bloomed in April versus the model's average prediction of **99.3%**, with a calibration **average gap** of **3.3 percentage points** across four chronological bins. However, the Normal model's 80% prediction interval covered only **66.1%** of test years (expected 80%), showing the pre-1854 model was **overconfident**, especially in **1985–2026** where the bin gap jumped to **11.3 percentage points** and **1997–2026** averaged **day 94.2 (April 4)** with **26 of 30 (86.7%)** in April and 4 in March.

## Results

- **Figure 1 (Interactive app scatter plot & model band):** Shows the 670 training years (812–1853), the Normal linear-trend mean $\mu(t)$ with its 80% interval, and the 168 unlocked test years (1854–2026). Notice how the post-1980 points shift steadily earlier below the flat pre-1854 trend line and cross below the April 1 boundary (day 90.5) four times in the last 30 years.
- **Figure 2 (Calibration table by test period):** Compares model $P(\text{April})$ against observed April frequency across four 42-year test periods: 1854–1897 (gap 0.7 pp), 1898–1941 (gap 0.7 pp), 1942–1984 (gap 0.6 pp), and 1985–2026 (gap **11.3 pp**; 88.1% observed vs 99.4% predicted).

## How sure are you?

**April is still the most likely outcome for spring 2027, but March is now a real risk.** With 26 of the past 30 years (1997–2026) blooming in April and 4 blooming in March (86.7%), a probability around **80%–87%** reflects current uncertainty much better than the pre-1854 model's 99.5%. My initial guess (**80% sure it is in April**) was actually closer to today's reality than the long-term linear model! I would update my confidence downward toward ~75% if a warm winter and early March 2027 temperatures accelerate bud development, or if we refit the model using only the post-1950 warming era.

## Sources

- **Our World in Data — Day of the year with peak cherry tree blossom in Kyoto, Japan** (`https://ourworldindata.org/grapher/date-of-the-peak-cherry-tree-blossom-in-kyoto`), original phenological data compiled by Yasuyuki Aono and Genki Katata (Aono and Kazui 2008; Aono and Saito 2010; Katata 2026), CC BY 4.0.
- **AI disclosure:** Used an AI coding assistant (Antigravity / Gemini) to help download and split the Our World in Data CSV, build the React app in `app/`, verify website checks, and draft this writeup; all project questions, prior guess, dataset/split/model choices, and interpretation of results were my own decisions.
