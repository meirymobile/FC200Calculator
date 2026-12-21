import React, { useState, useMemo } from 'react';
import {
  standardNormalPDF,
  standardNormalCDF,
  standardNormalInv,
  studentTPDF,
  studentTCDF,
  studentTCritical,
  studentTTailProb,
} from '../engine/fx991exDist';
import { Fx1VarResult } from '../engine/fx991exStats';
import { formatCasioLCD } from '../utils/casioFormat';
import { copyNumberToClipboard } from '../utils/clipboard';
import { playKeyClick } from '../utils/soundEffects';
import {
  X,
  Table2,
  Copy,
  Check,
  ArrowRightCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

interface ZTTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  stats1Var: Fx1VarResult;
  onInjectToCalc: (valueStr: string) => void;
  onStoreToAns: (value: number) => void;
}

const Z_COLS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const Z_ROWS_POS = Array.from({ length: 35 }, (_, i) => i / 10); // 0.0 .. 3.4
const Z_ROWS_NEG = Array.from({ length: 35 }, (_, i) => -(34 - i) / 10); // -3.4 .. -0.0

const T_DFS: Array<number> = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  21, 22, 23, 24, 25, 26, 27, 28, 29, 30,
  40, 60, 120, 1e9,
];
const T_ALPHAS_1TAIL = [0.1, 0.05, 0.025, 0.01, 0.005];
const T_ALPHAS_2TAIL = [0.2, 0.1, 0.05, 0.02, 0.01];

type ZShadeMode = 'left' | 'right' | 'center' | 'two';

interface BellCurveProps {
  kind: 'z' | 't';
  value: number;
  df?: number;
  shade: ZShadeMode;
}

