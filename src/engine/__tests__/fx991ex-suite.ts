/**
 * Comprehensive Verification Suite for Casio fx-991EX ClassWiz
 * Statistics (1-Var, 2-Var, 7 Regressions, FREQ, Quartiles, NormDist)
 * and Distributions (Normal PD/CD/Inv, Binomial PD/CD, Poisson PD/CD, S⇔D)
 */

import {
  normalPD,
  normalCD,
  inverseNormal,
  binomialPD,
  binomialCD,
  poissonPD,
  poissonCD,
  normalP,
  normalQ,
  normalR,
  decimalToFraction,
  studentTPDF,
  studentTCDF,
  studentTInv,
  studentTCritical,
  studentTTailProb,
} from '../fx991exDist';
import {
  calculateFx1Var,
  calc1VarNormDist,
  calculateFx2Var,
  predictYHat,
  predictXHat,
  FxStatRow,
} from '../fx991exStats';
import { evaluateMathExpression } from '../mathEvaluator';

let total = 0;
let passed = 0;
let failed = 0;

function assertApprox(name: string, actual: number, expected: number, tol = 1e-6) {
  total++;
  const diff = Math.abs(actual - expected);
  const ok = isFinite(actual) && diff <= tol;
  if (ok) {
    passed++;
  } else {
    failed++;
    console.error(`❌ FAIL [${name}]: expected ${expected}, got ${actual} (diff=${diff})`);
  }
}

function assertEqual<T>(name: string, actual: T, expected: T) {
  total++;
  if (actual === expected) {
    passed++;
  } else {
    failed++;
    console.error(`❌ FAIL [${name}]: expected ${expected}, got ${actual}`);
  }
}

function assertThrows(name: string, fn: () => void) {
  total++;
  try {
    fn();
    failed++;
    console.error(`❌ FAIL [${name}]: expected throw, but succeeded`);
  } catch {
    passed++;
  }
}

console.log('Running Casio fx-991EX ClassWiz Comprehensive Test Suite...\n');

// =========================================================================
// 1. 1-VARIABLE STATISTICS (with and without FREQ, quartiles, NormDist)
// =========================================================================
const rows1: FxStatRow[] = [
  { id: '1', x: 10, y: 0, freq: 1 },
  { id: '2', x: 20, y: 0, freq: 1 },
  { id: '3', x: 30, y: 0, freq: 1 },
  { id: '4', x: 40, y: 0, freq: 1 },
  { id: '5', x: 50, y: 0, freq: 1 },
];
const s1 = calculateFx1Var(rows1, false);
assertApprox('1Var-01 n', s1.n, 5);
assertApprox('1Var-02 mean', s1.mean, 30);
assertApprox('1Var-03 sumX', s1.sumX, 150);
assertApprox('1Var-04 sumX2', s1.sumX2, 5500);
assertApprox('1Var-05 varPop', s1.varPop, 200);
assertApprox('1Var-06 sigmaX', s1.sigmaX, Math.sqrt(200));
assertApprox('1Var-07 varSamp', s1.varSamp, 250);
assertApprox('1Var-08 sx', s1.sx, Math.sqrt(250));
assertApprox('1Var-09 minX', s1.minX, 10);
assertApprox('1Var-10 Q1 (n=5 odd exclusive)', s1.q1, 15);
assertApprox('1Var-11 Med (n=5)', s1.med, 30);
assertApprox('1Var-12 Q3 (n=5 odd exclusive)', s1.q3, 45);
assertApprox('1Var-13 maxX', s1.maxX, 50);

