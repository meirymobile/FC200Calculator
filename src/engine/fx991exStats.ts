/**
 * Comprehensive Statistics & Regression Engine for Casio fx-991EX ClassWiz (Menu 6: Statistics)
 * Supports:
 * - 1-Variable Statistics (with optional FREQ column):
 *   x̄, Σx, Σx², σ²x, σx, s²x, sx, n, min(x), Q1, Med, Q3, max(x)
 *   + Standard Normal t-score & P(t), Q(t), R(t)
 * - 2-Variable Statistics & All 7 ClassWiz Regressions (with optional FREQ column):
 *   1. Linear:        y = a + bx
 *   2. Quadratic:     y = a + bx + cx²
 *   3. Logarithmic:   y = a + b·ln(x)
 *   4. e Exponential: y = a·e^(bx)
 *   5. ab Exponential:y = a·b^x
 *   6. Power:         y = a·x^b
 *   7. Inverse:       y = a + b/x
 *   + Predictions ŷ(x) and x̂(y)
 */

import { normalP, normalQ, normalR } from './fx991exDist';

export type StatType =
  | '1-var'
  | 'linear'
  | 'quadratic'
  | 'logarithmic'
  | 'e_exp'
  | 'ab_exp'
  | 'power'
  | 'inverse';

export interface StatTypeInfo {
  id: StatType;
  code: number;
  label: string;
  formula: string;
  hebrewLabel: string;
  isTwoVar: boolean;
}

export const STAT_TYPES: StatTypeInfo[] = [
  { id: '1-var', code: 1, label: '1-Variable', formula: 'x', hebrewLabel: 'משתנה יחיד (1-Var)', isTwoVar: false },
  { id: 'linear', code: 2, label: 'y = a + bx', formula: 'y = a + bx', hebrewLabel: 'רגרסיה ליניארית', isTwoVar: true },
  { id: 'quadratic', code: 3, label: 'y = a+bx+cx²', formula: 'y = a + bx + cx²', hebrewLabel: 'רגרסיה ריבועית', isTwoVar: true },
  { id: 'logarithmic', code: 4, label: 'y = a + b·ln(x)', formula: 'y = a + b·ln(x)', hebrewLabel: 'רגרסיה לוגריתמית', isTwoVar: true },
  { id: 'e_exp', code: 5, label: 'y = a·e^(bx)', formula: 'y = a·e^(bx)', hebrewLabel: 'אקספוננציאלית (e)', isTwoVar: true },
  { id: 'ab_exp', code: 6, label: 'y = a·b^x', formula: 'y = a·b^x', hebrewLabel: 'אקספוננציאלית (ab)', isTwoVar: true },
  { id: 'power', code: 7, label: 'y = a·x^b', formula: 'y = a·x^b', hebrewLabel: 'רגרסיית חזקה', isTwoVar: true },
  { id: 'inverse', code: 8, label: 'y = a + b/x', formula: 'y = a + b/x', hebrewLabel: 'רגרסיה הפוכה', isTwoVar: true },
];

export interface FxStatRow {
  id: string;
  x: number;
  y: number;
  freq: number;
}

export interface Fx1VarResult {
  n: number;
  mean: number;      // x̄
  sumX: number;      // Σx
  sumX2: number;     // Σx²
  varPop: number;    // σ²x
  sigmaX: number;    // σx
  varSamp: number;   // s²x
  sx: number;        // sx
  minX: number;      // min(x)
  q1: number;        // Q1
  med: number;       // Med
  q3: number;        // Q3
  maxX: number;      // max(x)
}

export interface FxRegressionResult {
  type: StatType;
  a: number;
  b: number;
  c?: number;        // Only for quadratic
  r?: number;        // Correlation coefficient (not defined for quadratic on Casio)
  r2: number;        // Coefficient of determination R²
  valid: boolean;
  error?: string;
}

export interface Fx2VarResult {
  n: number;
  // X stats
  meanX: number;
  sumX: number;
  sumX2: number;
  varPopX: number;
  sigmaX: number;
  varSampX: number;
  sx: number;
  minX: number;
  maxX: number;
  // Y stats
  meanY: number;
  sumY: number;
  sumY2: number;
  varPopY: number;
  sigmaY: number;
  varSampY: number;
  sy: number;
  minY: number;
  maxY: number;
  // Cross & higher-order sums
  sumXY: number;
  sumX3: number;
  sumX2Y: number;
  sumX4: number;
  // Regression
  regression: FxRegressionResult;
}

