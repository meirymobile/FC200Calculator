import React, { useState, useRef, useEffect } from 'react';
import { formatCasioLCD } from '../utils/casioFormat';
import { triggerHaptic, playKeyClick } from '../utils/soundEffects';
import { copyNumberToClipboard, pasteNumberFromClipboard } from '../utils/clipboard';
import { STAT_TYPES, StatType, FxStatRow } from '../engine/fx991exStats';
import {
  DIST_TYPES,
  DistType,
  DistParamItem,
  FxMainMode,
  FxResultRow,
} from './Fx991EXScreen';
import {
  ChevronUp,
  Copy,
  Check,
  Sparkles,
  ClipboardPaste,
  Plus,
  Trash2,
  Table2,
} from 'lucide-react';

export type StatTouchTab = 'data' | 'results' | 'predict' | 'type';

interface Fx991EXTouchScreenProps {
  mainMode: FxMainMode;
  onSelectMainMode: (m: FxMainMode) => void;
  angleUnit: 'DEG' | 'RAD';
  useFreq: boolean;
  onToggleFreq: () => void;
  isShift: boolean;
  isAlpha: boolean;
  onCollapse: () => void;
  onOpenZTTables?: () => void;
  // CALC
  calcExpr: string;
  calcResult: string;
  calcHistory: Array<{ expr: string; result: string }>;
  onPasteIntoCalc: (val: string) => void;
  // STAT
  statTab: StatTouchTab;
  onSelectStatTab: (tab: StatTouchTab) => void;
  statType: StatType;
  onSelectStatType: (type: StatType) => void;
  statRows: FxStatRow[];
  activeRowIdx: number;
  activeCol: 'x' | 'y' | 'freq';
  isEditingCell: boolean;
  editBuffer: string;
  onSelectCell: (rowIdx: number, col: 'x' | 'y' | 'freq') => void;
  onPasteCell: (rowIdx: number, col: 'x' | 'y' | 'freq', val: string) => void;
  onAddRow: () => void;
  onDeleteRow: (rowIdx: number) => void;
  onLoadStatPreset: (preset: 'grades' | 'linear' | 'freq') => void;
  statResultRows: FxResultRow[];
  // STAT PREDICT
  predictMode: 'yhat' | 'xhat' | 'norm';
  onSelectPredictMode: (m: 'yhat' | 'xhat' | 'norm') => void;
  predictInput: string;
  onFocusPredictInput: () => void;
  onPastePredictInput: (val: string) => void;
  predictDetails: Array<{ label: string; value: string }>;
  // DIST
  distType: DistType;
  onSelectDistType: (dt: DistType) => void;
  distParams: DistParamItem[];
  distParamCursor: number;
  onSelectDistParam: (idx: number) => void;
  onPasteDistParam: (idx: number, val: string) => void;
  onSolveDist: () => void;
  distLiveResult: { label: string; value: string; error?: string };
}