// Even n=6 with FREQ ON: values [2, 2, 4, 6, 8, 10]
const rowsFreq: FxStatRow[] = [
  { id: '1', x: 2, y: 0, freq: 2 },
  { id: '2', x: 4, y: 0, freq: 1 },
  { id: '3', x: 6, y: 0, freq: 1 },
  { id: '4', x: 8, y: 0, freq: 1 },
  { id: '5', x: 10, y: 0, freq: 1 },
];
const sf = calculateFx1Var(rowsFreq, true);
assertApprox('1Var-Freq n', sf.n, 6);
assertApprox('1Var-Freq mean', sf.mean, 32 / 6);
assertApprox('1Var-Freq Q1', sf.q1, 2);
assertApprox('1Var-Freq Med', sf.med, 5);
assertApprox('1Var-Freq Q3', sf.q3, 8);

// 1-Var Normalized Variate P(t), Q(t), R(t)
const nd = calc1VarNormDist(30 + Math.sqrt(200), s1); // t = 1.0
assertApprox('1Var-Norm t=1', nd.t, 1.0);
assertApprox('1Var-Norm P(1)', nd.P, 0.8413447461, 1e-9);
assertApprox('1Var-Norm Q(1)', nd.Q, 0.3413447461, 1e-9);
assertApprox('1Var-Norm R(1)', nd.R, 0.1586552539, 1e-9);

// =========================================================================
// 2. 2-VARIABLE STATISTICS & ALL 7 REGRESSIONS
// =========================================================================
// 2A. Linear: y = 3 + 2x (exact)
const linRows: FxStatRow[] = [
  { id: '1', x: 1, y: 5, freq: 1 },
  { id: '2', x: 2, y: 7, freq: 1 },
  { id: '3', x: 3, y: 9, freq: 1 },
  { id: '4', x: 4, y: 11, freq: 1 },
];
const lin = calculateFx2Var(linRows, 'linear', false);
assertApprox('Reg-Lin a', lin.regression.a, 3);
assertApprox('Reg-Lin b', lin.regression.b, 2);
assertApprox('Reg-Lin r', lin.regression.r!, 1);
assertApprox('Reg-Lin ŷ(10)', predictYHat(lin.regression, 10), 23);
assertApprox('Reg-Lin x̂(23)', predictXHat(lin.regression, 23)[0], 10);

// 2B. Quadratic: y = 1 - 2x + 3x² (exact)
const quadRows: FxStatRow[] = [
  { id: '1', x: -1, y: 6, freq: 1 },
  { id: '2', x: 0, y: 1, freq: 1 },
  { id: '3', x: 1, y: 2, freq: 1 },
  { id: '4', x: 2, y: 9, freq: 1 },
  { id: '5', x: 3, y: 22, freq: 1 },
];
const quad = calculateFx2Var(quadRows, 'quadratic', false);
assertApprox('Reg-Quad a', quad.regression.a, 1);
assertApprox('Reg-Quad b', quad.regression.b, -2);
assertApprox('Reg-Quad c', quad.regression.c!, 3);
assertApprox('Reg-Quad R²', quad.regression.r2, 1);
assertApprox('Reg-Quad ŷ(4)', predictYHat(quad.regression, 4), 41);

// 2C. Logarithmic: y = 2 + 5·ln(x)
const logRows: FxStatRow[] = [1, 2, 4, 8].map((x, i) => ({
  id: String(i), x, y: 2 + 5 * Math.log(x), freq: 1,
}));
const logReg = calculateFx2Var(logRows, 'logarithmic', false);
assertApprox('Reg-Log a', logReg.regression.a, 2);
assertApprox('Reg-Log b', logReg.regression.b, 5);
assertApprox('Reg-Log r', logReg.regression.r!, 1);
assertApprox('Reg-Log ŷ(e)', predictYHat(logReg.regression, Math.E), 7);
assertApprox('Reg-Log x̂(7)', predictXHat(logReg.regression, 7)[0], Math.E);

