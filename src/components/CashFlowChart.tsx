import React, { useMemo, useState, useRef } from 'react';
import { CashFlowParams } from '../types/calculator';
import { expandCashFlows, calculateNPV, solveCashFlow } from '../engine/cashflow';
import { formatCasioLCD } from '../utils/casioFormat';
import { TrendingUp, X, Maximize2, Minimize2 } from 'lucide-react';

interface CashFlowChartProps {
  params: CashFlowParams;
  compact?: boolean;
}

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return Number(val.toFixed(1)).toLocaleString('en-US');
}

export const CashFlowChart: React.FC<CashFlowChartProps> = ({ params, compact = false }) => {
  const [extendedRange, setExtendedRange] = useState(false);
  const [hoverRate, setHoverRate] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const chartData = useMemo(() => {
    const flatFlows = expandCashFlows(params);
    const results = solveCashFlow(params);
    const currentRate = Math.max(0, params.rate);
    const currentNpv = calculateNPV(currentRate, flatFlows);
    const npvAtZero = calculateNPV(0, flatFlows);
    const cf0 = params.cf0;
    const irr = results.irr;

    // Determine X-axis max rate (%)
    const baseMax = Math.max(
      30,
      currentRate * 1.5,
      irr !== null && irr > 0 ? irr * 1.6 : 45
    );
    const roundedBaseMax = Math.ceil(baseMax / 10) * 10;
    const maxRate = extendedRange
      ? Math.max(200, roundedBaseMax * 2)
      : Math.min(Math.max(roundedBaseMax, 30), Math.max(150, Math.ceil(Math.max(currentRate, irr ?? 0) * 1.35 / 10) * 10));

    // Sample curve smoothly across [0, maxRate]
    const sampleCount = 160;
    const points: Array<{ r: number; npv: number }> = [];
    for (let k = 0; k <= sampleCount; k++) {
      const r = (k / sampleCount) * maxRate;
      points.push({ r, npv: calculateNPV(r, flatFlows) });
    }

    // Max profit & max loss lines
    let curveMax = npvAtZero;
    let curveMin = npvAtZero;
    for (const pt of points) {
      if (pt.npv > curveMax) curveMax = pt.npv;
      if (pt.npv < curveMin) curveMin = pt.npv;
    }

    const maxProfit = Math.max(curveMax, npvAtZero, currentNpv);
    // Theoretical maximum loss as r -> infinity is CF0 (initial investment asymptote)
    const maxLoss = Math.min(cf0, curveMin, currentNpv);

    // Y-axis domain with comfortable padding
    const rawMinY = Math.min(maxLoss, 0);
    const rawMaxY = Math.max(maxProfit, 0);
    const spanY = Math.max(1, rawMaxY - rawMinY);
    const yMin = rawMinY - spanY * 0.14;
    const yMax = rawMaxY + spanY * 0.16;

    return {
      flatFlows,
      results,
      currentRate,
      currentNpv,
      npvAtZero,
      cf0,
      irr,
      maxRate,
      points,
      maxProfit,
      maxLoss,
      yMin,
      yMax,
    };
  }, [params, extendedRange]);

  // SVG coordinate space
  const W = 560;
  const H = compact ? 275 : 310;
  const padL = 62;
  const padR = 24;
  const padT = 26;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xScale = (r: number) => padL + (Math.max(0, Math.min(chartData.maxRate, r)) / chartData.maxRate) * plotW;
  const yScale = (v: number) =>
    padT + ((chartData.yMax - v) / (chartData.yMax - chartData.yMin)) * plotH;

  const yZero = yScale(0);
  const yMaxProfit = yScale(chartData.maxProfit);
  const yMaxLoss = yScale(chartData.maxLoss);

  // Build main SVG path
  const linePath = chartData.points
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xScale(p.r).toFixed(2)} ${yScale(p.npv).toFixed(2)}`)
    .join(' ');

  // Area path closed to y=0 for profit/loss shading
  const areaPath = `${linePath} L ${xScale(chartData.maxRate).toFixed(2)} ${yZero.toFixed(2)} L ${xScale(0).toFixed(2)} ${yZero.toFixed(2)} Z`;

  // X ticks (5 ticks)
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * chartData.maxRate));

  // Y ticks (5 ticks)
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(
    (f) => chartData.yMin + f * (chartData.yMax - chartData.yMin)
  );

  // Interactive hover/touch handler
  const handlePointer = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * W;
    const clampedX = Math.max(padL, Math.min(W - padR, relX));
    const rate = ((clampedX - padL) / plotW) * chartData.maxRate;
    setHoverRate(rate);
  };

  const hoverNpv = hoverRate !== null ? calculateNPV(hoverRate, chartData.flatFlows) : null;
  const irrInRange =
    chartData.irr !== null && chartData.irr >= 0 && chartData.irr <= chartData.maxRate;

  return (
    <div className="bg-zinc-950 rounded-2xl border border-zinc-800 p-3 sm:p-4 text-slate-100 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <TrendingUp className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-white">
              גרף פרופיל NPV (עקומת ענ״נ)
            </h4>
            <p className="text-[10px] text-zinc-400">
              NPV כפונקציה של ריבית ההיוון i% • גע או רחף על הגרף לבדיקת ערכים
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExtendedRange((e) => !e)}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-[10.5px] font-bold text-zinc-300 transition-colors"
          title="הרחב טווח ריבית כדי לראות את ההתכנסות להפסד המקסימלי (CF0)"
        >
          {extendedRange ? <Minimize2 className="w-3 h-3 text-sky-400" /> : <Maximize2 className="w-3 h-3 text-sky-400" />}
          <span>{extendedRange ? 'טווח רגיל' : 'הרחב טווח (אסימפטוטה)'}</span>
        </button>
      </div>

      {/* KPI Legend Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10.5px]">
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
          <div className="text-zinc-400 text-[9.5px]">ריבית נוכחית (i)</div>
          <div className="font-mono font-black text-purple-400" dir="ltr">
            {formatCasioLCD(chartData.currentRate)}%
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
          <div className="text-zinc-400 text-[9.5px]">NPV ב-i</div>
          <div
            className={`font-mono font-black ${chartData.currentNpv >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
            dir="ltr"
          >
            {formatCasioLCD(chartData.currentNpv)}
          </div>
        </div>
        <div className="bg-zinc-900/90 border border-zinc-800 rounded-xl px-2.5 py-1.5">
          <div className="text-zinc-400 text-[9.5px]">תשואה פנימית (IRR)</div>
          <div className="font-mono font-black text-sky-400" dir="ltr">
            {chartData.irr !== null ? `${formatCasioLCD(chartData.irr)}%` : 'N/A'}
          </div>
        </div>
        <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl px-2.5 py-1.5">
          <div className="text-emerald-300/80 text-[9.5px]">קו רווח מקסימלי</div>
          <div className="font-mono font-black text-emerald-400" dir="ltr">
            {formatCasioLCD(chartData.maxProfit)}
          </div>
        </div>
        <div className="bg-rose-950/30 border border-rose-500/30 border-dashed rounded-xl px-2.5 py-1.5 col-span-2 sm:col-span-1">
          <div className="text-rose-300/80 text-[9.5px]">הפסד מקסימלי (מקווקו)</div>
          <div className="font-mono font-black text-rose-400" dir="ltr">
            {formatCasioLCD(chartData.maxLoss)}
          </div>
        </div>
      </div>

      {/* Interactive Live Hover Banner */}
      <div className="flex items-center justify-between bg-zinc-900/70 border border-zinc-800/80 rounded-lg px-3 py-1.5 text-[11px]">
        {hoverRate !== null && hoverNpv !== null ? (
          <>
            <span className="text-zinc-300 font-semibold">בדיקה אינטראקטיבית על העקומה:</span>
            <div className="flex items-center gap-3 font-mono font-bold" dir="ltr">
              <span className="text-sky-300">i = {hoverRate.toFixed(2)}%</span>
              <span className={hoverNpv >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                NPV = {formatCasioLCD(hoverNpv)}
              </span>
            </div>
          </>
        ) : (
          <span className="text-zinc-400 text-[10.5px]">
            העבר אצבע או עכבר לאורך הגרף כדי לבדוק את ה-NPV בכל שיעור ריבית i%
          </span>
        )}
      </div>

      {/* Interactive SVG Plot */}
      <div dir="ltr" className="w-full rounded-xl bg-[#0b0d11] border border-zinc-800/90 p-1 overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none cursor-crosshair"
          style={{ touchAction: 'none', direction: 'ltr' }}
          onMouseMove={(e) => handlePointer(e.clientX)}
          onMouseLeave={() => setHoverRate(null)}
          onTouchStart={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX);
          }}
          onTouchMove={(e) => {
            if (e.touches[0]) handlePointer(e.touches[0].clientX);
          }}
          onTouchEnd={() => setHoverRate(null)}
        >
          <defs>
            <linearGradient id="npvProfitGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="npvLossGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.04" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.28" />
            </linearGradient>
            <clipPath id="clipAboveZero">
              <rect x={padL} y={padT} width={plotW} height={Math.max(0, yZero - padT)} />
            </clipPath>
            <clipPath id="clipBelowZero">
              <rect x={padL} y={yZero} width={plotW} height={Math.max(0, padT + plotH - yZero)} />
            </clipPath>
          </defs>

          {/* Horizontal Gridlines & Y-axis labels */}
          {yTicks.map((val, i) => {
            const y = yScale(val);
            return (
              <g key={`yt-${i}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#27272a"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fill="#9ca3af"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {formatCompactMoney(val)}
                </text>
              </g>
            );
          })}

          {/* Vertical Gridlines & X-axis labels */}
          {xTicks.map((rateTick, i) => {
            const x = xScale(rateTick);
            return (
              <g key={`xt-${i}`}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={H - padB}
                  stroke="#27272a"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
                <text
                  x={x}
                  y={H - padB + 15}
                  textAnchor="middle"
                  fill="#9ca3af"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {rateTick}%
                </text>
              </g>
            );
          })}

          {/* Axis Titles */}
          <text
            x={padL + plotW / 2}
            y={H - 5}
            textAnchor="middle"
            fill="#a1a1aa"
            fontSize="10.5"
            fontWeight="bold"
          >
            Discount Rate i (%)
          </text>
          <text
            x={14}
            y={padT + plotH / 2}
            textAnchor="middle"
            fill="#a1a1aa"
            fontSize="10.5"
            fontWeight="bold"
            transform={`rotate(-90 14 ${padT + plotH / 2})`}
          >
            NPV
          </text>

          {/* Zero Baseline (NPV = 0) */}
          <line
            x1={padL}
            y1={yZero}
            x2={W - padR}
            y2={yZero}
            stroke="#71717a"
            strokeWidth="1.5"
          />

          {/* Y Axis Line (i = 0%) */}
          <line
            x1={padL}
            y1={padT}
            x2={padL}
            y2={H - padB}
            stroke="#52525b"
            strokeWidth="1.5"
          />

          {/* Shaded Profit (>0) & Loss (<0) Areas */}
          <path d={areaPath} fill="url(#npvProfitGrad)" clipPath="url(#clipAboveZero)" />
          <path d={areaPath} fill="url(#npvLossGrad)" clipPath="url(#clipBelowZero)" />

          {/* MAX PROFIT HORIZONTAL LINE (Solid Emerald) */}
          <g>
            <line
              x1={padL}
              y1={yMaxProfit}
              x2={W - padR}
              y2={yMaxProfit}
              stroke="#10b981"
              strokeWidth="1.6"
              strokeOpacity="0.9"
            />
            <rect
              x={W - padR - 148}
              y={Math.max(padT, yMaxProfit - 17)}
              width={146}
              height={15}
              rx={4}
              fill="#064e3b"
              fillOpacity="0.92"
              stroke="#10b981"
              strokeWidth="0.7"
            />
            <text
              x={W - padR - 75}
              y={Math.max(padT, yMaxProfit - 17) + 10.5}
              textAnchor="middle"
              fill="#6ee7b7"
              fontSize="9.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              MAX PROFIT: {formatCompactMoney(chartData.maxProfit)}
            </text>
          </g>

          {/* MAX LOSS DASHED HORIZONTAL LINE (Dashed Rose / Red - Asymptote CF0) */}
          <g>
            <line
              x1={padL}
              y1={yMaxLoss}
              x2={W - padR}
              y2={yMaxLoss}
              stroke="#f43f5e"
              strokeWidth="1.8"
              strokeDasharray="7 5"
              strokeOpacity="0.95"
            />
            <rect
              x={W - padR - 156}
              y={Math.min(H - padB - 16, yMaxLoss + 4)}
              width={154}
              height={15}
              rx={4}
              fill="#4c0519"
              fillOpacity="0.92"
              stroke="#f43f5e"
              strokeWidth="0.7"
              strokeDasharray="3 2"
            />
            <text
              x={W - padR - 79}
              y={Math.min(H - padB - 16, yMaxLoss + 4) + 10.5}
              textAnchor="middle"
              fill="#fda4af"
              fontSize="9.5"
              fontWeight="bold"
              fontFamily="monospace"
            >
              MAX LOSS (CF0): {formatCompactMoney(chartData.maxLoss)}
            </text>
          </g>

          {/* NPV Curve Split Color: Green above 0, Red below 0 */}
          <path
            d={linePath}
            fill="none"
            stroke="#34d399"
            strokeWidth="2.8"
            strokeLinecap="round"
            clipPath="url(#clipAboveZero)"
          />
          <path
            d={linePath}
            fill="none"
            stroke="#fb7185"
            strokeWidth="2.8"
            strokeLinecap="round"
            clipPath="url(#clipBelowZero)"
          />

          {/* IRR Marker (Intersection with NPV = 0) */}
          {irrInRange && chartData.irr !== null && (
            <g>
              <line
                x1={xScale(chartData.irr)}
                y1={yZero}
                x2={xScale(chartData.irr)}
                y2={H - padB}
                stroke="#38bdf8"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <circle
                cx={xScale(chartData.irr)}
                cy={yZero}
                r="6"
                fill="#0ea5e9"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <rect
                x={Math.min(W - padR - 92, Math.max(padL + 2, xScale(chartData.irr) - 44))}
                y={yZero - 25}
                width={90}
                height={17}
                rx={5}
                fill="#0c4a6e"
                stroke="#38bdf8"
                strokeWidth="1"
              />
              <text
                x={Math.min(W - padR - 47, Math.max(padL + 47, xScale(chartData.irr) + 1))}
                y={yZero - 13.5}
                textAnchor="middle"
                fill="#e0f2fe"
                fontSize="9.5"
                fontWeight="bold"
                fontFamily="monospace"
              >
                IRR {chartData.irr.toFixed(2)}%
              </text>
            </g>
          )}

          {/* Current Rate i% & NPV(i) Marker */}
          {chartData.currentRate <= chartData.maxRate && (
            <g>
              {/* Crosshairs to X and Y axes */}
              <line
                x1={xScale(chartData.currentRate)}
                y1={yScale(chartData.currentNpv)}
                x2={xScale(chartData.currentRate)}
                y2={H - padB}
                stroke="#c084fc"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <line
                x1={padL}
                y1={yScale(chartData.currentNpv)}
                x2={xScale(chartData.currentRate)}
                y2={yScale(chartData.currentNpv)}
                stroke="#c084fc"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <circle
                cx={xScale(chartData.currentRate)}
                cy={yScale(chartData.currentNpv)}
                r="6.5"
                fill="#a855f7"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <rect
                x={Math.min(W - padR - 118, Math.max(padL + 4, xScale(chartData.currentRate) + 9))}
                y={Math.max(padT + 2, yScale(chartData.currentNpv) - 10)}
                width={114}
                height={18}
                rx={5}
                fill="#3b0764"
                stroke="#c084fc"
                strokeWidth="1"
              />
              <text
                x={Math.min(W - padR - 61, Math.max(padL + 61, xScale(chartData.currentRate) + 66))}
                y={Math.max(padT + 2, yScale(chartData.currentNpv) - 10) + 12}
                textAnchor="middle"
                fill="#f3e8ff"
                fontSize="9.5"
                fontWeight="bold"
                fontFamily="monospace"
              >
                i={chartData.currentRate}% ({formatCompactMoney(chartData.currentNpv)})
              </text>
            </g>
          )}

          {/* Interactive Hover Scrub Crosshair */}
          {hoverRate !== null && hoverNpv !== null && (
            <g>
              <line
                x1={xScale(hoverRate)}
                y1={padT}
                x2={xScale(hoverRate)}
                y2={H - padB}
                stroke="#facc15"
                strokeWidth="1.2"
                strokeDasharray="4 2"
              />
              <circle
                cx={xScale(hoverRate)}
                cy={yScale(hoverNpv)}
                r="5"
                fill="#facc15"
                stroke="#18181b"
                strokeWidth="1.8"
              />
            </g>
          )}
        </svg>
      </div>

      {/* Color Key Footer */}
      <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[10px] text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
          רווח מקסימלי / אזור כדאי (NPV &gt; 0)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3.5 border-t-2 border-dashed border-rose-500 inline-block" />
          הפסד מקסימלי (אסימפטוטה CF0)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-sky-400 inline-block" />
          נקודת IRR
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-purple-500 inline-block" />
          נקודת i% נוכחית
        </span>
      </div>
    </div>
  );
};

interface CashFlowChartModalProps {
  isOpen: boolean;
  onClose: () => void;
  params: CashFlowParams;
}

export const CashFlowChartModal: React.FC<CashFlowChartModalProps> = ({
  isOpen,
  onClose,
  params,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-2xl bg-[#14161c] border border-zinc-800 rounded-3xl p-4 sm:p-5 shadow-2xl max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-800">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-white">
                גרף פרמטרים של CASH (NPV / IRR)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Casio FC-200V • עקומת ענ״נ, נקודת IRR, רווח מקסימלי והפסד מקסימלי
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors"
            title="סגור גרף"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <CashFlowChart params={params} />
      </div>
    </div>
  );
};
