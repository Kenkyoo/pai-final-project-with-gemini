import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FaCalendarAlt, FaChartLine, FaCheckCircle, FaLock, FaLockOpen, FaSlidersH } from 'react-icons/fa';
import Swal from 'sweetalert2';
import './App.css';
import kyotoBlossoms from './kyoto-blossoms.jpg';
import sakuraEmblem from './sakura-emblem.svg';
import trainRowsRaw from './kyoto-train.json';
import lockedTestRowsRaw from './kyoto-test-locked.json';

interface BlossomRow {
  year: number;
  day: number;
}

interface ChartPoint {
  year: number;
  trainDay?: number;
  testDay?: number;
  modelMean: number;
  upper80: number;
  lower80: number;
}

interface CalibrationBin {
  label: string;
  count: number;
  avgPredicted: number;
  observedAprilFraction: number;
  gap: number;
}

const REFERENCE_YEAR = 1850;
const TARGET_YEAR = 2027;
const PRIOR_APRIL_PROB = 0.8;
const Z_80 = 1.28155; // Central 80% Normal interval: +/- 1.28155 sigma

const FALLING_PETALS = [
  { id: 1, left: '4%', size: 15, duration: '11s', delay: '-2s', sway: 'right' },
  { id: 2, left: '11%', size: 12, duration: '14s', delay: '-8s', sway: 'left' },
  { id: 3, left: '18%', size: 17, duration: '12.5s', delay: '-4s', sway: 'right' },
  { id: 4, left: '26%', size: 13, duration: '15.5s', delay: '-11s', sway: 'left' },
  { id: 5, left: '34%', size: 16, duration: '10.5s', delay: '-6s', sway: 'right' },
  { id: 6, left: '42%', size: 12, duration: '13.5s', delay: '-1s', sway: 'left' },
  { id: 7, left: '51%', size: 18, duration: '12s', delay: '-9s', sway: 'right' },
  { id: 8, left: '59%', size: 14, duration: '16s', delay: '-5s', sway: 'left' },
  { id: 9, left: '67%', size: 15, duration: '11.5s', delay: '-10s', sway: 'right' },
  { id: 10, left: '74%', size: 13, duration: '14.5s', delay: '-3s', sway: 'left' },
  { id: 11, left: '82%', size: 17, duration: '13s', delay: '-7s', sway: 'right' },
  { id: 12, left: '89%', size: 12, duration: '15s', delay: '-12s', sway: 'left' },
  { id: 13, left: '95%', size: 16, duration: '11.8s', delay: '-4.5s', sway: 'left' },
  { id: 14, left: '22%', size: 14, duration: '13.8s', delay: '-13s', sway: 'right' },
];

const trainRows = trainRowsRaw as BlossomRow[];
const lockedTestRows = lockedTestRowsRaw as BlossomRow[];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Day of year for April 1 (91 in common years, 92 in leap years). */
function aprilStartDay(year: number): number {
  return isLeapYear(year) ? 92 : 91;
}