// 2D. e Exponential: y = 4·e^(0.5x)
const eExpRows: FxStatRow[] = [0, 1, 2, 3].map((x, i) => ({
  id: String(i), x, y: 4 * Math.exp(0.5 * x), freq: 1,
}));
const eExp = calculateFx2Var(eExpRows, 'e_exp', false);
assertApprox('Reg-eExp a', eExp.regression.a, 4);
assertApprox('Reg-eExp b', eExp.regression.b, 0.5);
assertApprox('Reg-eExp r', eExp.regression.r!, 1);
assertApprox('Reg-eExp ŷ(2)', predictYHat(eExp.regression, 2), 4 * Math.E);
assertApprox('Reg-eExp x̂(4e)', predictXHat(eExp.regression, 4 * Math.E)[0], 2);

// 2E. ab Exponential: y = 10·(1.2)^x
const abExpRows: FxStatRow[] = [0, 1, 2, 3, 4].map((x, i) => ({
  id: String(i), x, y: 10 * Math.pow(1.2, x), freq: 1,
}));
const abExp = calculateFx2Var(abExpRows, 'ab_exp', false);
assertApprox('Reg-abExp a', abExp.regression.a, 10);
assertApprox('Reg-abExp b', abExp.regression.b, 1.2);
assertApprox('Reg-abExp r', abExp.regression.r!, 1);
assertApprox('Reg-abExp ŷ(5)', predictYHat(abExp.regression, 5), 10 * Math.pow(1.2, 5));

// 2F. Power: y = 3·x^2.5
const pwrRows: FxStatRow[] = [1, 2, 3, 4].map((x, i) => ({
  id: String(i), x, y: 3 * Math.pow(x, 2.5), freq: 1,
}));
const pwr = calculateFx2Var(pwrRows, 'power', false);
assertApprox('Reg-Power a', pwr.regression.a, 3);
assertApprox('Reg-Power b', pwr.regression.b, 2.5);
assertApprox('Reg-Power r', pwr.regression.r!, 1);
assertApprox('Reg-Power ŷ(9)', predictYHat(pwr.regression, 9), 3 * Math.pow(9, 2.5));
assertApprox('Reg-Power x̂(729)', predictXHat(pwr.regression, 729)[0], 9);

// 2G. Inverse: y = 5 + 12/x
const invRows: FxStatRow[] = [1, 2, 3, 4, 6].map((x, i) => ({
  id: String(i), x, y: 5 + 12 / x, freq: 1,
}));
const inv = calculateFx2Var(invRows, 'inverse', false);
assertApprox('Reg-Inv a', inv.regression.a, 5);
assertApprox('Reg-Inv b', inv.regression.b, 12);
assertApprox('Reg-Inv r', inv.regression.r!, 1);
assertApprox('Reg-Inv ŷ(12)', predictYHat(inv.regression, 12), 6);
assertApprox('Reg-Inv x̂(6)', predictXHat(inv.regression, 6)[0], 12);

// =========================================================================
// 3. PROBABILITY DISTRIBUTIONS (Casio fx-991EX Menu 7)
// =========================================================================
// Normal PD
assertApprox('NormalPD(0, 1, 0)', normalPD(0, 1, 0), 0.3989422804, 1e-9);
assertApprox('NormalPD(36, 2, 35)', normalPD(36, 2, 35), 0.1760326634, 1e-9);
assertThrows('NormalPD sigma<=0', () => normalPD(0, 0, 0));

// Normal CD
assertApprox('NormalCD(-1, 1, 1, 0)', normalCD(-1, 1, 1, 0), 0.6826894921, 1e-9);
assertApprox('NormalCD(-1.96, 1.96, 1, 0)', normalCD(-1.96, 1.96, 1, 0), 0.9500042097, 1e-9);
assertApprox('NormalCD(100, 115, 15, 100)', normalCD(100, 115, 15, 100), 0.3413447461, 1e-9);
assertApprox('NormalCD tail [4, 5]', normalCD(4, 5, 1, 0), 3.138459e-5, 1e-10);
assertApprox('NormalCD P(0), Q(0), R(0)', normalP(0) + normalQ(0) + normalR(0), 1.0, 1e-12);

