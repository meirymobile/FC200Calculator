import React, { useState, useEffect, useMemo } from 'react';
import { DpadNavigation } from './DpadNavigation';
import {
  Fx991EXScreen,
  FxMainMode,
  FxSubScreen,
  DistType,
  DIST_TYPES,
  DistParamItem,
  FxResultRow,
} from './Fx991EXScreen';
import { Fx991EXTouchScreen, StatTouchTab } from './Fx991EXTouchScreen';
import {
  STAT_TYPES,
  StatType,
  FxStatRow,
  calculateFx1Var,
  calc1VarNormDist,
  calculateFx2Var,
  predictYHat,
  predictXHat,
} from '../engine/fx991exStats';
import {
  normalPD,
  normalCD,
  inverseNormal,
  binomialPD,
  binomialCD,
  poissonPD,
  poissonCD,
  decimalToFraction,
} from '../engine/fx991exDist';
import { evaluateMathExpression } from '../engine/mathEvaluator';
import { formatCasioLCD } from '../utils/casioFormat';
import { playKeyClick, toggleSound, isSoundEnabled } from '../utils/soundEffects';
import { requestWakeLock, releaseWakeLock } from '../utils/wakeLock';
import { copyNumberToClipboard, pasteNumberFromClipboard } from '../utils/clipboard';
import {
  Volume2,
  VolumeX,
  Settings,
  ChevronDown,
  Power,
  ClipboardPaste,
  ArrowLeftRight,
  Table2,
} from 'lucide-react';
import { ZTTableModal } from './ZTTableModal';

interface CasioFX991EXProps {
  onOpenSettings?: () => void;
  onSwitchCalculator?: () => void;
}

const DEFAULT_STAT_ROWS: FxStatRow[] = [
  { id: 'r1', x: 78, y: 12, freq: 1 },
  { id: 'r2', x: 84, y: 15, freq: 1 },
  { id: 'r3', x: 91, y: 20, freq: 1 },
  { id: 'r4', x: 88, y: 18, freq: 1 },
  { id: 'r5', x: 95, y: 22, freq: 1 },
];

