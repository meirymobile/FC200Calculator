import React from 'react';
import { formatCasioLCD } from '../utils/casioFormat';
import { STAT_TYPES, StatType, FxStatRow } from '../engine/fx991exStats';

export type FxMainMode = 'CALC' | 'STAT' | 'DIST';

export type FxSubScreen =
  | 'MENU'
  | 'CALC_MAIN'
  | 'STAT_TYPE_SELECT'
  | 'STAT_DATA'
  | 'STAT_OPTN'
  | 'STAT_RESULT'
  | 'STAT_PREDICT'
  | 'DIST_SELECT'
  | 'DIST_PARAMS';

export type DistType =
  | 'normal_pd'
  | 'normal_cd'
  | 'inv_normal'
  | 'binom_pd'
  | 'binom_cd'
  | 'poisson_pd'
  | 'poisson_cd';

export interface DistTypeInfo {
  id: DistType;
  code: number;
  label: string;
  hebrew: string;
}

export const DIST_TYPES: DistTypeInfo[] = [
  { id: 'normal_pd', code: 1, label: 'Normal PD', hebrew: 'נורמלית נקודתית (PD)' },
  { id: 'normal_cd', code: 2, label: 'Normal CD', hebrew: 'נורמלית מצטברת (CD)' },
  { id: 'inv_normal', code: 3, label: 'Inverse Normal', hebrew: 'נורמלית הפוכה (Inv)' },
  { id: 'binom_pd', code: 4, label: 'Binomial PD', hebrew: 'בינומית נקודתית (PD)' },
  { id: 'binom_cd', code: 5, label: 'Binomial CD', hebrew: 'בינומית מצטברת (CD)' },
  { id: 'poisson_pd', code: 6, label: 'Poisson PD', hebrew: 'פואסון נקודתית (PD)' },
  { id: 'poisson_cd', code: 7, label: 'Poisson CD', hebrew: 'פואסון מצטברת (CD)' },
];

export interface FxResultRow {
  label: string;
  value: string;
  raw?: number;
}

export interface DistParamItem {
  key: string;
  label: string;
  value: string;
}

interface Fx991EXScreenProps {
  isPoweredOn: boolean;
  mainMode: FxMainMode;
  subScreen: FxSubScreen;
  isShift: boolean;
  isAlpha: boolean;
  angleUnit: 'DEG' | 'RAD';
  useFreq: boolean;
  hasMemory: boolean;
  statusMessage?: string;
  // MENU
  menuCursor: number;
  // CALC
  calcExpr: string;
  calcResult: string;
  calcFraction: string | null;
  showFraction: boolean;
  // STAT
  statType: StatType;
  statTypeCursor: number;
  statRows: FxStatRow[];
  activeRowIdx: number;
  activeCol: 'x' | 'y' | 'freq';
  isEditingCell: boolean;
  editBuffer: string;
  statOptnCursor: number;
  statResultRows: FxResultRow[];
  statResultCursor: number;
  // STAT PREDICT
  predictMode: 'yhat' | 'xhat' | 'norm';
  predictInput: string;
  predictOutput: string;
  // DIST
  distType: DistType;
  distSelectCursor: number;
  distParams: DistParamItem[];
  distParamCursor: number;
  distResult: string | null;
  distError: string | null;
}