// Inverse Normal
assertApprox('InvNorm(0.5, 1, 0)', inverseNormal(0.5, 1, 0), 0, 1e-12);
assertApprox('InvNorm(0.95, 1, 0)', inverseNormal(0.95, 1, 0), 1.64485362695, 1e-9);
assertApprox('InvNorm(0.975, 1, 0)', inverseNormal(0.975, 1, 0), 1.95996398454, 1e-9);
assertApprox('InvNorm(0.995, 15, 100)', inverseNormal(0.995, 15, 100), 138.63743955, 1e-7);
assertApprox('InvNorm(0.01, 1, 0)', inverseNormal(0.01, 1, 0), -2.32634787404, 1e-9);
assertThrows('InvNorm area=0', () => inverseNormal(0, 1, 0));
assertThrows('InvNorm area=1', () => inverseNormal(1, 1, 0));

// Binomial PD & CD
assertApprox('BinomialPD(3, 10, 0.5)', binomialPD(3, 10, 0.5), 0.1171875, 1e-9);
assertApprox('BinomialPD(4, 10, 0.2)', binomialPD(4, 10, 0.2), 0.088080384, 1e-9);
assertApprox('BinomialPD large N=200, x=100, p=0.5', binomialPD(100, 200, 0.5), 0.0563484790, 1e-8);
assertApprox('BinomialCD(3, 10, 0.5)', binomialCD(3, 10, 0.5), 0.171875, 1e-9);
assertApprox('BinomialCD(5, 10, 0.5)', binomialCD(5, 10, 0.5), 0.623046875, 1e-9);
assertApprox('BinomialCD(10, 10, 0.3)', binomialCD(10, 10, 0.3), 1, 1e-12);

// Poisson PD & CD
assertApprox('PoissonPD(3, 2.5)', poissonPD(3, 2.5), 0.2137630172, 1e-9);
assertApprox('PoissonPD(0, 4)', poissonPD(0, 4), Math.exp(-4), 1e-12);
assertApprox('PoissonPD large λ=100, x=100', poissonPD(100, 100), 0.0398609968, 1e-8);
assertApprox('PoissonCD(3, 2.5)', poissonCD(3, 2.5), 0.7575761331, 1e-9);
assertApprox('PoissonCD(5, 3)', poissonCD(5, 3), 0.9160820580, 1e-9);
assertThrows('PoissonPD λ<=0', () => poissonPD(2, 0));

// =========================================================================
// 4. SCIENTIFIC EVALUATOR & S⇔D FRACTION CONVERTER
// =========================================================================
assertEqual('S⇔D 0.75', decimalToFraction(0.75), '3/4');
assertEqual('S⇔D -0.333333333333', decimalToFraction(-1 / 3), '-1/3');
assertApprox('Eval 5ℙ3', evaluateMathExpression('5ℙ3'), 60);
assertApprox('Eval 10ℂ3', evaluateMathExpression('10ℂ3'), 120);
assertApprox('Eval 5!', evaluateMathExpression('5!'), 120);
assertApprox('Eval 50%', evaluateMathExpression('200×50%'), 100);