export const CasioFX991EX: React.FC<CasioFX991EXProps> = ({
  onOpenSettings,
  onSwitchCalculator,
}) => {
  // Power & UI states
  const [isPoweredOn, setIsPoweredOn] = useState(true);
  const [isScreenExpanded, setIsScreenExpanded] = useState(false);
  const [isZTTablesOpen, setIsZTTablesOpen] = useState(false);
  const [soundOn, setSoundOn] = useState(isSoundEnabled());
  const [statusMessage, setStatusMessage] = useState('');

  // Modifiers & Settings
  const [isShift, setIsShift] = useState(false);
  const [isAlpha, setIsAlpha] = useState(false);
  const [angleUnit, setAngleUnit] = useState<'DEG' | 'RAD'>('DEG');
  const [useFreq, setUseFreq] = useState(false);
  const [memory, setMemory] = useState<Record<string, number>>({
    A: 0, B: 0, C: 0, D: 0, E: 0, F: 0, X: 0, Y: 0, M: 0,
  });
  const [isStoreMode, setIsStoreMode] = useState(false);
  const [isRecallMode, setIsRecallMode] = useState(false);

  // Navigation modes
  const [mainMode, setMainMode] = useState<FxMainMode>('STAT');
  const [subScreen, setSubScreen] = useState<FxSubScreen>('STAT_DATA');
  const [menuCursor, setMenuCursor] = useState(1); // 0=CALC, 1=STAT, 2=DIST

  // CALC Mode
  const [calcExpr, setCalcExpr] = useState('');
  const [calcResult, setCalcResult] = useState('0');
  const [calcAns, setCalcAns] = useState(0);
  const [calcFraction, setCalcFraction] = useState<string | null>(null);
  const [showFraction, setShowFraction] = useState(false);
  const [calcHistory, setCalcHistory] = useState<Array<{ expr: string; result: string }>>([]);

  // STAT Mode
  const [statType, setStatType] = useState<StatType>('1-var');
  const [statTypeCursor, setStatTypeCursor] = useState(0);
  const [statRows, setStatRows] = useState<FxStatRow[]>(DEFAULT_STAT_ROWS);
  const [activeRowIdx, setActiveRowIdx] = useState(0);
  const [activeCol, setActiveCol] = useState<'x' | 'y' | 'freq'>('x');
  const [isEditingCell, setIsEditingCell] = useState(false);
  const [isCellHighlighted, setIsCellHighlighted] = useState(false);
  const [editBuffer, setEditBuffer] = useState('');
  const [statOptnCursor, setStatOptnCursor] = useState(1);
  const [statResultView, setStatResultView] = useState<'vars' | 'reg'>('vars');
  const [statResultCursor, setStatResultCursor] = useState(0);
  const [statTouchTab, setStatTouchTab] = useState<StatTouchTab>('data');

  // STAT Predict / 1-Var Norm Dist
  const [predictMode, setPredictMode] = useState<'yhat' | 'xhat' | 'norm'>('norm');
  const [predictInput, setPredictInput] = useState('85');
  const [isPredictHighlighted, setIsPredictHighlighted] = useState(true);

  // DIST Mode
  const [distType, setDistType] = useState<DistType>('normal_cd');
  const [distSelectCursor, setDistSelectCursor] = useState(1);
  const [distParamCursor, setDistParamCursor] = useState(0);
  const [distResult, setDistResult] = useState<string | null>(null);
  const [distError, setDistError] = useState<string | null>(null);
  const [distValues, setDistValues] = useState<Record<string, string>>({
    // Normal PD
    npd_x: '115', npd_sigma: '15', npd_mu: '100',
    // Normal CD
    ncd_lower: '85', ncd_upper: '115', ncd_sigma: '15', ncd_mu: '100',
    // Inverse Normal
    inv_area: '0.95', inv_sigma: '1', inv_mu: '0',
    // Binomial PD
    bpd_x: '3', bpd_n: '10', bpd_p: '0.5',
    // Binomial CD
    bcd_x: '3', bcd_n: '10', bcd_p: '0.5',
    // Poisson PD
    ppd_x: '3', ppd_lambda: '2.5',
    // Poisson CD
    pcd_x: '3', pcd_lambda: '2.5',
  });

  // WakeLock on mount/power
  useEffect(() => {
    if (isPoweredOn) {
      requestWakeLock();
    } else {
      releaseWakeLock();
    }
    return () => {
      releaseWakeLock();
    };
  }, [isPoweredOn]);

  const statTypeInfo = useMemo(
    () => STAT_TYPES.find((t) => t.id === statType) || STAT_TYPES[0],
    [statType]
  );

  // Computed Statistics
  const stats1Var = useMemo(() => calculateFx1Var(statRows, useFreq), [statRows, useFreq]);
  const stats2Var = useMemo(
    () => calculateFx2Var(statRows, statType, useFreq),
    [statRows, statType, useFreq]
  );

  // Formatted Result Rows for both LCD and Touch Screen
  const statResultRows: FxResultRow[] = useMemo(() => {
    if (!statTypeInfo.isTwoVar) {
      const s = stats1Var;
      return [
        { label: 'x̄', value: formatCasioLCD(s.mean), raw: s.mean },
        { label: 'Σx', value: formatCasioLCD(s.sumX), raw: s.sumX },
        { label: 'Σx²', value: formatCasioLCD(s.sumX2), raw: s.sumX2 },
        { label: 'σ²x', value: formatCasioLCD(s.varPop), raw: s.varPop },
        { label: 'σx', value: formatCasioLCD(s.sigmaX), raw: s.sigmaX },
        { label: 's²x', value: isNaN(s.varSamp) ? 'Math ERR' : formatCasioLCD(s.varSamp), raw: s.varSamp },
        { label: 'sx', value: isNaN(s.sx) ? 'Math ERR' : formatCasioLCD(s.sx), raw: s.sx },
        { label: 'n', value: formatCasioLCD(s.n), raw: s.n },
        { label: 'min(x)', value: formatCasioLCD(s.minX), raw: s.minX },
        { label: 'Q1', value: formatCasioLCD(s.q1), raw: s.q1 },
        { label: 'Med', value: formatCasioLCD(s.med), raw: s.med },
        { label: 'Q3', value: formatCasioLCD(s.q3), raw: s.q3 },
        { label: 'max(x)', value: formatCasioLCD(s.maxX), raw: s.maxX },
      ];
    }

    const s = stats2Var;
    const reg = s.regression;
    const regRows: FxResultRow[] = reg.valid
      ? [
          { label: 'a', value: formatCasioLCD(reg.a), raw: reg.a },
          { label: 'b', value: formatCasioLCD(reg.b), raw: reg.b },
          ...(reg.c !== undefined ? [{ label: 'c', value: formatCasioLCD(reg.c), raw: reg.c }] : []),
          ...(reg.r !== undefined ? [{ label: 'r', value: formatCasioLCD(reg.r), raw: reg.r }] : []),
          { label: 'R²', value: formatCasioLCD(reg.r2), raw: reg.r2 },
        ]
      : [{ label: 'REG', value: reg.error || 'Math ERR' }];

    if (statResultView === 'reg' && !isScreenExpanded) {
      return regRows;
    }

    const varRows: FxResultRow[] = [
      { label: 'x̄', value: formatCasioLCD(s.meanX), raw: s.meanX },
      { label: 'Σx', value: formatCasioLCD(s.sumX), raw: s.sumX },
      { label: 'Σx²', value: formatCasioLCD(s.sumX2), raw: s.sumX2 },
      { label: 'σx', value: formatCasioLCD(s.sigmaX), raw: s.sigmaX },
      { label: 'sx', value: isNaN(s.sx) ? 'Math ERR' : formatCasioLCD(s.sx), raw: s.sx },
      { label: 'ȳ', value: formatCasioLCD(s.meanY), raw: s.meanY },
      { label: 'Σy', value: formatCasioLCD(s.sumY), raw: s.sumY },
      { label: 'Σy²', value: formatCasioLCD(s.sumY2), raw: s.sumY2 },
      { label: 'σy', value: formatCasioLCD(s.sigmaY), raw: s.sigmaY },
      { label: 'sy', value: isNaN(s.sy) ? 'Math ERR' : formatCasioLCD(s.sy), raw: s.sy },
      { label: 'Σxy', value: formatCasioLCD(s.sumXY), raw: s.sumXY },
      { label: 'n', value: formatCasioLCD(s.n), raw: s.n },
      { label: 'min(x)', value: formatCasioLCD(s.minX), raw: s.minX },
      { label: 'max(x)', value: formatCasioLCD(s.maxX), raw: s.maxX },
      { label: 'min(y)', value: formatCasioLCD(s.minY), raw: s.minY },
      { label: 'max(y)', value: formatCasioLCD(s.maxY), raw: s.maxY },
    ];

    return isScreenExpanded ? [...regRows, ...varRows] : varRows;
  }, [statTypeInfo.isTwoVar, stats1Var, stats2Var, statResultView, isScreenExpanded]);

  // Predict / 1-Var Normal Dist calculation
  const predictComputed = useMemo(() => {
    const val = parseFloat(predictInput);
    if (isNaN(val)) {
      return { summary: 'Enter value', details: [{ label: 'תוצאה', value: '—' }] };
    }
    try {
      if (!statTypeInfo.isTwoVar) {
        const res = calc1VarNormDist(val, stats1Var);
        return {
          summary: `t=${formatCasioLCD(res.t)} P=${formatCasioLCD(res.P)}`,
          details: [
            { label: 't (ציון תקן)', value: formatCasioLCD(res.t) },
            { label: 'P(t) = P(Z ≤ t)', value: formatCasioLCD(res.P) },
            { label: 'Q(t) = P(0..t)', value: formatCasioLCD(res.Q) },
            { label: 'R(t) = P(Z ≥ t)', value: formatCasioLCD(res.R) },
          ],
        };
      }
      if (predictMode === 'xhat') {
        const xs = predictXHat(stats2Var.regression, val);
        if (xs.length === 1) {
          const f = formatCasioLCD(xs[0]);
          return { summary: `x̂ = ${f}`, details: [{ label: 'x̂ (תחזית X)', value: f }] };
        }
        return {
          summary: `x̂₁=${formatCasioLCD(xs[0])} x̂₂=${formatCasioLCD(xs[1])}`,
          details: [
            { label: 'x̂₁', value: formatCasioLCD(xs[0]) },
            { label: 'x̂₂', value: formatCasioLCD(xs[1]) },
          ],
        };
      } else {
        const yh = predictYHat(stats2Var.regression, val);
        const f = formatCasioLCD(yh);
        return { summary: `ŷ = ${f}`, details: [{ label: 'ŷ (תחזית Y)', value: f }] };
      }
    } catch (e: any) {
      return { summary: e.message || 'Math ERR', details: [{ label: 'שגיאה', value: 'Math ERROR' }] };
    }
  }, [predictInput, predictMode, statTypeInfo.isTwoVar, stats1Var, stats2Var.regression]);

  // Distribution Parameter List for current distType
  const distParams: DistParamItem[] = useMemo(() => {
    switch (distType) {
      case 'normal_pd':
        return [
          { key: 'npd_x', label: 'x', value: distValues.npd_x },
          { key: 'npd_sigma', label: 'σ', value: distValues.npd_sigma },
          { key: 'npd_mu', label: 'μ', value: distValues.npd_mu },
        ];
      case 'normal_cd':
        return [
          { key: 'ncd_lower', label: 'Lower', value: distValues.ncd_lower },
          { key: 'ncd_upper', label: 'Upper', value: distValues.ncd_upper },
          { key: 'ncd_sigma', label: 'σ', value: distValues.ncd_sigma },
          { key: 'ncd_mu', label: 'μ', value: distValues.ncd_mu },
        ];
      case 'inv_normal':
        return [
          { key: 'inv_area', label: 'Area', value: distValues.inv_area },
          { key: 'inv_sigma', label: 'σ', value: distValues.inv_sigma },
          { key: 'inv_mu', label: 'μ', value: distValues.inv_mu },
        ];
      case 'binom_pd':
        return [
          { key: 'bpd_x', label: 'x', value: distValues.bpd_x },
          { key: 'bpd_n', label: 'N', value: distValues.bpd_n },
          { key: 'bpd_p', label: 'p', value: distValues.bpd_p },
        ];
      case 'binom_cd':
        return [
          { key: 'bcd_x', label: 'x', value: distValues.bcd_x },
          { key: 'bcd_n', label: 'N', value: distValues.bcd_n },
          { key: 'bcd_p', label: 'p', value: distValues.bcd_p },
        ];
      case 'poisson_pd':
        return [
          { key: 'ppd_x', label: 'x', value: distValues.ppd_x },
          { key: 'ppd_lambda', label: 'λ', value: distValues.ppd_lambda },
        ];
      case 'poisson_cd':
        return [
          { key: 'pcd_x', label: 'x', value: distValues.pcd_x },
          { key: 'pcd_lambda', label: 'λ', value: distValues.pcd_lambda },
        ];
    }
  }, [distType, distValues]);

  // Live Distribution Calculation
  const computeDistribution = (): { label: string; value: string; raw?: number; error?: string } => {
    try {
      let res = 0;
      switch (distType) {
        case 'normal_pd':
          res = normalPD(
            parseFloat(distValues.npd_x),
            parseFloat(distValues.npd_sigma),
            parseFloat(distValues.npd_mu)
          );
          break;
        case 'normal_cd':
          res = normalCD(
            parseFloat(distValues.ncd_lower),
            parseFloat(distValues.ncd_upper),
            parseFloat(distValues.ncd_sigma),
            parseFloat(distValues.ncd_mu)
          );
          break;
        case 'inv_normal':
          res = inverseNormal(
            parseFloat(distValues.inv_area),
            parseFloat(distValues.inv_sigma),
            parseFloat(distValues.inv_mu)
          );
          break;
        case 'binom_pd':
          res = binomialPD(
            parseFloat(distValues.bpd_x),
            parseFloat(distValues.bpd_n),
            parseFloat(distValues.bpd_p)
          );
          break;
        case 'binom_cd':
          res = binomialCD(
            parseFloat(distValues.bcd_x),
            parseFloat(distValues.bcd_n),
            parseFloat(distValues.bcd_p)
          );
          break;
        case 'poisson_pd':
          res = poissonPD(parseFloat(distValues.ppd_x), parseFloat(distValues.ppd_lambda));
          break;
        case 'poisson_cd':
          res = poissonCD(parseFloat(distValues.pcd_x), parseFloat(distValues.pcd_lambda));
          break;
      }
      return {
        label: distType === 'inv_normal' ? 'x =' : 'p =',
        value: formatCasioLCD(res),
        raw: res,
      };
    } catch (e: any) {
      return {
        label: distType === 'inv_normal' ? 'x =' : 'p =',
        value: 'Math ERR',
        error: 'Math ERROR',
      };
    }
  };

  const distLiveResult = useMemo(computeDistribution, [distType, distValues]);

  // Power Handlers
  const handlePowerOn = () => {
    setIsPoweredOn(true);
    requestWakeLock();
    playKeyClick('func');
    setStatusMessage('fx-991EX ON');
  };

  const handlePowerOff = () => {
    setIsPoweredOn(false);
    setIsScreenExpanded(false);
    releaseWakeLock();
    playKeyClick('del');
    setIsShift(false);
    setIsAlpha(false);
    setIsEditingCell(false);
    setStatusMessage('');
  };

  // Mode Switchers
  const switchMainMode = (m: FxMainMode) => {
    setMainMode(m);
    setIsEditingCell(false);
    setEditBuffer('');
    setDistResult(null);
    setDistError(null);
    if (m === 'CALC') {
      setSubScreen('CALC_MAIN');
      setMenuCursor(0);
    } else if (m === 'STAT') {
      setSubScreen('STAT_DATA');
      setMenuCursor(1);
    } else {
      setSubScreen('DIST_PARAMS');
      setMenuCursor(2);
    }
  };

  const selectStatType = (t: StatType) => {
    setStatType(t);
    const info = STAT_TYPES.find((x) => x.id === t)!;
    if (!info.isTwoVar && activeCol === 'y') {
      setActiveCol('x');
    }
    setPredictMode(info.isTwoVar ? 'yhat' : 'norm');
    setSubScreen('STAT_DATA');
    setStatTouchTab('data');
    setStatusMessage(info.label);
  };

  const selectDistType = (dt: DistType) => {
    setDistType(dt);
    setDistParamCursor(0);
    setDistResult(null);
    setDistError(null);
    setIsEditingCell(false);
    setEditBuffer('');
    setSubScreen('DIST_PARAMS');
    const info = DIST_TYPES.find((d) => d.id === dt);
    if (info) setStatusMessage(info.label);
  };

  // Commit edited cell or distribution parameter
  const commitCurrentEdit = (overrideBuf?: string): boolean => {
    const raw = overrideBuf !== undefined ? overrideBuf : editBuffer;
    const num = parseFloat(raw);

    if (mainMode === 'STAT' && (subScreen === 'STAT_DATA' || (isScreenExpanded && statTouchTab === 'data'))) {
      if (!isNaN(num)) {
        setStatRows((prev) =>
          prev.map((row, idx) =>
            idx === activeRowIdx
              ? { ...row, [activeCol]: activeCol === 'freq' ? Math.max(0, num) : num }
              : row
          )
        );
      }
      setIsEditingCell(false);
      setIsCellHighlighted(false);
      setEditBuffer('');
      return true;
    }

    if (mainMode === 'DIST' && (subScreen === 'DIST_PARAMS' || isScreenExpanded)) {
      const param = distParams[distParamCursor];
      if (param && !isNaN(num)) {
        setDistValues((prev) => ({ ...prev, [param.key]: formatCasioLCD(num) }));
      }
      setIsEditingCell(false);
      setIsCellHighlighted(false);
      setEditBuffer('');
      return true;
    }
    return false;
  };

  // Handle Digit / Character Input
  const handleInput = (ch: string) => {
    if (!isPoweredOn) return;
    playKeyClick('num');

    // Variable store / recall
    if (isStoreMode && ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'].includes(ch)) {
      const val = parseFloat(calcResult) || 0;
      setMemory((m) => ({ ...m, [ch]: val }));
      setIsStoreMode(false);
      setStatusMessage(`STO→${ch}`);
      return;
    }
    if (isRecallMode && ['A', 'B', 'C', 'D', 'E', 'F', 'X', 'Y', 'M'].includes(ch)) {
      const val = memory[ch] ?? 0;
      setIsRecallMode(false);
      setStatusMessage(`RCL ${ch}`);
      handleInput(formatCasioLCD(val));
      return;
    }

    // Menu shortcut numbers when not expanded
    if (!isScreenExpanded) {
      if (subScreen === 'MENU') {
        if (ch === '1') switchMainMode('CALC');
        else if (ch === '6') { setMainMode('STAT'); setSubScreen('STAT_TYPE_SELECT'); }
        else if (ch === '7') { setMainMode('DIST'); setSubScreen('DIST_SELECT'); }
        return;
      }
      if (subScreen === 'STAT_TYPE_SELECT') {
        const code = parseInt(ch, 10);
        const found = STAT_TYPES.find((t) => t.code === code);
        if (found) selectStatType(found.id);
        return;
      }
      if (subScreen === 'DIST_SELECT') {
        const code = parseInt(ch, 10);
        const found = DIST_TYPES.find((d) => d.code === code);
        if (found) selectDistType(found.id);
        return;
      }
      if (subScreen === 'STAT_OPTN') {
        executeStatOptn(parseInt(ch, 10));
        return;
      }
    }

    // CALC mode
    if (mainMode === 'CALC') {
      setShowFraction(false);
      setCalcExpr((prev) => prev + ch);
      return;
    }

    // STAT Predict input
    if (mainMode === 'STAT' && (subScreen === 'STAT_PREDICT' || (isScreenExpanded && statTouchTab === 'predict'))) {
      if (ch === '-' && !isPredictHighlighted) {
        setPredictInput((prev) => (prev.startsWith('-') ? prev.slice(1) : '-' + prev));
        return;
      }
      if (isPredictHighlighted) {
        setIsPredictHighlighted(false);
        setPredictInput(ch === '.' ? '0.' : ch);
        return;
      }
      if (ch === '.' && predictInput.includes('.')) return;
      if (predictInput.replace(/[^0-9]/g, '').length >= 10 && ch >= '0' && ch <= '9') return;
      setPredictInput((prev) => prev + ch);
      return;
    }

    // STAT Data Table Cell Editing
    if (mainMode === 'STAT') {
      if (subScreen !== 'STAT_DATA' && !isScreenExpanded) {
        setSubScreen('STAT_DATA');
      }
      if (isScreenExpanded && statTouchTab !== 'data') {
        setStatTouchTab('data');
      }
      if (!isEditingCell || isCellHighlighted) {
        setIsEditingCell(true);
        setIsCellHighlighted(false);
        setEditBuffer(ch === '.' ? '0.' : ch);
        return;
      }
      if (ch === '-' && editBuffer !== '') {
        setEditBuffer((prev) => (prev.startsWith('-') ? prev.slice(1) : '-' + prev));
        return;
      }
      if (ch === '.' && editBuffer.includes('.')) return;
      if (editBuffer.replace(/[^0-9]/g, '').length >= 10 && ch >= '0' && ch <= '9') return;
      setEditBuffer((prev) => prev + ch);
      return;
    }

    // DIST Parameter Editing
    if (mainMode === 'DIST') {
      setDistResult(null);
      setDistError(null);
      if (!isEditingCell || isCellHighlighted) {
        setIsEditingCell(true);
        setIsCellHighlighted(false);
        setEditBuffer(ch === '.' ? '0.' : ch);
        return;
      }
      if (ch === '-' && editBuffer !== '') {
        setEditBuffer((prev) => (prev.startsWith('-') ? prev.slice(1) : '-' + prev));
        return;
      }
      if (ch === '.' && editBuffer.includes('.')) return;
      if (editBuffer.replace(/[^0-9]/g, '').length >= 10 && ch >= '0' && ch <= '9') return;
      setEditBuffer((prev) => prev + ch);
    }
  };

  // Execute STAT OPTN numbered selection
  const executeStatOptn = (choice: number) => {
    if (statTypeInfo.isTwoVar) {
      if (choice === 1) setSubScreen('STAT_TYPE_SELECT');
      else if (choice === 2) {
        setStatResultView('vars');
        setStatResultCursor(0);
        setSubScreen('STAT_RESULT');
      } else if (choice === 3) {
        setStatResultView('reg');
        setStatResultCursor(0);
        setSubScreen('STAT_RESULT');
      } else if (choice === 4) {
        setSubScreen('STAT_DATA');
      } else if (choice === 5) {
        setPredictMode('yhat');
        setSubScreen('STAT_PREDICT');
      } else if (choice === 6) {
        setUseFreq((f) => !f);
        setSubScreen('STAT_DATA');
      }
    } else {
      if (choice === 1) setSubScreen('STAT_TYPE_SELECT');
      else if (choice === 2) {
        setStatResultView('vars');
        setStatResultCursor(0);
        setSubScreen('STAT_RESULT');
      } else if (choice === 3) {
        setSubScreen('STAT_DATA');
      } else if (choice === 4) {
        setPredictMode('norm');
        setSubScreen('STAT_PREDICT');
      } else if (choice === 5) {
        setUseFreq((f) => !f);
        setSubScreen('STAT_DATA');
      }
    }
  };

  // Handle Equals (=)
  const handleEquals = () => {
    if (!isPoweredOn) return;
    playKeyClick('solve');

    if (!isScreenExpanded) {
      if (subScreen === 'MENU') {
        if (menuCursor === 0) switchMainMode('CALC');
        else if (menuCursor === 1) { setMainMode('STAT'); setSubScreen('STAT_TYPE_SELECT'); }
        else { setMainMode('DIST'); setSubScreen('DIST_SELECT'); }
        return;
      }
      if (subScreen === 'STAT_TYPE_SELECT') {
        selectStatType(STAT_TYPES[statTypeCursor].id);
        return;
      }
      if (subScreen === 'DIST_SELECT') {
        selectDistType(DIST_TYPES[distSelectCursor].id);
        return;
      }
      if (subScreen === 'STAT_OPTN') {
        executeStatOptn(statOptnCursor + 1);
        return;
      }
    }

    if (mainMode === 'CALC') {
      try {
        const res = evaluateMathExpression(calcExpr || '0', {
          angleUnit,
          ans: calcAns,
          memory,
        });
        const formatted = formatCasioLCD(res);
        setCalcAns(res);
        setCalcResult(formatted);
        setCalcFraction(decimalToFraction(res));
        setShowFraction(false);
        if (calcExpr.trim()) {
          setCalcHistory((prev) => [...prev.slice(-14), { expr: calcExpr, result: formatted }]);
        }
        setStatusMessage('');
      } catch (e: any) {
        setCalcResult('Syntax ERR');
        setCalcFraction(null);
        setStatusMessage(e.message || 'ERROR');
      }
      return;
    }

    if (mainMode === 'STAT') {
      if (subScreen === 'STAT_DATA' || (isScreenExpanded && statTouchTab === 'data')) {
        if (isEditingCell) {
          commitCurrentEdit();
        }
        // Advance down like real Casio fx-991EX (append a new row if at bottom!)
        if (activeRowIdx < statRows.length - 1) {
          setActiveRowIdx((r) => r + 1);
        } else {
          setStatRows((prev) => [
            ...prev,
            { id: `r_${Date.now()}`, x: 0, y: 0, freq: 1 },
          ]);
          setActiveRowIdx(statRows.length);
        }
        return;
      }
      if (subScreen === 'STAT_PREDICT' || (isScreenExpanded && statTouchTab === 'predict')) {
        setIsPredictHighlighted(true);
        setStatusMessage(predictComputed.summary);
        return;
      }
    }

    if (mainMode === 'DIST') {
      if (distResult !== null || distError !== null) {
        setDistResult(null);
        setDistError(null);
        return;
      }
      if (isEditingCell) {
        commitCurrentEdit();
      }
      if (distParamCursor < distParams.length - 1) {
        setDistParamCursor((c) => c + 1);
      } else {
        const computed = computeDistribution();
        if (computed.error) {
          setDistError(computed.error);
          setDistResult(null);
        } else {
          setDistResult(computed.value);
          setDistError(null);
          if (computed.raw !== undefined) setCalcAns(computed.raw);
        }
      }
    }
  };

  // Handle DEL
  const handleDel = () => {
    if (!isPoweredOn) return;
    playKeyClick('del');
    if (mainMode === 'CALC') {
      setCalcExpr((prev) => prev.slice(0, -1));
      return;
    }
    if (mainMode === 'STAT' && (subScreen === 'STAT_PREDICT' || (isScreenExpanded && statTouchTab === 'predict'))) {
      setIsPredictHighlighted(false);
      setPredictInput((prev) => prev.slice(0, -1));
      return;
    }
    if (isEditingCell) {
      setIsCellHighlighted(false);
      setEditBuffer((prev) => prev.slice(0, -1));
      return;
    }
    // Delete active stat row if > 1 row
    if (mainMode === 'STAT' && subScreen === 'STAT_DATA' && statRows.length > 1) {
      setStatRows((prev) => prev.filter((_, i) => i !== activeRowIdx));
      setActiveRowIdx((prev) => Math.max(0, prev - 1));
    }
  };

  // Handle AC / SHIFT+AC (OFF)
  const handleAC = () => {
    if (!isPoweredOn) return;
    if (isShift) {
      setIsShift(false);
      handlePowerOff();
      return;
    }
    playKeyClick('del');
    setIsEditingCell(false);
    setIsCellHighlighted(false);
    setEditBuffer('');
    setDistResult(null);
    setDistError(null);
    setStatusMessage('');

    if (mainMode === 'CALC') {
      setCalcExpr('');
      setCalcResult('0');
      setShowFraction(false);
    } else if (mainMode === 'STAT') {
      if (subScreen === 'STAT_OPTN' || subScreen === 'STAT_RESULT' || subScreen === 'STAT_PREDICT') {
        setSubScreen('STAT_DATA');
      }
    } else if (mainMode === 'DIST') {
      setSubScreen('DIST_PARAMS');
    }
  };

  // D-Pad Navigation
  const handleUp = () => {
    if (!isPoweredOn) return;
    playKeyClick('func');
    if (isEditingCell) commitCurrentEdit();

    if (subScreen === 'MENU') setMenuCursor((c) => (c > 0 ? c - 1 : 2));
    else if (subScreen === 'STAT_TYPE_SELECT') setStatTypeCursor((c) => (c > 0 ? c - 1 : STAT_TYPES.length - 1));
    else if (subScreen === 'STAT_DATA') setActiveRowIdx((r) => (r > 0 ? r - 1 : statRows.length - 1));
    else if (subScreen === 'STAT_OPTN') {
      const len = statTypeInfo.isTwoVar ? 6 : 5;
      setStatOptnCursor((c) => (c > 0 ? c - 1 : len - 1));
    } else if (subScreen === 'STAT_RESULT') {
      setStatResultCursor((c) => (c > 0 ? c - 1 : Math.max(0, statResultRows.length - 1)));
    } else if (subScreen === 'STAT_PREDICT' && statTypeInfo.isTwoVar) {
      setPredictMode((m) => (m === 'yhat' ? 'xhat' : 'yhat'));
    } else if (subScreen === 'DIST_SELECT') {
      setDistSelectCursor((c) => (c > 0 ? c - 1 : DIST_TYPES.length - 1));
    } else if (subScreen === 'DIST_PARAMS') {
      setDistResult(null);
      setDistError(null);
      setDistParamCursor((c) => (c > 0 ? c - 1 : distParams.length - 1));
    }
  };

  const handleDown = () => {
    if (!isPoweredOn) return;
    playKeyClick('func');
    if (isEditingCell) commitCurrentEdit();

    if (subScreen === 'MENU') setMenuCursor((c) => (c < 2 ? c + 1 : 0));
    else if (subScreen === 'STAT_TYPE_SELECT') setStatTypeCursor((c) => (c < STAT_TYPES.length - 1 ? c + 1 : 0));
    else if (subScreen === 'STAT_DATA') setActiveRowIdx((r) => (r < statRows.length - 1 ? r + 1 : 0));
    else if (subScreen === 'STAT_OPTN') {
      const len = statTypeInfo.isTwoVar ? 6 : 5;
      setStatOptnCursor((c) => (c < len - 1 ? c + 1 : 0));
    } else if (subScreen === 'STAT_RESULT') {
      setStatResultCursor((c) => (c < statResultRows.length - 1 ? c + 1 : 0));
    } else if (subScreen === 'STAT_PREDICT' && statTypeInfo.isTwoVar) {
      setPredictMode((m) => (m === 'yhat' ? 'xhat' : 'yhat'));
    } else if (subScreen === 'DIST_SELECT') {
      setDistSelectCursor((c) => (c < DIST_TYPES.length - 1 ? c + 1 : 0));
    } else if (subScreen === 'DIST_PARAMS') {
      setDistResult(null);
      setDistError(null);
      setDistParamCursor((c) => (c < distParams.length - 1 ? c + 1 : 0));
    }
  };

  const handleLeftRight = (dir: 'left' | 'right') => {
    if (!isPoweredOn) return;
    playKeyClick('func');
    if (isEditingCell) commitCurrentEdit();

    if (subScreen === 'MENU') {
      setMenuCursor((c) => (dir === 'right' ? (c + 1) % 3 : (c + 2) % 3));
      return;
    }
    if (mainMode === 'STAT' && subScreen === 'STAT_DATA') {
      const cols: Array<'x' | 'y' | 'freq'> = ['x'];
      if (statTypeInfo.isTwoVar) cols.push('y');
      if (useFreq) cols.push('freq');
      const idx = cols.indexOf(activeCol);
      const next = dir === 'right' ? (idx + 1) % cols.length : (idx - 1 + cols.length) % cols.length;
      setActiveCol(cols[next]);
    }
  };

  // Global Paste (from under-LCD button or Ctrl+V)
  const handleQuickPaste = async () => {
    if (!isPoweredOn) return;
    const pasted = await pasteNumberFromClipboard();
    if (!pasted) {
      playKeyClick('del');
      setStatusMessage('CLIPBOARD EMPTY');
      return;
    }
    playKeyClick('solve');
    const num = parseFloat(pasted);
    if (mainMode === 'CALC') {
      setCalcExpr((prev) => prev + pasted);
    } else if (mainMode === 'STAT') {
      if (subScreen === 'STAT_PREDICT' || (isScreenExpanded && statTouchTab === 'predict')) {
        setPredictInput(pasted);
        setIsPredictHighlighted(false);
      } else if (!isNaN(num)) {
        setStatRows((prev) =>
          prev.map((row, i) => (i === activeRowIdx ? { ...row, [activeCol]: num } : row))
        );
      }
    } else if (mainMode === 'DIST') {
      const param = distParams[distParamCursor];
      if (param && !isNaN(num)) {
        setDistValues((prev) => ({ ...prev, [param.key]: pasted }));
      }
    }
    setStatusMessage(`PASTE: ${pasted}`);
  };

  // Load Statistical Quick Presets
  const handleLoadStatPreset = (preset: 'grades' | 'linear' | 'freq') => {
    if (preset === 'grades') {
      setStatType('1-var');
      setUseFreq(false);
      setActiveCol('x');
      setStatRows([
        { id: 'g1', x: 72, y: 0, freq: 1 },
        { id: 'g2', x: 85, y: 0, freq: 1 },
        { id: 'g3', x: 90, y: 0, freq: 1 },
        { id: 'g4', x: 68, y: 0, freq: 1 },
        { id: 'g5', x: 94, y: 0, freq: 1 },
        { id: 'g6', x: 81, y: 0, freq: 1 },
        { id: 'g7', x: 88, y: 0, freq: 1 },
      ]);
      setActiveRowIdx(0);
      setStatusMessage('LOADED: 1-Var');
    } else if (preset === 'linear') {
      setStatType('linear');
      setUseFreq(false);
      setPredictMode('yhat');
      setStatRows([
        { id: 'l1', x: 1, y: 4.2, freq: 1 },
        { id: 'l2', x: 2, y: 6.5, freq: 1 },
        { id: 'l3', x: 3, y: 8.9, freq: 1 },
        { id: 'l4', x: 4, y: 11.1, freq: 1 },
        { id: 'l5', x: 5, y: 13.4, freq: 1 },
      ]);
      setActiveRowIdx(0);
      setStatusMessage('LOADED: y=a+bx');
    } else {
      setStatType('1-var');
      setUseFreq(true);
      setActiveCol('x');
      setStatRows([
        { id: 'f1', x: 60, y: 0, freq: 3 },
        { id: 'f2', x: 70, y: 0, freq: 7 },
        { id: 'f3', x: 80, y: 0, freq: 12 },
        { id: 'f4', x: 90, y: 0, freq: 6 },
        { id: 'f5', x: 100, y: 0, freq: 2 },
      ]);
      setActiveRowIdx(0);
      setStatusMessage('LOADED: FREQ');
    }
  };

  // Physical Keyboard Support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        handleQuickPaste();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        e.preventDefault();
        const val =
          mainMode === 'CALC'
            ? calcResult
            : mainMode === 'DIST' && distResult
              ? distResult
              : statResultRows[statResultCursor]?.value || '0';
        copyNumberToClipboard(val);
        setStatusMessage(`COPIED: ${val}`);
        return;
      }
      if ((e.key >= '0' && e.key <= '9') || e.key === '.') {
        e.preventDefault();
        handleInput(e.key);
      } else if (e.key === '+' || e.key === '-') {
        e.preventDefault();
        handleInput(e.key);
      } else if (e.key === '*') {
        e.preventDefault();
        handleInput('×');
      } else if (e.key === '/') {
        e.preventDefault();
        handleInput('÷');
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        handleEquals();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleDel();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleAC();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleUp();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleDown();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleLeftRight('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleLeftRight('right');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Scientific key helper (primarily for CALC mode)
  const handleSciKey = (normalTok: string, shiftTok?: string, alphaVar?: string) => {
    if (!isPoweredOn) return;
    if (isAlpha && alphaVar) {
      setIsAlpha(false);
      handleInput(alphaVar);
      return;
    }
    if (isShift && shiftTok) {
      setIsShift(false);
      if (mainMode !== 'CALC') switchMainMode('CALC');
      setCalcExpr((prev) => prev + shiftTok);
      playKeyClick('func');
      return;
    }
    if (mainMode !== 'CALC') {
      // Allow (-) negative sign in STAT/DIST
      if (normalTok === '-') {
        handleInput('-');
        return;
      }
      switchMainMode('CALC');
    }
    playKeyClick('func');
    setCalcExpr((prev) => prev + normalTok);
  };

  const hasMemory = Object.values(memory).some((v) => v !== 0);

  return (
    <div dir="ltr" style={{ direction: 'ltr' }} className="w-full flex-1 flex flex-col items-center lg:flex-none">
      {/* Authentic Casio fx-991EX ClassWiz Matte Carbon Chassis — Full-Screen Edge-to-Edge on Mobile */}
      <div
        dir="ltr"
        style={{
          direction: 'ltr',
          paddingTop: 'max(0.65rem, env(safe-area-inset-top))',
          paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))',
        }}
        className="relative w-full flex-1 min-h-[100dvh] lg:min-h-0 lg:flex-none lg:max-w-[450px] rounded-none lg:rounded-[30px] bg-[#16181d] px-2.5 sm:px-4 lg:p-5 lg:shadow-[0_30px_60px_-12px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.08),inset_0_1px_2px_rgba(255,255,255,0.14)] border-0 lg:border lg:border-[#2a2e38] select-none flex flex-col justify-between"
      >
        {/* Top Branding Bar: CASIO fx-991EX CLASSWIZ | Solar | Power/Sound/Settings */}
        <div className="flex items-center justify-between pb-2 pt-0.5 border-b border-zinc-800/80 mb-2.5 px-1">
          <div className="flex flex-col">
            <span className="font-sans font-black tracking-widest text-lg sm:text-xl text-white leading-none">
              CASIO
            </span>
            <div className="flex items-baseline gap-1.5 mt-0.5">
              <span className="text-[11px] font-bold text-zinc-200 tracking-wide italic">
                fx-991EX
              </span>
              <span className="text-[8.5px] font-black tracking-widest text-sky-400 uppercase">
                CLASSWIZ
              </span>
            </div>
            <span className="text-[7px] uppercase tracking-wider text-zinc-500 font-semibold">
              HIGH-RES STAT &amp; DIST
            </span>
          </div>

          {/* Solar Cell */}
          <div className="w-12 sm:w-16 h-7 rounded bg-[#0c0e12] border border-zinc-700/60 p-0.5 shadow-inner overflow-hidden shrink-0">
            <div className="h-full w-full bg-gradient-to-r from-[#1d1414] via-[#2f1e1e] to-[#1d1414] flex justify-evenly items-center">
              <div className="w-px h-full bg-zinc-700/50" />
              <div className="w-px h-full bg-zinc-700/50" />
              <div className="w-px h-full bg-zinc-700/50" />
            </div>
          </div>

          {/* Right Controls: Power, Sound, Settings (same green-box slot) */}
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => (isPoweredOn ? handlePowerOff() : handlePowerOn())}
                className={`p-1 rounded-md transition-colors ${
                  isPoweredOn
                    ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                    : 'bg-zinc-800 text-zinc-500 hover:text-white'
                }`}
                title={isPoweredOn ? 'כיבוי מחשבון (OFF)' : 'הדלקת מחשבון (ON)'}
              >
                <Power className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = toggleSound();
                  setSoundOn(next);
                  if (next) playKeyClick('func');
                }}
                className="p-1 rounded-md bg-zinc-800/80 hover:bg-zinc-700 text-zinc-400 hover:text-white transition-colors"
                title={soundOn ? 'השתק צליל מקשים' : 'הפעל צליל מקשים'}
              >
                {soundOn ? (
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5 text-zinc-500" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-1">
              {onSwitchCalculator && (
                <button
                  type="button"
                  onClick={() => {
                    playKeyClick('solve');
                    onSwitchCalculator();
                  }}
                  className="flex items-center gap-1 px-2 py-1 rounded-md bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 hover:text-white text-[9.5px] sm:text-[10px] font-extrabold border border-blue-500/40 shadow-sm active:scale-95 transition-all"
                  title="מעבר מהיר למחשבון הפיננסי FC-200V"
                >
                  <ArrowLeftRight className="w-2.5 h-2.5" />
                  <span>FC-200V</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  playKeyClick('func');
                  onOpenSettings?.();
                }}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#252933] hover:bg-[#323745] text-zinc-200 hover:text-white text-[9.5px] sm:text-[10px] font-bold border border-zinc-700/80 shadow-sm active:scale-95 transition-all"
                title="הגדרות והחלפת מחשבון"
              >
                <Settings className="w-3 h-3 text-sky-400" />
                <span>Settings</span>
              </button>
            </div>
          </div>
        </div>

        {/* Display Area: Expanded Touch Screen OR Classic High-Res LCD + Upper Keys */}
        {isScreenExpanded && isPoweredOn ? (
          <div className="mb-2 flex-1 min-h-0 flex flex-col lg:flex-none">
            <Fx991EXTouchScreen
              mainMode={mainMode}
              onSelectMainMode={switchMainMode}
              angleUnit={angleUnit}
              useFreq={useFreq}
              onToggleFreq={() => setUseFreq((f) => !f)}
              isShift={isShift}
              isAlpha={isAlpha}
              onCollapse={() => setIsScreenExpanded(false)}
              onOpenZTTables={() => setIsZTTablesOpen(true)}
              calcExpr={calcExpr}
              calcResult={calcResult}
              calcHistory={calcHistory}
              onPasteIntoCalc={(val) => setCalcExpr((prev) => prev + val)}
              statTab={statTouchTab}
              onSelectStatTab={(tab) => {
                if (isEditingCell) commitCurrentEdit();
                setStatTouchTab(tab);
              }}
              statType={statType}
              onSelectStatType={selectStatType}
              statRows={statRows}
              activeRowIdx={activeRowIdx}
              activeCol={activeCol}
              isEditingCell={isEditingCell}
              editBuffer={editBuffer}
              onSelectCell={(rIdx, col) => {
                if (isEditingCell) commitCurrentEdit();
                setActiveRowIdx(rIdx);
                setActiveCol(col);
                setIsEditingCell(true);
                setIsCellHighlighted(true);
                setEditBuffer(formatCasioLCD(statRows[rIdx]?.[col] ?? 0));
              }}
              onPasteCell={(rIdx, col, val) => {
                const num = parseFloat(val);
                if (!isNaN(num)) {
                  setStatRows((prev) =>
                    prev.map((row, idx) =>
                      idx === rIdx ? { ...row, [col]: col === 'freq' ? Math.max(0, num) : num } : row
                    )
                  );
                }
              }}
              onAddRow={() => {
                setStatRows((prev) => [
                  ...prev,
                  { id: `r_${Date.now()}`, x: 0, y: 0, freq: 1 },
                ]);
                setActiveRowIdx(statRows.length);
              }}
              onDeleteRow={(idx) => {
                if (statRows.length <= 1) return;
                setStatRows((prev) => prev.filter((_, i) => i !== idx));
                setActiveRowIdx((prev) => Math.max(0, Math.min(prev, statRows.length - 2)));
              }}
              onLoadStatPreset={handleLoadStatPreset}
              statResultRows={statResultRows}
              predictMode={predictMode}
              onSelectPredictMode={setPredictMode}
              predictInput={predictInput}
              onFocusPredictInput={() => setIsPredictHighlighted(true)}
              onPastePredictInput={(val) => {
                setPredictInput(val);
                setIsPredictHighlighted(false);
              }}
              predictDetails={predictComputed.details}
              distType={distType}
              onSelectDistType={selectDistType}
              distParams={distParams}
              distParamCursor={distParamCursor}
              onSelectDistParam={(idx) => {
                if (isEditingCell) commitCurrentEdit();
                setDistParamCursor(idx);
                setIsEditingCell(true);
                setIsCellHighlighted(true);
                setEditBuffer(formatCasioLCD(distParams[idx]?.value ?? '0'));
              }}
              onPasteDistParam={(idx, val) => {
                const param = distParams[idx];
                if (param) setDistValues((prev) => ({ ...prev, [param.key]: val }));
              }}
              onSolveDist={() => {
                if (isEditingCell) commitCurrentEdit();
              }}
              distLiveResult={distLiveResult}
            />
          </div>
        ) : (
          <>
            {/* Classic High-Res ClassWiz LCD */}
            <div className="mb-1.5">
              <Fx991EXScreen
                isPoweredOn={isPoweredOn}
                mainMode={mainMode}
                subScreen={subScreen}
                isShift={isShift}
                isAlpha={isAlpha}
                angleUnit={angleUnit}
                useFreq={useFreq}
                hasMemory={hasMemory}
                statusMessage={statusMessage}
                menuCursor={menuCursor}
                calcExpr={calcExpr}
                calcResult={calcResult}
                calcFraction={calcFraction}
                showFraction={showFraction}
                statType={statType}
                statTypeCursor={statTypeCursor}
                statRows={statRows}
                activeRowIdx={activeRowIdx}
                activeCol={activeCol}
                isEditingCell={isEditingCell}
                editBuffer={editBuffer}
                statOptnCursor={statOptnCursor}
                statResultRows={statResultRows}
                statResultCursor={statResultCursor}
                predictMode={predictMode}
                predictInput={predictInput}
                predictOutput={predictComputed.summary}
                distType={distType}
                distSelectCursor={distSelectCursor}
                distParams={distParams}
                distParamCursor={distParamCursor}
                distResult={distResult}
                distError={distError}
              />
            </div>

            {/* Expand Touch Screen, Paste & Z/t Tables Bar under LCD */}
            {isPoweredOn && (
              <div className="flex items-center justify-center flex-wrap gap-1.5 -mt-0.5 mb-2 z-10 relative">
                <button
                  type="button"
                  onClick={() => {
                    playKeyClick('func');
                    setIsScreenExpanded(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1e2129] hover:bg-[#272b36] text-zinc-200 hover:text-white border border-zinc-700/60 shadow text-[10px] font-bold transition-all active:scale-95 group"
                >
                  <ChevronDown className="w-3.5 h-3.5 text-emerald-400 group-hover:translate-y-0.5 transition-transform animate-pulse" />
                  <span>הרחבת מסך</span>
                </button>
                <button
                  type="button"
                  onClick={handleQuickPaste}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1e2129] hover:bg-[#272b36] text-zinc-200 hover:text-white border border-zinc-700/60 shadow text-[10px] font-bold transition-all active:scale-95"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-sky-400" />
                  <span>הדבק</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playKeyClick('solve');
                    setIsZTTablesOpen(true);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-600/20 hover:bg-sky-600/35 text-sky-300 hover:text-white border border-sky-500/45 shadow text-[10px] font-extrabold transition-all active:scale-95"
                  title="פתח טבלאות Z ו-t אינטראקטיביות והזרקת ערכים לחישוב"
                >
                  <Table2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>טבלאות Z / t</span>
                </button>
              </div>
            )}

            {/* ============================================================ */}
            {/* 1. TOP CONTROL BLOCK (SHIFT, ALPHA, OPTN, CALC | D-PAD | MENU, ON, ∫, x) */}
            {/* ============================================================ */}
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 mb-2 px-0.5">
              {/* Left 2x2: SHIFT/ALPHA & OPTN/CALC */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col items-center">
                    <span className="text-[7.5px] font-bold text-[#e2bc4b] leading-none mb-0.5">SHIFT</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        setIsShift((s) => !s);
                        setIsAlpha(false);
                      }}
                      className={`w-full h-5 rounded-full border shadow active:scale-95 transition-all ${
                        isShift
                          ? 'bg-[#e2bc4b] border-amber-300 ring-1 ring-amber-200'
                          : 'bg-[#2a2d36] hover:bg-[#353945] border-zinc-600/60'
                      }`}
                    />
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[7.5px] font-bold text-[#e06377] leading-none mb-0.5">ALPHA</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        setIsAlpha((a) => !a);
                        setIsShift(false);
                      }}
                      className={`w-full h-5 rounded-full border shadow active:scale-95 transition-all ${
                        isAlpha
                          ? 'bg-[#e06377] border-rose-300 ring-1 ring-rose-200'
                          : 'bg-[#2a2d36] hover:bg-[#353945] border-zinc-600/60'
                      }`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col items-center">
                    <span className="text-[7px] font-bold text-[#e2bc4b] leading-none mb-0.5">QR</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        if (isEditingCell) commitCurrentEdit();
                        if (mainMode === 'STAT') {
                          setSubScreen(subScreen === 'STAT_OPTN' ? 'STAT_DATA' : 'STAT_OPTN');
                        } else if (mainMode === 'DIST') {
                          setSubScreen(subScreen === 'DIST_SELECT' ? 'DIST_PARAMS' : 'DIST_SELECT');
                        } else {
                          setSubScreen('MENU');
                        }
                      }}
                      className="w-full py-1 rounded-md bg-[#2d323e] hover:bg-[#394050] text-sky-300 text-[9.5px] font-black border border-zinc-600/60 shadow active:translate-y-0.5"
                      title="OPTN — תפריט אפשרויות סטטיסטיקה והתפלגויות"
                    >
                      OPTN
                    </button>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[7px] font-bold text-[#e2bc4b] leading-none mb-0.5">SOLVE</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('solve');
                        if (mainMode === 'STAT') {
                          setStatResultView(statTypeInfo.isTwoVar ? 'reg' : 'vars');
                          setStatResultCursor(0);
                          setSubScreen('STAT_RESULT');
                        } else if (mainMode === 'DIST') {
                          if (isEditingCell) commitCurrentEdit();
                          const c = computeDistribution();
                          if (c.error) { setDistError(c.error); setDistResult(null); }
                          else { setDistResult(c.value); setDistError(null); }
                        } else {
                          handleEquals();
                        }
                      }}
                      className="w-full py-1 rounded-md bg-[#2d323e] hover:bg-[#394050] text-zinc-100 text-[9.5px] font-black border border-zinc-600/60 shadow active:translate-y-0.5"
                      title="CALC / SOLVE — חישוב מהיר"
                    >
                      CALC
                    </button>
                  </div>
                </div>
              </div>

              {/* Center: Iconic Metallic Circular D-Pad */}
              <div className="flex justify-center px-0.5">
                <DpadNavigation
                  onUp={handleUp}
                  onDown={handleDown}
                  onLeft={() => handleLeftRight('left')}
                  onRight={() => handleLeftRight('right')}
                />
              </div>

              {/* Right 2x2: MENU/ON & ∫/x */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col items-center">
                    <span className="text-[7px] font-bold text-[#e2bc4b] leading-none mb-0.5">SETUP</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        if (isShift) {
                          setIsShift(false);
                          if (mainMode === 'STAT') {
                            setUseFreq((f) => !f);
                            setStatusMessage(`FREQ: ${!useFreq ? 'ON' : 'OFF'}`);
                          } else {
                            const next = angleUnit === 'DEG' ? 'RAD' : 'DEG';
                            setAngleUnit(next);
                            setStatusMessage(`ANGLE: ${next}`);
                          }
                        } else {
                          setSubScreen(subScreen === 'MENU' ? (mainMode === 'CALC' ? 'CALC_MAIN' : mainMode === 'STAT' ? 'STAT_DATA' : 'DIST_PARAMS') : 'MENU');
                        }
                      }}
                      className="w-full h-5 rounded-full bg-[#2a2d36] hover:bg-[#353945] text-zinc-200 text-[8px] font-black border border-zinc-600/60 shadow active:scale-95"
                      title="MENU (1:Calc, 6:Stat, 7:Dist) | SHIFT+MENU: Setup"
                    >
                      MENU
                    </button>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[7.5px] font-bold text-zinc-300 leading-none mb-0.5">ON</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) {
                          handlePowerOn();
                        } else if (isShift) {
                          setIsShift(false);
                          handlePowerOff();
                        } else {
                          handleAC();
                          setStatusMessage('fx-991EX ON');
                        }
                      }}
                      className="w-full h-5 rounded-full bg-[#2a2d36] hover:bg-[#353945] border border-zinc-600/60 shadow active:scale-95"
                      title="ON / SHIFT+ON לכיבוי"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <div className="flex flex-col items-center">
                    <span className="text-[7px] font-bold text-[#e2bc4b] leading-none mb-0.5">d/dx</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        setMainMode('STAT');
                        setSubScreen('STAT_DATA');
                        setStatusMessage('6:STAT');
                      }}
                      className="w-full py-1 rounded-md bg-[#23262f] hover:bg-[#2f3340] text-zinc-200 text-[9.5px] font-bold border border-zinc-700/60 shadow active:translate-y-0.5"
                      title="קיצור מהיר לסטטיסטיקה (6:STAT)"
                    >
                      ∫□
                    </button>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-[7px] font-bold text-[#e2bc4b] leading-none mb-0.5">DIST</span>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPoweredOn) return;
                        playKeyClick('func');
                        if (isShift) {
                          setIsShift(false);
                          setMainMode('DIST');
                          setSubScreen('DIST_SELECT');
                        } else {
                          setMainMode('DIST');
                          setSubScreen('DIST_PARAMS');
                          setStatusMessage('7:DIST');
                        }
                      }}
                      className="w-full py-1 rounded-md bg-[#23262f] hover:bg-[#2f3340] text-zinc-200 text-[10px] font-bold italic border border-zinc-700/60 shadow active:translate-y-0.5"
                      title="קיצור מהיר להתפלגויות (7:DIST)"
                    >
                      x
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ============================================================ */}
            {/* 2. SCIENTIFIC FUNCTION BLOCK (3 ROWS × 6 COLUMNS = 18 KEYS)  */}
            {/* ============================================================ */}
            <div className="space-y-1 mb-2 px-0.5">
              {/* Sci Row 1: □/□, √, x², x^□, log, ln */}
              <div className="grid grid-cols-6 gap-1">
                {[
                  { label: 'a/b', shift: 'd/c', tok: '/', sTok: '/' },
                  { label: '√■', shift: '∛■', tok: 'sqrt(', sTok: 'cbrt(' },
                  { label: 'x²', shift: 'x³', tok: '^2', sTok: '^3' },
                  { label: 'x■', shift: 'ˣ√', tok: '^', sTok: '^(1/' },
                  { label: 'log', shift: '10ˣ', tok: 'log(', sTok: '10^' },
                  { label: 'ln', shift: 'eˣ', tok: 'ln(', sTok: 'e^' },
                ].map((k) => (
                  <div key={k.label} className="flex flex-col items-center">
                    <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">{k.shift}</span>
                    <button
                      type="button"
                      onClick={() => handleSciKey(k.tok, k.sTok)}
                      className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                    >
                      {k.label}
                    </button>
                  </div>
                ))}
              </div>

              {/* Sci Row 2: (-), °'", x⁻¹ (x!), sin, cos, tan */}
              <div className="grid grid-cols-6 gap-1">
                {[
                  { label: '(-)', shift: '', alpha: 'A', tok: '-', sTok: '-' },
                  { label: '°\'″', shift: 'FACT', alpha: 'B', tok: '', sTok: '!' },
                  { label: 'x⁻¹', shift: 'x!', alpha: 'C', tok: '^(-1)', sTok: '!' },
                  { label: 'sin', shift: 'sin⁻¹', alpha: 'D', tok: 'sin(', sTok: 'asin(' },
                  { label: 'cos', shift: 'cos⁻¹', alpha: 'E', tok: 'cos(', sTok: 'acos(' },
                  { label: 'tan', shift: 'tan⁻¹', alpha: 'F', tok: 'tan(', sTok: 'atan(' },
                ].map((k) => (
                  <div key={k.label} className="flex flex-col items-center">
                    <div className="flex justify-between w-full px-0.5 h-2.5 leading-none">
                      <span className="text-[6.5px] text-[#e2bc4b] font-bold">{k.shift}</span>
                      <span className="text-[6.5px] text-[#e06377] font-bold">{k.alpha}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSciKey(k.tok, k.sTok, k.alpha)}
                      className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                    >
                      {k.label}
                    </button>
                  </div>
                ))}
              </div>

              {/* Sci Row 3: STO, ENG, (, ), S⇔D, M+ */}
              <div className="grid grid-cols-6 gap-1">
                {/* STO / RCL */}
                <div className="flex flex-col items-center">
                  <span className="text-[6.5px] text-[#e2bc4b] font-bold h-2.5 leading-none">RECALL</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPoweredOn) return;
                      playKeyClick('func');
                      if (isShift) {
                        setIsShift(false);
                        setIsRecallMode(true);
                        setStatusMessage('RCL: A-F,X,Y,M');
                      } else {
                        setIsStoreMode(true);
                        setStatusMessage('STO: A-F,X,Y,M');
                      }
                    }}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                  >
                    STO
                  </button>
                </div>

                {/* ENG */}
                <div className="flex flex-col items-center">
                  <span className="text-[6.5px] text-[#e2bc4b] font-bold h-2.5 leading-none">←</span>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPoweredOn) return;
                      playKeyClick('func');
                      setStatusMessage(`ENG: ${Number(calcResult || 0).toExponential(3)}`);
                    }}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                  >
                    ENG
                  </button>
                </div>

                {/* ( */}
                <div className="flex flex-col items-center">
                  <span className="text-[6.5px] text-[#e2bc4b] font-bold h-2.5 leading-none">%</span>
                  <button
                    type="button"
                    onClick={() => handleSciKey('(', '%')}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[11px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                  >
                    (
                  </button>
                </div>

                {/* ) */}
                <div className="flex flex-col items-center">
                  <div className="flex justify-between w-full px-1 h-2.5 leading-none">
                    <span className="text-[6.5px] text-[#e2bc4b] font-bold">,</span>
                    <span className="text-[6.5px] text-[#e06377] font-bold">X</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSciKey(')', ',', 'X')}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[11px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                  >
                    )
                  </button>
                </div>

                {/* S⇔D */}
                <div className="flex flex-col items-center">
                  <div className="flex justify-between w-full px-0.5 h-2.5 leading-none">
                    <span className="text-[6px] text-[#e2bc4b] font-bold">a b/c</span>
                    <span className="text-[6.5px] text-[#e06377] font-bold">Y</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPoweredOn) return;
                      playKeyClick('func');
                      if (isAlpha) {
                        setIsAlpha(false);
                        handleInput('Y');
                        return;
                      }
                      if (calcFraction) {
                        setShowFraction((s) => !s);
                      } else {
                        setStatusMessage('DECIMAL ONLY');
                      }
                    }}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                    title="המרה בין שבר לעשרוני (S⇔D)"
                  >
                    S⇔D
                  </button>
                </div>

                {/* M+ */}
                <div className="flex flex-col items-center">
                  <div className="flex justify-between w-full px-0.5 h-2.5 leading-none">
                    <span className="text-[6.5px] text-[#e2bc4b] font-bold">M-</span>
                    <span className="text-[6.5px] text-[#e06377] font-bold">M</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPoweredOn) return;
                      playKeyClick('func');
                      if (isAlpha) {
                        setIsAlpha(false);
                        handleInput('M');
                        return;
                      }
                      const cur = parseFloat(calcResult) || 0;
                      const delta = isShift ? -cur : cur;
                      setIsShift(false);
                      setMemory((m) => ({ ...m, M: m.M + delta }));
                      setStatusMessage(`M = ${formatCasioLCD(memory.M + delta)}`);
                    }}
                    className="w-full py-1.5 rounded bg-[#20232b] hover:bg-[#2b2f3a] text-zinc-100 text-[10px] font-bold border border-zinc-700/50 shadow active:translate-y-0.5"
                  >
                    M+
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ============================================================ */}
        {/* 3. 4×5 NUMERIC & OPERATIONS BLOCK (20 KEYS — ALWAYS VISIBLE) */}
        {/* ============================================================ */}
        <div className="space-y-1.5 px-0.5">
          {/* Row 1: 7, 8, 9, DEL (Blue), AC (Blue) */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {[
              { n: '7', shift: 'CONST' },
              { n: '8', shift: 'CONV' },
              { n: '9', shift: 'RESET' },
            ].map((k) => (
              <div key={k.n} className="flex flex-col items-center">
                <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">{k.shift}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (isShift && k.n === '9') {
                      setIsShift(false);
                      setStatRows(DEFAULT_STAT_ROWS);
                      setCalcExpr('');
                      setCalcResult('0');
                      setStatusMessage('RESET OK');
                      playKeyClick('del');
                      return;
                    }
                    setIsShift(false);
                    handleInput(k.n);
                  }}
                  className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-base sm:text-lg border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
                >
                  {k.n}
                </button>
              </div>
            ))}

            {/* DEL — Authentic ClassWiz Blue */}
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">INS</span>
              <button
                type="button"
                onClick={handleDel}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#3b6cb7] hover:bg-[#497bc8] text-white font-extrabold text-xs sm:text-sm border border-[#2c538f] shadow-[0_3px_0_#1f3a66] active:translate-y-0.5"
              >
                DEL
              </button>
            </div>

            {/* AC (OFF) — Authentic ClassWiz Blue */}
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">OFF</span>
              <button
                type="button"
                onClick={handleAC}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#3b6cb7] hover:bg-[#497bc8] text-white font-extrabold text-xs sm:text-sm border border-[#2c538f] shadow-[0_3px_0_#1f3a66] active:translate-y-0.5"
              >
                AC
              </button>
            </div>
          </div>

          {/* Row 2: 4, 5, 6, × (nPr), ÷ (nCr) */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {['4', '5', '6'].map((n) => (
              <div key={n} className="flex flex-col items-center">
                <span className="h-2.5" />
                <button
                  type="button"
                  onClick={() => handleInput(n)}
                  className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-base sm:text-lg border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
                >
                  {n}
                </button>
              </div>
            ))}
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">nPr</span>
              <button
                type="button"
                onClick={() => handleSciKey('×', 'ℙ')}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#23262f] hover:bg-[#2d313d] text-zinc-100 font-bold text-base sm:text-lg border border-zinc-700/50 shadow-[0_3px_0_#14161b] active:translate-y-0.5"
              >
                ×
              </button>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">nCr</span>
              <button
                type="button"
                onClick={() => handleSciKey('÷', 'ℂ')}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#23262f] hover:bg-[#2d313d] text-zinc-100 font-bold text-base sm:text-lg border border-zinc-700/50 shadow-[0_3px_0_#14161b] active:translate-y-0.5"
              >
                ÷
              </button>
            </div>
          </div>

          {/* Row 3: 1 (STAT), 2 (DIST), 3, +, - */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {[
              { n: '1', shift: 'STAT' },
              { n: '2', shift: 'DIST' },
              { n: '3', shift: '' },
            ].map((k) => (
              <div key={k.n} className="flex flex-col items-center">
                <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">{k.shift}</span>
                <button
                  type="button"
                  onClick={() => {
                    if (isShift && k.n === '1') {
                      setIsShift(false);
                      setMainMode('STAT');
                      setSubScreen('STAT_OPTN');
                      playKeyClick('func');
                      return;
                    }
                    if (isShift && k.n === '2') {
                      setIsShift(false);
                      setMainMode('DIST');
                      setSubScreen('DIST_SELECT');
                      playKeyClick('func');
                      return;
                    }
                    handleInput(k.n);
                  }}
                  className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-base sm:text-lg border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
                >
                  {k.n}
                </button>
              </div>
            ))}
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">Pol</span>
              <button
                type="button"
                onClick={() => handleSciKey('+')}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#23262f] hover:bg-[#2d313d] text-zinc-100 font-bold text-base sm:text-lg border border-zinc-700/50 shadow-[0_3px_0_#14161b] active:translate-y-0.5"
              >
                +
              </button>
            </div>
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">Rec</span>
              <button
                type="button"
                onClick={() => handleInput('-')}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#23262f] hover:bg-[#2d313d] text-zinc-100 font-bold text-base sm:text-lg border border-zinc-700/50 shadow-[0_3px_0_#14161b] active:translate-y-0.5"
              >
                −
              </button>
            </div>
          </div>

          {/* Row 4: 0, ., ×10ˣ (π, e), Ans, = */}
          <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">Rnd</span>
              <button
                type="button"
                onClick={() => handleInput('0')}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-base sm:text-lg border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
              >
                0
              </button>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">Ran#</span>
              <button
                type="button"
                onClick={() => {
                  if (isShift) {
                    setIsShift(false);
                    handleInput(Math.random().toFixed(3));
                    return;
                  }
                  handleInput('.');
                }}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-base sm:text-lg border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
              >
                .
              </button>
            </div>

            <div className="flex flex-col items-center">
              <div className="flex justify-between w-full px-1 h-2.5 leading-none">
                <span className="text-[7px] text-[#e2bc4b] font-bold">π</span>
                <span className="text-[7px] text-[#e06377] font-bold">e</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (isAlpha) {
                    setIsAlpha(false);
                    handleSciKey('e');
                  } else if (isShift) {
                    setIsShift(false);
                    handleSciKey('π');
                  } else {
                    handleSciKey('×10^');
                  }
                }}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-xs sm:text-sm border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
              >
                ×10ˣ
              </button>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">%</span>
              <button
                type="button"
                onClick={() => {
                  if (isShift) {
                    setIsShift(false);
                    handleSciKey('%');
                  } else {
                    handleSciKey('Ans');
                  }
                }}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#2e323d] hover:bg-[#393e4c] text-white font-bold text-xs sm:text-sm border border-zinc-600/40 shadow-[0_3px_0_#1a1c22] active:translate-y-0.5"
              >
                Ans
              </button>
            </div>

            <div className="flex flex-col items-center">
              <span className="text-[7px] text-[#e2bc4b] font-bold h-2.5 leading-none">≈</span>
              <button
                type="button"
                onClick={handleEquals}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-[#3b6cb7] hover:bg-[#497bc8] text-white font-black text-base sm:text-lg border border-[#2c538f] shadow-[0_3px_0_#1f3a66] active:translate-y-0.5"
              >
                =
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Z & Student's t Tables Modal with Direct Calculator Bridge */}
      <ZTTableModal
        isOpen={isZTTablesOpen}
        onClose={() => setIsZTTablesOpen(false)}
        stats1Var={stats1Var}
        onInjectToCalc={(valStr) => {
          setMainMode('CALC');
          setSubScreen('CALC_MAIN');
          setShowFraction(false);
          setCalcExpr((prev) => prev + valStr);
          setStatusMessage(`INJECTED: ${valStr}`);
        }}
        onStoreToAns={(val) => {
          setCalcAns(val);
          setStatusMessage(`Ans=${formatCasioLCD(val)}`);
        }}
      />
    </div>
  );
};