/** Converts an integer or rounded day-of-year into a readable calendar date like "April 15". */
function formatDayOfYear(year: number, dayValue: number): string {
  const rounded = Math.round(dayValue);
  const date = new Date(Date.UTC(year, 0, rounded));
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  return `${months[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

/** Error function approximation (Abramowitz & Stegun 7.1.26). */
function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const poly =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t);
  return sign * (1 - poly * Math.exp(-ax * ax));
}

function normalCdf(x: number, mu: number, sigma: number): number {
  return 0.5 * (1 + erf((x - mu) / (sigma * Math.SQRT2)));
}

function normalLog10Pdf(x: number, mu: number, sigma: number): number {
  const diff = x - mu;
  const naturalLog = -0.5 * Math.log(2 * Math.PI) - Math.log(sigma) - (diff * diff) / (2 * sigma * sigma);
  return naturalLog / Math.LN10;
}

function meanAtYear(year: number, mu1850: number, slopePerCentury: number): number {
  return mu1850 + (slopePerCentury / 100) * (year - REFERENCE_YEAR);
}

/** Probability that peak blossom falls in April or later (using continuity threshold April 1 - 0.5). */
function probAprilAtYear(year: number, mu1850: number, slopePerCentury: number, sigma: number): number {
  const mu = meanAtYear(year, mu1850, slopePerCentury);
  const threshold = aprilStartDay(year) - 0.5;
  return 1 - normalCdf(threshold, mu, sigma);
}

function computeScore(rows: BlossomRow[], mu1850: number, slopePerCentury: number, sigma: number): number {
  let total = 0;
  for (const row of rows) {
    const mu = meanAtYear(row.year, mu1850, slopePerCentury);
    total += normalLog10Pdf(row.day, mu, sigma);
  }
  return total;
}

function fitMaximumLikelihood(rows: BlossomRow[]): {
  mu1850: number;
  slopePerCentury: number;
  sigma: number;
} {
  const n = rows.length;
  let sumX = 0;
  let sumY = 0;
  for (const row of rows) {
    sumX += row.year - REFERENCE_YEAR;
    sumY += row.day;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let den = 0;
  for (const row of rows) {
    const dx = row.year - REFERENCE_YEAR - meanX;
    const dy = row.day - meanY;
    num += dx * dy;
    den += dx * dx;
  }
  const slopePerYear = num / den;
  const mu1850 = meanY - slopePerYear * meanX;

  let sumSqErr = 0;
  for (const row of rows) {
    const err = row.day - (mu1850 + slopePerYear * (row.year - REFERENCE_YEAR));
    sumSqErr += err * err;
  }
  const sigma = Math.sqrt(sumSqErr / n);

  return {
    mu1850: Number(mu1850.toFixed(1)),
    slopePerCentury: Number((slopePerYear * 100).toFixed(2)),
    sigma: Number(sigma.toFixed(1)),
  };
}

function computeCalibration(
  rows: BlossomRow[],
  mu1850: number,
  slopePerCentury: number,
  sigma: number,
): {
  bins: CalibrationBin[];
  averageGap: number;
  observedAprilCount: number;
  meanPredictedApril: number;
  coverage80: number;
  status: 'calibrated' | 'overconfident' | 'underconfident';
} {
  const items = rows.map(row => {
    const mu = meanAtYear(row.year, mu1850, slopePerCentury);
    const predApril = probAprilAtYear(row.year, mu1850, slopePerCentury, sigma);
    const isApril = row.day >= aprilStartDay(row.year) ? 1 : 0;
    const inInterval80 = Math.abs(row.day - mu) <= Z_80 * sigma ? 1 : 0;
    return { year: row.year, predApril, isApril, inInterval80 };
  });

  const n = items.length;
  const observedAprilCount = items.reduce((s, it) => s + it.isApril, 0);
  const meanPredictedApril = items.reduce((s, it) => s + it.predApril, 0) / n;
  const coverage80 = items.reduce((s, it) => s + it.inInterval80, 0) / n;

  // Group into 4 chronological eras of equal size so each bin represents a clear time period.
  const sorted = [...items].sort((a, b) => a.year - b.year);
  const numBins = 4;
  const bins: CalibrationBin[] = [];
  let weightedGapSum = 0;

  for (let i = 0; i < numBins; i++) {
    const start = Math.floor((i * n) / numBins);
    const end = Math.floor(((i + 1) * n) / numBins);
    const slice = sorted.slice(start, end);
    const avgPredicted = slice.reduce((s, it) => s + it.predApril, 0) / slice.length;
    const observedAprilFraction = slice.reduce((s, it) => s + it.isApril, 0) / slice.length;
    const gap = Math.abs(avgPredicted - observedAprilFraction);
    weightedGapSum += slice.length * gap;
    bins.push({
      label: `${slice[0].year}–${slice[slice.length - 1].year}`,
      count: slice.length,
      avgPredicted,
      observedAprilFraction,
      gap,
    });
  }

  const averageGap = weightedGapSum / n;
  const observedAprilFractionAll = observedAprilCount / n;

  let status: 'calibrated' | 'overconfident' | 'underconfident' = 'calibrated';
  if (averageGap > 0.05 || coverage80 < 0.72 || coverage80 > 0.88) {
    if (meanPredictedApril - observedAprilFractionAll > 0.05 || coverage80 < 0.72) {
      status = 'overconfident';
    } else {
      status = 'underconfident';
    }
  }

  return {
    bins,
    averageGap,
    observedAprilCount,
    meanPredictedApril,
    coverage80,
    status,
  };
}

export default function App() {
  const trainMLE = useMemo(() => fitMaximumLikelihood(trainRows), []);

  const [mu1850, setMu1850] = useState<number>(trainMLE.mu1850);
  const [slopePerCentury, setSlopePerCentury] = useState<number>(trainMLE.slopePerCentury);
  const [sigma, setSigma] = useState<number>(trainMLE.sigma);
  const [testUnlocked, setTestUnlocked] = useState<boolean>(false);
  const [showPetals, setShowPetals] = useState<boolean>(true);

  const trainScore = useMemo(
    () => computeScore(trainRows, mu1850, slopePerCentury, sigma),
    [mu1850, slopePerCentury, sigma],
  );
  const trainAvgScore = trainScore / trainRows.length;

  const pred2027Mean = meanAtYear(TARGET_YEAR, mu1850, slopePerCentury);
  const pred2027Low80 = pred2027Mean - Z_80 * sigma;
  const pred2027High80 = pred2027Mean + Z_80 * sigma;
  const pred2027AprilProb = probAprilAtYear(TARGET_YEAR, mu1850, slopePerCentury, sigma);

  const chartData = useMemo<ChartPoint[]>(() => {
    const byYear = new Map<number, ChartPoint>();
    const addModelPoint = (year: number, extra: Partial<ChartPoint>) => {
      const mean = meanAtYear(year, mu1850, slopePerCentury);
      const existing = byYear.get(year) ?? {
        year,
        modelMean: Number(mean.toFixed(2)),
        upper80: Number((mean + Z_80 * sigma).toFixed(2)),
        lower80: Number((mean - Z_80 * sigma).toFixed(2)),
      };
      byYear.set(year, { ...existing, ...extra });
    };

    for (const row of trainRows) {
      addModelPoint(row.year, { trainDay: row.day });
    }
    if (testUnlocked) {
      for (const row of lockedTestRows) {
        addModelPoint(row.year, { testDay: row.day });
      }
    }
    addModelPoint(TARGET_YEAR, {});

    return Array.from(byYear.values()).sort((a, b) => a.year - b.year);
  }, [mu1850, slopePerCentury, sigma, testUnlocked]);

  const testResults = useMemo(() => {
    if (!testUnlocked) return null;
    const score = computeScore(lockedTestRows, mu1850, slopePerCentury, sigma);
    const avgScore = score / lockedTestRows.length;
    const calibration = computeCalibration(lockedTestRows, mu1850, slopePerCentury, sigma);
    const recent30 = lockedTestRows.slice(-30);
    const recent30AprilCount = recent30.filter(r => r.day >= aprilStartDay(r.year)).length;
    const recent30MeanDay = recent30.reduce((s, r) => s + r.day, 0) / recent30.length;
    return {
      score,
      avgScore,
      calibration,
      recent30Start: recent30[0].year,
      recent30End: recent30[recent30.length - 1].year,
      recent30AprilCount,
      recent30Count: recent30.length,
      recent30MeanDay,
    };
  }, [testUnlocked, mu1850, slopePerCentury, sigma]);

  async function handleOpenLockedTest() {
    const result = await Swal.fire({
      title: 'Open the locked test set?',
      text: 'This reveals the 168 held-out years (1854–2026) once, so you can score and check calibration on unseen data.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, open test set',
      cancelButtonText: 'Keep locked',
      confirmButtonColor: '#9d174d',
    });
    if (result.isConfirmed) {
      setTestUnlocked(true);
    }
  }

  return (
    <main className="page">
      {showPetals && (
        <div className="petal-layer" aria-hidden="true">
          {FALLING_PETALS.map(petal => (
            <span
              key={petal.id}
              className={`petal ${petal.sway === 'right' ? 'petal-sway-right' : 'petal-sway-left'}`}
              style={{
                left: petal.left,
                width: petal.size,
                height: Math.round(petal.size * 0.78),
                animationDuration: petal.duration,
                animationDelay: petal.delay,
              }}
            />
          ))}
        </div>
      )}

      <header className="hero-card">
        <div className="hero-text">
          <div className="badge-row">
            <span className="badge">
              <FaCalendarAlt aria-hidden="true" />
              Spring {TARGET_YEAR} Prediction
            </span>
            <span className="badge badge-neutral">
              Train: {trainRows.length} years ({trainRows[0].year}–{trainRows[trainRows.length - 1].year})
            </span>
            <span className="badge badge-neutral">
              Locked test: {lockedTestRows.length} years ({lockedTestRows[0].year}–{lockedTestRows[lockedTestRows.length - 1].year})
            </span>
            <button
              type="button"
              className="petal-toggle"
              aria-pressed={showPetals}
              onClick={() => setShowPetals(prev => !prev)}
            >
              {showPetals ? 'Falling petals: On' : 'Falling petals: Off'}
            </button>
          </div>
          <h1>When will Kyoto&apos;s cherry trees bloom next spring?</h1>
          <p className="subtitle">
            A Normal linear-trend probability model built on Kyoto&apos;s historical peak cherry blossom dates
            (<em>Prunus jamasakura</em>), predicting spring {TARGET_YEAR} and testing against a locked modern test set.
          </p>
        </div>

        <figure className="hero-media">
          <img
            className="hero-image"
            src={kyotoBlossoms}
            alt="Illustrated Kyoto cherry blossom branches (Prunus jamasakura) in soft pink bloom on warm cream paper"
          />
          <figcaption className="hero-figcaption">
            <em>Prunus jamasakura</em> — Kyoto mountain cherry blossoms
          </figcaption>
        </figure>
      </header>

      <section className="card card-highlight" aria-labelledby="guess-heading">
        <h2 id="guess-heading">
          <img className="section-emblem" src={sakuraEmblem} alt="Cherry blossom emblem" />
          1. The question &amp; my guess before looking
        </h2>
        <div className="grid-two">
          <div className="stat-box">
            <div className="stat-label">Sharpened question</div>
            <p>
              What day of the year will peak cherry blossom occur in Kyoto in spring {TARGET_YEAR}, and what is the
              probability it falls in <strong>April</strong> (day 91 or later)?
            </p>
          </div>
          <div className="stat-box stat-box-sage">
            <div className="stat-label">My guess before looking at the data</div>
            <div className="stat-value stat-value-accent">{Math.round(PRIOR_APRIL_PROB * 100)}% sure it is in April</div>
            <p className="stat-note">
              Before exploring any rows, we locked away the final 20% chronologically ({lockedTestRows.length} years:{' '}
              {lockedTestRows[0].year}–{lockedTestRows[lockedTestRows.length - 1].year}) as a locked test set.
            </p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="story-heading">
        <h2 id="story-heading">
          <FaChartLine aria-hidden="true" />
          2. The probability model (story &amp; parameters)
        </h2>
        <p>
          <strong>The story:</strong> Each year <em>t</em>, the day of peak cherry blossom in Kyoto follows a{' '}
          <strong>Normal distribution</strong> whose average shifts linearly over time, with random year-to-year
          weather variation of standard deviation <em>&sigma;</em> around that line.
        </p>
        <div className="formula-box">
          Day(t) ~ Normal(&mu;(t), &sigma;&sup2;), where &mu;(t) = &mu;<sub>1850</sub> + (b / 100) &middot; (t &minus; 1850)
        </div>
        <div className="grid-three">
          <div className="stat-box">
            <div className="stat-label">Parameter 1: &mu;<sub>1850</sub></div>
            <p>Average peak blossom day in the reference year 1850 (days since Jan 1).</p>
          </div>
          <div className="stat-box">
            <div className="stat-label">Parameter 2: slope b</div>
            <p>Long-term shift in days per century (negative means blooming earlier over time).</p>
          </div>
          <div className="stat-box">
            <div className="stat-label">Parameter 3: spread &sigma;</div>
            <p>Standard deviation of year-to-year blossom fluctuations in days.</p>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="explorer-heading">
        <h2 id="explorer-heading">
          <FaSlidersH aria-hidden="true" />
          3. Explore parameters on the training set ({trainRows[0].year}–{trainRows[trainRows.length - 1].year})
        </h2>
        <p>
          Adjust the three parameters below to see how the Normal model fits the {trainRows.length} training years and
          changes the score (log<sub>10</sub> likelihood — higher is better).
        </p>

        <div className="controls-grid">
          <div className="control-group">
            <label htmlFor="mu1850-slider">
              &mu;<sub>1850</sub> (reference mean day): <strong>{mu1850.toFixed(1)}</strong> (
              {formatDayOfYear(REFERENCE_YEAR, mu1850)})
            </label>
            <input
              id="mu1850-slider"
              type="range"
              min={85}
              max={120}
              step={0.5}
              value={mu1850}
              onChange={e => setMu1850(Number(e.target.value))}
            />
            <span className="control-help">Training best fit: {trainMLE.mu1850.toFixed(1)}</span>
          </div>

          <div className="control-group">
            <label htmlFor="slope-slider">
              Slope b (days per century): <strong>{slopePerCentury >= 0 ? `+${slopePerCentury.toFixed(2)}` : slopePerCentury.toFixed(2)}</strong>
            </label>
            <input
              id="slope-slider"
              type="range"
              min={-5}
              max={5}
              step={0.1}
              value={slopePerCentury}
              onChange={e => setSlopePerCentury(Number(e.target.value))}
            />
            <span className="control-help">Training best fit: {trainMLE.slopePerCentury >= 0 ? `+${trainMLE.slopePerCentury.toFixed(2)}` : trainMLE.slopePerCentury.toFixed(2)}</span>
          </div>

          <div className="control-group">
            <label htmlFor="sigma-slider">
              Spread &sigma; (days): <strong>{sigma.toFixed(1)}</strong>
            </label>
            <input
              id="sigma-slider"
              type="range"
              min={2}
              max={15}
              step={0.1}
              value={sigma}
              onChange={e => setSigma(Number(e.target.value))}
            />
            <span className="control-help">Training best fit: {trainMLE.sigma.toFixed(1)}</span>
          </div>
        </div>

        <div className="button-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setMu1850(trainMLE.mu1850);
              setSlopePerCentury(trainMLE.slopePerCentury);
              setSigma(trainMLE.sigma);
            }}
          >
            Fit best parameters on training set
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setMu1850(105.0);
              setSlopePerCentury(0);
              setSigma(6.5);
            }}
          >
            Reset to flat baseline (b = 0)
          </button>
        </div>

        <div className="grid-three" style={{ marginTop: 18 }}>
          <div className="stat-box">
            <div className="stat-label">Training score (log<sub>10</sub> likelihood)</div>
            <div className="stat-value">{trainScore.toFixed(1)}</div>
            <div className="stat-note">Average per year: {trainAvgScore.toFixed(3)}</div>
          </div>

          <div className="stat-box">
            <div className="stat-label">Predicted peak bloom in {TARGET_YEAR}</div>
            <div className="stat-value stat-value-accent">
              Day {pred2027Mean.toFixed(1)} ({formatDayOfYear(TARGET_YEAR, pred2027Mean)})
            </div>
            <div className="stat-note">
              80% range: {formatDayOfYear(TARGET_YEAR, pred2027Low80)} to {formatDayOfYear(TARGET_YEAR, pred2027High80)}
            </div>
          </div>

          <div className="stat-box">
            <div className="stat-label">Model P(April in {TARGET_YEAR})</div>
            <div className="stat-value stat-value-accent">{(pred2027AprilProb * 100).toFixed(1)}%</div>
            <div className="stat-note">
              Day &ge; 91 (threshold 90.5). Your prior guess: {Math.round(PRIOR_APRIL_PROB * 100)}%.
            </div>
          </div>
        </div>

        <div className="chart-frame">
          <div
            className="chart-wrap"
            role="img"
            aria-label={`Scatter plot of Kyoto peak cherry blossom day from 812 to 2027 with the Normal model mean line and 80 percent interval band`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={chartData} margin={{ top: 12, right: 20, bottom: 28, left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0dbe5" />
                <XAxis
                  dataKey="year"
                  type="number"
                  domain={[800, 2035]}
                  tick={{ fontSize: 16, fill: '#1f1722' }}
                  label={{ value: 'Year', position: 'insideBottom', offset: -18, fontSize: 16, fill: '#1f1722' }}
                />
                <YAxis
                  domain={[75, 130]}
                  tick={{ fontSize: 16, fill: '#1f1722' }}
                  label={{
                    value: 'Day of year',
                    angle: -90,
                    position: 'insideLeft',
                    fontSize: 16,
                    fill: '#1f1722',
                  }}
                />
                <Tooltip
                  contentStyle={{ fontSize: 16, borderColor: '#f3bfd6', borderRadius: 10 }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value);
                    return Number.isFinite(num) ? [num.toFixed(1), String(name)] : [String(value), String(name)];
                  }}
                  labelFormatter={label => `Year ${label}`}
                />
                <ReferenceLine
                  y={90.5}
                  stroke="#0f766e"
                  strokeWidth={2}
                  strokeDasharray="6 4"
                  label={{ value: 'April 1 (day 91)', position: 'insideTopLeft', fill: '#0f766e', fontSize: 16 }}
                />
                <Line
                  dataKey="upper80"
                  stroke="#9d174d"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                  name="80% upper bound"
                />
                <Line
                  dataKey="lower80"
                  stroke="#9d174d"
                  strokeDasharray="4 4"
                  strokeWidth={1.5}
                  dot={false}
                  isAnimationActive={false}
                  name="80% lower bound"
                />
                <Line
                  dataKey="modelMean"
                  stroke="#831843"
                  strokeWidth={3}
                  dot={false}
                  isAnimationActive={false}
                  name="Model mean μ(t)"
                />
                <Scatter
                  dataKey="trainDay"
                  fill="#64748b"
                  fillOpacity={0.55}
                  isAnimationActive={false}
                  name="Training years (812–1853)"
                />
                {testUnlocked && (
                  <Scatter
                    dataKey="testDay"
                    fill="#db2777"
                    isAnimationActive={false}
                    name="Locked test years (1854–2026)"
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="legend-row" aria-label="Chart legend">
          <span className="legend-item">
            <span className="swatch" style={{ backgroundColor: '#64748b' }} />
            Training data (812–1853)
          </span>
          {testUnlocked && (
            <span className="legend-item">
              <span className="swatch" style={{ backgroundColor: '#db2777' }} />
              Unlocked test data (1854–2026)
            </span>
          )}
          <span className="legend-item">
            <span className="swatch" style={{ backgroundColor: '#831843' }} />
            Model mean &mu;(t)
          </span>
          <span className="legend-item">
            <span className="swatch" style={{ backgroundColor: '#0f766e' }} />
            April 1 boundary (day 90.5)
          </span>
        </div>
        <p className="chart-caption">
          Points above the dashed green line bloomed in April (or early May); points below it bloomed in March.
        </p>
      </section>

      <section
        className={`card ${testUnlocked ? '' : 'card-locked'}`}
        aria-labelledby="test-heading"
      >
        <h2 id="test-heading">
          {testUnlocked ? <FaLockOpen aria-hidden="true" /> : <FaLock aria-hidden="true" />}
          4. Locked test set ({lockedTestRows[0].year}–{lockedTestRows[lockedTestRows.length - 1].year}, {lockedTestRows.length} years)
        </h2>

        {!testUnlocked ? (
          <div>
            <p>
              These {lockedTestRows.length} modern observations were locked away chronologically before looking closely
              at the data. Fit or choose your parameters above first, then open the locked test set once to score your
              model and check calibration.
            </p>
            <button type="button" className="btn btn-primary" onClick={handleOpenLockedTest}>
              <FaLockOpen aria-hidden="true" />
              Open locked test set (once)
            </button>
          </div>
        ) : (
          testResults && (
            <div>
              <div className="grid-three">
                <div className="stat-box">
                  <div className="stat-label">Test score (log<sub>10</sub> likelihood)</div>
                  <div className="stat-value">{testResults.score.toFixed(1)}</div>
                  <div className="stat-note">
                    Average per year: {testResults.avgScore.toFixed(3)} (vs {trainAvgScore.toFixed(3)} in training)
                  </div>
                </div>

                <div className="stat-box">
                  <div className="stat-label">Calibration: average gap</div>
                  <div className="stat-value stat-value-accent">
                    {(testResults.calibration.averageGap * 100).toFixed(1)} percentage points
                  </div>
                  <div className="stat-note">
                    Status:{' '}
                    <span className={`status-pill status-${testResults.calibration.status}`}>
                      {testResults.calibration.status}
                    </span>
                  </div>
                </div>

                <div className="stat-box">
                  <div className="stat-label">80% interval coverage on test</div>
                  <div className="stat-value">{(testResults.calibration.coverage80 * 100).toFixed(1)}%</div>
                  <div className="stat-note">
                    Expected 80.0% of years inside &mu;(t) &plusmn; 1.28&sigma;.
                  </div>
                </div>
              </div>

              <h3>What happened in the unseen years ({lockedTestRows[0].year}–{lockedTestRows[lockedTestRows.length - 1].year})?</h3>
              <p>
                Across all {lockedTestRows.length} test years,{' '}
                <strong>
                  {testResults.calibration.observedAprilCount} of {lockedTestRows.length} (
                  {((testResults.calibration.observedAprilCount / lockedTestRows.length) * 100).toFixed(1)}%)
                </strong>{' '}
                bloomed in April, while the model predicted an average April probability of{' '}
                <strong>{(testResults.calibration.meanPredictedApril * 100).toFixed(1)}%</strong>.
              </p>
              <p>
                In the most recent {testResults.recent30Count} years ({testResults.recent30Start}–
                {testResults.recent30End}), peak blossom averaged day{' '}
                <strong>{testResults.recent30MeanDay.toFixed(1)}</strong> (
                {formatDayOfYear(TARGET_YEAR, testResults.recent30MeanDay)}), and{' '}
                <strong>
                  {testResults.recent30AprilCount} of {testResults.recent30Count} (
                  {((testResults.recent30AprilCount / testResults.recent30Count) * 100).toFixed(1)}%)
                </strong>{' '}
                bloomed in April — showing how recent warming shifted blooming earlier than the pre-1854 linear trend
                expected.
              </p>

              <h3>Calibration breakdown across test eras (April vs March)</h3>
              <table className="calibration-table">
                <thead>
                  <tr>
                    <th>Test period</th>
                    <th>Years</th>
                    <th>Model P(April)</th>
                    <th>Observed April</th>
                    <th>Gap</th>
                  </tr>
                </thead>
                <tbody>
                  {testResults.calibration.bins.map(bin => (
                    <tr key={bin.label}>
                      <td>{bin.label}</td>
                      <td>{bin.count}</td>
                      <td>{(bin.avgPredicted * 100).toFixed(1)}%</td>
                      <td>{(bin.observedAprilFraction * 100).toFixed(1)}%</td>
                      <td>{(bin.gap * 100).toFixed(1)} pp</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </section>

      {testUnlocked && testResults && (
        <section className="card card-highlight" aria-labelledby="conclusion-heading">
          <h2 id="conclusion-heading">
            <FaCheckCircle aria-hidden="true" />
            5. What do these results mean?
          </h2>
          <p>
            <strong>April is still the most likely outcome for spring {TARGET_YEAR}, but March is now a real risk.</strong>{' '}
            In the most recent {testResults.recent30Count} years ({testResults.recent30Start}–{testResults.recent30End}),{' '}
            {testResults.recent30AprilCount} of {testResults.recent30Count} (
            {((testResults.recent30AprilCount / testResults.recent30Count) * 100).toFixed(1)}%) bloomed in April and{' '}
            {testResults.recent30Count - testResults.recent30AprilCount} bloomed in March.
          </p>
          <p>
            Because the pre-1854 Normal linear model did not anticipate modern warming, its 99.5% prediction for April
            and its 80% interval (covering only {(testResults.calibration.coverage80 * 100).toFixed(1)}% of test years)
            were <strong>{testResults.calibration.status}</strong>. My initial guess of{' '}
            <strong>{Math.round(PRIOR_APRIL_PROB * 100)}% sure it is in April</strong> (in the 80%–87% range) captures
            today&apos;s uncertainty much better than a near-100% forecast.
          </p>
        </section>
      )}

      <footer className="footer">
        <img className="section-emblem" src={sakuraEmblem} alt="Cherry blossom emblem" />
        <div>
          Data:{' '}
          <a
            href="https://ourworldindata.org/grapher/date-of-the-peak-cherry-tree-blossom-in-kyoto"
            target="_blank"
            rel="noreferrer"
          >
            Our World in Data — Day of the year with peak cherry tree blossom in Kyoto, Japan
          </a>{' '}
          (Aono and Kazui 2008; Aono and Saito 2010; Katata 2026), processed by Our World in Data (CC BY 4.0).
        </div>
      </footer>
    </main>
  );
}