// =========================================================================
// 5. STUDENT'S T DISTRIBUTION (PDF, CDF, INV, CRITICAL VALUES)
// =========================================================================
assertApprox('StudentT CDF(0, 10)', studentTCDF(0, 10), 0.5, 1e-12);
assertApprox('StudentT CDF(1, 1) Cauchy', studentTCDF(1, 1), 0.75, 1e-10);
assertApprox('StudentT CDF(-1, 1) Cauchy', studentTCDF(-1, 1), 0.25, 1e-10);
assertApprox('StudentT Crit(α=0.05, df=1, 2-tail)', studentTCritical(0.05, 1, 2), 12.7062047364, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=2, 2-tail)', studentTCritical(0.05, 2, 2), 4.3026527299, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=5, 2-tail)', studentTCritical(0.05, 5, 2), 2.5705818356, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=10, 2-tail)', studentTCritical(0.05, 10, 2), 2.2281388520, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=19, 2-tail)', studentTCritical(0.05, 19, 2), 2.0930240544, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=30, 2-tail)', studentTCritical(0.05, 30, 2), 2.0422724563, 1e-8);
assertApprox('StudentT Crit(α=0.01, df=30, 2-tail)', studentTCritical(0.01, 30, 2), 2.7499956536, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=120, 2-tail)', studentTCritical(0.05, 120, 2), 1.9799304051, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=10, 1-tail)', studentTCritical(0.05, 10, 1), 1.8124611228, 1e-8);
assertApprox('StudentT Inv symmetry (-)', studentTInv(0.025, 19), -2.0930240544, 1e-8);
assertApprox('StudentT Round-trip CDF(Inv(0.95, 15))', studentTCDF(studentTInv(0.95, 15), 15), 0.95, 1e-11);
assertApprox('StudentT TailProb(2.228139, 10) twoTail', studentTTailProb(2.228138852, 10).twoTail, 0.05, 1e-8);
assertApprox('StudentT PDF(0, 1) Cauchy', studentTPDF(0, 1), 1 / Math.PI, 1e-10);
assertThrows('StudentT df<=0', () => studentTCDF(1, 0));

console.log('=============================================');
console.log(`TOTAL FX-991EX TESTS: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
// =========================================================================
// 5. STUDENT'S T DISTRIBUTION (PDF, CDF, INV, CRITICAL VALUES)
// =========================================================================
assertApprox('StudentT CDF(0, 10)', studentTCDF(0, 10), 0.5, 1e-12);
assertApprox('StudentT CDF(1, 1) Cauchy', studentTCDF(1, 1), 0.75, 1e-10);
assertApprox('StudentT CDF(-1, 1) Cauchy', studentTCDF(-1, 1), 0.25, 1e-10);
assertApprox('StudentT Crit(α=0.05, df=1, 2-tail)', studentTCritical(0.05, 1, 2), 12.7062047364, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=2, 2-tail)', studentTCritical(0.05, 2, 2), 4.3026527299, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=5, 2-tail)', studentTCritical(0.05, 5, 2), 2.5705818356, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=10, 2-tail)', studentTCritical(0.05, 10, 2), 2.2281388520, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=19, 2-tail)', studentTCritical(0.05, 19, 2), 2.0930240544, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=30, 2-tail)', studentTCritical(0.05, 30, 2), 2.0422724563, 1e-8);
assertApprox('StudentT Crit(α=0.01, df=30, 2-tail)', studentTCritical(0.01, 30, 2), 2.7499956536, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=120, 2-tail)', studentTCritical(0.05, 120, 2), 1.9799304051, 1e-8);
assertApprox('StudentT Crit(α=0.05, df=10, 1-tail)', studentTCritical(0.05, 10, 1), 1.8124611228, 1e-8);
assertApprox('StudentT Inv symmetry (-)', studentTInv(0.025, 19), -2.0930240544, 1e-8);
assertApprox('StudentT Round-trip CDF(Inv(0.95, 15))', studentTCDF(studentTInv(0.95, 15), 15), 0.95, 1e-11);
assertApprox('StudentT TailProb(2.228139, 10) twoTail', studentTTailProb(2.228138852, 10).twoTail, 0.05, 1e-8);
assertApprox('StudentT PDF(0, 1) Cauchy', studentTPDF(0, 1), 1 / Math.PI, 1e-10);
assertThrows('StudentT df<=0', () => studentTCDF(1, 0));

console.log('=============================================');

if (failed > 0) {
  process.exit(1);
}
console.log('\nALL FX-991EX CLASSWIZ TESTS PASSED WITH 100% ACCURACY!');
