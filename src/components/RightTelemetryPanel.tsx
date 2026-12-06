import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Info,
  Lock,
  Sparkles,
  Unlock,
  XCircle,
} from 'lucide-react';
import { ANATOMY_PARTS, UI_TEXT } from '../data/i18n';
import {
  AnatomyPartId,
  LabModule,
  Language,
  MetrologyReading,
  QuizEvaluation,
  QuizInputs,
  QuizProblem,
} from '../types/caliper';
import {
  formatNumber,
  formatSigned,
  getPrecisionDigits,
} from '../utils/metrology';

interface RightTelemetryPanelProps {
  module: LabModule;
  lang: Language;
  reading: MetrologyReading;
  selectedPart: AnatomyPartId;
  objectSizeMm: number;
  isJawsClosedForCheck: boolean;
  quizMode: boolean;
  quizProblem: QuizProblem;
  quizInputs: QuizInputs;
  quizEvaluation: QuizEvaluation | null;
  quizStats: { solved: number; attempted: number };
  onQuizInputChange: (field: keyof QuizInputs, value: string) => void;
  onCheckQuiz: () => void;
  onRevealQuiz: () => void;
}

export const RightTelemetryPanel: React.FC<RightTelemetryPanelProps> = ({
  module,
  lang,
  reading,
  selectedPart,
  objectSizeMm,
  isJawsClosedForCheck,
  quizMode,
  quizProblem,
  quizInputs,
  quizEvaluation,
  quizStats,
  onQuizInputChange,
  onCheckQuiz,
  onRevealQuiz,
}) => {
  const t = UI_TEXT[lang];
  const digits = getPrecisionDigits(reading.vcMm);
  const partInfo =
    ANATOMY_PARTS.find((p) => p.id === selectedPart) ?? ANATOMY_PARTS[0];

  const isClamped =
    !isJawsClosedForCheck &&
    Math.abs(reading.jawOpeningMm - objectSizeMm) < reading.vcMm * 0.45;

  return (
    <aside className="w-full lg:w-[292px] xl:w-[306px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 shadow-sm rounded-2xl p-4 flex flex-col gap-4 studio-scroll lg:h-full lg:overflow-y-auto">
      {/* Panel Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-sky-100">
        <div className="flex items-center gap-2">
          {module === 3 && quizMode ? (
            <ClipboardCheck className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <Activity className="w-4 h-4 text-sky-600 shrink-0" />
          )}
          <h2 className="text-base font-bold text-slate-950 tracking-tight">
            {module === 3 && quizMode ? t.quizWorkbenchTitle : t.telemetryTitle}
          </h2>
        </div>

        {module === 3 && quizMode && (
          <span className="text-xs font-mono-tabular font-semibold text-slate-600 whitespace-nowrap">
            {t.quizSolvedLabel}: {quizStats.solved}/{quizStats.attempted}
          </span>
        )}
      </div>

      {/* ================= MODULE 1 TELEMETRY ================= */}
      {module === 1 && (
        <div className="space-y-5">
          {/* Vernier Constant Live Derivation */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              {t.vcDerivationTitle}
            </h3>

            <div className="bg-sky-50/80 border border-sky-200 rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-medium text-slate-600">
                {t.vcFormulaNote}
              </div>

              <div className="flex items-baseline justify-between border-t border-sky-200/70 pt-2">
                <span className="text-xs font-semibold text-slate-700">
                  VC = s / n
                </span>
                <span className="font-mono-tabular text-sm font-bold text-slate-900">
                  {reading.sMm.toFixed(1)} / {reading.n}
                </span>
              </div>

              <div className="flex items-baseline justify-between border-t border-sky-200/70 pt-2">
                <span className="text-xs font-semibold text-emerald-800">
                  {t.vernierConstantVC}
                </span>
                <div className="text-right font-mono-tabular">
                  <div className="text-lg font-extrabold text-emerald-700 leading-tight">
                    {formatNumber(reading.vcMm, digits.mm)} mm
                  </div>
                  <div className="text-xs font-semibold text-slate-600">
                    = {formatNumber(reading.vcCm, digits.cm)} cm
                  </div>
                </div>
              </div>
            </div>

            {/* Live Jaw Demo Reading */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="bg-slate-50 border border-sky-100 rounded-xl p-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  1 MSD (s)
                </div>
                <div className="font-mono-tabular text-sm font-bold text-slate-950 mt-0.5">
                  {reading.sMm.toFixed(2)} mm
                </div>
              </div>
              <div className="bg-slate-50 border border-sky-100 rounded-xl p-2.5">
                <div className="text-[11px] font-medium text-slate-500">
                  1 VSD
                </div>
                <div className="font-mono-tabular text-sm font-bold text-slate-950 mt-0.5">
                  {formatNumber(((reading.n - 1) / reading.n) * reading.sMm, 3)} mm
                </div>
              </div>
            </div>
          </div>

          {/* Selected Anatomy Component Inspector */}
          <div className="pt-4 border-t border-sky-100 space-y-2.5">
            <div className="text-xs font-semibold text-sky-700">
              {t.partInspectorTitle} · #{partInfo.index}
            </div>
            <h3 className="text-base font-bold text-slate-950 leading-snug">
              {partInfo.name[lang]}
            </h3>
            <p className="text-sm text-slate-700 leading-relaxed">
              {partInfo.description[lang]}
            </p>
            <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-start gap-2">
              <Info className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <p className="text-xs text-emerald-950 leading-relaxed">
                {partInfo.metrologyTip[lang]}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODULE 2 TELEMETRY ================= */}
      {module === 2 && (
        <div className="space-y-4">
          {/* Explicit Clamping State Indicator (Icon + Text, never color-only) */}
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold ${
              isClamped
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-sky-50 border-sky-200 text-sky-900'
            }`}
          >
            {isClamped ? (
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <span>{isClamped ? t.clampedStatus : t.openStatus}</span>
          </div>

          {/* Step-by-Step Breakdown List */}
          <div className="divide-y divide-sky-100 border border-sky-200 rounded-xl overflow-hidden bg-white">
            {/* M */}
            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-sky-800">
                  {t.mainScaleM}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'bn' ? 'ভার্নিয়ার ০-এর বামে' : 'Left of Vernier 0'}
                </div>
              </div>
              <div className="text-right font-mono-tabular">
                <div className="text-base font-bold text-slate-950">
                  {formatNumber(reading.mainScaleMm, reading.sMm < 1 ? 1 : 0)} mm
                </div>
                <div className="text-xs font-medium text-slate-500">
                  {formatNumber(reading.mainScaleCm, digits.cm)} cm
                </div>
              </div>
            </div>

            {/* V */}
            <div className="p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-emerald-800">
                  {t.vernierCoincidenceV}
                </div>
                <div className="text-[11px] text-slate-500">
                  {lang === 'bn' ? 'সমপাতিত দাগ নং' : 'Aligned division'}
                </div>
              </div>
              <div className="font-mono-tabular text-xl font-extrabold text-emerald-700">
                {reading.vernierCoincidence}
              </div>
            </div>

            {/* VC */}
            <div className="p-3 flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-700">
                {t.vernierConstantVC}
              </div>
              <div className="text-right font-mono-tabular">
                <div className="text-sm font-bold text-slate-900">
                  {formatNumber(reading.vcMm, digits.mm)} mm
                </div>
                <div className="text-[11px] text-slate-500">
                  {formatNumber(reading.vcCm, digits.cm)} cm
                </div>
              </div>
            </div>
          </div>

          {/* Live Formula Substitution Monitor */}
          <div className="bg-sky-50/90 border border-sky-200 rounded-xl p-4 space-y-2.5">
            <div className="text-xs font-bold text-slate-700">
              {t.apparentReading}
            </div>
            <div className="font-mono-tabular text-xs text-slate-700 bg-white border border-sky-200/80 rounded-lg p-2.5 leading-relaxed">
              L = {formatNumber(reading.mainScaleMm, reading.sMm < 1 ? 1 : 0)} + (
              {reading.vernierCoincidence} ×{' '}
              {formatNumber(reading.vcMm, digits.mm)})
            </div>
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-xs font-semibold text-slate-600">
                {lang === 'bn' ? 'মোট পাঠ (L)' : 'Total Reading (L)'}
              </span>
              <div className="text-right font-mono-tabular">
                <div className="text-2xl font-extrabold text-emerald-700 leading-none">
                  {formatNumber(reading.apparentMm, digits.mm)} mm
                </div>
                <div className="text-sm font-bold text-slate-800 mt-1">
                  = {formatNumber(reading.apparentCm, digits.cm)} cm
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODULE 3 EXPLORE MODE TELEMETRY ================= */}
      {module === 3 && !quizMode && (
        <div className="space-y-4">
          {/* Status Header */}
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold ${
              isJawsClosedForCheck
                ? 'bg-sky-50 border-sky-300 text-sky-900'
                : isClamped
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-slate-50 border-slate-200 text-slate-700'
            }`}
          >
            {isJawsClosedForCheck ? (
              <Info className="w-4 h-4 text-sky-600 shrink-0" />
            ) : isClamped ? (
              <Lock className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Unlock className="w-4 h-4 text-slate-500 shrink-0" />
            )}
            <span>
              {isJawsClosedForCheck
                ? t.closedStatus
                : isClamped
                ? t.clampedStatus
                : t.openStatus}
            </span>
          </div>

          {/* Zero Error Diagnostic Card */}
          <div
            className={`rounded-xl border p-3.5 space-y-2 ${
              reading.zeroErrorType === 'none'
                ? 'bg-emerald-50/60 border-emerald-200'
                : reading.zeroErrorType === 'positive'
                ? 'bg-amber-50/70 border-amber-300'
                : 'bg-rose-50/70 border-rose-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                {reading.zeroErrorType === 'none' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      reading.zeroErrorType === 'positive'
                        ? 'text-amber-600'
                        : 'text-rose-600'
                    }`}
                  />
                )}
                <span>
                  {reading.zeroErrorType === 'none'
                    ? t.zeroErrorNone
                    : reading.zeroErrorType === 'positive'
                    ? t.zeroErrorPos
                    : t.zeroErrorNeg}
                </span>
              </span>
              <span className="font-mono-tabular text-sm font-extrabold text-slate-950">
                {formatSigned(reading.zeroErrorCm, 2)} cm
              </span>
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              {reading.zeroErrorType === 'none'
                ? t.zeroErrorRuleNone
                : reading.zeroErrorType === 'positive'
                ? t.zeroErrorRulePos
                : t.zeroErrorRuleNeg}
            </p>

            <div className="flex items-center justify-between text-xs pt-1 border-t border-black/5">
              <span className="text-slate-600">{t.coincidingMarkK}</span>
              <span className="font-mono-tabular font-bold text-slate-900">
                k = {reading.zeroErrorCoincidenceK}
              </span>
            </div>
          </div>

          {/* Live Substitution Breakdown */}
          <div className="divide-y divide-sky-100 border border-sky-200 rounded-xl bg-white">
            <div className="p-2.5 px-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">{t.mainScaleM}</span>
              <span className="font-mono-tabular font-bold text-slate-950">
                {reading.isBelowZero
                  ? '< 0.00 cm'
                  : `${formatNumber(reading.mainScaleCm, 2)} cm`}
              </span>
            </div>
            <div className="p-2.5 px-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                {t.vernierCoincidenceV}
              </span>
              <span className="font-mono-tabular font-bold text-emerald-700">
                V = {reading.vernierCoincidence}
              </span>
            </div>
            <div className="p-2.5 px-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">
                {t.apparentReading}
              </span>
              <span className="font-mono-tabular font-bold text-slate-900">
                {formatSigned(reading.apparentCm, 2)} cm
              </span>
            </div>
            <div className="p-2.5 px-3 flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">{t.zeroErrorE}</span>
              <span className="font-mono-tabular font-bold text-slate-900">
                {formatSigned(reading.zeroErrorCm, 2)} cm
              </span>
            </div>
          </div>

          {/* Universal Formula Result */}
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-3.5 space-y-2">
            <div className="text-xs font-bold text-slate-800 font-mono-tabular">
              {t.universalFormula}
            </div>
            <div className="font-mono-tabular text-xs text-slate-700 bg-white border border-sky-200/70 rounded-lg p-2">
              L = {formatSigned(reading.apparentCm, 2)} − (
              {formatSigned(reading.zeroErrorCm, 2)})
            </div>
            <div className="flex items-baseline justify-between pt-1">
              <span className="text-xs font-bold text-slate-800">
                {t.correctedLengthL}
              </span>
              <div className="text-right font-mono-tabular">
                <div className="text-2xl font-extrabold text-emerald-700 leading-none">
                  {formatNumber(reading.correctedCm, 2)} cm
                </div>
                <div className="text-xs font-semibold text-slate-600 mt-1">
                  = {formatNumber(reading.correctedMm, 1)} mm
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODULE 3 STUDENT QUIZ WORKBENCH ================= */}
      {module === 3 && quizMode && (
        <div className="space-y-4">
          <div className="bg-sky-50 border border-sky-200 rounded-xl p-3 text-xs text-slate-800 leading-relaxed">
            <div className="font-bold text-sky-900 mb-1">
              {lang === 'bn'
                ? `সমস্যা #${quizProblem.id} · VC = 0.01 cm`
                : `Problem #${quizProblem.id} · VC = 0.01 cm`}
            </div>
            {t.quizInstruction}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onCheckQuiz();
            }}
            className="space-y-3"
          >
            {/* Input: M (cm) */}
            <QuizInputField
              id="quiz-m"
              label={t.inputM}
              placeholder="e.g. 2.40"
              value={quizInputs.mainScaleCm}
              onChange={(v) => onQuizInputChange('mainScaleCm', v)}
              result={quizEvaluation?.mainScale ?? null}
              lang={lang}
            />

            {/* Input: V (integer) */}
            <QuizInputField
              id="quiz-v"
              label={t.inputV}
              placeholder="0 – 9"
              value={quizInputs.vernierV}
              onChange={(v) => onQuizInputChange('vernierV', v)}
              result={quizEvaluation?.vernierV ?? null}
              lang={lang}
            />

            {/* Input: e (cm) */}
            <QuizInputField
              id="quiz-e"
              label={t.inputE}
              placeholder="e.g. +0.03 / -0.04 / 0"
              value={quizInputs.zeroErrorCm}
              onChange={(v) => onQuizInputChange('zeroErrorCm', v)}
              result={quizEvaluation?.zeroError ?? null}
              lang={lang}
            />

            {/* Input: L (cm) */}
            <QuizInputField
              id="quiz-l"
              label={t.inputL}
              placeholder="e.g. 2.49"
              value={quizInputs.finalLengthCm}
              onChange={(v) => onQuizInputChange('finalLengthCm', v)}
              result={quizEvaluation?.finalLength ?? null}
              lang={lang}
            />

            {/* Actions */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="submit"
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
              >
                {t.checkAnswer}
              </button>
              <button
                type="button"
                onClick={onRevealQuiz}
                className="py-2.5 px-3 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 text-slate-800 text-xs font-bold transition-colors cursor-pointer"
              >
                {t.revealSolution}
              </button>
            </div>
          </form>

          {/* Overall Evaluation Banner */}
          {quizEvaluation && (
            <div
              className={`rounded-xl border p-3 flex items-start gap-2 text-xs font-semibold ${
                quizEvaluation.allCorrect
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {quizEvaluation.allCorrect ? (
                <Sparkles className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span>
                {quizEvaluation.allCorrect
                  ? t.quizAllCorrect
                  : t.quizNeedsReview}
              </span>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};

interface QuizInputFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  result: QuizEvaluation['mainScale'] | null;
  lang: Language;
}

const QuizInputField: React.FC<QuizInputFieldProps> = ({
  id,
  label,
  placeholder,
  value,
  onChange,
  result,
  lang,
}) => {
  const borderClass = result
    ? result.correct
      ? 'border-emerald-400 bg-emerald-50/40 focus:ring-emerald-500'
      : 'border-rose-400 bg-rose-50/40 focus:ring-rose-500'
    : 'border-sky-200 bg-white focus:ring-emerald-500';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-xs font-semibold text-slate-800">
          {label}
        </label>
        {result && (
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-bold ${
              result.correct ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {result.correct ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <XCircle className="w-3.5 h-3.5" />
            )}
            <span className="font-mono-tabular">{result.expected}</span>
          </span>
        )}
      </div>

      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-xl border px-3 py-2 font-mono-tabular text-sm font-semibold text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${borderClass}`}
      />

      {result && (
        <p
          className={`text-[11px] leading-snug ${
            result.correct ? 'text-emerald-800' : 'text-rose-700'
          }`}
        >
          {result.hint[lang]}
        </p>
      )}
    </div>
  );
};
