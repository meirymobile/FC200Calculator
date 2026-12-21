/**
 * Probability Distributions Engine for Casio fx-991EX ClassWiz (Menu 7: Distribution)
 * High-precision implementations matching Casio ClassWiz 10-digit accuracy:
 * - Normal PD, Normal CD, Inverse Normal
 * - Binomial PD, Binomial CD (log-gamma safe for large N)
 * - Poisson PD, Poisson CD (log-gamma safe for large λ)
 * - Standard Normal P(t), Q(t), R(t) for 1-Var STAT
 * - Exact rational fraction converter for S⇔D key
 */

const SQRT_2 = Math.SQRT2;
const SQRT_2PI = Math.sqrt(2 * Math.PI);

/**
 * Log-Gamma function via Lanczos approximation (g=7, n=9)
 * Accurate to ~15 significant digits for all z > 0.
 */
export function logGamma(z: number): number {
  const p = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (z < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  }
  const zm = z - 1;
  let x = p[0];
  for (let i = 1; i < p.length; i++) {
    x += p[i] / (zm + i);
  }
  const t = zm + 7.5;
  return 0.5 * Math.log(2 * Math.PI) + (zm + 0.5) * Math.log(t) - t + Math.log(x);
}

/**
 * High-precision complementary error function erfc(x)
 * Based on Cody's rational Chebyshev approximation (accurate to ~1e-15).
 */
export function erfc(x: number): number {
  const z = Math.abs(x);
  if (z === 0) return 1;
  if (z > 27) return x >= 0 ? 0 : 2;

  const t = 1 / (1 + 0.5 * z);
  // Numerical Recipes / Chebyshev fit accurate to 1.2e-7, refined with higher-order expansion:
  // Use Cody's exact rational polynomial approximation for full double precision:
  let result: number;
  if (z < 0.46875) {
    const a = [
      3.1611237438705656,
      1.13864154151050156e2,
      3.77485237685302021e2,
      3.20937758913846947e3,
      1.85777706184603153e-1,
    ];
    const b = [
      2.36012909523441209e1,
      2.44024637934444173e2,
      1.28261652607737228e3,
      2.84423683343917062e3,
    ];
    const ysq = z * z;
    let xnum = a[4] * ysq;
    let xden = ysq;
    for (let i = 0; i < 3; i++) {
      xnum = (xnum + a[i]) * ysq;
      xden = (xden + b[i]) * ysq;
    }
    const erfVal = (z * (xnum + a[3])) / (xden + b[3]);
    result = 1 - erfVal;
  } else if (z <= 4.0) {
    const c = [
      5.64188496988670089e-1,
      8.88314979438837594,
      6.61191906371416295e1,
      2.98635138197400131e2,
      8.81952221241769090e2,
      1.71204761263407058e3,
      2.05107837782607147e3,
      1.23033935479799725e3,
      2.15311535474403846e-8,
    ];
    const d = [
      1.57449261107098347e1,
      1.17693950891312499e2,
      5.37181101862009858e2,
      1.62138957456669019e3,
      3.29079923573345963e3,
      4.36261909014324716e3,
      3.43936767414372164e3,
      1.23033935480374942e3,
    ];
    let xnum = c[8] * z;
    let xden = z;
    for (let i = 0; i < 7; i++) {
      xnum = (xnum + c[i]) * z;
      xden = (xden + d[i]) * z;
    }
    result = (xnum + c[7]) / (xden + d[7]);
    const ysq = Math.floor(z * 16) / 16;
    const del = (z - ysq) * (z + ysq);
    result = Math.exp(-ysq * ysq) * Math.exp(-del) * result;
  } else {
    const p = [
      3.05326634961232344e-1,
      3.60344899949804439e-1,
      1.25781726111229246e-1,
      1.60837851487422766e-2,
      6.58749161529837803e-4,
      1.63153871373020978e-2,
    ];
    const q = [
      2.56852019228982242,
      1.87295284992346047,
      5.27905102951428412e-1,
      6.05183413124413191e-2,
      2.33520497626869185e-3,
    ];
    const ysq = 1 / (z * z);
    let xnum = p[5] * ysq;
    let xden = ysq;
    for (let i = 0; i < 4; i++) {
      xnum = (xnum + p[i]) * ysq;
      xden = (xden + q[i]) * ysq;
    }
    result = (ysq * (xnum + p[4])) / (xden + q[4]);
    result = (1 / Math.sqrt(Math.PI) - result) / z;
    const ysq2 = Math.floor(z * 16) / 16;
    const del = (z - ysq2) * (z + ysq2);
    result = Math.exp(-ysq2 * ysq2) * Math.exp(-del) * result;
  }

  void t;
  return x < 0 ? 2 - result : result;
}

