/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, RotateCcw } from 'lucide-react';
import { CaliperCanvas } from './components/CaliperCanvas';
import { LeftControlDock } from './components/LeftControlDock';
import { RightTelemetryPanel } from './components/RightTelemetryPanel';
import { TEST_OBJECT_PRESETS, UI_TEXT } from './data/i18n';
import {
  AnatomyPartId,
  LabModule,
  Language,
  MeasurementMode,
  ObjectKind,
  QuizEvaluation,
  QuizInputs,
  QuizProblem,
} from './types/caliper';
import {
  computeMetrology,
  evaluateQuizSubmission,
  formatNumber,
  formatSigned,
  generateQuizProblem,
  snapToVc,
} from './utils/metrology';

const EMPTY_QUIZ_INPUTS: QuizInputs = {
  mainScaleCm: '',
  vernierV: '',
  zeroErrorCm: '',
  finalLengthCm: '',
};

export default function App() {
  const [lang, setLang] = useState<Language>('bn');
  const [module, setModule] = useState<LabModule>(1);
  const [isStageExpanded, setIsStageExpanded] = useState<boolean>(false);

  // Caliper mechanical parameters
  const [sMm, setSMm] = useState<number>(1.0);
  const [n, setN] = useState<number>(10);
  const [jawOpeningMm, setJawOpeningMm] = useState<number>(16.4);

  // Module 1 state
  const [showAnatomyLabels, setShowAnatomyLabels] = useState<boolean>(true);
  const [selectedPart, setSelectedPart] = useState<AnatomyPartId>('vernier_scale');

  // Module 2 state
  const [measurementMode, setMeasurementMode] = useState<MeasurementMode>('external');
  const [objectKind, setObjectKind] = useState<ObjectKind>('brass_cylinder');
  const [objectSizeMm, setObjectSizeMm] = useState<number>(26.4);

  // Module 3 state
  const [zeroErrorMm, setZeroErrorMm] = useState<number>(0.3);
  const [isJawsClosedForCheck, setIsJawsClosedForCheck] = useState<boolean>(false);
  const [quizMode, setQuizMode] = useState<boolean>(false);
  const [showQuizGuides, setShowQuizGuides] = useState<boolean>(false);
  const [quizProblem, setQuizProblem] = useState<QuizProblem>(() =>
    generateQuizProblem(0)
  );
  const [quizInputs, setQuizInputs] = useState<QuizInputs>(EMPTY_QUIZ_INPUTS);
  const [quizEvaluation, setQuizEvaluation] = useState<QuizEvaluation | null>(null);
  const [quizStats, setQuizStats] = useState<{ solved: number; attempted: number }>({
    solved: 0,
    attempted: 0,
  });
  const [quizScoredForId, setQuizScoredForId] = useState<number | null>(null);

  // Animation ref for smooth jaw snapping
  const animRef = useRef<number | null>(null);
  const jawRef = useRef<number>(jawOpeningMm);
  jawRef.current = jawOpeningMm;

  const cancelJawAnim = useCallback(() => {
    if (animRef.current !== null) {
      window.cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
  }, []);

  const animateJawTo = useCallback(
    (targetMm: number) => {
      cancelJawAnim();
      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (prefersReduced) {
        setJawOpeningMm(targetMm);
        return;
      }

      const startMm = jawRef.current;
      const delta = targetMm - startMm;
      if (Math.abs(delta) < 0.01) {
        setJawOpeningMm(targetMm);
        return;
      }

      const durationMs = 200;
      const startTime = performance.now();

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(1, elapsed / durationMs);
        // Cubic ease-out
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startMm + delta * eased;
        setJawOpeningMm(progress < 1 ? current : targetMm);
        if (progress < 1) {
          animRef.current = window.requestAnimationFrame(step);
        } else {
          animRef.current = null;
        }
      };

      animRef.current = window.requestAnimationFrame(step);
    },
    [cancelJawAnim]
  );

  useEffect(() => {
    return () => cancelJawAnim();
  }, [cancelJawAnim]);

  // Sync document language attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Effective parameters for current module
  const effectiveS = module === 1 ? sMm : 1.0;
  const effectiveN = module === 3 ? 10 : n;
  const effectiveZeroErr = module === 3 ? zeroErrorMm : 0;

  const reading = useMemo(
    () => computeMetrology(jawOpeningMm, effectiveS, effectiveN, effectiveZeroErr),
    [jawOpeningMm, effectiveS, effectiveN, effectiveZeroErr]
  );

  // Switch Module cleanly with context-appropriate defaults
  const handleSelectModule = (nextModule: LabModule) => {
    cancelJawAnim();
    setModule(nextModule);
    if (nextModule === 1) {
      setIsJawsClosedForCheck(false);
      setJawOpeningMm(16.4);
    } else if (nextModule === 2) {
      setIsJawsClosedForCheck(false);
      const preset =
        TEST_OBJECT_PRESETS.find((p) => p.id === objectKind) ??
        TEST_OBJECT_PRESETS[0];
      const vc = 1.0 / n;
      const snappedSize = snapToVc(objectSizeMm || preset.defaultSizeMm, vc);
      setObjectSizeMm(snappedSize);
      setJawOpeningMm(snappedSize);
    } else if (nextModule === 3) {
      setN(10);
      setSMm(1.0);
      setIsJawsClosedForCheck(false);
      if (quizMode) {
        setObjectKind(quizProblem.objectKind);
        setObjectSizeMm(quizProblem.trueLengthMm);
        setZeroErrorMm(quizProblem.zeroErrorMm);
        setJawOpeningMm(quizProblem.trueLengthMm);
      } else {
        const clampedObj = snapToVc(Math.max(12, Math.min(54, objectSizeMm)), 0.1);
        setObjectKind('brass_cylinder');
        setObjectSizeMm(clampedObj);
        setJawOpeningMm(clampedObj);
      }
    }
  };

  // Module 2 mode & object handlers
  const handleChangeMeasurementMode = (nextMode: MeasurementMode) => {
    cancelJawAnim();
    setMeasurementMode(nextMode);
    const firstPreset =
      TEST_OBJECT_PRESETS.find((p) => p.mode === nextMode) ??
      TEST_OBJECT_PRESETS[0];
    setObjectKind(firstPreset.id);
    const vc = effectiveS / effectiveN;
    const nextSize = snapToVc(firstPreset.defaultSizeMm, vc);
    setObjectSizeMm(nextSize);
    setJawOpeningMm(nextSize);
  };

  const handleChangeObjectKind = (kind: ObjectKind) => {
    cancelJawAnim();
    setObjectKind(kind);
    const preset = TEST_OBJECT_PRESETS.find((p) => p.id === kind);
    if (preset) {
      const vc = effectiveS / effectiveN;
      const nextSize = snapToVc(preset.defaultSizeMm, vc);
      setObjectSizeMm(nextSize);
      setJawOpeningMm(nextSize);
    }
  };

  const handleChangeObjectSize = (newSizeMm: number) => {
    cancelJawAnim();
    const vc = effectiveS / effectiveN;
    const snapped = snapToVc(newSizeMm, vc);
    const wasClamped = Math.abs(jawOpeningMm - objectSizeMm) < vc * 0.6;
    setObjectSizeMm(snapped);

    if (module === 3 && isJawsClosedForCheck) {
      return;
    }

    if (wasClamped) {
      setJawOpeningMm(snapped);
    } else if (module === 2 && measurementMode !== 'external') {
      // Internal/depth: jaw cannot exceed inner cavity
      if (jawOpeningMm > snapped) setJawOpeningMm(snapped);
    } else {
      // External: jaw cannot pass inside solid object
      if (jawOpeningMm < snapped) setJawOpeningMm(snapped);
    }
  };

  const handleJawChange = (nextJawMm: number) => {
    cancelJawAnim();
    setJawOpeningMm(nextJawMm);
  };

  const handleSnapToObject = () => {
    if (module === 3 && isJawsClosedForCheck) {
      setIsJawsClosedForCheck(false);
    }
    animateJawTo(objectSizeMm);
  };

  const handleSetJawsClosedForCheck = (closed: boolean) => {
    setIsJawsClosedForCheck(closed);
    if (closed) {
      animateJawTo(0);
    } else {
      animateJawTo(objectSizeMm);
    }
  };

  const handleChangeN = (newN: number) => {
    setN(newN);
    const newVc = (module === 1 ? sMm : 1.0) / newN;
    setJawOpeningMm((prev) => snapToVc(prev, newVc));
    setObjectSizeMm((prev) => snapToVc(prev, newVc));
  };

  const handleChangeS = (newS: number) => {
    setSMm(newS);
    const newVc = newS / n;
    setJawOpeningMm((prev) => snapToVc(prev, newVc));
  };

  // Module 3 Quiz Mode handlers
  const startNewQuizProblem = useCallback(
    (prevId: number) => {
      const next = generateQuizProblem(prevId);
      setQuizProblem(next);
      setObjectKind(next.objectKind);
      setObjectSizeMm(next.trueLengthMm);
      setZeroErrorMm(next.zeroErrorMm);
      setIsJawsClosedForCheck(false);
      setQuizInputs(EMPTY_QUIZ_INPUTS);
      setQuizEvaluation(null);
      setQuizScoredForId(null);
      animateJawTo(next.trueLengthMm);
    },
    [animateJawTo]
  );

  const handleToggleQuizMode = () => {
    const nextQuiz = !quizMode;
    setQuizMode(nextQuiz);
    if (nextQuiz) {
      setN(10);
      setSMm(1.0);
      startNewQuizProblem(quizProblem.id);
    } else {
      setQuizEvaluation(null);
      setIsJawsClosedForCheck(false);
      setZeroErrorMm(0.3);
      setObjectKind('brass_cylinder');
      setObjectSizeMm(28.4);
      animateJawTo(28.4);
    }
  };

  const handleQuizInputChange = (field: keyof QuizInputs, value: string) => {
    setQuizInputs((prev) => ({ ...prev, [field]: value }));
  };

  const handleCheckQuiz = () => {
    const evaluation = evaluateQuizSubmission(quizProblem, quizInputs);
    setQuizEvaluation(evaluation);
    if (quizScoredForId !== quizProblem.id) {
      setQuizScoredForId(quizProblem.id);
      setQuizStats((prev) => ({
        solved: prev.solved + (evaluation.allCorrect ? 1 : 0),
        attempted: prev.attempted + 1,
      }));
    }
  };

  const handleRevealQuiz = () => {
    const solvedInputs: QuizInputs = {
      mainScaleCm: formatNumber(quizProblem.expectedM_cm, 2),
      vernierV: String(quizProblem.expectedV),
      zeroErrorCm: formatSigned(quizProblem.expectedE_cm, 2),
      finalLengthCm: formatNumber(quizProblem.expectedL_cm, 2),
    };
    setQuizInputs(solvedInputs);
    setQuizEvaluation(evaluateQuizSubmission(quizProblem, solvedInputs));
    if (quizScoredForId !== quizProblem.id) {
      setQuizScoredForId(quizProblem.id);
      setQuizStats((prev) => ({
        solved: prev.solved,
        attempted: prev.attempted + 1,
      }));
    }
  };

  // Global Reset for current module
  const handleReset = () => {
    cancelJawAnim();
    if (module === 1) {
      setSMm(1.0);
      setN(10);
      setShowAnatomyLabels(true);
      setSelectedPart('vernier_scale');
      animateJawTo(16.4);
    } else if (module === 2) {
      setN(10);
      setMeasurementMode('external');
      setObjectKind('brass_cylinder');
      setObjectSizeMm(26.4);
      animateJawTo(26.4);
    } else {
      if (quizMode) {
        startNewQuizProblem(quizProblem.id);
      } else {
        setN(10);
        setZeroErrorMm(0.3);
        setIsJawsClosedForCheck(false);
        setObjectKind('brass_cylinder');
        setObjectSizeMm(28.4);
        animateJawTo(28.4);
      }
    }
  };

  const t = UI_TEXT[lang];

  return (
    <div className="min-h-screen lg:h-screen bg-sky-50 text-slate-950 flex flex-col lg:overflow-hidden">
      {/* Top Navigation & Branding Bar — Full-bleed edge-to-edge */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-sky-200 shadow-2xs shrink-0">
        <div className="w-full px-3 lg:px-4 py-2.5 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2.5 xl:gap-5">
          {/* Left: Dynamic Studio Title */}
          <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-950 whitespace-nowrap shrink-0">
            {t.studioTitle}
          </h1>

          {/* Center: 3 Interactive Lab Mode Tabs (Pill Navigation) */}
          <nav
            aria-label="Laboratory Modules"
            className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1 p-1 bg-sky-50 border border-sky-200 rounded-full overflow-x-auto"
          >
            {(
              [
                { id: 1 as LabModule, label: t.tabs.m1 },
                { id: 2 as LabModule, label: t.tabs.m2 },
                { id: 3 as LabModule, label: t.tabs.m3 },
              ] as const
            ).map((tab) => {
              const active = module === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectModule(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-white/80'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Language Switcher, Reset Button, and Bold Red Institution Badge */}
          <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'bn' ? 'en' : 'bn'))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-slate-900 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-sky-700 shrink-0" />
              <span>{t.langToggle}</span>
            </button>

            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-sky-200 bg-white hover:bg-sky-50 text-slate-800 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-600 shrink-0" />
              <span>{t.reset}</span>
            </button>

            <span className="bg-rose-50 border border-rose-300 text-rose-600 font-extrabold px-3 py-1 rounded-full text-sm whitespace-nowrap shrink-0">
              উদ্ভাস
            </span>
          </div>
        </div>
      </header>

      {/* Global 3-Column Studio Workspace — Full-bleed edge-to-edge with expandable stage */}
      <main className="flex-1 min-h-0 w-full p-2.5 lg:p-3 flex flex-col lg:flex-row items-stretch gap-2.5 lg:gap-3">
        {/* Left Vertical Control Dock (hidden when Large View is active) */}
        {!isStageExpanded && (
          <LeftControlDock
            module={module}
            lang={lang}
            sMm={effectiveS}
            n={effectiveN}
            vcMm={reading.vcMm}
            jawOpeningMm={jawOpeningMm}
            showAnatomyLabels={showAnatomyLabels}
            selectedPart={selectedPart}
            measurementMode={measurementMode}
            objectKind={objectKind}
            objectSizeMm={objectSizeMm}
            zeroErrorMm={effectiveZeroErr}
            isJawsClosedForCheck={isJawsClosedForCheck}
            quizMode={quizMode}
            showQuizGuides={showQuizGuides}
            onChangeS={handleChangeS}
            onChangeN={handleChangeN}
            onToggleAnatomyLabels={() => setShowAnatomyLabels((p) => !p)}
            onSelectPart={setSelectedPart}
            onJawChange={handleJawChange}
            onChangeMeasurementMode={handleChangeMeasurementMode}
            onChangeObjectKind={handleChangeObjectKind}
            onChangeObjectSize={handleChangeObjectSize}
            onSnapToObject={handleSnapToObject}
            onChangeZeroError={setZeroErrorMm}
            onSetJawsClosedForCheck={handleSetJawsClosedForCheck}
            onToggleQuizMode={handleToggleQuizMode}
            onNewQuizProblem={() => startNewQuizProblem(quizProblem.id)}
            onToggleQuizGuides={() => setShowQuizGuides((p) => !p)}
          />
        )}

        {/* Center Flexible High-DPI HTML5 Canvas Stage (Maximized!) */}
        <section
          aria-label="Vernier Caliper Interactive Simulation Canvas"
          className="flex-1 min-w-0 min-h-0 flex flex-col"
        >
          <CaliperCanvas
            module={module}
            lang={lang}
            sMm={effectiveS}
            n={effectiveN}
            jawOpeningMm={jawOpeningMm}
            zeroErrorMm={effectiveZeroErr}
            reading={reading}
            measurementMode={measurementMode}
            objectKind={objectKind}
            objectSizeMm={objectSizeMm}
            isJawsClosedForCheck={isJawsClosedForCheck}
            showAnatomyLabels={showAnatomyLabels}
            selectedPart={selectedPart}
            onSelectPart={setSelectedPart}
            onJawChange={handleJawChange}
            quizMode={quizMode}
            showQuizGuides={showQuizGuides}
            onQuickCloseJaws={() => handleSetJawsClosedForCheck(true)}
            onQuickMeasureObject={() => handleSetJawsClosedForCheck(false)}
            isStageExpanded={isStageExpanded}
            onToggleStageExpanded={() => setIsStageExpanded((p) => !p)}
          />
        </section>

        {/* Right Telemetry Panel / Self-Test Workbench (hidden when Large View is active) */}
        {!isStageExpanded && (
          <RightTelemetryPanel
            module={module}
            lang={lang}
            reading={reading}
            selectedPart={selectedPart}
            objectSizeMm={objectSizeMm}
            isJawsClosedForCheck={isJawsClosedForCheck}
            quizMode={quizMode}
            quizProblem={quizProblem}
            quizInputs={quizInputs}
            quizEvaluation={quizEvaluation}
            quizStats={quizStats}
            onQuizInputChange={handleQuizInputChange}
            onCheckQuiz={handleCheckQuiz}
            onRevealQuiz={handleRevealQuiz}
          />
        )}
      </main>
    </div>
  );
}