export const Fx991EXTouchScreen: React.FC<Fx991EXTouchScreenProps> = ({
  mainMode,
  onSelectMainMode,
  angleUnit,
  useFreq,
  onToggleFreq,
  isShift,
  isAlpha,
  onCollapse,
  onOpenZTTables,
  calcExpr,
  calcResult,
  calcHistory,
  onPasteIntoCalc,
  statTab,
  onSelectStatTab,
  statType,
  onSelectStatType,
  statRows,
  activeRowIdx,
  activeCol,
  isEditingCell,
  editBuffer,
  onSelectCell,
  onPasteCell,
  onAddRow,
  onDeleteRow,
  onLoadStatPreset,
  statResultRows,
  predictMode,
  onSelectPredictMode,
  predictInput,
  onFocusPredictInput,
  onPastePredictInput,
  predictDetails,
  distType,
  onSelectDistType,
  distParams,
  distParamCursor,
  onSelectDistParam,
  onPasteDistParam,
  onSolveDist,
  distLiveResult,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPressRef = useRef(false);
  const touchStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage(msg);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 1800);
  };

  const handleCopy = async (val: string | number) => {
    const formatted = formatCasioLCD(val);
    triggerHaptic('solve');
    await copyNumberToClipboard(formatted);
    showToast(`✓ הועתק: ${formatted}`);
  };

  const handleGlobalPaste = async () => {
    const pasted = await pasteNumberFromClipboard();
    if (!pasted) {
      triggerHaptic('del');
      showToast('לוח ההעתקה ריק או ללא מספר');
      return;
    }
    triggerHaptic('solve');
    if (mainMode === 'CALC') {
      onPasteIntoCalc(pasted);
      showToast(`✓ הודבק: ${pasted}`);
    } else if (mainMode === 'DIST') {
      onPasteDistParam(distParamCursor, pasted);
      showToast(`✓ הודבק: ${pasted}`);
    } else if (mainMode === 'STAT') {
      if (statTab === 'predict') {
        onPastePredictInput(pasted);
      } else {
        onPasteCell(activeRowIdx, activeCol, pasted);
      }
      showToast(`✓ הודבק: ${pasted}`);
    }
  };

  const startLongPress = (e: React.TouchEvent | React.MouseEvent, val: string | number) => {
    isLongPressRef.current = false;
    if ('touches' in e && e.touches.length > 0) {
      touchStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    } else if ('clientX' in e) {
      touchStartRef.current = { x: e.clientX, y: e.clientY };
    }
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      isLongPressRef.current = true;
      handleCopy(val);
    }, 500);
  };

  const moveLongPress = (e: React.TouchEvent | React.MouseEvent) => {
    let cx = 0;
    let cy = 0;
    if ('touches' in e && e.touches.length > 0) {
      cx = e.touches[0].clientX;
      cy = e.touches[0].clientY;
    } else if ('clientX' in e) {
      cx = e.clientX;
      cy = e.clientY;
    }
    if (Math.abs(cx - touchStartRef.current.x) > 8 || Math.abs(cy - touchStartRef.current.y) > 8) {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }
  };

  const endLongPress = (onTap?: () => void) => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    if (!isLongPressRef.current && onTap) {
      onTap();
    }
    isLongPressRef.current = false;
  };

  const statTypeInfo = STAT_TYPES.find((t) => t.id === statType) || STAT_TYPES[0];

  return (
    <div
      dir="ltr"
      style={{ direction: 'ltr' }}
      className="relative w-full rounded-xl p-2.5 sm:p-3 bg-[#a9baab] shadow-[inset_0_3px_10px_rgba(0,0,0,0.7),inset_0_1px_2px_rgba(0,0,0,0.5),0_2px_6px_rgba(0,0,0,0.5)] border-2 border-[#121514] text-[#111c15] font-['Share_Tech_Mono',monospace] select-none flex flex-col flex-1 min-h-[345px] lg:flex-none lg:h-[380px] overflow-hidden"
    >
      {/* Subtle LCD dot-matrix overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.06] bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:2.5px_2.5px]"
        aria-hidden="true"
      />

      {/* Toast */}
      {toastMessage && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-30 bg-[#111c15] text-[#a9baab] px-3 py-1 rounded-full shadow-lg text-[11px] font-bold flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Mode Bar */}
      <div className="flex items-center justify-between border-b border-[#111c15]/20 pb-1.5 mb-1.5 shrink-0 gap-1">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'STAT', label: '6:STAT' },
              { id: 'DIST', label: '7:DIST' },
              { id: 'CALC', label: '1:CALC' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                playKeyClick('func');
                onSelectMainMode(m.id);
              }}
              className={`px-2 py-0.5 rounded text-[10px] font-black transition-all ${
                mainMode === m.id
                  ? 'bg-[#111c15] text-[#a9baab] shadow-sm'
                  : 'bg-[#111c15]/10 text-[#111c15] hover:bg-[#111c15]/20'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 text-[9.5px] font-bold">
          {isShift && <span className="bg-[#111c15] text-[#a9baab] px-1 rounded">S</span>}
          {isAlpha && <span className="bg-[#111c15] text-[#a9baab] px-1 rounded">A</span>}
          <span className="bg-[#111c15]/15 px-1.5 py-0.5 rounded flex items-center gap-0.5 text-[9px] font-black">
            <Sparkles className="w-2.5 h-2.5 text-amber-700" />
            TOUCH
          </span>
          <span>{angleUnit}</span>
        </div>
      </div>

      {/* ================== STAT MODE ================== */}
      {mainMode === 'STAT' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Sub-navigation bar */}
          <div className="flex items-center justify-between gap-1 mb-1.5 shrink-0">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'data', label: 'נתונים' },
                  { id: 'results', label: 'תוצאות' },
                  { id: 'predict', label: statTypeInfo.isTwoVar ? 'חיזוי ŷ/x̂' : 'Z / P,Q,R' },
                  { id: 'type', label: 'סוג' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    playKeyClick('func');
                    onSelectStatTab(t.id);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-all ${
                    statTab === t.id
                      ? 'bg-[#111c15] text-[#a9baab] border-[#111c15]'
                      : 'bg-[#111c15]/5 text-[#111c15] border-[#111c15]/25 hover:bg-[#111c15]/15'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                playKeyClick('func');
                onToggleFreq();
              }}
              className={`px-1.5 py-0.5 rounded text-[9px] font-black border ${
                useFreq
                  ? 'bg-[#111c15] text-emerald-300 border-[#111c15]'
                  : 'bg-[#111c15]/10 text-[#111c15]/70 border-[#111c15]/25'
              }`}
              title="הפעל/כבה עמודת שכיחות FREQ"
            >
              FREQ:{useFreq ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* STAT TAB: DATA TABLE */}
          {statTab === 'data' && (
            <div className="flex-1 flex flex-col overflow-hidden">
              {/* Quick sample buttons + Add Row */}
              <div className="flex items-center justify-between gap-1 mb-1 text-[9.5px] shrink-0">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onLoadStatPreset('grades');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#111c15]/10 hover:bg-[#111c15]/20 font-bold"
                  >
                    דוגמה: 1-Var
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onLoadStatPreset('linear');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#111c15]/10 hover:bg-[#111c15]/20 font-bold"
                  >
                    דוגמה: 2-Var
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onLoadStatPreset('freq');
                    }}
                    className="px-1.5 py-0.5 rounded bg-[#111c15]/10 hover:bg-[#111c15]/20 font-bold"
                  >
                    שכיחויות
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playKeyClick('func');
                    onAddRow();
                  }}
                  className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-[#111c15] text-[#a9baab] font-bold active:scale-95"
                >
                  <Plus className="w-3 h-3" />
                  <span>שורה</span>
                </button>
              </div>

              {/* Table Header */}
              <div
                className={`grid ${
                  statTypeInfo.isTwoVar
                    ? useFreq
                      ? 'grid-cols-[24px_1fr_1fr_54px_26px]'
                      : 'grid-cols-[24px_1fr_1fr_26px]'
                    : useFreq
                      ? 'grid-cols-[24px_1fr_64px_26px]'
                      : 'grid-cols-[24px_1fr_26px]'
                } gap-1 px-1.5 py-1 bg-[#111c15]/15 rounded-t text-[10px] font-black border-b border-[#111c15]/25 shrink-0`}
              >
                <span>#</span>
                <span className="text-right">x</span>
                {statTypeInfo.isTwoVar && <span className="text-right">y</span>}
                {useFreq && <span className="text-right">FREQ</span>}
                <span />
              </div>

              {/* Scrollable Rows */}
              <div
                className="flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-1 py-1 pr-0.5"
                style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
              >
                {statRows.map((row, idx) => (
                  <div
                    key={row.id}
                    className={`grid ${
                      statTypeInfo.isTwoVar
                        ? useFreq
                          ? 'grid-cols-[24px_1fr_1fr_54px_26px]'
                          : 'grid-cols-[24px_1fr_1fr_26px]'
                        : useFreq
                          ? 'grid-cols-[24px_1fr_64px_26px]'
                          : 'grid-cols-[24px_1fr_26px]'
                    } gap-1 items-center px-1.5 py-0.5 rounded border border-[#111c15]/15 bg-[#111c15]/5`}
                  >
                    <span className="text-[10px] font-bold opacity-65">{idx + 1}</span>

                    {/* X cell */}
                    <div
                      onTouchStart={(e) => startLongPress(e, row.x)}
                      onTouchMove={moveLongPress}
                      onTouchEnd={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'x'); })}
                      onMouseDown={(e) => startLongPress(e, row.x)}
                      onMouseMove={moveLongPress}
                      onMouseUp={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'x'); })}
                      className={`px-1.5 py-1 rounded text-right text-xs font-bold cursor-pointer truncate ${
                        activeRowIdx === idx && activeCol === 'x'
                          ? 'bg-[#111c15] text-[#a9baab] ring-1 ring-[#111c15]'
                          : 'bg-[#a9baab]/60 hover:bg-[#a9baab]'
                      }`}
                    >
                      {activeRowIdx === idx && activeCol === 'x' && isEditingCell ? (
                        <span>
                          {editBuffer || '0'}
                          <span className="inline-block w-1.5 h-3 bg-[#a9baab] ml-0.5 animate-pulse" />
                        </span>
                      ) : (
                        formatCasioLCD(row.x)
                      )}
                    </div>

                    {/* Y cell */}
                    {statTypeInfo.isTwoVar && (
                      <div
                        onTouchStart={(e) => startLongPress(e, row.y)}
                        onTouchMove={moveLongPress}
                        onTouchEnd={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'y'); })}
                        onMouseDown={(e) => startLongPress(e, row.y)}
                        onMouseMove={moveLongPress}
                        onMouseUp={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'y'); })}
                        className={`px-1.5 py-1 rounded text-right text-xs font-bold cursor-pointer truncate ${
                          activeRowIdx === idx && activeCol === 'y'
                            ? 'bg-[#111c15] text-[#a9baab] ring-1 ring-[#111c15]'
                            : 'bg-[#a9baab]/60 hover:bg-[#a9baab]'
                        }`}
                      >
                        {activeRowIdx === idx && activeCol === 'y' && isEditingCell ? (
                          <span>
                            {editBuffer || '0'}
                            <span className="inline-block w-1.5 h-3 bg-[#a9baab] ml-0.5 animate-pulse" />
                          </span>
                        ) : (
                          formatCasioLCD(row.y)
                        )}
                      </div>
                    )}

                    {/* FREQ cell */}
                    {useFreq && (
                      <div
                        onTouchStart={(e) => startLongPress(e, row.freq)}
                        onTouchMove={moveLongPress}
                        onTouchEnd={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'freq'); })}
                        onMouseDown={(e) => startLongPress(e, row.freq)}
                        onMouseMove={moveLongPress}
                        onMouseUp={() => endLongPress(() => { playKeyClick('func'); onSelectCell(idx, 'freq'); })}
                        className={`px-1.5 py-1 rounded text-right text-xs font-bold cursor-pointer truncate ${
                          activeRowIdx === idx && activeCol === 'freq'
                            ? 'bg-[#111c15] text-[#a9baab] ring-1 ring-[#111c15]'
                            : 'bg-[#a9baab]/60 hover:bg-[#a9baab]'
                        }`}
                      >
                        {activeRowIdx === idx && activeCol === 'freq' && isEditingCell ? (
                          <span>
                            {editBuffer || '1'}
                            <span className="inline-block w-1.5 h-3 bg-[#a9baab] ml-0.5 animate-pulse" />
                          </span>
                        ) : (
                          formatCasioLCD(row.freq)
                        )}
                      </div>
                    )}

                    {/* Delete row */}
                    <button
                      type="button"
                      onClick={() => {
                        playKeyClick('del');
                        onDeleteRow(idx);
                      }}
                      disabled={statRows.length <= 1}
                      className="p-1 text-[#111c15]/50 hover:text-red-900 disabled:opacity-20 flex justify-center"
                      title="מחק שורה"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAT TAB: RESULTS */}
          {statTab === 'results' && (
            <div
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-0.5"
              style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
            >
              <div className="text-[10px] font-bold bg-[#111c15]/10 px-2 py-1 rounded flex justify-between">
                <span>{statTypeInfo.label}</span>
                <span>החזק או הקש להעתקה</span>
              </div>
              {statResultRows.map((item) => (
                <div
                  key={item.label}
                  onTouchStart={(e) => startLongPress(e, item.value)}
                  onTouchMove={moveLongPress}
                  onTouchEnd={() => endLongPress(() => handleCopy(item.value))}
                  onMouseDown={(e) => startLongPress(e, item.value)}
                  onMouseMove={moveLongPress}
                  onMouseUp={() => endLongPress(() => handleCopy(item.value))}
                  className="flex items-center justify-between px-2 py-1.5 rounded bg-[#111c15]/5 hover:bg-[#111c15]/15 border border-[#111c15]/15 cursor-pointer active:scale-[0.99]"
                >
                  <span className="text-xs font-extrabold shrink-0">{item.label} =</span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    <span className="text-sm font-black tracking-tight">{item.value}</span>
                    <Copy className="w-3 h-3 opacity-60" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* STAT TAB: PREDICT / NORM DIST */}
          {statTab === 'predict' && (
            <div
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-2 pr-0.5"
              style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
            >
              {statTypeInfo.isTwoVar ? (
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onSelectPredictMode('yhat');
                    }}
                    className={`flex-1 py-1 rounded text-[10.5px] font-bold border ${
                      predictMode === 'yhat'
                        ? 'bg-[#111c15] text-[#a9baab] border-[#111c15]'
                        : 'bg-[#111c15]/10 border-[#111c15]/25'
                    }`}
                  >
                    חיזוי ŷ (הזן x)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onSelectPredictMode('xhat');
                    }}
                    className={`flex-1 py-1 rounded text-[10.5px] font-bold border ${
                      predictMode === 'xhat'
                        ? 'bg-[#111c15] text-[#a9baab] border-[#111c15]'
                        : 'bg-[#111c15]/10 border-[#111c15]/25'
                    }`}
                  >
                    חיזוי x̂ (הזן y)
                  </button>
                </div>
              ) : (
                <div className="text-[10.5px] font-bold bg-[#111c15]/10 px-2 py-1 rounded">
                  המרת ציון תקן t והסתברויות P(t), Q(t), R(t) לפי x̄ ו-σx
                </div>
              )}

              {/* Input Row */}
              <div
                onClick={() => {
                  playKeyClick('func');
                  onFocusPredictInput();
                }}
                className="p-2 rounded-lg bg-[#111c15] text-[#a9baab] flex items-center justify-between cursor-pointer"
              >
                <span className="text-sm font-extrabold">
                  {statTypeInfo.isTwoVar && predictMode === 'xhat' ? 'y =' : 'x ='}
                </span>
                <div className="flex items-center gap-1.5">
                  <span className="bg-[#a9baab] text-[#111c15] px-2.5 py-0.5 rounded text-sm font-black">
                    {predictInput || '0'}
                    <span className="inline-block w-1.5 h-3.5 bg-[#111c15] ml-0.5 animate-pulse" />
                  </span>
                </div>
              </div>

              {/* Output rows */}
              <div className="space-y-1">
                {predictDetails.map((d) => (
                  <div
                    key={d.label}
                    onClick={() => handleCopy(d.value)}
                    className="flex items-center justify-between px-2.5 py-1.5 rounded bg-[#111c15]/10 border border-[#111c15]/20 cursor-pointer hover:bg-[#111c15]/15"
                  >
                    <span className="text-xs font-extrabold">{d.label}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-black">{d.value}</span>
                      <Copy className="w-3 h-3 opacity-60" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* STAT TAB: SELECT TYPE */}
          {statTab === 'type' && (
            <div
              className="flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-0.5"
              style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
            >
              {STAT_TYPES.map((st) => {
                const active = st.id === statType;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      playKeyClick('func');
                      onSelectStatType(st.id);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg border flex items-center justify-between text-left transition-all ${
                      active
                        ? 'bg-[#111c15] text-[#a9baab] border-[#111c15] font-bold shadow'
                        : 'bg-[#111c15]/5 hover:bg-[#111c15]/15 text-[#111c15] border-[#111c15]/20'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold">
                        {st.code}: {st.label}
                      </div>
                      <div className="text-[9.5px] opacity-75">{st.hebrewLabel}</div>
                    </div>
                    <span className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-black/10">
                      {st.isTwoVar ? '2-Var' : '1-Var'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================== DIST MODE ================== */}
      {mainMode === 'DIST' && (
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* 7 Distribution pills */}
          <div className="flex flex-wrap gap-1 mb-1.5 shrink-0">
            {DIST_TYPES.map((dt) => (
              <button
                key={dt.id}
                type="button"
                onClick={() => {
                  playKeyClick('func');
                  onSelectDistType(dt.id);
                }}
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border transition-all ${
                  distType === dt.id
                    ? 'bg-[#111c15] text-[#a9baab] border-[#111c15]'
                    : 'bg-[#111c15]/5 text-[#111c15] border-[#111c15]/20 hover:bg-[#111c15]/15'
                }`}
              >
                {dt.code}:{dt.label.replace('Inverse ', 'Inv ').replace('Binomial ', 'Bin ').replace('Poisson ', 'Pois ').replace('Normal ', 'Norm ')}
              </button>
            ))}
          </div>

          {/* Parameter inputs */}
          <div
            className="flex-1 overflow-y-auto overscroll-contain touch-pan-y space-y-1 pr-0.5"
            style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
          >
            {distParams.map((param, idx) => {
              const active = idx === distParamCursor;
              return (
                <div
                  key={param.key}
                  onTouchStart={(e) => startLongPress(e, param.value)}
                  onTouchMove={moveLongPress}
                  onTouchEnd={() => endLongPress(() => { playKeyClick('func'); onSelectDistParam(idx); })}
                  onMouseDown={(e) => startLongPress(e, param.value)}
                  onMouseMove={moveLongPress}
                  onMouseUp={() => endLongPress(() => { playKeyClick('func'); onSelectDistParam(idx); })}
                  className={`px-2 py-1.5 rounded-lg border flex items-center justify-between cursor-pointer ${
                    active
                      ? 'bg-[#111c15] text-[#a9baab] border-[#111c15] shadow'
                      : 'bg-[#111c15]/5 hover:bg-[#111c15]/10 border-[#111c15]/20'
                  }`}
                >
                  <span className="text-xs font-extrabold shrink-0">{param.label} =</span>
                  <div className="flex items-center gap-1.5 ml-auto">
                    {active && isEditingCell ? (
                      <span className="bg-[#a9baab] text-[#111c15] px-2 py-0.5 rounded text-sm font-black">
                        {editBuffer || '0'}
                        <span className="inline-block w-1.5 h-3.5 bg-[#111c15] ml-0.5 animate-pulse" />
                      </span>
                    ) : (
                      <span className="text-sm font-bold">{formatCasioLCD(param.value)}</span>
                    )}
                    <button
                      type="button"
                      onClick={async (e) => {
                        e.stopPropagation();
                        const pasted = await pasteNumberFromClipboard();
                        if (pasted) {
                          triggerHaptic('solve');
                          onPasteDistParam(idx, pasted);
                          showToast(`✓ הודבק: ${pasted}`);
                        } else {
                          showToast('לוח ההעתקה ריק');
                        }
                      }}
                      className="p-0.5 opacity-70 hover:opacity-100"
                      title="הדבק לפרמטר"
                    >
                      <ClipboardPaste className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}

            {/* Live Computed Result Box */}
            <div
              onClick={() => {
                if (!distLiveResult.error) handleCopy(distLiveResult.value);
              }}
              className="mt-1.5 p-2 rounded-lg bg-[#111c15]/15 border-2 border-[#111c15]/35 flex items-center justify-between cursor-pointer active:scale-[0.99]"
            >
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    playKeyClick('solve');
                    onSolveDist();
                  }}
                  className="px-2 py-0.5 rounded bg-[#3b6cb7] text-white text-[10px] font-black shadow-sm"
                >
                  CALC =
                </button>
                <span className="text-xs font-black">{distLiveResult.label}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-black tracking-tight">
                  {distLiveResult.error ? distLiveResult.error : distLiveResult.value}
                </span>
                {!distLiveResult.error && <Copy className="w-3.5 h-3.5 opacity-70" />}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================== CALC MODE ================== */}
      {mainMode === 'CALC' && (
        <div
          className="flex-1 overflow-y-auto overscroll-contain touch-pan-y flex flex-col justify-between pr-0.5"
          style={{ overscrollBehavior: 'contain', WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
        >
          <div className="space-y-1 py-0.5">
            <div className="text-[10px] opacity-70 border-b border-[#111c15]/15 pb-0.5 flex justify-between">
              <span>היסטוריית חישובים (הקש להעתקה)</span>
              <span>CALC</span>
            </div>
            {calcHistory.length === 0 ? (
              <div className="text-center py-6 text-xs opacity-50 italic">
                הקלד ביטוי מדעי ולחץ =
              </div>
            ) : (
              calcHistory.slice(-5).map((h, i) => (
                <div
                  key={i}
                  onClick={() => handleCopy(h.result)}
                  className="p-1.5 rounded bg-[#111c15]/5 hover:bg-[#111c15]/15 border border-[#111c15]/15 cursor-pointer flex flex-col items-end"
                >
                  <div className="text-[11px] opacity-75 w-full text-left truncate">{h.expr}</div>
                  <div className="text-sm font-black">= {formatCasioLCD(h.result)}</div>
                </div>
              ))
            )}
          </div>

          <div className="border-t-2 border-[#111c15]/30 pt-1.5 bg-[#111c15]/5 px-2 py-1 rounded-lg">
            <div className="text-xs font-semibold opacity-80 truncate">{calcExpr || '0'}</div>
            <div className="text-xl font-black text-right flex items-center justify-end gap-1.5">
              <span>{formatCasioLCD(calcResult || '0')}</span>
              <button
                type="button"
                onClick={() => handleCopy(calcResult || '0')}
                className="p-1 opacity-70 hover:opacity-100"
                title="העתק תוצאה"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Control Bar */}
      <div className="mt-1.5 pt-1.5 border-t border-[#111c15]/20 flex items-center justify-between gap-1 text-[10px] shrink-0">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleGlobalPaste}
            className="flex items-center gap-1 px-2 py-1 rounded-full bg-[#111c15]/10 hover:bg-[#111c15]/20 text-[#111c15] font-bold border border-[#111c15]/30 active:scale-95"
          >
            <ClipboardPaste className="w-3 h-3" />
            <span>הדבק</span>
          </button>

          {onOpenZTTables && (
            <button
              type="button"
              onClick={() => {
                playKeyClick('solve');
                onOpenZTTables();
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-800 hover:bg-sky-900 text-white font-bold shadow active:scale-95 border border-sky-950/40"
              title="פתח טבלאות Z ו-t אינטראקטיביות"
            >
              <Table2 className="w-3 h-3 text-sky-300" />
              <span>טבלאות Z / t</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            playKeyClick('func');
            onCollapse();
          }}
          className="flex items-center gap-1 px-3 py-1 rounded-full bg-[#111c15] text-[#a9baab] hover:bg-black hover:text-white font-bold shadow active:scale-95"
        >
          <ChevronUp className="w-3 h-3 text-emerald-400" />
          <span>צמצום מסך</span>
        </button>
      </div>
    </div>
  );
};