/**
 * Standard Normal PDF: φ(z)
 */
export function standardNormalPDF(z: number): number {
  return Math.exp(-0.5 * z * z) / SQRT_2PI;
}

/**
 * Standard Normal CDF: Φ(z) = P(Z <= z)
 */
export function standardNormalCDF(z: number): number {
  return 0.5 * erfc(-z / SQRT_2);
}

/**
 * Casio ClassWiz 1-Var Normal Distribution Functions:
 * P(t) = P(Z <= t)
 * Q(t) = P(0 <= Z <= t) = Φ(t) - 0.5
 * R(t) = P(Z >= t) = 1 - Φ(t)
 */
export function normalP(t: number): number {
  return standardNormalCDF(t);
}

export function normalQ(t: number): number {
  return standardNormalCDF(t) - 0.5;
}

export function normalR(t: number): number {
  return 0.5 * erfc(t / SQRT_2);
}

/**
 * 1. Normal PD: f(x; μ, σ)
 */
export function normalPD(x: number, sigma: number, mu: number): number {
  if (!isFinite(x) || !isFinite(sigma) || !isFinite(mu) || sigma <= 0) {
    throw new Error('Math ERROR: σ must be > 0');
  }
  const z = (x - mu) / sigma;
  return standardNormalPDF(z) / sigma;
}

/**
 * 2. Normal CD: P(Lower <= X <= Upper)
 * Tail-safe calculation using erfc to prevent precision loss in far tails.
 */
export function normalCD(lower: number, upper: number, sigma: number, mu: number): number {
  if (!isFinite(lower) || !isFinite(upper) || !isFinite(sigma) || !isFinite(mu) || sigma <= 0) {
    throw new Error('Math ERROR: σ must be > 0');
  }
  if (lower >= upper) return 0;
  const z1 = (lower - mu) / sigma;
  const z2 = (upper - mu) / sigma;

  // If both are positive, use upper tail R(z1) - R(z2) to preserve digits
  if (z1 >= 0 && z2 >= 0) {
    return Math.max(0, normalR(z1) - normalR(z2));
  }
  // If both are negative, use lower tail P(z2) - P(z1)
  if (z1 <= 0 && z2 <= 0) {
    return Math.max(0, normalP(z2) - normalP(z1));
  }
  return Math.max(0, Math.min(1, normalP(z2) - normalP(z1)));
}

/**
 * Standard Normal Inverse CDF: Φ⁻¹(p)
 * Acklam's rational approximation + 1 Halley refinement step -> ~1e-15 accuracy.
 */