/**
 * Retrieve the k-th (1-based) order statistic from a sorted list of {val, freq} pairs.
 * Works efficiently in O(m) even for huge frequencies (e.g., freq = 100000).
 */
function getOrderStat(sorted: Array<{ val: number; freq: number }>, k: number): number {
  let acc = 0;
  for (let i = 0; i < sorted.length; i++) {
    acc += sorted[i].freq;
    if (k <= acc) {
      return sorted[i].val;
    }
  }
  return sorted[sorted.length - 1].val;
}

/**
 * Median of subarray [startIdx .. endIdx] (1-based inclusive) of total sorted observations.
 */
function rangeMedian(
  sorted: Array<{ val: number; freq: number }>,
  startIdx: number,
  endIdx: number
): number {
  const len = endIdx - startIdx + 1;
  if (len <= 0) return 0;
  if (len % 2 === 1) {
    return getOrderStat(sorted, startIdx + Math.floor(len / 2));
  }
  const left = getOrderStat(sorted, startIdx + len / 2 - 1);
  const right = getOrderStat(sorted, startIdx + len / 2);
  return (left + right) / 2;
}

/**
 * Calculate 1-Variable Statistics matching Casio fx-991EX ClassWiz
 */
export function calculateFx1Var(rows: FxStatRow[], useFreq = false): Fx1VarResult {
  const validRows = rows
    .map((r) => ({
      val: r.x,
      freq: useFreq ? r.freq : 1,
    }))
    .filter((r) => isFinite(r.val) && isFinite(r.freq) && r.freq > 0);

  if (validRows.length === 0) {
    return {
      n: 0,
      mean: 0,
      sumX: 0,
      sumX2: 0,
      varPop: 0,
      sigmaX: 0,
      varSamp: 0,
      sx: 0,
      minX: 0,
      q1: 0,
      med: 0,
      q3: 0,
      maxX: 0,
    };
  }

  let n = 0;
  let sumX = 0;
  let sumX2 = 0;

  for (const r of validRows) {
    n += r.freq;
    sumX += r.freq * r.val;
    sumX2 += r.freq * r.val * r.val;
  }

  const mean = sumX / n;

  // Two-pass shifted sum of squares for numerical stability
  let sumSqDev = 0;
  for (const r of validRows) {
    const d = r.val - mean;
    sumSqDev += r.freq * d * d;
  }

  const varPop = Math.max(0, sumSqDev / n);
  const sigmaX = Math.sqrt(varPop);
  const varSamp = n > 1 ? Math.max(0, sumSqDev / (n - 1)) : NaN;
  const sx = n > 1 ? Math.sqrt(varSamp) : NaN;

  // Sort for min, Q1, Med, Q3, max (Casio ClassWiz exclusive-median quartile method)
  const sorted = [...validRows].sort((a, b) => a.val - b.val);
  const minX = sorted[0].val;
  const maxX = sorted[sorted.length - 1].val;

  const totalCount = Math.round(n);
  let med: number;
  let q1: number;
  let q3: number;

  if (totalCount <= 1) {
    med = minX;
    q1 = minX;
    q3 = minX;
  } else {
    med = rangeMedian(sorted, 1, totalCount);
    const half = Math.floor(totalCount / 2);
    // Lower half: 1 .. half; Upper half: (totalCount - half + 1) .. totalCount
    // Matches Casio fx-991EX ClassWiz manual (exclusive of median element when n is odd)
    q1 = rangeMedian(sorted, 1, half);
    q3 = rangeMedian(sorted, totalCount - half + 1, totalCount);
  }

  return {
    n,
    mean,
    sumX,
    sumX2,
    varPop,
    sigmaX,
    varSamp,
    sx,
    minX,
    q1,
    med,
    q3,
    maxX,
  };
}

/**
 * 1-Var Normalized Variate & Standard Normal Probabilities (OPTN -> Norm Dist)
 */
export function calc1VarNormDist(x: number, stats: Fx1VarResult): {
  t: number;
  P: number;
  Q: number;
  R: number;
} {
  if (!isFinite(stats.sigmaX) || stats.sigmaX <= 0) {
    throw new Error('Math ERROR: σx = 0');
  }
  const t = (x - stats.mean) / stats.sigmaX;
  return {
    t,
    P: normalP(t),
    Q: normalQ(t),
    R: normalR(t),
  };
}

/**
 * Weighted Ordinary Least Squares on transformed (X, Y) pairs: Y = A + B*X
 */
