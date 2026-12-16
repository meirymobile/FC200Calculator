import React, { useMemo, useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { CashFlowParams } from '../types/calculator';
import { expandCashFlows, calculateNPV, solveCashFlow } from '../engine/cashflow';
import { formatCasioLCD } from '../utils/casioFormat';
import { copyNumberToClipboard } from '../utils/clipboard';
import { playKeyClick } from '../utils/soundEffects';
import {
  TrendingUp,
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Copy,
  Check,
  Crosshair,
  Maximize2,
  Minimize2,
} from 'lucide-react';

interface CashFlowChartProps {
  params: CashFlowParams;
  compact?: boolean;
}

interface ViewBounds {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

interface PinnedPoint {
  rate: number;
  npv: number;
  label: string;
  accent: 'sky' | 'purple' | 'emerald' | 'rose' | 'amber';
}

function formatCompactMoney(val: number): string {
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return Number(val.toFixed(1)).toLocaleString('en-US');
}

function formatRateTick(r: number): string {
  if (Math.abs(r) < 0.05) return '0%';
  return Math.abs(r - Math.round(r)) < 0.05 ? `${Math.round(r)}%` : `${r.toFixed(1)}%`;
}

export const CashFlowChart: React.FC<CashFlowChartProps> = ({ params, compact = false }) => {
  const [customBounds, setCustomBounds] = useState<ViewBounds | null>(null);
  const [pinnedPoint, setPinnedPoint] = useState<PinnedPoint | null>(null);
  const [hoverRate, setHoverRate] = useState<number | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fsSize, setFsSize] = useState<{ w: number; h: number }>({ w: 800, h: 520 });

  const svgRef = useRef<SVGSVGElement | null>(null);
  const plotBoxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startClientX: number;
    startClientY: number;
    startBounds: ViewBounds;
  } | null>(null);
  const pinchRef = useRef<{
    startDist: number;
    startBounds: ViewBounds;
    midNormX: number;
    midNormY: number;
  } | null>(null);

  // Reset zoom & pinned point when cash flow parameters change
  useEffect(() => {
    setCustomBounds(null);
    setPinnedPoint(null);
  }, [params]);

  // Fullscreen Escape key & ResizeObserver for crisp 100% viewport fill
  useEffect(() => {
    if (!isFullscreen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);

    const updateSize = () => {
      const el = plotBoxRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        setFsSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };

    updateSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateSize) : null;
    if (ro && plotBoxRef.current) ro.observe(plotBoxRef.current);
    window.addEventListener('resize', updateSize);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', updateSize);
      ro?.disconnect();
    };
  }, [isFullscreen]);

  // Core financial calculations & Auto-Fit bounds guaranteeing ALL key points fit on screen
  const analysis = useMemo(() => {
    const flatFlows = expandCashFlows(params);
    const results = solveCashFlow(params);
    const currentRate = params.rate;
    const currentNpv = calculateNPV(currentRate, flatFlows);
    const npvAtZero = calculateNPV(0, flatFlows);
    const cf0 = params.cf0;
    const irr = results.irr;

    // Collect all important X coordinates so Auto-Fit includes every single one
    const keyRates: number[] = [0, currentRate];
    if (irr !== null && isFinite(irr) && irr > -95 && irr < 1000) {
      keyRates.push(irr);
    }

    const minKeyX = Math.min(...keyRates);
    const maxKeyX = Math.max(...keyRates);
    const rawSpanX = Math.max(25, maxKeyX - minKeyX);

    // Ensure comfortable left & right padding so curve shows both profit peak and approach toward loss asymptote
    const autoXMin = Math.max(-92, minKeyX < 0 ? minKeyX - rawSpanX * 0.2 : -rawSpanX * 0.06);
    const autoXMax = Math.max(
      maxKeyX + rawSpanX * 0.45,
      irr !== null && irr > 0 ? irr * 1.45 : 40,
      currentRate > 0 ? currentRate * 1.4 : 30
    );

    // Sample curve across auto range to find exact min/max on curve
    let curveMax = Math.max(npvAtZero, currentNpv);
    let curveMin = Math.min(npvAtZero, currentNpv);
    const scanN = 120;
    for (let k = 0; k <= scanN; k++) {
      const r = Math.max(-95, autoXMin) + (k / scanN) * (autoXMax - Math.max(-95, autoXMin));
      if (r <= -98) continue;
      const v = calculateNPV(r, flatFlows);
      if (isFinite(v)) {
        if (v > curveMax) curveMax = v;
        if (v < curveMin) curveMin = v;
      }
    }

    // Max profit line (usually NPV at i=0%) and Max loss dashed line (usually CF0 asymptote)
    const maxProfit = Math.max(curveMax, npvAtZero, currentNpv);
    const maxLoss = Math.min(cf0, curveMin, currentNpv);

    // Auto-Fit Y bounds with generous vertical padding so ALL lines & badges stay inside viewport
    const rawMinY = Math.min(maxLoss, 0);
    const rawMaxY = Math.max(maxProfit, 0);
    const spanY = Math.max(10, rawMaxY - rawMinY);
    const autoYMin = rawMinY - spanY * 0.2;
    const autoYMax = rawMaxY + spanY * 0.22;

    const autoBounds: ViewBounds = {
      xMin: autoXMin,
      xMax: autoXMax,
      yMin: autoYMin,
      yMax: autoYMax,
    };

    return {
      flatFlows,
      results,
      currentRate,
      currentNpv,
      npvAtZero,
      cf0,
      irr,
      maxProfit,
      maxLoss,
      autoBounds,
    };
  }, [params]);

  const bounds = customBounds || analysis.autoBounds;
  const isZoomedOrPanned = customBounds !== null;
  const zoomPercent = Math.round(
    ((analysis.autoBounds.xMax - analysis.autoBounds.xMin) /
      Math.max(0.1, bounds.xMax - bounds.xMin)) *
      100
  );

  // SVG Layout Dimensions (dynamic full-bleed in fullscreen mode)
  const W = isFullscreen ? Math.max(360, fsSize.w) : 560;
  const H = isFullscreen ? Math.max(260, fsSize.h) : compact ? 280 : 320;
  const padL = 62;
  const padR = 22;
  const padT = 24;
  const padB = 38;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xScale = (r: number) =>
    padL + ((r - bounds.xMin) / Math.max(1e-6, bounds.xMax - bounds.xMin)) * plotW;
  const yScale = (v: number) =>
    padT + ((bounds.yMax - v) / Math.max(1e-6, bounds.yMax - bounds.yMin)) * plotH;

  const invXScale = (svgX: number) =>
    bounds.xMin + ((svgX - padL) / plotW) * (bounds.xMax - bounds.xMin);

  // Sample curve dynamically for the CURRENT visible viewport so zooming in stays razor sharp!
  const curvePoints = useMemo(() => {
    const pts: Array<{ r: number; npv: number }> = [];
    const safeMin = Math.max(-96, bounds.xMin);
    const safeMax = Math.max(safeMin + 0.1, bounds.xMax);
    const count = 200;
    for (let k = 0; k <= count; k++) {
      const r = safeMin + (k / count) * (safeMax - safeMin);
      const npv = calculateNPV(r, analysis.flatFlows);
      if (isFinite(npv)) {
        pts.push({ r, npv });
      }
    }
    return pts;
  }, [bounds.xMin, bounds.xMax, analysis.flatFlows]);

  const linePath = useMemo(
    () =>
      curvePoints
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xScale(p.r).toFixed(2)} ${yScale(p.npv).toFixed(2)}`)
        .join(' '),
    [curvePoints, bounds]
  );

  const yZero = yScale(0);
  const yZeroClamped = Math.max(padT, Math.min(H - padB, yZero));
  const areaPath =
    curvePoints.length > 1
      ? `${linePath} L ${xScale(curvePoints[curvePoints.length - 1].r).toFixed(2)} ${yZeroClamped.toFixed(2)} L ${xScale(curvePoints[0].r).toFixed(2)} ${yZeroClamped.toFixed(2)} Z`
      : '';

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => bounds.xMin + f * (bounds.xMax - bounds.xMin));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => bounds.yMin + f * (bounds.yMax - bounds.yMin));

  // Zoom helper around normalized viewport point (0..1, 0..1)
  const applyZoom = (factor: number, normX = 0.5, normY = 0.5, base: ViewBounds = bounds) => {
    const spanX = base.xMax - base.xMin;
    const spanY = base.yMax - base.yMin;
    const autoSpanX = analysis.autoBounds.xMax - analysis.autoBounds.xMin;
    const autoSpanY = analysis.autoBounds.yMax - analysis.autoBounds.yMin;

    // Limit zoom between 15x in and 4x out
    const newSpanX = Math.max(autoSpanX / 15, Math.min(autoSpanX * 4, spanX * factor));
    const newSpanY = Math.max(autoSpanY / 15, Math.min(autoSpanY * 4, spanY * factor));

    const anchorX = base.xMin + normX * spanX;
    const anchorY = base.yMax - normY * spanY;

    let newXMin = anchorX - normX * newSpanX;
    let newXMax = newXMin + newSpanX;
    if (newXMin < -95) {
      newXMin = -95;
      newXMax = newXMin + newSpanX;
    }

    const newYMax = anchorY + normY * newSpanY;
    const newYMin = newYMax - newSpanY;

    setCustomBounds({ xMin: newXMin, xMax: newXMax, yMin: newYMin, yMax: newYMax });
  };

  // Convert client pointer to SVG coordinates
  const clientToSvg = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: padL, y: padT, normX: 0.5, normY: 0.5 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * W;
    const y = ((clientY - rect.top) / rect.height) * H;
    const normX = Math.max(0, Math.min(1, (x - padL) / plotW));
    const normY = Math.max(0, Math.min(1, (y - padT) / plotH));
    return { x, y, normX, normY };
  };

  // Pin a point when user taps/clicks on the chart (snaps to key points if close!)
  const handleSelectAtClient = (clientX: number, clientY: number) => {
    const { x, y } = clientToSvg(clientX, clientY);
    if (x < padL - 10 || x > W - padR + 10 || y < padT - 10 || y > H - padB + 10) return;

    // Check snap targets (IRR, current i%, i=0% max profit)
    const snapTargets: PinnedPoint[] = [
      {
        rate: analysis.currentRate,
        npv: analysis.currentNpv,
        label: 'ריבית נוכחית (i%)',
        accent: 'purple',
      },
      {
        rate: 0,
        npv: analysis.npvAtZero,
        label: 'רווח מקסימלי (i = 0%)',
        accent: 'emerald',
      },
    ];
    if (analysis.irr !== null) {
      snapTargets.unshift({
        rate: analysis.irr,
        npv: 0,
        label: 'נקודת IRR (NPV = 0)',
        accent: 'sky',
      });
    }

    for (const target of snapTargets) {
      const tx = xScale(target.rate);
      const ty = yScale(target.npv);
      const dist = Math.hypot(x - tx, y - ty);
      if (dist <= 20) {
        playKeyClick('func');
        setPinnedPoint(target);
        return;
      }
    }

    // Otherwise pin exact curve point at tapped X rate
    const clampedX = Math.max(padL, Math.min(W - padR, x));
    const r = Math.max(-95, invXScale(clampedX));
    const npv = calculateNPV(r, analysis.flatFlows);
    if (isFinite(npv)) {
      playKeyClick('num');
      setPinnedPoint({
        rate: r,
        npv,
        label: 'נקודה נבחרת על העקומה',
        accent: 'amber',
      });
    }
  };

  // Mouse handlers (Pan + Click-to-Pin + Hover)
  const onMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startBounds: { ...bounds },
    };
  };

  const onMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();

    if (dragRef.current?.active) {
      const dxPx = e.clientX - dragRef.current.startClientX;
      const dyPx = e.clientY - dragRef.current.startClientY;
      if (Math.hypot(dxPx, dyPx) > 5) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        const sb = dragRef.current.startBounds;
        const dxSvg = (dxPx / rect.width) * W;
        const dySvg = (dyPx / rect.height) * H;
        const dRate = (dxSvg / plotW) * (sb.xMax - sb.xMin);
        const dNpv = (dySvg / plotH) * (sb.yMax - sb.yMin);

        let nxMin = sb.xMin - dRate;
        let nxMax = sb.xMax - dRate;
        if (nxMin < -95) {
          const shift = -95 - nxMin;
          nxMin += shift;
          nxMax += shift;
        }
        setCustomBounds({
          xMin: nxMin,
          xMax: nxMax,
          yMin: sb.yMin + dNpv,
          yMax: sb.yMax + dNpv,
        });
        setHoverRate(null);
        return;
      }
    }

    const { x } = clientToSvg(e.clientX, e.clientY);
    if (x >= padL && x <= W - padR) {
      setHoverRate(Math.max(-95, invXScale(x)));
    } else {
      setHoverRate(null);
    }
  };

  const onMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragRef.current && !dragRef.current.moved) {
      handleSelectAtClient(e.clientX, e.clientY);
    }
    dragRef.current = null;
  };

  // Mouse Wheel Zoom
  const onWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const { normX, normY } = clientToSvg(e.clientX, e.clientY);
    const factor = e.deltaY < 0 ? 0.82 : 1.22;
    applyZoom(factor, normX, normY);
  };

  // Touch handlers (1-finger Tap-to-Pin / Pan + 2-finger Pinch-to-Zoom)
  const onTouchStart = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 2) {
      dragRef.current = null;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const mid = clientToSvg((t1.clientX + t2.clientX) / 2, (t1.clientY + t2.clientY) / 2);
      pinchRef.current = {
        startDist: Math.max(10, dist),
        startBounds: { ...bounds },
        midNormX: mid.normX,
        midNormY: mid.normY,
      };
    } else if (e.touches.length === 1) {
      pinchRef.current = null;
      const t = e.touches[0];
      dragRef.current = {
        active: true,
        moved: false,
        startClientX: t.clientX,
        startClientY: t.clientY,
        startBounds: { ...bounds },
      };
    }
  };

  const onTouchMove = (e: React.TouchEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();

    if (e.touches.length === 2 && pinchRef.current) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const factor = pinchRef.current.startDist / Math.max(10, dist);
      applyZoom(factor, pinchRef.current.midNormX, pinchRef.current.midNormY, pinchRef.current.startBounds);
      return;
    }

    if (e.touches.length === 1 && dragRef.current?.active) {
      const t = e.touches[0];
      const dxPx = t.clientX - dragRef.current.startClientX;
      const dyPx = t.clientY - dragRef.current.startClientY;
      if (Math.hypot(dxPx, dyPx) > 7) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        const sb = dragRef.current.startBounds;
        const dxSvg = (dxPx / rect.width) * W;
        const dySvg = (dyPx / rect.height) * H;
        const dRate = (dxSvg / plotW) * (sb.xMax - sb.xMin);
        const dNpv = (dySvg / plotH) * (sb.yMax - sb.yMin);

        let nxMin = sb.xMin - dRate;
        let nxMax = sb.xMax - dRate;
        if (nxMin < -95) {
          const shift = -95 - nxMin;
          nxMin += shift;
          nxMax += shift;
        }
        setCustomBounds({
          xMin: nxMin,
          xMax: nxMax,
          yMin: sb.yMin + dNpv,
          yMax: sb.yMax + dNpv,
        });
      }
    }
  };

  const onTouchEnd = (e: React.TouchEvent<SVGSVGElement>) => {
    if (e.touches.length === 0 && dragRef.current && !dragRef.current.moved) {
      handleSelectAtClient(dragRef.current.startClientX, dragRef.current.startClientY);
    }
    if (e.touches.length < 2) pinchRef.current = null;
    if (e.touches.length === 0) dragRef.current = null;
  };

  const handleCopyPoint = async (val: number) => {
    const str = formatCasioLCD(val);
    await copyNumberToClipboard(str);
    playKeyClick('solve');
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1500);
  };

  const hoverNpv = hoverRate !== null ? calculateNPV(hoverRate, analysis.flatFlows) : null;
  const yMaxProfit = yScale(analysis.maxProfit);
  const yMaxLoss = yScale(analysis.maxLoss);
  const xZeroAxis = xScale(0);

  const chartContent = (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-[120] bg-[#0b0d11] text-slate-100 flex flex-col gap-2 p-2.5 sm:p-4 h-[100dvh] w-screen overflow-hidden'
          : 'bg-zinc-950 rounded-2xl border border-zinc-800 p-3 sm:p-4 text-slate-100 space-y-2.5'
      }
      style={
        isFullscreen
          ? {
              paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
              paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
            }
          : undefined
      }
    >
      {/* Header + Zoom Toolbar */}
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
              זום אוטומטי לכל הנקודות • לחץ על כל נקודה לערכים • צביטה/גרירה לזום
            </p>
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1" dir="ltr">
          <button
            type="button"
            onClick={() => {
              playKeyClick('func');
              applyZoom(0.7);
            }}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 hover:text-white active:scale-95 transition-all"
            title="זום אין (Zoom In)"
          >
            <ZoomIn className="w-3.5 h-3.5 text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              playKeyClick('func');
              applyZoom(1.4);
            }}
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-200 hover:text-white active:scale-95 transition-all"
            title="זום אאוט (Zoom Out)"
          >
            <ZoomOut className="w-3.5 h-3.5 text-sky-400" />
          </button>

          <button
            type="button"
            onClick={() => {
              playKeyClick('func');
              setCustomBounds(null);
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold transition-all active:scale-95 ${
              isZoomedOrPanned
                ? 'bg-blue-600/25 border-blue-500 text-blue-300 hover:bg-blue-600/35'
                : 'bg-zinc-900 border-zinc-700/80 text-zinc-400 hover:text-zinc-200'
            }`}
            title="איפוס לזום אוטומטי מלא (Auto-Fit)"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{isZoomedOrPanned ? `Auto (${zoomPercent}%)` : 'Auto-Fit'}</span>
          </button>
        </div>
      </div>

      {/* Clickable Key Point Chips (Tap any chip to inspect & pin it on the graph!) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10.5px]">
        <button
          type="button"
          onClick={() => {
            playKeyClick('func');
            setPinnedPoint({
              rate: analysis.currentRate,
              npv: analysis.currentNpv,
              label: 'ריבית נוכחית (i%)',
              accent: 'purple',
            });
          }}
          className="text-right bg-zinc-900/90 hover:bg-zinc-800 border border-purple-500/30 rounded-xl px-2.5 py-1.5 transition-colors"
        >
          <div className="text-zinc-400 text-[9.5px]">ריבית נוכחית (i)</div>
          <div className="font-mono font-black text-purple-400" dir="ltr">
            {formatCasioLCD(analysis.currentRate)}%
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            playKeyClick('func');
            setPinnedPoint({
              rate: analysis.currentRate,
              npv: analysis.currentNpv,
              label: 'NPV בריבית הנוכחית',
              accent: 'purple',
            });
          }}
          className="text-right bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-800 rounded-xl px-2.5 py-1.5 transition-colors"
        >
          <div className="text-zinc-400 text-[9.5px]">NPV ב-i</div>
          <div
            className={`font-mono font-black ${analysis.currentNpv >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}
            dir="ltr"
          >
            {formatCasioLCD(analysis.currentNpv)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            if (analysis.irr === null) return;
            playKeyClick('func');
            setPinnedPoint({
              rate: analysis.irr,
              npv: 0,
              label: 'נקודת IRR (NPV = 0)',
              accent: 'sky',
            });
          }}
          className="text-right bg-zinc-900/90 hover:bg-zinc-800 border border-sky-500/30 rounded-xl px-2.5 py-1.5 transition-colors"
        >
          <div className="text-zinc-400 text-[9.5px]">תשואה פנימית (IRR)</div>
          <div className="font-mono font-black text-sky-400" dir="ltr">
            {analysis.irr !== null ? `${formatCasioLCD(analysis.irr)}%` : 'N/A'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            playKeyClick('func');
            setPinnedPoint({
              rate: 0,
              npv: analysis.npvAtZero,
              label: 'קו רווח מקסימלי (i = 0%)',
              accent: 'emerald',
            });
          }}
          className="text-right bg-emerald-950/30 hover:bg-emerald-950/50 border border-emerald-500/30 rounded-xl px-2.5 py-1.5 transition-colors"
        >
          <div className="text-emerald-300/80 text-[9.5px]">קו רווח מקסימלי</div>
          <div className="font-mono font-black text-emerald-400" dir="ltr">
            {formatCasioLCD(analysis.maxProfit)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            playKeyClick('func');
            setPinnedPoint({
              rate: bounds.xMax,
              npv: analysis.maxLoss,
              label: 'הפסד מקסימלי (אסימפטוטה CF0)',
              accent: 'rose',
            });
          }}
          className="text-right bg-rose-950/30 hover:bg-rose-950/50 border border-rose-500/40 border-dashed rounded-xl px-2.5 py-1.5 col-span-2 sm:col-span-1 transition-colors"
        >
          <div className="text-rose-300/80 text-[9.5px]">הפסד מקסימלי (מקווקו)</div>
          <div className="font-mono font-black text-rose-400" dir="ltr">
            {formatCasioLCD(analysis.maxLoss)}
          </div>
        </button>
      </div>

      {/* Pinned Point Inspector Bar OR Live Hover Readout */}
      {pinnedPoint ? (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-zinc-900 border border-amber-500/40 rounded-xl px-3 py-2 text-[11px] shadow">
          <div className="flex items-center gap-2">
            <Crosshair className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-bold text-white">{pinnedPoint.label}</span>
          </div>

          <div className="flex items-center gap-2.5 font-mono font-bold" dir="ltr">
            <span className="text-sky-300">i = {formatCasioLCD(pinnedPoint.rate)}%</span>
            <span className={pinnedPoint.npv >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              NPV = {formatCasioLCD(pinnedPoint.npv)}
            </span>
            {analysis.irr !== null && pinnedPoint.label !== 'נקודת IRR (NPV = 0)' && (
              <span className="text-zinc-400 text-[10px] hidden sm:inline">
                (ΔIRR: {formatCasioLCD(analysis.irr - pinnedPoint.rate)}%)
              </span>
            )}
            <button
              type="button"
              onClick={() => handleCopyPoint(pinnedPoint.npv)}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[10px] font-sans"
              title="העתק ערך NPV"
            >
              {copiedMsg ? (
                <Check className="w-3 h-3 text-emerald-400" />
              ) : (
                <Copy className="w-3 h-3 text-zinc-300" />
              )}
              <span>{copiedMsg ? 'הועתק' : 'העתק'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPinnedPoint(null)}
              className="p-0.5 text-zinc-500 hover:text-white"
              title="נקה בחירה"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between bg-zinc-900/70 border border-zinc-800/80 rounded-lg px-3 py-1.5 text-[11px]">
          {hoverRate !== null && hoverNpv !== null ? (
            <>
              <span className="text-zinc-300 font-semibold">תצוגה מקדימה (לחץ לנעילה):</span>
              <div className="flex items-center gap-3 font-mono font-bold" dir="ltr">
                <span className="text-sky-300">i = {hoverRate.toFixed(2)}%</span>
                <span className={hoverNpv >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                  NPV = {formatCasioLCD(hoverNpv)}
                </span>
              </div>
            </>
          ) : (
            <span className="text-zinc-400 text-[10.5px]">
              לחץ על כל נקודה בגרף (או על כרטיסייה למעלה) כדי לנעול ולהציג את הערך המדויק
            </span>
          )}
        </div>
      )}

      {/* Interactive SVG Plot with Clipping, Zoom, Pinch, Pan & Top-Right Fullscreen Button */}
      <div
        ref={plotBoxRef}
        dir="ltr"
        className={`relative w-full rounded-xl bg-[#0b0d11] border border-zinc-800/90 p-1 overflow-hidden ${
          isFullscreen ? 'flex-1 min-h-0' : ''
        }`}
      >
        {/* Top-Right Inside-Graph Fullscreen Toggle Button */}
        <button
          type="button"
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            playKeyClick('func');
            setIsFullscreen((f) => !f);
          }}
          className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 px-2 py-1.5 rounded-lg bg-zinc-900/90 hover:bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700/80 shadow-lg backdrop-blur-sm active:scale-95 transition-all"
          title={isFullscreen ? 'צמצם ממסך מלא' : 'הגדל גרף למסך מלא'}
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-[10px] font-bold">צמצם</span>
            </>
          ) : (
            <Maximize2 className="w-3.5 h-3.5 text-emerald-400" />
          )}
        </button>

        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className={`w-full block select-none cursor-grab active:cursor-grabbing ${
            isFullscreen ? 'h-full' : 'h-auto'
          }`}
          style={{ touchAction: 'none', direction: 'ltr' }}
          onMouseDown={onMouseDown}
          onMouseMove={onMouseMove}
          onMouseUp={onMouseUp}
          onMouseLeave={() => {
            setHoverRate(null);
            dragRef.current = null;
          }}
          onWheel={onWheel}
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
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
            <clipPath id="plotBoxClip">
              <rect x={padL} y={padT} width={plotW} height={plotH} />
            </clipPath>
            <clipPath id="clipAboveZero">
              <rect
                x={padL}
                y={padT}
                width={plotW}
                height={Math.max(0, yZeroClamped - padT)}
              />
            </clipPath>
            <clipPath id="clipBelowZero">
              <rect
                x={padL}
                y={yZeroClamped}
                width={plotW}
                height={Math.max(0, padT + plotH - yZeroClamped)}
              />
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
                  {formatRateTick(rateTick)}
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

          {/* Plot Border Frame */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="#3f3f46"
            strokeWidth="1"
          />

          {/* Everything inside plot area is clipped cleanly */}
          <g clipPath="url(#plotBoxClip)">
            {/* Zero Baseline (NPV = 0) */}
            {yZero >= padT && yZero <= H - padB && (
              <line
                x1={padL}
                y1={yZero}
                x2={W - padR}
                y2={yZero}
                stroke="#71717a"
                strokeWidth="1.5"
              />
            )}

            {/* Vertical i = 0% axis line */}
            {xZeroAxis >= padL && xZeroAxis <= W - padR && (
              <line
                x1={xZeroAxis}
                y1={padT}
                x2={xZeroAxis}
                y2={H - padB}
                stroke="#52525b"
                strokeWidth="1.4"
              />
            )}

            {/* Shaded Profit (>0) & Loss (<0) Areas */}
            {areaPath && (
              <>
                <path d={areaPath} fill="url(#npvProfitGrad)" clipPath="url(#clipAboveZero)" />
                <path d={areaPath} fill="url(#npvLossGrad)" clipPath="url(#clipBelowZero)" />
              </>
            )}

            {/* MAX PROFIT HORIZONTAL LINE (Solid Emerald) */}
            {yMaxProfit >= padT - 2 && yMaxProfit <= H - padB + 2 && (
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
                  x={padL + 10}
                  y={Math.max(padT + 2, yMaxProfit - 17)}
                  width={144}
                  height={15}
                  rx={4}
                  fill="#064e3b"
                  fillOpacity="0.94"
                  stroke="#10b981"
                  strokeWidth="0.7"
                />
                <text
                  x={padL + 82}
                  y={Math.max(padT + 2, yMaxProfit - 17) + 10.5}
                  textAnchor="middle"
                  fill="#6ee7b7"
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  MAX PROFIT: {formatCompactMoney(analysis.maxProfit)}
                </text>
              </g>
            )}

            {/* MAX LOSS DASHED HORIZONTAL LINE (Dashed Rose - CF0 Asymptote) */}
            {yMaxLoss >= padT - 2 && yMaxLoss <= H - padB + 2 && (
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
                  y={Math.min(H - padB - 17, yMaxLoss + 4)}
                  width={152}
                  height={15}
                  rx={4}
                  fill="#4c0519"
                  fillOpacity="0.94"
                  stroke="#f43f5e"
                  strokeWidth="0.7"
                  strokeDasharray="3 2"
                />
                <text
                  x={W - padR - 80}
                  y={Math.min(H - padB - 17, yMaxLoss + 4) + 10.5}
                  textAnchor="middle"
                  fill="#fda4af"
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  MAX LOSS (CF0): {formatCompactMoney(analysis.maxLoss)}
                </text>
              </g>
            )}

            {/* NPV Curve: Green above 0, Red below 0 */}
            {linePath && (
              <>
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
              </>
            )}

            {/* i=0% Max Profit Dot */}
            <circle
              cx={xScale(0)}
              cy={yScale(analysis.npvAtZero)}
              r="4.5"
              fill="#10b981"
              stroke="#ffffff"
              strokeWidth="1.5"
            />

            {/* IRR Marker */}
            {analysis.irr !== null && (
              <g>
                <line
                  x1={xScale(analysis.irr)}
                  y1={yZero}
                  x2={xScale(analysis.irr)}
                  y2={H - padB}
                  stroke="#38bdf8"
                  strokeWidth="1.3"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={xScale(analysis.irr)}
                  cy={yZero}
                  r="6"
                  fill="#0ea5e9"
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <rect
                  x={Math.min(W - padR - 92, Math.max(padL + 4, xScale(analysis.irr) - 44))}
                  y={Math.max(padT + 2, yZero - 25)}
                  width={88}
                  height={17}
                  rx={5}
                  fill="#0c4a6e"
                  stroke="#38bdf8"
                  strokeWidth="1"
                />
                <text
                  x={Math.min(W - padR - 48, Math.max(padL + 48, xScale(analysis.irr)))}
                  y={Math.max(padT + 2, yZero - 25) + 11.5}
                  textAnchor="middle"
                  fill="#e0f2fe"
                  fontSize="9.5"
                  fontWeight="bold"
                  fontFamily="monospace"
                >
                  IRR {analysis.irr.toFixed(2)}%
                </text>
              </g>
            )}

            {/* Current Rate i% & NPV(i) Marker */}
            <g>
              <line
                x1={xScale(analysis.currentRate)}
                y1={yScale(analysis.currentNpv)}
                x2={xScale(analysis.currentRate)}
                y2={H - padB}
                stroke="#c084fc"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <line
                x1={padL}
                y1={yScale(analysis.currentNpv)}
                x2={xScale(analysis.currentRate)}
                y2={yScale(analysis.currentNpv)}
                stroke="#c084fc"
                strokeWidth="1.3"
                strokeDasharray="3 3"
              />
              <circle
                cx={xScale(analysis.currentRate)}
                cy={yScale(analysis.currentNpv)}
                r="6.5"
                fill="#a855f7"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <rect
                x={Math.min(W - padR - 118, Math.max(padL + 4, xScale(analysis.currentRate) + 9))}
                y={Math.max(padT + 2, Math.min(H - padB - 20, yScale(analysis.currentNpv) - 9))}
                width={114}
                height={18}
                rx={5}
                fill="#3b0764"
                stroke="#c084fc"
                strokeWidth="1"
              />
              <text
                x={Math.min(W - padR - 61, Math.max(padL + 61, xScale(analysis.currentRate) + 66))}
                y={Math.max(padT + 2, Math.min(H - padB - 20, yScale(analysis.currentNpv) - 9)) + 12}
                textAnchor="middle"
                fill="#f3e8ff"
                fontSize="9.5"
                fontWeight="bold"
                fontFamily="monospace"
              >
                i={analysis.currentRate}% ({formatCompactMoney(analysis.currentNpv)})
              </text>
            </g>

            {/* Pinned Selected Point Crosshair */}
            {pinnedPoint && (
              <g>
                <line
                  x1={xScale(pinnedPoint.rate)}
                  y1={padT}
                  x2={xScale(pinnedPoint.rate)}
                  y2={H - padB}
                  stroke="#facc15"
                  strokeWidth="1.4"
                  strokeDasharray="4 2"
                />
                <line
                  x1={padL}
                  y1={yScale(pinnedPoint.npv)}
                  x2={W - padR}
                  y2={yScale(pinnedPoint.npv)}
                  stroke="#facc15"
                  strokeWidth="1.1"
                  strokeDasharray="4 2"
                  strokeOpacity="0.65"
                />
                <circle
                  cx={xScale(pinnedPoint.rate)}
                  cy={yScale(pinnedPoint.npv)}
                  r="7"
                  fill="#facc15"
                  stroke="#18181b"
                  strokeWidth="2.2"
                />
              </g>
            )}

            {/* Live Hover Preview Crosshair */}
            {hoverRate !== null && hoverNpv !== null && (
              <g>
                <line
                  x1={xScale(hoverRate)}
                  y1={padT}
                  x2={xScale(hoverRate)}
                  y2={H - padB}
                  stroke="#e4e4e7"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                  strokeOpacity="0.6"
                />
                <circle
                  cx={xScale(hoverRate)}
                  cy={yScale(hoverNpv)}
                  r="4.5"
                  fill="#ffffff"
                  stroke="#18181b"
                  strokeWidth="1.6"
                />
              </g>
            )}
          </g>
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
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
          נקודה נעולה בלחיצה
        </span>
      </div>
    </div>
  );

  if (isFullscreen && typeof document !== 'undefined') {
    return createPortal(chartContent, document.body);
  }

  return chartContent;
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
                Casio FC-200V • זום אוטומטי, זום אין/אאוט וערכי נקודות בלחיצה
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