const BellCurveSVG: React.FC<BellCurveProps> = ({ kind, value, df = 10, shade }) => {
  const W = 420;
  const H = 128;
  const padX = 24;
  const padTop = 14;
  const padBot = 24;
  const xMin = -4;
  const xMax = 4;
  const plotW = W - padX * 2;
  const plotH = H - padTop - padBot;

  const pdfFn = (x: number) => (kind === 'z' ? standardNormalPDF(x) : studentTPDF(x, df));
  const peakY = standardNormalPDF(0) * 1.08;

  const xScale = (x: number) => padX + ((x - xMin) / (xMax - xMin)) * plotW;
  const yScale = (y: number) => padTop + ((peakY - y) / peakY) * plotH;
  const yBase = yScale(0);

  const samplePath = (fn: (x: number) => number, from: number, to: number, closeToAxis = false) => {
    const clampedFrom = Math.max(xMin, Math.min(xMax, from));
    const clampedTo = Math.max(xMin, Math.min(xMax, to));
    if (clampedTo <= clampedFrom) return '';
    const steps = Math.max(12, Math.round(((clampedTo - clampedFrom) / (xMax - xMin)) * 120));
    const pts: string[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = clampedFrom + (i / steps) * (clampedTo - clampedFrom);
      pts.push(`${i === 0 ? 'M' : 'L'} ${xScale(x).toFixed(1)} ${yScale(fn(x)).toFixed(1)}`);
    }
    if (closeToAxis) {
      pts.push(`L ${xScale(clampedTo).toFixed(1)} ${yBase.toFixed(1)}`);
      pts.push(`L ${xScale(clampedFrom).toFixed(1)} ${yBase.toFixed(1)} Z`);
    }
    return pts.join(' ');
  };

  const mainCurve = samplePath(pdfFn, xMin, xMax, false);
  const zRefCurve = kind === 't' ? samplePath(standardNormalPDF, xMin, xMax, false) : '';

  const absV = Math.abs(value);
  const clampedV = Math.max(xMin, Math.min(xMax, value));

  const shadePaths: string[] = [];
  if (shade === 'left') {
    shadePaths.push(samplePath(pdfFn, xMin, clampedV, true));
  } else if (shade === 'right') {
    shadePaths.push(samplePath(pdfFn, clampedV, xMax, true));
  } else if (shade === 'center') {
    shadePaths.push(samplePath(pdfFn, -absV, absV, true));
  } else {
    shadePaths.push(samplePath(pdfFn, xMin, -absV, true));
    shadePaths.push(samplePath(pdfFn, absV, xMax, true));
  }

  return (
    <div dir="ltr" className="w-full rounded-xl bg-[#0b0d12] border border-zinc-800 p-1.5">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto block select-none">
        <defs>
          <linearGradient id="bellFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={kind === 'z' ? '#38bdf8' : '#a855f7'} stopOpacity="0.55" />
            <stop offset="100%" stopColor={kind === 'z' ? '#38bdf8' : '#a855f7'} stopOpacity="0.1" />
          </linearGradient>
        </defs>

        {/* Base X-axis */}
        <line x1={padX} y1={yBase} x2={W - padX} y2={yBase} stroke="#52525b" strokeWidth="1.2" />

        {/* Ticks -3..3 */}
        {[-3, -2, -1, 0, 1, 2, 3].map((tk) => (
          <g key={tk}>
            <line
              x1={xScale(tk)}
              y1={yBase}
              x2={xScale(tk)}
              y2={yBase + 4}
              stroke="#71717a"
              strokeWidth="1"
            />
            <text
              x={xScale(tk)}
              y={H - 6}
              textAnchor="middle"
              fill="#a1a1aa"
              fontSize="9.5"
              fontFamily="monospace"
            >
              {tk}
            </text>
          </g>
        ))}

        {/* Shaded Probability Area */}
        {shadePaths.map(
          (d, i) => d && <path key={i} d={d} fill="url(#bellFill)" />
        )}

        {/* Optional Normal reference curve when showing Student's t */}
        {kind === 't' && (
          <path
            d={zRefCurve}
            fill="none"
            stroke="#52525b"
            strokeWidth="1.2"
            strokeDasharray="3 3"
          />
        )}

        {/* Main Density Curve */}
        <path
          d={mainCurve}
          fill="none"
          stroke={kind === 'z' ? '#38bdf8' : '#c084fc'}
          strokeWidth="2.2"
        />

        {/* Vertical marker(s) */}
        {(shade === 'two' || shade === 'center') ? (
          <>
            {[-absV, absV].map((mv, idx) => {
              if (mv < xMin || mv > xMax) return null;
              return (
                <line
                  key={idx}
                  x1={xScale(mv)}
                  y1={padTop}
                  x2={xScale(mv)}
                  y2={yBase}
                  stroke="#facc15"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
              );
            })}
          </>
        ) : (
          <line
            x1={xScale(clampedV)}
            y1={padTop}
            x2={xScale(clampedV)}
            y2={yBase}
            stroke="#facc15"
            strokeWidth="1.5"
            strokeDasharray="3 2"
          />
        )}

        {/* Label badge */}
        <text
          x={W - padX}
          y={13}
          textAnchor="end"
          fill="#d4d4d8"
          fontSize="9.5"
          fontFamily="monospace"
          fontWeight="bold"
        >
          {kind === 'z' ? `Z = ${value.toFixed(3)}` : `t(df=${df > 1e6 ? '∞' : df}) = ${value.toFixed(3)}`}
        </text>
      </svg>
    </div>
  );
};