export const Fx991EXScreen: React.FC<Fx991EXScreenProps> = ({
  isPoweredOn,
  mainMode,
  subScreen,
  isShift,
  isAlpha,
  angleUnit,
  useFreq,
  hasMemory,
  statusMessage,
  menuCursor,
  calcExpr,
  calcResult,
  calcFraction,
  showFraction,
  statType,
  statTypeCursor,
  statRows,
  activeRowIdx,
  activeCol,
  isEditingCell,
  editBuffer,
  statOptnCursor,
  statResultRows,
  statResultCursor,
  predictMode,
  predictInput,
  predictOutput,
  distType,
  distSelectCursor,
  distParams,
  distParamCursor,
  distResult,
  distError,
}) => {
  if (!isPoweredOn) {
    return (
      <div
        dir="ltr"
        style={{ direction: 'ltr' }}
        className="relative w-full rounded-md p-3 sm:p-3.5 bg-[#2a302d] shadow-[inset_0_3px_10px_rgba(0,0,0,0.85)] border-2 border-[#111314] text-[#454f49] font-['Share_Tech_Mono',monospace] select-none overflow-hidden h-[112px] sm:h-[124px] flex items-center justify-center"
      >
        <div className="text-[11px] font-bold tracking-widest uppercase opacity-30">
          CASIO fx-991EX • OFF (PRESS ON)
        </div>
      </div>
    );
  }

  const statTypeInfo = STAT_TYPES.find((t) => t.id === statType) || STAT_TYPES[0];
  const distInfo = DIST_TYPES.find((d) => d.id === distType) || DIST_TYPES[0];

  const menuOptions = [
    { code: 1, title: '1:Calculate', icon: '＋−×÷' },
    { code: 6, title: '6:Statistics', icon: 'Σ x̄ σ' },
    { code: 7, title: '7:Distribution', icon: 'N·B·P' },
  ];

  const optnItems = statTypeInfo.isTwoVar
    ? [
        '1: Select Type',
        '2: 2-Variable Calc',
        '3: Regression Calc',
        '4: Data Table',
        '5: Predict ŷ / x̂',
        `6: Frequency: ${useFreq ? 'ON' : 'OFF'}`,
      ]
    : [
        '1: Select Type',
        '2: 1-Variable Calc',
        '3: Data Table',
        '4: Norm Dist P/Q/R',
        `5: Frequency: ${useFreq ? 'ON' : 'OFF'}`,
      ];

  // Helper to show a 3-row window for scrollable LCD lists
  const getWindow = <T,>(items: T[], cursor: number, size = 3) => {
    const start = Math.max(0, Math.min(cursor - Math.floor(size / 2), Math.max(0, items.length - size)));
    return { start, slice: items.slice(start, start + size) };
  };

  return (
    <div
      dir="ltr"
      style={{ direction: 'ltr' }}
      className="relative w-full rounded-md p-2.5 sm:p-3 bg-[#a9baab] shadow-[inset_0_3px_10px_rgba(0,0,0,0.6),inset_0_1px_2px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.14)] border-2 border-[#121514] text-[#111c15] font-['Share_Tech_Mono',monospace] select-none overflow-hidden h-[112px] sm:h-[124px] flex flex-col justify-between"
    >
      {/* ClassWiz High-Res Dot Matrix Pixel Overlay */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.06] bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:2.5px_2.5px]"
        aria-hidden="true"
      />

      {/* Top Annunciator Bar */}
      <div className="flex items-center justify-between text-[9.5px] sm:text-[10px] font-bold tracking-wider border-b border-[#111c15]/20 pb-0.5 shrink-0">
        <div className="flex items-center gap-1.5">
          <span className={`px-1 rounded-[2px] ${isShift ? 'bg-[#111c15] text-[#a9baab]' : 'text-[#111c15]/25'}`}>
            S
          </span>
          <span className={`px-1 rounded-[2px] ${isAlpha ? 'bg-[#111c15] text-[#a9baab]' : 'text-[#111c15]/25'}`}>
            A
          </span>
          <span className={`px-1 rounded-[2px] ${hasMemory ? 'bg-[#111c15] text-[#a9baab]' : 'text-[#111c15]/25'}`}>
            M
          </span>
          <span className="bg-[#111c15]/15 px-1.5 rounded-[2px] font-extrabold text-[#111c15]">
            {mainMode === 'STAT' ? `STAT:${statType === '1-var' ? '1V' : 'REG'}` : mainMode}
          </span>
          {mainMode === 'STAT' && useFreq && (
            <span className="bg-[#111c15] text-[#a9baab] px-1 rounded-[2px] text-[8.5px]">FREQ</span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          {statusMessage && (
            <span className="text-[8.5px] bg-[#111c15]/15 px-1 rounded truncate max-w-[110px]">
              {statusMessage}
            </span>
          )}
          <span className="font-extrabold">{angleUnit === 'DEG' ? 'D' : 'R'}</span>
          <span className="text-[8.5px] opacity-75">Math▲▼</span>
        </div>
      </div>

      {/* Main High-Res LCD Content Area */}
      <div className="flex-1 flex flex-col justify-center overflow-hidden pt-0.5">
        {subScreen === 'MENU' && (
          <div className="grid grid-cols-3 gap-1.5 h-full items-center">
            {menuOptions.map((m, idx) => {
              const active = idx === menuCursor;
              return (
                <div
                  key={m.code}
                  className={`rounded p-1.5 flex flex-col items-center justify-center border transition-all ${
                    active
                      ? 'bg-[#111c15] text-[#a9baab] border-[#111c15] shadow-sm'
                      : 'bg-[#111c15]/5 text-[#111c15] border-[#111c15]/25'
                  }`}
                >
                  <div className="text-[11px] font-black tracking-tight">{m.icon}</div>
                  <div className="text-[8.5px] font-bold mt-0.5 truncate">{m.title}</div>
                </div>
              );
            })}
          </div>
        )}

        {subScreen === 'CALC_MAIN' && (
          <div className="flex flex-col justify-between h-full">
            <div className="text-xs sm:text-sm font-semibold truncate text-left border-b border-dashed border-[#111c15]/15 pb-0.5">
              {calcExpr || '0'}
            </div>
            <div className="text-xl sm:text-2xl font-black text-right tracking-tight leading-none py-0.5 truncate">
              {showFraction && calcFraction ? calcFraction : formatCasioLCD(calcResult)}
            </div>
          </div>
        )}

        {subScreen === 'STAT_TYPE_SELECT' && (() => {
          const { start, slice } = getWindow(STAT_TYPES, statTypeCursor, 3);
          return (
            <div className="space-y-0.5 text-[11px] leading-tight">
              {slice.map((st, idx) => {
                const realIdx = start + idx;
                const active = realIdx === statTypeCursor;
                return (
                  <div
                    key={st.id}
                    className={`flex items-center justify-between px-1.5 py-0.5 rounded-[2px] ${
                      active ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                    }`}
                  >
                    <span>
                      {st.code}: {st.label}
                    </span>
                    <span className="text-[9px] opacity-75">{st.isTwoVar ? '2-Var' : '1-Var'}</span>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {subScreen === 'STAT_DATA' && (() => {
          const { start, slice } = getWindow(statRows, activeRowIdx, 2);
          return (
            <div className="flex flex-col h-full justify-between text-[10.5px]">
              {/* Header */}
              <div
                className={`grid ${
                  statTypeInfo.isTwoVar
                    ? useFreq
                      ? 'grid-cols-4'
                      : 'grid-cols-3'
                    : useFreq
                      ? 'grid-cols-3'
                      : 'grid-cols-2'
                } bg-[#111c15]/15 px-1 font-bold text-[9.5px] border-b border-[#111c15]/25`}
              >
                <span>#</span>
                <span className="text-right">x</span>
                {statTypeInfo.isTwoVar && <span className="text-right">y</span>}
                {useFreq && <span className="text-right">FREQ</span>}
              </div>
              {/* Rows */}
              <div className="space-y-0.5">
                {slice.map((row, idx) => {
                  const rIdx = start + idx;
                  const isRow = rIdx === activeRowIdx;
                  return (
                    <div
                      key={row.id}
                      className={`grid ${
                        statTypeInfo.isTwoVar
                          ? useFreq
                            ? 'grid-cols-4'
                            : 'grid-cols-3'
                          : useFreq
                            ? 'grid-cols-3'
                            : 'grid-cols-2'
                      } px-1 items-center`}
                    >
                      <span className="text-[9.5px] opacity-70">{rIdx + 1}</span>
                      <span
                        className={`text-right px-1 rounded-[2px] truncate ${
                          isRow && activeCol === 'x' ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                        }`}
                      >
                        {isRow && activeCol === 'x' && isEditingCell ? editBuffer : formatCasioLCD(row.x)}
                      </span>
                      {statTypeInfo.isTwoVar && (
                        <span
                          className={`text-right px-1 rounded-[2px] truncate ${
                            isRow && activeCol === 'y' ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                          }`}
                        >
                          {isRow && activeCol === 'y' && isEditingCell ? editBuffer : formatCasioLCD(row.y)}
                        </span>
                      )}
                      {useFreq && (
                        <span
                          className={`text-right px-1 rounded-[2px] truncate ${
                            isRow && activeCol === 'freq' ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                          }`}
                        >
                          {isRow && activeCol === 'freq' && isEditingCell ? editBuffer : formatCasioLCD(row.freq)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="text-[8.5px] opacity-70 flex justify-between border-t border-[#111c15]/15 pt-0.5">
                <span>{statTypeInfo.label} (n={statRows.length})</span>
                <span>OPTN:Calc • =:Edit</span>
              </div>
            </div>
          );
        })()}

        {subScreen === 'STAT_OPTN' && (() => {
          const { start, slice } = getWindow(optnItems, statOptnCursor, 3);
          return (
            <div className="space-y-0.5 text-[11px] leading-tight">
              {slice.map((label, idx) => {
                const realIdx = start + idx;
                const active = realIdx === statOptnCursor;
                return (
                  <div
                    key={label}
                    className={`px-1.5 py-0.5 rounded-[2px] truncate ${
                      active ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                    }`}
                  >
                    {label}
                  </div>
                );
              })}
            </div>
          );
        })()}

        {subScreen === 'STAT_RESULT' && (() => {
          const { start, slice } = getWindow(statResultRows, statResultCursor, 3);
          return (
            <div className="space-y-0.5 text-[11.5px] leading-tight">
              {slice.map((item, idx) => {
                const realIdx = start + idx;
                const active = realIdx === statResultCursor;
                return (
                  <div
                    key={item.label}
                    className={`flex items-center justify-between px-1.5 py-0.5 rounded-[2px] ${
                      active ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                    }`}
                  >
                    <span className="shrink-0 mr-2">{item.label} =</span>
                    <span className="truncate text-right font-bold">{item.value}</span>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {subScreen === 'STAT_PREDICT' && (
          <div className="flex flex-col justify-between h-full text-[11px]">
            <div className="flex items-center justify-between border-b border-[#111c15]/20 pb-0.5">
              <span className="font-bold">
                {predictMode === 'yhat'
                  ? 'Predict ŷ from x'
                  : predictMode === 'xhat'
                    ? 'Predict x̂ from y'
                    : 'Norm Dist P/Q/R(t)'}
              </span>
              <span className="text-[9px] opacity-75">▲▼ Switch</span>
            </div>
            <div className="flex items-center justify-between">
              <span>{predictMode === 'xhat' ? 'y =' : 'x ='}</span>
              <span className="bg-[#111c15] text-[#a9baab] px-1.5 rounded-[2px] font-bold">
                {predictInput || '0'}
              </span>
            </div>
            <div className="text-right font-black text-sm truncate">{predictOutput}</div>
          </div>
        )}

        {subScreen === 'DIST_SELECT' && (() => {
          const { start, slice } = getWindow(DIST_TYPES, distSelectCursor, 3);
          return (
            <div className="space-y-0.5 text-[11px] leading-tight">
              {slice.map((dt, idx) => {
                const realIdx = start + idx;
                const active = realIdx === distSelectCursor;
                return (
                  <div
                    key={dt.id}
                    className={`flex items-center justify-between px-1.5 py-0.5 rounded-[2px] ${
                      active ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                    }`}
                  >
                    <span>
                      {dt.code}: {dt.label}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {subScreen === 'DIST_PARAMS' && (() => {
          if (distResult !== null || distError !== null) {
            return (
              <div className="flex flex-col justify-between h-full">
                <div className="text-[10.5px] font-bold border-b border-[#111c15]/20 pb-0.5 flex justify-between">
                  <span>{distInfo.label}</span>
                  <span className="text-[9px] opacity-75">= : Back</span>
                </div>
                {distError ? (
                  <div className="text-sm font-black text-center">{distError}</div>
                ) : (
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs font-bold">{distType === 'inv_normal' ? 'x =' : 'p ='}</span>
                    <span className="text-xl sm:text-2xl font-black tracking-tight truncate">
                      {formatCasioLCD(distResult)}
                    </span>
                  </div>
                )}
              </div>
            );
          }

          const { start, slice } = getWindow(distParams, distParamCursor, 3);
          return (
            <div className="space-y-0.5 text-[11px] leading-tight">
              {slice.map((p, idx) => {
                const realIdx = start + idx;
                const active = realIdx === distParamCursor;
                return (
                  <div
                    key={p.key}
                    className={`flex items-center justify-between px-1.5 py-0.5 rounded-[2px] ${
                      active ? 'bg-[#111c15] text-[#a9baab] font-bold' : ''
                    }`}
                  >
                    <span className="shrink-0 mr-2">{p.label} :</span>
                    <span className="truncate text-right font-bold">
                      {active && isEditingCell ? `${editBuffer}_` : formatCasioLCD(p.value)}
                    </span>
                  </div>
                );
              })}
            </div>
          );
        })()}
      </div>
    </div>
  );
};