function weightedLinearOLS(
  pts: Array<{ X: number; Y: number; w: number }>
): { A: number; B: number; r: number; r2: number; valid: boolean; error?: string } {
  let n = 0;
  let sX = 0;
  let sY = 0;
  for (const p of pts) {
    n += p.w;
    sX += p.w * p.X;
    sY += p.w * p.Y;
  }
  if (n < 2) {
    return { A: 0, B: 0, r: 0, r2: 0, valid: false, error: 'נדרשות לפחות 2 נקודות נתונים' };
  }
  const mX = sX / n;
  const mY = sY / n;

  let sXX = 0;
  let sYY = 0;
  let sXY = 0;
  for (const p of pts) {
    const dx = p.X - mX;
    const dy = p.Y - mY;
    sXX += p.w * dx * dx;
    sYY += p.w * dy * dy;
    sXY += p.w * dx * dy;
  }

  if (sXX === 0) {
    return { A: 0, B: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: ערכי X זהים' };
  }

  const B = sXY / sXX;
  const A = mY - B * mX;
  const r = sYY > 0 ? Math.max(-1, Math.min(1, sXY / Math.sqrt(sXX * sYY))) : 1;
  const r2 = r * r;

  return { A, B, r, r2, valid: true };
}

/**
 * Solve 3x3 linear system Ax = b via Gaussian elimination with partial pivoting
 */
function solve3x3(M: number[][], rhs: number[]): [number, number, number] | null {
  const A = M.map((row, i) => [...row, rhs[i]]);
  for (let col = 0; col < 3; col++) {
    // Partial pivot
    let pivotRow = col;
    for (let r = col + 1; r < 3; r++) {
      if (Math.abs(A[r][col]) > Math.abs(A[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (Math.abs(A[pivotRow][col]) < 1e-18) {
      return null;
    }
    if (pivotRow !== col) {
      [A[col], A[pivotRow]] = [A[pivotRow], A[col]];
    }
    for (let r = col + 1; r < 3; r++) {
      const factor = A[r][col] / A[col][col];
      for (let c = col; c < 4; c++) {
        A[r][c] -= factor * A[col][c];
      }
    }
  }

  const sol: [number, number, number] = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let sum = A[r][3];
    for (let c = r + 1; c < 3; c++) {
      sum -= A[r][c] * sol[c];
    }
    sol[r] = sum / A[r][r];
  }
  return sol;
}

/**
 * Calculate 2-Variable Statistics and Regression matching Casio fx-991EX ClassWiz
 */
export function calculateFx2Var(
  rows: FxStatRow[],
  regType: StatType = 'linear',
  useFreq = false
): Fx2VarResult {
  const validRows = rows
    .map((r) => ({
      x: r.x,
      y: r.y,
      w: useFreq ? r.freq : 1,
    }))
    .filter((r) => isFinite(r.x) && isFinite(r.y) && isFinite(r.w) && r.w > 0);

  if (validRows.length === 0) {
    return {
      n: 0,
      meanX: 0, sumX: 0, sumX2: 0, varPopX: 0, sigmaX: 0, varSampX: 0, sx: 0, minX: 0, maxX: 0,
      meanY: 0, sumY: 0, sumY2: 0, varPopY: 0, sigmaY: 0, varSampY: 0, sy: 0, minY: 0, maxY: 0,
      sumXY: 0, sumX3: 0, sumX2Y: 0, sumX4: 0,
      regression: { type: regType, a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'אין נתונים' },
    };
  }

  let n = 0;
  let sumX = 0, sumX2 = 0, sumX3 = 0, sumX4 = 0;
  let sumY = 0, sumY2 = 0, sumXY = 0, sumX2Y = 0;
  let minX = validRows[0].x, maxX = validRows[0].x;
  let minY = validRows[0].y, maxY = validRows[0].y;

  for (const r of validRows) {
    const x2 = r.x * r.x;
    n += r.w;
    sumX += r.w * r.x;
    sumX2 += r.w * x2;
    sumX3 += r.w * x2 * r.x;
    sumX4 += r.w * x2 * x2;
    sumY += r.w * r.y;
    sumY2 += r.w * r.y * r.y;
    sumXY += r.w * r.x * r.y;
    sumX2Y += r.w * x2 * r.y;
    if (r.x < minX) minX = r.x;
    if (r.x > maxX) maxX = r.x;
    if (r.y < minY) minY = r.y;
    if (r.y > maxY) maxY = r.y;
  }

  const meanX = sumX / n;
  const meanY = sumY / n;

  let ssX = 0;
  let ssY = 0;
  for (const r of validRows) {
    ssX += r.w * (r.x - meanX) ** 2;
    ssY += r.w * (r.y - meanY) ** 2;
  }

  const varPopX = Math.max(0, ssX / n);
  const sigmaX = Math.sqrt(varPopX);
  const varSampX = n > 1 ? Math.max(0, ssX / (n - 1)) : NaN;
  const sx = n > 1 ? Math.sqrt(varSampX) : NaN;

  const varPopY = Math.max(0, ssY / n);
  const sigmaY = Math.sqrt(varPopY);
  const varSampY = n > 1 ? Math.max(0, ssY / (n - 1)) : NaN;
  const sy = n > 1 ? Math.sqrt(varSampY) : NaN;

  // Regression Calculation
  let regression: FxRegressionResult;

  if (regType === 'linear' || regType === '1-var') {
    const ols = weightedLinearOLS(validRows.map((p) => ({ X: p.x, Y: p.y, w: p.w })));
    regression = {
      type: 'linear',
      a: ols.A,
      b: ols.B,
      r: ols.r,
      r2: ols.r2,
      valid: ols.valid,
      error: ols.error,
    };
  } else if (regType === 'quadratic') {
    if (n < 3) {
      regression = {
        type: 'quadratic',
        a: 0,
        b: 0,
        c: 0,
        r2: 0,
        valid: false,
        error: 'נדרשות לפחות 3 נקודות לרגרסיה ריבועית',
      };
    } else {
      // Shift X by meanX for high numerical stability, then unshift coefficients
      let s1 = 0, s2 = 0, s3 = 0, s4 = 0;
      let sy0 = 0, sy1 = 0, sy2 = 0;
      for (const p of validRows) {
        const u = p.x - meanX;
        const u2 = u * u;
        s1 += p.w * u;
        s2 += p.w * u2;
        s3 += p.w * u2 * u;
        s4 += p.w * u2 * u2;
        sy0 += p.w * p.y;
        sy1 += p.w * u * p.y;
        sy2 += p.w * u2 * p.y;
      }
      const sol = solve3x3(
        [
          [n, s1, s2],
          [s1, s2, s3],
          [s2, s3, s4],
        ],
        [sy0, sy1, sy2]
      );
      if (!sol) {
        regression = {
          type: 'quadratic',
          a: 0,
          b: 0,
          c: 0,
          r2: 0,
          valid: false,
          error: 'Math ERROR: מטריצה סינגולרית',
        };
      } else {
        // y = A0 + A1*(x - m) + A2*(x - m)^2
        //   = (A0 - A1*m + A2*m^2) + (A1 - 2*A2*m)*x + A2*x^2
        const [A0, A1, A2] = sol;
        const c = A2;
        const b = A1 - 2 * A2 * meanX;
        const a = A0 - A1 * meanX + A2 * meanX * meanX;

        // Compute R²
        let ssRes = 0;
        for (const p of validRows) {
          const yHat = a + b * p.x + c * p.x * p.x;
          ssRes += p.w * (p.y - yHat) ** 2;
        }
        const r2 = ssY > 0 ? Math.max(0, 1 - ssRes / ssY) : 1;
        regression = { type: 'quadratic', a, b, c, r2, valid: true };
      }
    }
  } else if (regType === 'logarithmic') {
    if (validRows.some((p) => p.x <= 0)) {
      regression = { type: 'logarithmic', a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: נדרש x > 0' };
    } else {
      const ols = weightedLinearOLS(validRows.map((p) => ({ X: Math.log(p.x), Y: p.y, w: p.w })));
      regression = { type: 'logarithmic', a: ols.A, b: ols.B, r: ols.r, r2: ols.r2, valid: ols.valid, error: ols.error };
    }
  } else if (regType === 'e_exp') {
    if (validRows.some((p) => p.y <= 0)) {
      regression = { type: 'e_exp', a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: נדרש y > 0' };
    } else {
      const ols = weightedLinearOLS(validRows.map((p) => ({ X: p.x, Y: Math.log(p.y), w: p.w })));
      regression = {
        type: 'e_exp',
        a: Math.exp(ols.A),
        b: ols.B,
        r: ols.r,
        r2: ols.r2,
        valid: ols.valid,
        error: ols.error,
      };
    }
  } else if (regType === 'ab_exp') {
    if (validRows.some((p) => p.y <= 0)) {
      regression = { type: 'ab_exp', a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: נדרש y > 0' };
    } else {
      const ols = weightedLinearOLS(validRows.map((p) => ({ X: p.x, Y: Math.log(p.y), w: p.w })));
      regression = {
        type: 'ab_exp',
        a: Math.exp(ols.A),
        b: Math.exp(ols.B),
        r: ols.r,
        r2: ols.r2,
        valid: ols.valid,
        error: ols.error,
      };
    }
  } else if (regType === 'power') {
    if (validRows.some((p) => p.x <= 0 || p.y <= 0)) {
      regression = { type: 'power', a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: נדרש x > 0, y > 0' };
    } else {
      const ols = weightedLinearOLS(validRows.map((p) => ({ X: Math.log(p.x), Y: Math.log(p.y), w: p.w })));
      regression = {
        type: 'power',
        a: Math.exp(ols.A),
        b: ols.B,
        r: ols.r,
        r2: ols.r2,
        valid: ols.valid,
        error: ols.error,
      };
    }
  } else {
    // inverse: y = a + b/x
    if (validRows.some((p) => p.x === 0)) {
      regression = { type: 'inverse', a: 0, b: 0, r: 0, r2: 0, valid: false, error: 'Math ERROR: נדרש x ≠ 0' };
    } else {
      const ols = weightedLinearOLS(validRows.map((p) => ({ X: 1 / p.x, Y: p.y, w: p.w })));
      regression = { type: 'inverse', a: ols.A, b: ols.B, r: ols.r, r2: ols.r2, valid: ols.valid, error: ols.error };
    }
  }

  return {
    n,
    meanX, sumX, sumX2, varPopX, sigmaX, varSampX, sx, minX, maxX,
    meanY, sumY, sumY2, varPopY, sigmaY, varSampY, sy, minY, maxY,
    sumXY, sumX3, sumX2Y, sumX4,
    regression,
  };
}

/**
 * Predict ŷ given x using the computed regression model
 */
export function predictYHat(reg: FxRegressionResult, x: number): number {
  if (!reg.valid) throw new Error(reg.error || 'Math ERROR');
  switch (reg.type) {
    case 'linear':
      return reg.a + reg.b * x;
    case 'quadratic':
      return reg.a + reg.b * x + (reg.c ?? 0) * x * x;
    case 'logarithmic':
      if (x <= 0) throw new Error('Math ERROR: x > 0');
      return reg.a + reg.b * Math.log(x);
    case 'e_exp':
      return reg.a * Math.exp(reg.b * x);
    case 'ab_exp':
      return reg.a * Math.pow(reg.b, x);
    case 'power':
      if (x <= 0) throw new Error('Math ERROR: x > 0');
      return reg.a * Math.pow(x, reg.b);
    case 'inverse':
      if (x === 0) throw new Error('Math ERROR: x ≠ 0');
      return reg.a + reg.b / x;
    default:
      throw new Error('Math ERROR');
  }
}

/**
 * Predict x̂ given y using the computed regression model (returns array of 1 or 2 roots for quadratic)
 */
export function predictXHat(reg: FxRegressionResult, y: number): number[] {
  if (!reg.valid) throw new Error(reg.error || 'Math ERROR');
  switch (reg.type) {
    case 'linear':
      if (reg.b === 0) throw new Error('Math ERROR: b = 0');
      return [(y - reg.a) / reg.b];
    case 'quadratic': {
      const c = reg.c ?? 0;
      const b = reg.b;
      const aConst = reg.a - y;
      if (Math.abs(c) < 1e-15) {
        if (b === 0) throw new Error('Math ERROR');
        return [-aConst / b];
      }
      const disc = b * b - 4 * c * aConst;
      if (disc < 0) throw new Error('Math ERROR: No real solution');
      const sq = Math.sqrt(disc);
      const x1 = (-b + sq) / (2 * c);
      const x2 = (-b - sq) / (2 * c);
      return Math.abs(x1 - x2) < 1e-12 ? [x1] : [x1, x2];
    }
    case 'logarithmic':
      if (reg.b === 0) throw new Error('Math ERROR: b = 0');
      return [Math.exp((y - reg.a) / reg.b)];
    case 'e_exp':
      if (reg.b === 0 || reg.a === 0 || y / reg.a <= 0) throw new Error('Math ERROR');
      return [Math.log(y / reg.a) / reg.b];
    case 'ab_exp':
      if (reg.b <= 0 || reg.b === 1 || reg.a === 0 || y / reg.a <= 0) throw new Error('Math ERROR');
      return [Math.log(y / reg.a) / Math.log(reg.b)];
    case 'power':
      if (reg.b === 0 || reg.a === 0 || y / reg.a <= 0) throw new Error('Math ERROR');
      return [Math.pow(y / reg.a, 1 / reg.b)];
    case 'inverse':
      if (y === reg.a) throw new Error('Math ERROR');
      return [reg.b / (y - reg.a)];
    default:
      throw new Error('Math ERROR');
  }
}