export const ZTTableModal: React.FC<ZTTableModalProps> = ({
  isOpen,
  onClose,
  stats1Var,
  onInjectToCalc,
  onStoreToAns,
}) => {
  const [activeTab, setActiveTab] = useState<'z' | 't'>('z');
  const [toast, setToast] = useState<string | null>(null);

  // Z-tab state
  const [zInput, setZInput] = useState('1.96');
  const [pInput, setPInput] = useState('0.9750');
  const [zShade, setZShade] = useState<ZShadeMode>('left');
  const [zTableSign, setZTableSign] = useState<'pos' | 'neg'>('pos');

  // t-tab state
  const [dfInput, setDfInput] = useState('19');
  const [tTails, setTTails] = useState<1 | 2>(2);
  const [alphaInput, setAlphaInput] = useState('0.05');
  const [tInput, setTInput] = useState('2.0930');

  // 1-Var Confidence Interval & Hypothesis Test Bridge
  const [show1VarBridge, setShow1VarBridge] = useState(false);
  const [mu0Input, setMu0Input] = useState('80');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 1700);
  };

  // Parsed Z values
  const zVal = useMemo(() => {
    const v = parseFloat(zInput);
    return isFinite(v) ? v : 0;
  }, [zInput]);

  const zProbs = useMemo(() => {
    const left = standardNormalCDF(zVal);
    const right = 1 - left;
    const absZ = Math.abs(zVal);
    const center = Math.max(0, 2 * standardNormalCDF(absZ) - 1);
    const two = Math.min(1, 2 * (1 - standardNormalCDF(absZ)));
    return { left, right, center, two };
  }, [zVal]);

  // Parsed t values
  const dfVal = useMemo(() => {
    const d = parseFloat(dfInput);
    return isFinite(d) && d >= 1 ? Math.round(d) : 10;
  }, [dfInput]);

  const tVal = useMemo(() => {
    const v = parseFloat(tInput);
    return isFinite(v) ? v : 0;
  }, [tInput]);

  const tProbs = useMemo(() => {
    try {
      return studentTTailProb(tVal, dfVal);
    } catch {
      return { leftTail: 0.5, rightTail: 0.5, twoTail: 1 };
    }
  }, [tVal, dfVal]);

  const normalizeNumText = (raw: string) =>
    raw.replace(/[−–—]/g, '-').replace(/,/g, '.');

  // Handlers for two-way Z <-> P sync
  const handleZChange = (raw: string) => {
    const clean = normalizeNumText(raw);
    setZInput(clean);
    const v = parseFloat(clean);
    if (isFinite(v)) {
      const p = standardNormalCDF(v);
      setPInput(p.toFixed(5));
      setZTableSign(v < 0 ? 'neg' : 'pos');
    }
  };

  const toggleZSign = () => {
    playKeyClick('num');
    const trimmed = zInput.trim();
    if (!trimmed || trimmed === '0') {
      handleZChange('-');
    } else if (trimmed.startsWith('-')) {
      handleZChange(trimmed.slice(1));
    } else {
      handleZChange('-' + trimmed);
    }
  };

  const handlePChange = (raw: string) => {
    const clean = normalizeNumText(raw);
    setPInput(clean);
    const p = parseFloat(clean);
    if (isFinite(p) && p > 0 && p < 1) {
      const z = standardNormalInv(p);
      setZInput(z.toFixed(4));
      setZTableSign(z < 0 ? 'neg' : 'pos');
    }
  };

  // Handlers for two-way t <-> alpha sync
  const handleAlphaOrDfChange = (nextAlpha: string, nextDf: string, nextTails: 1 | 2) => {
    const cleanAlpha = normalizeNumText(nextAlpha);
    setAlphaInput(cleanAlpha);
    setDfInput(nextDf);
    setTTails(nextTails);
    const a = parseFloat(cleanAlpha);
    const d = parseFloat(nextDf);
    if (isFinite(a) && a > 0 && a < 1 && isFinite(d) && d >= 1) {
      try {
        const crit = studentTCritical(a, d, nextTails);
        setTInput(crit.toFixed(4));
      } catch {
        // ignore
      }
    }
  };

  const handleTChange = (raw: string) => {
    const clean = normalizeNumText(raw);
    setTInput(clean);
    const tv = parseFloat(clean);
    if (isFinite(tv)) {
      try {
        const tp = studentTTailProb(tv, dfVal);
        const pShown = tTails === 2 ? tp.twoTail : Math.min(tp.leftTail, tp.rightTail);
        setAlphaInput(pShown.toFixed(5));
      } catch {
        // ignore
      }
    }
  };

  const toggleTSign = () => {
    playKeyClick('num');
    const trimmed = tInput.trim();
    if (!trimmed || trimmed === '0') {
      handleTChange('-');
    } else if (trimmed.startsWith('-')) {
      handleTChange(trimmed.slice(1));
    } else {
      handleTChange('-' + trimmed);
    }
  };

  // Pull 1-Var stats into df = n - 1
  const handlePull1Var = () => {
    if (stats1Var.n > 1) {
      const newDf = Math.max(1, Math.round(stats1Var.n - 1));
      playKeyClick('solve');
      handleAlphaOrDfChange(alphaInput, String(newDf), tTails);
      setShow1VarBridge(true);
      notify(`נמשכו נתוני 1-Var: n=${stats1Var.n}, df=${newDf}`);
    } else {
      notify('נדרשים לפחות 2 נתונים ב-STAT (1-Var)');
    }
  };

  // 1-Var Confidence Interval & Hypothesis Test computation
  const oneVarBridge = useMemo(() => {
    const n = stats1Var.n;
    const mean = stats1Var.mean;
    const sx = stats1Var.sx;
    if (n < 2 || !isFinite(sx) || sx <= 0) return null;

    const se = sx / Math.sqrt(n);
    const crit = activeTab === 'z' ? Math.abs(zVal) : Math.abs(tVal);
    const margin = crit * se;
    const ciLow = mean - margin;
    const ciHigh = mean + margin;

    const mu0 = parseFloat(mu0Input);
    let testStat: number | null = null;
    let pValue: number | null = null;
    if (isFinite(mu0)) {
      testStat = (mean - mu0) / se;
      if (activeTab === 'z') {
        pValue = 2 * (1 - standardNormalCDF(Math.abs(testStat)));
      } else {
        pValue = studentTTailProb(testStat, Math.max(1, Math.round(n - 1))).twoTail;
      }
    }
    return { n, mean, sx, se, crit, margin, ciLow, ciHigh, testStat, pValue };
  }, [stats1Var, activeTab, zVal, tVal, mu0Input]);

  const handleCopy = async (val: number | string) => {
    const s = formatCasioLCD(val);
    await copyNumberToClipboard(s);
    playKeyClick('func');
    notify(`✓ הועתק: ${s}`);
  };

  const handleInject = (val: number) => {
    const s = formatCasioLCD(val);
    playKeyClick('solve');
    onInjectToCalc(s);
    onClose();
  };

  const handleSaveAns = (val: number) => {
    playKeyClick('func');
    onStoreToAns(val);
    notify(`✓ נשמר ב-Ans: ${formatCasioLCD(val)}`);
  };

  if (!isOpen) return null;

  const activeZRow = Math.floor(Math.abs(zVal) * 10 + 1e-9) / 10;
  const activeZCol = Math.round((Math.abs(zVal) * 100) % 10) % 10;
  const tAlphas = tTails === 2 ? T_ALPHAS_2TAIL : T_ALPHAS_1TAIL;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#13161d] border border-zinc-800 rounded-3xl p-3.5 sm:p-5 shadow-2xl text-slate-100 max-h-[93vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Toast */}
        {toast && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 bg-emerald-600 text-white px-3.5 py-1 rounded-full shadow-lg text-xs font-bold flex items-center gap-1.5">
            <Check className="w-3.5 h-3.5" />
            <span>{toast}</span>
          </div>
        )}

        {/* Header */}
        <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-zinc-800 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-400 flex items-center justify-center">
              <Table2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                טבלאות Z ו-t אינטראקטיביות
              </h3>
              <p className="text-[10.5px] text-zinc-400">
                המרה דו-כיוונית • עקומת פעמון • הזרקה ישירה לחישוב ב-fx-991EX
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors"
            title="סגור"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher: Z vs t */}
        <div className="grid grid-cols-2 gap-2 mb-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              playKeyClick('func');
              setActiveTab('z');
            }}
            className={`py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-all ${
              activeTab === 'z'
                ? 'bg-sky-600/25 border-sky-400 text-white shadow'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            טבלת Z (נורמלית תקנית)
          </button>
          <button
            type="button"
            onClick={() => {
              playKeyClick('func');
              setActiveTab('t');
            }}
            className={`py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition-all ${
              activeTab === 't'
                ? 'bg-purple-600/25 border-purple-400 text-white shadow'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            טבלת t (סטודנט לפי df)
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5">
          {/* ===================== TAB 1: Z TABLE ===================== */}
          {activeTab === 'z' && (
            <>
              {/* Two-Way Z <-> P Converter */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3">
                <div>
                  <label className="text-[11px] font-bold text-sky-300 block mb-1">
                    ציון תקן (Z):
                  </label>
                  <div className="flex items-center gap-1.5" dir="ltr">
                    <button
                      type="button"
                      onClick={toggleZSign}
                      className="px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-sky-300 font-mono text-sm font-black shrink-0 active:scale-95 transition-all"
                      title="החלף סימן פלוס / מינוס (±)"
                    >
                      ±
                    </button>
                    <input
                      type="text"
                      inputMode="decimal"
                      autoComplete="off"
                      dir="ltr"
                      value={zInput}
                      onChange={(e) => handleZChange(e.target.value)}
                      placeholder="למשל 1.96 או -0.39"
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-sky-400"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5" dir="ltr">
                    {['-1.96', '1.282', '1.645', '1.96', '2.576'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          playKeyClick('num');
                          handleZChange(preset);
                        }}
                        className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-mono text-zinc-300"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-emerald-300 block mb-1">
                    הסתברות מצטברת P(Z ≤ z):
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    dir="ltr"
                    value={pInput}
                    onChange={(e) => handlePChange(e.target.value)}
                    placeholder="למשל 0.975"
                    className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-emerald-400"
                  />
                  <div className="flex flex-wrap gap-1 mt-1.5" dir="ltr">
                    {[
                      { label: '90%', p: '0.95' },
                      { label: '95%', p: '0.975' },
                      { label: '99%', p: '0.995' },
                      { label: '0.05', p: '0.05' },
                    ].map((pr) => (
                      <button
                        key={pr.label}
                        type="button"
                        onClick={() => {
                          playKeyClick('num');
                          handlePChange(pr.p);
                        }}
                        className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-mono text-emerald-300"
                      >
                        {pr.label} ({pr.p})
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Computed Probabilities + Direct Calculator Injection Buttons */}
              <div className="bg-zinc-900/90 border border-sky-500/30 rounded-2xl p-3 space-y-2.5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center" dir="ltr">
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">P(Z ≤ z)</div>
                    <div className="text-sm font-mono font-black text-sky-400">
                      {zProbs.left.toFixed(5)}
                    </div>
                  </div>
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">P(Z ≥ z)</div>
                    <div className="text-sm font-mono font-black text-emerald-400">
                      {zProbs.right.toFixed(5)}
                    </div>
                  </div>
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">P(|Z| ≤ |z|)</div>
                    <div className="text-sm font-mono font-black text-amber-400">
                      {zProbs.center.toFixed(5)}
                    </div>
                  </div>
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">2-Tail p</div>
                    <div className="text-sm font-mono font-black text-rose-400">
                      {zProbs.two.toFixed(5)}
                    </div>
                  </div>
                </div>

                {/* Direct Calculator Bridge Buttons */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleInject(zVal)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold shadow active:scale-95 transition-all"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>הזרק Z ({formatCasioLCD(zVal)}) למחשבון</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInject(zProbs.left)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95 transition-all"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>הזרק P</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAns(zVal)}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold"
                  >
                    שמור Z ב-Ans
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(zVal)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>העתק</span>
                  </button>
                </div>
              </div>

              {/* Bell Curve Visualization */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-[11px] font-bold text-zinc-300">עקומת הפעמון (שטח צבוע):</span>
                  <div className="flex gap-1 text-[10px]">
                    {(
                      [
                        { id: 'left', lbl: 'שמאלי' },
                        { id: 'right', lbl: 'ימני' },
                        { id: 'center', lbl: 'מרכז (CI)' },
                        { id: 'two', lbl: 'דו-זנבי' },
                      ] as const
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setZShade(m.id)}
                        className={`px-2 py-0.5 rounded-lg font-bold ${
                          zShade === m.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-zinc-900 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {m.lbl}
                      </button>
                    ))}
                  </div>
                </div>
                <BellCurveSVG kind="z" value={zVal} shade={zShade} />
              </div>

              {/* Full Interactive Z-Table */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-white">
                    טבלת Z מלאה — הקש על כל תא לבחירה:
                  </span>
                  <div className="flex gap-1 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => setZTableSign('pos')}
                      className={`px-2.5 py-0.5 rounded-lg font-bold ${
                        zTableSign === 'pos' ? 'bg-sky-600 text-white' : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      Z ≥ 0
                    </button>
                    <button
                      type="button"
                      onClick={() => setZTableSign('neg')}
                      className={`px-2.5 py-0.5 rounded-lg font-bold ${
                        zTableSign === 'neg' ? 'bg-sky-600 text-white' : 'bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      Z ≤ 0
                    </button>
                  </div>
                </div>

                <div
                  dir="ltr"
                  className="max-h-[220px] overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 overscroll-contain"
                >
                  <table className="w-full text-[10.5px] font-mono border-collapse">
                    <thead className="sticky top-0 bg-zinc-900 text-sky-300 z-10">
                      <tr>
                        <th className="p-1.5 border-b border-r border-zinc-800 sticky left-0 bg-zinc-900 z-20">
                          Z
                        </th>
                        {Z_COLS.map((c) => (
                          <th
                            key={c}
                            className={`p-1.5 border-b border-zinc-800 ${
                              c === activeZCol ? 'bg-sky-500/20 text-white' : ''
                            }`}
                          >
                            .0{c}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {(zTableSign === 'pos' ? Z_ROWS_POS : Z_ROWS_NEG).map((rowBase) => {
                        const rowAbs = Math.abs(rowBase);
                        const isRowActive =
                          Math.abs(rowAbs - activeZRow) < 0.001 &&
                          ((zTableSign === 'pos' && zVal >= 0) || (zTableSign === 'neg' && zVal < 0));
                        return (
                          <tr key={rowBase} className="border-b border-zinc-900">
                            <td
                              className={`p-1.5 font-bold text-center border-r border-zinc-800 sticky left-0 ${
                                isRowActive
                                  ? 'bg-sky-600/40 text-white'
                                  : 'bg-zinc-900/95 text-zinc-300'
                              }`}
                            >
                              {zTableSign === 'neg' ? `-${rowAbs.toFixed(1)}` : rowAbs.toFixed(1)}
                            </td>
                            {Z_COLS.map((c) => {
                              const cellZ =
                                zTableSign === 'neg'
                                  ? -(rowAbs + c / 100)
                                  : rowAbs + c / 100;
                              const prob = standardNormalCDF(cellZ);
                              const isCellActive = isRowActive && c === activeZCol;
                              return (
                                <td
                                  key={c}
                                  onClick={() => {
                                    playKeyClick('num');
                                    handleZChange(cellZ.toFixed(2));
                                  }}
                                  className={`p-1 text-center cursor-pointer transition-colors ${
                                    isCellActive
                                      ? 'bg-sky-500 text-white font-black'
                                      : isRowActive || c === activeZCol
                                        ? 'bg-sky-500/10 text-zinc-200 hover:bg-sky-500/30'
                                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                                  }`}
                                >
                                  {prob.toFixed(4)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ===================== TAB 2: STUDENT'S t TABLE ===================== */}
          {activeTab === 't' && (
            <>
              {/* Controls: df, Tails, alpha <-> t */}
              <div className="bg-zinc-900/80 border border-zinc-800 rounded-2xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-bold text-purple-300">דרגות חופש (df):</label>
                    <input
                      type="number"
                      min={1}
                      dir="ltr"
                      value={dfInput}
                      onChange={(e) => handleAlphaOrDfChange(alphaInput, e.target.value, tTails)}
                      className="w-20 px-2.5 py-1 rounded-lg bg-zinc-950 border border-zinc-700 text-white font-mono text-sm font-bold text-center focus:outline-none focus:border-purple-400"
                    />
                    {stats1Var.n > 1 && (
                      <button
                        type="button"
                        onClick={handlePull1Var}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-[10.5px] font-bold"
                        title="משוך df = n - 1 מהמדגם שהוזן במצב 1-Var"
                      >
                        <Sparkles className="w-3 h-3" />
                        <span>מ-1-Var (df={Math.max(1, Math.round(stats1Var.n - 1))})</span>
                      </button>
                    )}
                  </div>

                  {/* 1-Tail vs 2-Tail toggle */}
                  <div className="flex bg-zinc-950 rounded-xl p-0.5 border border-zinc-800 text-[10.5px]">
                    <button
                      type="button"
                      onClick={() => {
                        playKeyClick('func');
                        handleAlphaOrDfChange(alphaInput, dfInput, 2);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        tTails === 2 ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      דו-זנבי (2-Tail)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        playKeyClick('func');
                        handleAlphaOrDfChange(alphaInput, dfInput, 1);
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        tTails === 1 ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      חד-זנבי (1-Tail)
                    </button>
                  </div>
                </div>

                {/* Two-way Alpha <-> t inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-bold text-purple-300 block mb-1">
                      רמת מובהקות α ({tTails === 2 ? 'דו-זנבי' : 'חד-זנבי'}):
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      dir="ltr"
                      value={alphaInput}
                      onChange={(e) => handleAlphaOrDfChange(e.target.value, dfInput, tTails)}
                      className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-purple-400"
                    />
                    <div className="flex flex-wrap gap-1 mt-1.5" dir="ltr">
                      {tAlphas.map((a) => (
                        <button
                          key={a}
                          type="button"
                          onClick={() => {
                            playKeyClick('num');
                            handleAlphaOrDfChange(String(a), dfInput, tTails);
                          }}
                          className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-mono text-purple-300"
                        >
                          α={a}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-emerald-300 block mb-1">
                      ערך t (קריטי או נצפה):
                    </label>
                    <div className="flex items-center gap-1.5" dir="ltr">
                      <button
                        type="button"
                        onClick={toggleTSign}
                        className="px-2.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-emerald-300 font-mono text-sm font-black shrink-0 active:scale-95 transition-all"
                        title="החלף סימן פלוס / מינוס (±)"
                      >
                        ±
                      </button>
                      <input
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        dir="ltr"
                        value={tInput}
                        onChange={(e) => handleTChange(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-zinc-950 border border-zinc-700 text-white font-mono text-sm font-bold focus:outline-none focus:border-emerald-400"
                      />
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-1.5">
                      הקלד t נצפה לחישוב p-value מדויק, או בחר α לקבלת t קריטי
                    </div>
                  </div>
                </div>
              </div>

              {/* Computed t Results & Direct Injection Bar */}
              <div className="bg-zinc-900/90 border border-purple-500/30 rounded-2xl p-3 space-y-2.5">
                <div className="grid grid-cols-3 gap-2 text-center" dir="ltr">
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">t (df={dfVal})</div>
                    <div className="text-sm font-mono font-black text-purple-400">
                      {formatCasioLCD(tVal)}
                    </div>
                  </div>
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">1-Tail p</div>
                    <div className="text-sm font-mono font-black text-emerald-400">
                      {Math.min(tProbs.leftTail, tProbs.rightTail).toFixed(5)}
                    </div>
                  </div>
                  <div className="bg-zinc-950 rounded-xl p-2 border border-zinc-800">
                    <div className="text-[9.5px] text-zinc-400">2-Tail p</div>
                    <div className="text-sm font-mono font-black text-rose-400">
                      {tProbs.twoTail.toFixed(5)}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleInject(tVal)}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-extrabold shadow active:scale-95 transition-all"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>הזרק t ({formatCasioLCD(tVal)}) למחשבון</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInject(tTails === 2 ? tProbs.twoTail : Math.min(tProbs.leftTail, tProbs.rightTail))}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/40 text-xs font-bold active:scale-95 transition-all"
                  >
                    <ArrowRightCircle className="w-3.5 h-3.5" />
                    <span>הזרק p-value</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSaveAns(tVal)}
                    className="px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold"
                  >
                    שמור t ב-Ans
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(tVal)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>העתק</span>
                  </button>
                </div>
              </div>

              {/* Student's t Bell Curve (with faint Normal reference) */}
              <BellCurveSVG
                kind="t"
                value={tVal}
                df={dfVal}
                shade={tTails === 2 ? 'two' : tVal >= 0 ? 'right' : 'left'}
              />

              {/* Full Interactive Student's t-Table */}
              <div className="space-y-1.5">
                <div className="text-xs font-extrabold text-white">
                  טבלת t קריטית מלאה ({tTails === 2 ? 'דו-זנבי α' : 'חד-זנבי α'}) — הקש על תא לבחירה:
                </div>
                <div
                  dir="ltr"
                  className="max-h-[220px] overflow-auto rounded-xl border border-zinc-800 bg-zinc-950 overscroll-contain"
                >
                  <table className="w-full text-[11px] font-mono border-collapse">
                    <thead className="sticky top-0 bg-zinc-900 text-purple-300 z-10">
                      <tr>
                        <th className="p-1.5 border-b border-r border-zinc-800 sticky left-0 bg-zinc-900 z-20">
                          df \ α
                        </th>
                        {tAlphas.map((a) => (
                          <th key={a} className="p-1.5 border-b border-zinc-800">
                            {a}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {T_DFS.map((rowDf) => {
                        const isRowActive = rowDf === dfVal;
                        return (
                          <tr key={rowDf} className="border-b border-zinc-900">
                            <td
                              className={`p-1.5 font-bold text-center border-r border-zinc-800 sticky left-0 ${
                                isRowActive
                                  ? 'bg-purple-600/40 text-white'
                                  : 'bg-zinc-900/95 text-zinc-300'
                              }`}
                            >
                              {rowDf > 1e6 ? '∞ (Z)' : rowDf}
                            </td>
                            {tAlphas.map((a) => {
                              const crit = studentTCritical(a, rowDf, tTails);
                              const isCellActive =
                                isRowActive && Math.abs(parseFloat(alphaInput) - a) < 1e-4;
                              return (
                                <td
                                  key={a}
                                  onClick={() => {
                                    playKeyClick('num');
                                    handleAlphaOrDfChange(
                                      String(a),
                                      rowDf > 1e6 ? '1000000' : String(rowDf),
                                      tTails
                                    );
                                  }}
                                  className={`p-1.5 text-center cursor-pointer transition-colors ${
                                    isCellActive
                                      ? 'bg-purple-500 text-white font-black'
                                      : isRowActive
                                        ? 'bg-purple-500/10 text-zinc-200 hover:bg-purple-500/30'
                                        : 'text-zinc-400 hover:bg-zinc-800 hover:text-white'
                                  }`}
                                >
                                  {crit.toFixed(3)}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}

          {/* ===================== 1-VAR BRIDGE: CONFIDENCE INTERVAL & TEST ===================== */}
          <div className="bg-zinc-900/70 border border-amber-500/30 rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => {
                playKeyClick('func');
                setShow1VarBridge((s) => !s);
              }}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-extrabold text-amber-300 hover:bg-zinc-900 transition-colors"
            >
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-400" />
                <span>
                  חישוב מהיר מנתוני המדגם שלך (1-Var): רווח סמך ומבחן השערות ({activeTab.toUpperCase()})
                </span>
              </div>
              {show1VarBridge ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {show1VarBridge && (
              <div className="px-3.5 pb-3.5 pt-1 border-t border-zinc-800 space-y-2.5 text-xs">
                {!oneVarBridge ? (
                  <div className="text-zinc-400 py-2">
                    הזן לפחות 2 נתונים בטבלת <strong>STAT (1-Var)</strong> במחשבון כדי לחשב כאן רווח סמך ומבחן השערות אוטומטית.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap gap-2 text-[11px] font-mono text-zinc-300" dir="ltr">
                      <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
                        n = {formatCasioLCD(oneVarBridge.n)}
                      </span>
                      <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
                        x̄ = {formatCasioLCD(oneVarBridge.mean)}
                      </span>
                      <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
                        sx = {formatCasioLCD(oneVarBridge.sx)}
                      </span>
                      <span className="bg-zinc-950 px-2 py-0.5 rounded border border-zinc-800">
                        SE = {formatCasioLCD(oneVarBridge.se)}
                      </span>
                    </div>

                    {/* Confidence Interval */}
                    <div className="bg-zinc-950 rounded-xl p-2.5 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-emerald-300">
                          רווח סמך: x̄ ± {activeTab === 'z' ? 'Z' : 't'}·(sx/√n)
                        </span>
                        <span className="text-[10.5px] font-mono text-zinc-400" dir="ltr">
                          E = ±{formatCasioLCD(oneVarBridge.margin)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2" dir="ltr">
                        <span className="font-mono font-black text-sm text-white">
                          [{formatCasioLCD(oneVarBridge.ciLow)} , {formatCasioLCD(oneVarBridge.ciHigh)}]
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleInject(oneVarBridge.margin)}
                            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold text-emerald-300"
                          >
                            → E למחשבון
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(`${formatCasioLCD(oneVarBridge.ciLow)}, ${formatCasioLCD(oneVarBridge.ciHigh)}`)
                            }
                            className="px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] font-bold text-zinc-300"
                          >
                            העתק
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Hypothesis Test vs μ0 */}
                    <div className="bg-zinc-950 rounded-xl p-2.5 border border-zinc-800 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sky-300">מבחן השערות לממוצע (H₀: μ = μ₀):</span>
                        <div className="flex items-center gap-1" dir="ltr">
                          <span className="text-[11px] text-zinc-400">μ₀ =</span>
                          <button
                            type="button"
                            onClick={() => {
                              playKeyClick('num');
                              const t = mu0Input.trim();
                              setMu0Input(t.startsWith('-') ? t.slice(1) : '-' + t);
                            }}
                            className="px-1.5 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sky-300 font-mono text-xs font-black"
                            title="החלף סימן ±"
                          >
                            ±
                          </button>
                          <input
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={mu0Input}
                            onChange={(e) => setMu0Input(normalizeNumText(e.target.value))}
                            className="w-20 px-2 py-0.5 rounded bg-zinc-900 border border-zinc-700 text-white font-mono text-xs font-bold text-center"
                          />
                        </div>
                      </div>
                      {oneVarBridge.testStat !== null && oneVarBridge.pValue !== null && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1" dir="ltr">
                          <div className="flex items-center gap-3 font-mono text-xs font-black">
                            <span className="text-sky-400">
                              {activeTab === 'z' ? 'Z' : 't'} = {formatCasioLCD(oneVarBridge.testStat)}
                            </span>
                            <span className="text-rose-400">
                              p = {oneVarBridge.pValue.toFixed(5)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleInject(oneVarBridge.testStat!)}
                            className="px-2 py-0.5 rounded bg-sky-600/30 hover:bg-sky-600/50 text-[10px] font-bold text-sky-200"
                          >
                            → סטטיסטי למחשבון
                          </button>
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