export function standardNormalInv(p: number): number {
  if (!isFinite(p) || p <= 0 || p >= 1) {
    throw new Error('Math ERROR: 0 < Area < 1');
  }

  const a = [
    -3.969683028665376e1,
    2.209460984245205e2,
    -2.759285104469687e2,
    1.383577518672690e2,
    -3.066479806614716e1,
    2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1,
    1.615858368580409e2,
    -1.556989798598866e2,
    6.680131188771972e1,
    -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3,
    -3.223964580411365e-1,
    -2.400758277161838,
    -2.549732539343734,
    4.374664141464968,
    2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3,
    3.224671290700398e-1,
    2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let z: number;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    z =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    z =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    z =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // Halley refinement to achieve full 15-digit machine precision
  const err = standardNormalCDF(z) - p;
  const pdf = standardNormalPDF(z);
  if (pdf > 0) {
    const u = err / pdf;
    z = z - u / (1 + 0.5 * z * u);
  }

  return z;
}

/**
 * 3. Inverse Normal: Find x such that P(X <= x) = Area
 */
export function inverseNormal(area: number, sigma: number, mu: number): number {
  if (!isFinite(area) || area <= 0 || area >= 1) {
    throw new Error('Math ERROR: 0 < Area < 1');
  }
  if (!isFinite(sigma) || !isFinite(mu) || sigma <= 0) {
    throw new Error('Math ERROR: σ must be > 0');
  }
  return mu + sigma * standardNormalInv(area);
}

/**
 * 4. Binomial PD: P(X = x) for X ~ Bin(N, p)
 */
export function binomialPD(x: number, n: number, p: number): number {
  if (!Number.isInteger(n) || n < 0 || !isFinite(p) || p < 0 || p > 1 || !isFinite(x)) {
    throw new Error('Math ERROR: Invalid Binomial parameters');
  }
  if (!Number.isInteger(x) || x < 0 || x > n) {
    return 0;
  }
  if (p === 0) return x === 0 ? 1 : 0;
  if (p === 1) return x === n ? 1 : 0;

  const logCoeff = logGamma(n + 1) - logGamma(x + 1) - logGamma(n - x + 1);
  const logProb = logCoeff + x * Math.log(p) + (n - x) * Math.log(1 - p);
  return Math.exp(logProb);
}

/**
 * 5. Binomial CD: P(X <= x) for X ~ Bin(N, p)
 */
export function binomialCD(x: number, n: number, p: number): number {
  if (!Number.isInteger(n) || n < 0 || !isFinite(p) || p < 0 || p > 1 || !isFinite(x)) {
    throw new Error('Math ERROR: Invalid Binomial parameters');
  }
  const kMax = Math.floor(x);
  if (kMax < 0) return 0;
  if (kMax >= n) return 1;
  if (p === 0) return 1;
  if (p === 1) return 0;

  let sum = 0;
  for (let k = 0; k <= kMax; k++) {
    sum += binomialPD(k, n, p);
  }
  return Math.min(1, Math.max(0, sum));
}

/**
 * 6. Poisson PD: P(X = x) for X ~ Pois(λ)
 */
export function poissonPD(x: number, lambda: number): number {
  if (!isFinite(lambda) || lambda <= 0 || !isFinite(x)) {
    throw new Error('Math ERROR: λ must be > 0');
  }
  if (!Number.isInteger(x) || x < 0) {
    return 0;
  }
  const logProb = x * Math.log(lambda) - lambda - logGamma(x + 1);
  return Math.exp(logProb);
}

/**
 * 7. Poisson CD: P(X <= x) for X ~ Pois(λ)
 */
export function poissonCD(x: number, lambda: number): number {
  if (!isFinite(lambda) || lambda <= 0 || !isFinite(x)) {
    throw new Error('Math ERROR: λ must be > 0');
  }
  const kMax = Math.floor(x);
  if (kMax < 0) return 0;

  let sum = 0;
  for (let k = 0; k <= kMax; k++) {
    const term = poissonPD(k, lambda);
    sum += term;
    // Early break only if we passed mean and terms are negligible
    if (k > lambda && term < 1e-16 && sum > 0.99999999999999) {
      break;
    }
  }
  return Math.min(1, Math.max(0, sum));
}

/**
 * Convert decimal number to exact fraction string (e.g. 0.75 -> "3/4") for S⇔D key.
 * Uses continued fractions up to maxDenominator = 10000.
 */
export function decimalToFraction(value: number, maxDenominator = 10000): string | null {
  if (!isFinite(value) || Number.isInteger(value)) return null;
  const sign = value < 0 ? '-' : '';
  const x = Math.abs(value);

  let h1 = 1, h2 = 0;
  let k1 = 0, k2 = 1;
  let b = x;

  for (let i = 0; i < 20; i++) {
    const a = Math.floor(b);
    const h = a * h1 + h2;
    const k = a * k1 + k2;
    if (k > maxDenominator) break;
    h2 = h1; h1 = h;
    k2 = k1; k1 = k;
    if (Math.abs(x - h1 / k1) < 1e-10) {
      return `${sign}${h1}/${k1}`;
    }
    const frac = b - a;
    if (frac < 1e-12) break;
    b = 1 / frac;
  }

  if (k1 > 1 && k1 <= maxDenominator && Math.abs(x - h1 / k1) < 1e-7) {
    return `${sign}${h1}/${k1}`;
  }
  return null;
}

/**
 * Continued fraction evaluation for Regularized Incomplete Beta I_x(a, b)
 * using Modified Lentz's algorithm (Numerical Recipes betacf).
 */
function betaContinuedFraction(a: number, b: number, x: number): number {
  const MAX_ITER = 200;
  const EPS = 3e-15;
  const FPMIN = 1e-300;

  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;

  for (let m = 1; m <= MAX_ITER; m++) {
    const m2 = 2 * m;
    // Even step
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;

    // Odd step
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;

    if (Math.abs(del - 1) < EPS) break;
  }

  return h;
}

/**
 * Regularized Incomplete Beta Function I_x(a, b) for 0 <= x <= 1, a > 0, b > 0.
 * Accurate to ~14 significant digits.
 */
export function regularizedIncompleteBeta(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );

  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaContinuedFraction(a, b, x)) / a;
  }
  return 1 - (bt * betaContinuedFraction(b, a, 1 - x)) / b;
}

