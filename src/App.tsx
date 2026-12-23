import React, { useState, useEffect } from 'react';
import { CasioFC200V } from './components/CasioFC200V';
import { CasioFX991EX } from './components/CasioFX991EX';
import { ReportsPanel } from './components/ReportsPanel';
import { UserGuideModal } from './components/UserGuideModal';
import { MobileInstallModal } from './components/MobileInstallModal';
import { SettingsModal, CalculatorModel } from './components/SettingsModal';
import { FinancialPresets, PresetType } from './components/FinancialPresets';
import {
  StepExplanation,
  AmortizationSummary,
  TVMParams,
  CashFlowParams,
  CashFlowResults,
} from './types/calculator';
import {
  Calculator,
  FileSpreadsheet,
  HelpCircle,
  Smartphone,
  BarChart3,
} from 'lucide-react';

export const App: React.FC = () => {
  const [currentSolution, setCurrentSolution] = useState<StepExplanation | null>(null);
  const [amortizationSummary, setAmortizationSummary] = useState<AmortizationSummary | null>(null);
  const [tvmParams, setTvmParams] = useState<TVMParams>({
    set: 'End',
    n: 10,
    i: 5.5,
    pv: -100000,
    pmt: 0,
    fv: 0,
    py: 1,
    cy: 1,
  });

  const [cashFlowParams, setCashFlowParams] = useState<CashFlowParams>({
    rate: 10,
    cf0: -50000,
    flows: [
      { id: '1', flow: 15000, frequency: 1 },
      { id: '2', flow: 20000, frequency: 1 },
      { id: '3', flow: 25000, frequency: 1 },
      { id: '4', flow: 30000, frequency: 1 },
    ],
  });
  const [cashFlowResults, setCashFlowResults] = useState<CashFlowResults | null>(null);

  const [presetData, setPresetData] = useState<{
    mode: 'COMP' | 'CMPD' | 'AMORT' | 'CASH' | 'CNVR' | 'COST' | 'DAYS' | 'DEPR' | 'BOND' | 'BEVN';
    tvm?: TVMParams;
    cash?: CashFlowParams;
    solvedField?: 'n' | 'i' | 'pv' | 'pmt' | 'fv';
    timestamp: number;
  } | undefined>(undefined);

  // Modals state
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Active calculator model (supports URL ?calc=fx991ex|fc200v for separate PWA shortcuts + localStorage)
  const [calculatorModel, setCalculatorModel] = useState<CalculatorModel>(() => {
    try {
      const urlParam = new URLSearchParams(window.location.search).get('calc');
      if (urlParam === 'fx991ex' || urlParam === 'fc200v') return urlParam;
      const saved = localStorage.getItem('casio_calc_model');
      if (saved === 'fc200v' || saved === 'fx991ex') return saved;
    } catch {
      // ignore storage/URL errors
    }
    return 'fc200v';
  });

  useEffect(() => {
    try {
      localStorage.setItem('casio_calc_model', calculatorModel);
      // Sync URL query param & document title so iOS/Android "Add to Home Screen" can create a direct icon per calculator
      const url = new URL(window.location.href);
      url.searchParams.set('calc', calculatorModel);
      window.history.replaceState({}, '', url.toString());

      document.title =
        calculatorModel === 'fx991ex'
          ? 'Casio fx-991EX ClassWiz - מחשבון סטטיסטי'
          : 'Casio FC-200V - מחשבון פיננסי';

      const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
      if (appleTitle) {
        appleTitle.setAttribute('content', calculatorModel === 'fx991ex' ? 'fx-991EX' : 'FC-200V');
      }
    } catch {
      // ignore storage/history errors
    }
  }, [calculatorModel]);

  // View mode for mobile/desktop
  const [mobileTab, setMobileTab] = useState<'calc' | 'reports'>('calc');
  const [layoutMode, setLayoutMode] = useState<'split' | 'calcOnly' | 'reportsOnly'>('calcOnly');

  const handleSelectPreset = (preset: PresetType) => {
    const ts = Date.now();
    if (preset === 'mortgage') {
      const tvm: TVMParams = {
        set: 'End',
        n: 300,
        i: 4.8,
        pv: -1000000,
        pmt: 0,
        fv: 0,
        py: 12,
        cy: 12,
      };
      setTvmParams(tvm);
      setPresetData({ mode: 'CMPD', tvm, solvedField: 'pmt', timestamp: ts });
    } else if (preset === 'car') {
      const tvm: TVMParams = {
        set: 'End',
        n: 60,
        i: 6.0,
        pv: -120000,
        pmt: 0,
        fv: 0,
        py: 12,
        cy: 12,
      };
      setTvmParams(tvm);
      setPresetData({ mode: 'CMPD', tvm, solvedField: 'pmt', timestamp: ts });
    } else if (preset === 'savings') {
      const tvm: TVMParams = {
        set: 'End',
        n: 240,
        i: 7.0,
        pv: 0,
        pmt: -2000,
        fv: 0,
        py: 12,
        cy: 12,
      };
      setTvmParams(tvm);
      setPresetData({ mode: 'CMPD', tvm, solvedField: 'fv', timestamp: ts });
    } else if (preset === 'cashflow') {
      const cash: CashFlowParams = {
        rate: 8.5,
        cf0: -100000,
        flows: [
          { id: '1', flow: 25000, frequency: 1 },
          { id: '2', flow: 35000, frequency: 1 },
          { id: '3', flow: 45000, frequency: 1 },
          { id: '4', flow: 50000, frequency: 1 },
        ],
      };
      setCashFlowParams(cash);
      setPresetData({ mode: 'CASH', cash, timestamp: ts });
    }
  };

  const handleSolutionGenerated = (solution: StepExplanation) => {
    setCurrentSolution(solution);
  };

  const handleAmortizationUpdated = (summary: AmortizationSummary, params: TVMParams) => {
    setAmortizationSummary(summary);
    setTvmParams(params);
  };

  const handleCashFlowUpdated = (params: CashFlowParams, results: CashFlowResults) => {
    setCashFlowParams(params);
    setCashFlowResults(results);
  };

  return (
    <div className="min-h-[100dvh] bg-[#17181c] lg:bg-[#0f1115] text-slate-100 flex flex-col selection:bg-blue-600 selection:text-white">
      {/* Top Application Header - Hidden on mobile, shown on desktop (lg:block) */}
      <header className="hidden lg:block sticky top-0 z-30 bg-[#14161b]/95 backdrop-blur border-b border-zinc-800/80 px-4 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          
          {/* Logo & Title */}
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl bg-gradient-to-tr ${calculatorModel === 'fx991ex' ? 'from-sky-600 to-cyan-500 shadow-sky-500/20' : 'from-blue-700 to-indigo-600 shadow-blue-500/20'} flex items-center justify-center shadow-lg text-white font-black text-sm`}>
              {calculatorModel === 'fx991ex' ? 'FX' : 'FC'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-extrabold tracking-wide text-white">
                  {calculatorModel === 'fx991ex' ? 'Casio fx-991EX ClassWiz' : 'Casio FC-200V'}
                </h1>
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${calculatorModel === 'fx991ex' ? 'bg-sky-500/20 text-sky-400 border-sky-500/30' : 'bg-blue-500/20 text-blue-400 border-blue-500/30'}`}>
                  {calculatorModel === 'fx991ex' ? 'Statistics & Distributions' : 'Simulator & Reports Studio'}
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                {calculatorModel === 'fx991ex'
                  ? 'מחשבון סטטיסטי ומדעי מלא • 1-Var, 7 רגרסיות והתפלגויות (נורמלית, בינומית, פואסון)'
                  : 'מחשבון פיננסי מקצועי • פתרונות מלאים שלב-אחר-שלב • לוח סילוקין וייצוא לאקסל'}
              </p>
            </div>
          </div>

          {/* Action buttons on desktop */}
          <div className="flex items-center gap-2">
            {/* Calculator Model Switcher (FC-200V <-> fx-991EX) */}
            <div className="hidden lg:flex items-center bg-zinc-900 rounded-xl p-1 border border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setCalculatorModel('fc200v')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
                  calculatorModel === 'fc200v' ? 'bg-blue-600 text-white font-bold shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                <span>FC-200V פיננסי</span>
              </button>
              <button
                type="button"
                onClick={() => setCalculatorModel('fx991ex')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
                  calculatorModel === 'fx991ex' ? 'bg-sky-600 text-white font-bold shadow' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>fx-991EX סטטיסטי</span>
              </button>
            </div>

            {/* Layout switch for desktop (FC-200V only) */}
            {calculatorModel === 'fc200v' && (
            <div className="hidden lg:flex items-center bg-zinc-900 rounded-xl p-1 border border-zinc-800 text-xs">
              <button
                type="button"
                onClick={() => setLayoutMode('split')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  layoutMode === 'split' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                תצוגה משולבת
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('calcOnly')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  layoutMode === 'calcOnly' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                מחשבון בלבד
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('reportsOnly')}
                className={`px-3 py-1 rounded-lg transition-all ${
                  layoutMode === 'reportsOnly' ? 'bg-blue-600 text-white font-bold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                דוחות בלבד
              </button>
            </div>
            )}

            {/* Guide Button */}
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-300 hover:text-white text-xs font-medium transition-all"
              title="מדריך שימוש"
            >
              <HelpCircle className="w-4 h-4 text-blue-400" />
              <span className="hidden sm:inline">מדריך</span>
            </button>

            {/* Mobile / APK Install Button */}
            <button
              type="button"
              onClick={() => setIsMobileModalOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-700 to-indigo-600 hover:from-blue-600 hover:to-indigo-500 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition-all active:scale-95"
            >
              <Smartphone className="w-4 h-4" />
              <span>התקנה לנייד / APK</span>
            </button>
          </div>
        </div>

        {/* Mobile View Toggle Bar (Only visible on screens < 1024px) */}
        <div className="flex lg:hidden mt-2 pt-2 border-t border-zinc-800/80">
          <div className="grid grid-cols-2 w-full gap-2 text-xs font-bold">
            <button
              type="button"
              onClick={() => setMobileTab('calc')}
              className={`py-2 rounded-xl flex items-center justify-center gap-2 transition-all ${
                mobileTab === 'calc'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-zinc-900 text-zinc-400'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>מחשבון FC-200V</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTab('reports')}
              className={`py-2 rounded-xl flex items-center justify-center gap-2 transition-all ${
                mobileTab === 'reports'
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'bg-zinc-900 text-zinc-400'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>דוחות וייצוא לאקסל</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Body — Edge-to-Edge Full Screen on Mobile, Centered Studio on Desktop */}
      <main className="flex-1 w-full lg:max-w-7xl mx-auto p-0 lg:p-6 flex flex-col lg:justify-center">
        {calculatorModel === 'fx991ex' ? (
          <div className="w-full flex-1 flex flex-col lg:flex-none lg:items-center lg:justify-center">
            <CasioFX991EX
              onOpenSettings={() => setIsSettingsOpen(true)}
              onSwitchCalculator={() => setCalculatorModel('fc200v')}
            />
          </div>
        ) : (
          <>
            {/* Quick Presets Bar - Hidden on mobile, shown on desktop (lg:block) */}
            <div className="hidden lg:block mb-4">
              <FinancialPresets onSelectPreset={handleSelectPreset} />
            </div>

            {/* Responsive Grid Layout */}
            <div className="flex-1 flex flex-col lg:grid lg:grid-cols-12 lg:gap-6 lg:items-start">
              
              {/* CALCULATOR COLUMN */}
              {layoutMode !== 'reportsOnly' && (
                <div
                  className={`w-full flex-1 flex flex-col lg:flex-none lg:items-center lg:justify-center transition-all ${
                    layoutMode === 'calcOnly' ? 'lg:col-span-12' : 'lg:col-span-5'
                  } ${mobileTab === 'reports' ? 'hidden lg:flex' : 'flex'}`}
                >
                  <CasioFC200V
                    onSolutionGenerated={handleSolutionGenerated}
                    onAmortizationUpdated={handleAmortizationUpdated}
                    onCashFlowUpdated={handleCashFlowUpdated}
                    onOpenMobileGuide={() => setIsMobileModalOpen(true)}
                    onOpenSettings={() => setIsSettingsOpen(true)}
                    onSwitchCalculator={() => setCalculatorModel('fx991ex')}
                    presetData={presetData}
                  />
                </div>
              )}

              {/* REPORTS & EXCEL STUDIO COLUMN */}
              {layoutMode !== 'calcOnly' && (
                <div
                  className={`p-2 lg:p-0 transition-all ${
                    layoutMode === 'reportsOnly' ? 'lg:col-span-12' : 'lg:col-span-7'
                  } ${mobileTab === 'calc' ? 'hidden lg:block' : 'block'} min-h-[600px]`}
                >
                  <ReportsPanel
                    currentSolution={currentSolution}
                    amortizationSummary={amortizationSummary}
                    tvmParams={tvmParams}
                    cashFlowParams={cashFlowParams}
                    cashFlowResults={cashFlowResults}
                    onOpenMobileGuide={() => setIsMobileModalOpen(true)}
                  />
                </div>
              )}

            </div>
          </>
        )}
      </main>

      {/* Modals */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        calculatorModel={calculatorModel}
        onSelectCalculatorModel={(model) => setCalculatorModel(model)}
        layoutMode={layoutMode}
        onSelectLayout={(mode) => {
          setLayoutMode(mode);
          if (mode === 'reportsOnly') {
            setMobileTab('reports');
          } else {
            setMobileTab('calc');
          }
        }}
        onSelectPreset={handleSelectPreset}
        onOpenGuide={() => setIsGuideOpen(true)}
        onOpenInstall={() => setIsMobileModalOpen(true)}
      />
      <UserGuideModal isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
      <MobileInstallModal isOpen={isMobileModalOpen} onClose={() => setIsMobileModalOpen(false)} />
    </div>
  );
};

export default App;