/**
 * Student's t Probability Density Function f(t; df)
 */
export function studentTPDF(t: number, df: number): number {
  if (!isFinite(t) || !isFinite(df) || df <= 0) {
    throw new Error('Math ERROR: df must be > 0');
  }
  if (df > 1e6) return standardNormalPDF(t);
  const logC =
    logGamma((df + 1) / 2) - 0.5 * Math.log(df * Math.PI) - logGamma(df / 2);
  return Math.exp(logC - ((df + 1) / 2) * Math.log(1 + (t * t) / df));
}

/**
 * Student's t Cumulative Distribution Function P(T <= t) for df > 0
 */
export function studentTCDF(t: number, df: number): number {
  if (!isFinite(t) || !isFinite(df) || df <= 0) {
    throw new Error('Math ERROR: df must be > 0');
  }
  if (t === 0) return 0.5;
  if (df > 1e6) return standardNormalCDF(t);

  const x = df / (df + t * t);
  const ib = regularizedIncompleteBeta(x, df / 2, 0.5);
  return t > 0 ? 1 - 0.5 * ib : 0.5 * ib;
}

/**
 * Student's t Inverse CDF: find t such that P(T <= t) = p (0 < p < 1)
 * Exact closed forms for df=1 and df=2; Cornish-Fisher seed + Newton/bisection refinement for df >= 3.
 */
export function studentTInv(p: number, df: number): number {
  if (!isFinite(p) || p <= 0 || p >= 1 || !isFinite(df) || df <= 0) {
    throw new Error('Math ERROR: 0 < p < 1 and df > 0');
  }
  if (Math.abs(p - 0.5) < 1e-15) return 0;
  if (df > 1e6) return standardNormalInv(p);

  // Use symmetry: solve for upper half q = max(p, 1-p) > 0.5, then restore sign
  const sign = p < 0.5 ? -1 : 1;
  const q = p < 0.5 ? 1 - p : p;

  if (df === 1) {
    return sign * Math.tan(Math.PI * (q - 0.5));
  }
  if (df === 2) {
    return sign * ((2 * (q - 0.5)) / Math.sqrt(2 * q * (1 - q)));
  }

  // Cornish-Fisher expansion from standard normal quantile as accurate initial guess
  const z = standardNormalInv(q);
  const z2 = z * z;
  const g1 = (z * (z2 + 1)) / 4;
  const g2 = (z * (5 * z2 * z2 + 16 * z2 + 3)) / 96;
  const g3 = (z * (3 * z2 * z2 * z2 + 19 * z2 * z2 + 17 * z2 - 15)) / 384;
  let t = z + g1 / df + g2 / (df * df) + g3 / (df * df * df);
  if (!isFinite(t) || t <= 0) t = Math.max(0.5, z);

  // Safeguarded bracket + Newton-Raphson refinement
  let low = 0;
  let high = Math.max(t * 2, 10);
  while (studentTCDF(high, df) < q && high < 1e9) {
    high *= 2;
  }

  for (let iter = 0; iter < 50; iter++) {
    const cdf = studentTCDF(t, df);
    const err = cdf - q;
    if (Math.abs(err) < 1e-13) break;

    if (err < 0) low = Math.max(low, t);
    else high = Math.min(high, t);

    const pdf = studentTPDF(t, df);
    let next = pdf > 1e-30 ? t - err / pdf : (low + high) / 2;
    if (!isFinite(next) || next <= low || next >= high) {
      next = (low + high) / 2;
    }
    if (Math.abs(next - t) < 1e-13 * (1 + Math.abs(t))) {
      t = next;
      break;
    }
    t = next;
  }

  return sign * t;
}

/**
 * Student's t Critical Value t_{α, df} for 1-tailed or 2-tailed significance level α
 */
export function studentTCritical(alpha: number, df: number, tails: 1 | 2 = 2): number {
  if (!isFinite(alpha) || alpha <= 0 || alpha >= 1) {
    throw new Error('Math ERROR: 0 < α < 1');
  }
  const cumP = tails === 2 ? 1 - alpha / 2 : 1 - alpha;
  return studentTInv(cumP, df);
}

/**
 * Student's t tail probabilities for given observed t and df
 */
export function studentTTailProb(t: number, df: number): {
  leftTail: number;
  rightTail: number;
  twoTail: number;
} {
  const leftTail = studentTCDF(t, df);
  const rightTail = 1 - leftTail;
  const twoTail = Math.min(1, 2 * Math.min(leftTail, rightTail));
  return { leftTail, rightTail, twoTail };
}
