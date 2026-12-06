import React from 'react';
import {
  Crosshair,
  Eye,
  EyeOff,
  GraduationCap,
  Magnet,
  Minimize2,
  RefreshCw,
  Ruler,
  SlidersHorizontal,
} from 'lucide-react';
import { ANATOMY_PARTS, TEST_OBJECT_PRESETS, UI_TEXT } from '../data/i18n';
import {
  AnatomyPartId,
  LabModule,
  Language,
  MeasurementMode,
  ObjectKind,
} from '../types/caliper';
import { formatNumber, formatSigned } from '../utils/metrology';
import { ProgressiveSlider } from './ProgressiveSlider';

interface LeftControlDockProps {
  module: LabModule;
  lang: Language;
  sMm: number;
  n: number;
  vcMm: number;
  jawOpeningMm: number;
  showAnatomyLabels: boolean;
  selectedPart: AnatomyPartId;
  measurementMode: MeasurementMode;
  objectKind: ObjectKind;
  objectSizeMm: number;
  zeroErrorMm: number;
  isJawsClosedForCheck: boolean;
  quizMode: boolean;
  showQuizGuides: boolean;
  onChangeS: (s: number) => void;
  onChangeN: (n: number) => void;
  onToggleAnatomyLabels: () => void;
  onSelectPart: (part: AnatomyPartId) => void;
  onJawChange: (mm: number) => void;
  onChangeMeasurementMode: (mode: MeasurementMode) => void;
  onChangeObjectKind: (kind: ObjectKind) => void;
  onChangeObjectSize: (mm: number) => void;
  onSnapToObject: () => void;
  onChangeZeroError: (mm: number) => void;
  onSetJawsClosedForCheck: (closed: boolean) => void;
  onToggleQuizMode: () => void;
  onNewQuizProblem: () => void;
  onToggleQuizGuides: () => void;
}

export const LeftControlDock: React.FC<LeftControlDockProps> = ({
  module,
  lang,
  sMm,
  n,
  vcMm,
  jawOpeningMm,
  showAnatomyLabels,
  selectedPart,
  measurementMode,
  objectKind,
  objectSizeMm,
  zeroErrorMm,
  isJawsClosedForCheck,
  quizMode,
  showQuizGuides,
  onChangeS,
  onChangeN,
  onToggleAnatomyLabels,
  onSelectPart,
  onJawChange,
  onChangeMeasurementMode,
  onChangeObjectKind,
  onChangeObjectSize,
  onSnapToObject,
  onChangeZeroError,
  onSetJawsClosedForCheck,
  onToggleQuizMode,
  onNewQuizProblem,
  onToggleQuizGuides,
}) => {
  const t = UI_TEXT[lang];
  const activeModePresets = TEST_OBJECT_PRESETS.filter(
    (p) => p.mode === measurementMode
  );
  const currentPreset =
    TEST_OBJECT_PRESETS.find((p) => p.id === objectKind) ?? TEST_OBJECT_PRESETS[0];

  const jawMin =
    module === 2 && measurementMode === 'external'
      ? objectSizeMm
      : module === 3 && !isJawsClosedForCheck
      ? objectSizeMm
      : 0;
  const jawMax =
    module === 2 && measurementMode !== 'external'
      ? objectSizeMm
      : module === 1
      ? 58
      : 68;

  return (
    <aside className="w-full lg:w-[292px] xl:w-[306px] shrink-0 bg-white/95 backdrop-blur-sm border border-sky-200 shadow-sm rounded-2xl p-4 flex flex-col gap-4 studio-scroll lg:h-full lg:overflow-y-auto">
      {/* Dock Header */}
      <div className="flex items-center gap-2 pb-3 border-b border-sky-100">
        <SlidersHorizontal className="w-4 h-4 text-emerald-600 shrink-0" />
        <h2 className="text-base font-bold text-slate-950 tracking-tight">
          {t.controlsTitle}
        </h2>
      </div>

      {/* ================= MODULE 1 CONTROLS ================= */}
      {module === 1 && (
        <div className="space-y-5">
          {/* Vernier Divisions Selector (n = 10, 20, 50) */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.vernierDivisions}
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {([10, 20, 50] as const).map((div) => {
                const active = n === div;
                const vcVal = sMm / div;
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => onChangeN(div)}
                    className={`py-2 px-2 rounded-lg text-center transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <div className="font-mono-tabular text-sm font-bold leading-tight">
                      n = {div}
                    </div>
                    <div
                      className={`font-mono-tabular text-[11px] mt-0.5 ${
                        active ? 'text-emerald-100' : 'text-slate-500'
                      }`}
                    >
                      {formatNumber(vcVal, vcVal < 0.09 ? 2 : 1)} mm
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Smallest Main Scale Division (s = 1.0 mm or 0.5 mm) */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.smallestMainDiv}
            </label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {([1.0, 0.5] as const).map((val) => {
                const active = Math.abs(sMm - val) < 0.01;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => onChangeS(val)}
                    className={`py-2 px-3 rounded-lg text-sm font-mono-tabular font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    s = {val.toFixed(1)} mm
                  </button>
                );
              })}
            </div>
          </div>

          {/* Slide Jaws Smoothly Progressive Slider */}
          <div className="pt-2 border-t border-sky-100">
            <ProgressiveSlider
              id="m1-jaw-slider"
              label={t.slideJawsSmoothly}
              value={jawOpeningMm}
              min={0}
              max={58}
              step={vcMm}
              unit="mm"
              displayValue={formatNumber(jawOpeningMm, vcMm < 0.09 ? 2 : 1)}
              minLabel="0.0 mm"
              maxLabel="58.0 mm"
              onChange={onJawChange}
            />
          </div>

          {/* Show Interactive Anatomy Labels Toggle */}
          <div className="pt-2 border-t border-sky-100">
            <button
              type="button"
              onClick={onToggleAnatomyLabels}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                showAnatomyLabels
                  ? 'bg-sky-50 border-sky-300 text-slate-950'
                  : 'bg-white border-sky-200 text-slate-600 hover:bg-sky-50/50'
              }`}
            >
              <span className="flex items-center gap-2">
                {showAnatomyLabels ? (
                  <Eye className="w-4 h-4 text-emerald-600" />
                ) : (
                  <EyeOff className="w-4 h-4 text-slate-400" />
                )}
                <span>{t.showAnatomyLabels}</span>
              </span>
              <span
                className={`w-10 h-5.5 rounded-full p-0.5 transition-colors flex items-center ${
                  showAnatomyLabels ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs block" />
              </span>
            </button>
          </div>

          {/* 6 Interactive Anatomy Parts Quick List */}
          <div className="pt-2 border-t border-sky-100 space-y-2">
            <div className="text-sm font-semibold text-slate-900">
              {t.anatomyPartsList}
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {ANATOMY_PARTS.map((part) => {
                const active = selectedPart === part.id;
                return (
                  <button
                    key={part.id}
                    type="button"
                    onClick={() => onSelectPart(part.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-50 border border-emerald-300 text-slate-950 font-semibold'
                        : 'bg-sky-50/50 border border-transparent text-slate-700 hover:bg-sky-50 hover:border-sky-200'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full font-mono-tabular text-xs font-bold flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-emerald-600 text-white'
                          : 'bg-white border border-sky-300 text-sky-700'
                      }`}
                    >
                      {part.index}
                    </span>
                    <span className="truncate">{part.shortName[lang]}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODULE 2 CONTROLS ================= */}
      {module === 2 && (
        <div className="space-y-5">
          {/* 3 Measurement Mode Tabs */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.measurementMode}
            </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {(
                [
                  { id: 'external', label: t.modeExternal },
                  { id: 'internal', label: t.modeInternal },
                  { id: 'depth', label: t.modeDepth },
                ] as const
              ).map((m) => {
                const active = measurementMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onChangeMeasurementMode(m.id)}
                    className={`py-2 px-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Object Preset Selector */}
          <div className="space-y-2">
            <label
              htmlFor="m2-object-select"
              className="block text-sm font-semibold text-slate-900"
            >
              {t.testObject}
            </label>
            <select
              id="m2-object-select"
              value={objectKind}
              onChange={(e) => onChangeObjectKind(e.target.value as ObjectKind)}
              className="w-full rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-sm font-semibold text-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              {activeModePresets.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label[lang]} — {preset.subtitle[lang]}
                </option>
              ))}
            </select>
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <span>{currentPreset.material[lang]}</span>
              <span aria-hidden="true">·</span>
              <span>{currentPreset.subtitle[lang]}</span>
            </div>
          </div>

          {/* Custom Object Size Slider */}
          <div className="pt-2 border-t border-sky-100">
            <ProgressiveSlider
              id="m2-object-size"
              label={t.customObjectSize}
              value={objectSizeMm}
              min={currentPreset.minMm}
              max={currentPreset.maxMm}
              step={vcMm}
              unit="mm"
              displayValue={formatNumber(objectSizeMm, vcMm < 0.09 ? 2 : 1)}
              minLabel={`${currentPreset.minMm.toFixed(0)} mm`}
              maxLabel={`${currentPreset.maxMm.toFixed(0)} mm`}
              onChange={onChangeObjectSize}
            />
          </div>

          {/* Jaw Position Slider */}
          <div className="pt-2 border-t border-sky-100 space-y-3">
            <ProgressiveSlider
              id="m2-jaw-slider"
              label={t.jawPosition}
              value={jawOpeningMm}
              min={jawMin}
              max={jawMax}
              step={vcMm}
              unit="mm"
              displayValue={formatNumber(jawOpeningMm, vcMm < 0.09 ? 2 : 1)}
              minLabel={`${jawMin.toFixed(1)} mm`}
              maxLabel={`${jawMax.toFixed(1)} mm`}
              onChange={onJawChange}
            />

            <button
              type="button"
              onClick={onSnapToObject}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
            >
              <Magnet className="w-4 h-4 shrink-0" />
              <span>{t.snapJawsToObject}</span>
            </button>
          </div>

          {/* Vernier Divisions quick selector in Module 2 */}
          <div className="pt-2 border-t border-sky-100 space-y-2">
            <label className="block text-sm font-semibold text-slate-900">
              {t.vernierDivisions}
            </label>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-sky-50 border border-sky-200 rounded-xl">
              {([10, 20, 50] as const).map((div) => {
                const active = n === div;
                return (
                  <button
                    key={div}
                    type="button"
                    onClick={() => onChangeN(div)}
                    className={`py-1.5 px-2 rounded-lg font-mono-tabular text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    n = {div}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================= MODULE 3 CONTROLS ================= */}
      {module === 3 && (
        <div className="space-y-5">
          {/* Student Practice / Quiz Mode Toggle Card */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onToggleQuizMode}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-xl border text-left transition-all cursor-pointer ${
                quizMode
                  ? 'bg-emerald-50 border-emerald-400 text-slate-950'
                  : 'bg-sky-50/70 border-sky-200 text-slate-900 hover:bg-sky-50'
              }`}
            >
              <span className="flex items-center gap-2.5 pr-2">
                <GraduationCap
                  className={`w-5 h-5 shrink-0 ${
                    quizMode ? 'text-emerald-600' : 'text-sky-600'
                  }`}
                />
                <span>
                  <span className="block text-sm font-bold leading-snug">
                    {t.quizModeToggle}
                  </span>
                  <span className="block text-xs text-slate-600 mt-0.5">
                    {t.quizModeHint}
                  </span>
                </span>
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                  quizMode ? 'bg-emerald-600 justify-end' : 'bg-slate-300 justify-start'
                }`}
              >
                <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
              </span>
            </button>

            {quizMode && (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={onNewQuizProblem}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" />
                  <span>{t.newRandomProblem}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleQuizGuides}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl border border-sky-200 bg-white text-xs font-semibold text-slate-700 hover:bg-sky-50 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1.5">
                    <Crosshair className="w-3.5 h-3.5 text-sky-600" />
                    <span>{t.showVisualGuides}</span>
                  </span>
                  <span className="font-mono-tabular font-bold text-emerald-700">
                    {showQuizGuides ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            )}
          </div>

          {/* Calibration Action: Close Jaws Completely vs Measure Object */}
          <div className="pt-2 border-t border-sky-100 space-y-2">
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => onSetJawsClosedForCheck(true)}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  isJawsClosedForCheck
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                    : 'bg-white border-sky-200 text-slate-800 hover:bg-sky-50'
                }`}
              >
                <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t.closeJawsCheck}</span>
              </button>
              <button
                type="button"
                onClick={() => onSetJawsClosedForCheck(false)}
                className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  !isJawsClosedForCheck
                    ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                    : 'bg-white border-sky-200 text-slate-800 hover:bg-sky-50'
                }`}
              >
                <Ruler className="w-3.5 h-3.5 shrink-0" />
                <span>{t.measureObjectBtn}</span>
              </button>
            </div>
          </div>

          {/* Zero Error Calibration Slider & Presets (hidden/locked during Quiz Mode) */}
          {!quizMode && (
            <>
              <div className="pt-2 border-t border-sky-100 space-y-3">
                <ProgressiveSlider
                  id="m3-zero-error-slider"
                  label={t.zeroErrorSlider}
                  value={zeroErrorMm}
                  min={-0.5}
                  max={0.5}
                  step={0.1}
                  unit="mm"
                  displayValue={`${formatSigned(zeroErrorMm, 1)}`}
                  minLabel="−0.5 mm"
                  maxLabel="+0.5 mm"
                  onChange={onChangeZeroError}
                />

                {/* Quick Presets */}
                <div className="grid grid-cols-1 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeZeroError(0)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      Math.abs(zeroErrorMm) < 0.01
                        ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                        : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    <span>{t.presetNoError}</span>
                    <span className="font-mono-tabular">0.0 mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeZeroError(0.3)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      Math.abs(zeroErrorMm - 0.3) < 0.01
                        ? 'bg-amber-50 border-amber-400 text-amber-900'
                        : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    <span>{t.presetPosError}</span>
                    <span className="font-mono-tabular">+0.3 mm</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeZeroError(-0.4)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      Math.abs(zeroErrorMm + 0.4) < 0.01
                        ? 'bg-rose-50 border-rose-400 text-rose-900'
                        : 'bg-white border-sky-200 text-slate-700 hover:bg-sky-50'
                    }`}
                  >
                    <span>{t.presetNegError}</span>
                    <span className="font-mono-tabular">−0.4 mm</span>
                  </button>
                </div>
              </div>

              {/* Specimen Size & Jaw Control in Calibration Explore Mode */}
              <div className="pt-2 border-t border-sky-100 space-y-4">
                <ProgressiveSlider
                  id="m3-object-size"
                  label={t.customObjectSize}
                  value={objectSizeMm}
                  min={10}
                  max={56}
                  step={0.1}
                  unit="mm"
                  displayValue={formatNumber(objectSizeMm, 1)}
                  minLabel="10.0 mm"
                  maxLabel="56.0 mm"
                  onChange={onChangeObjectSize}
                />

                {!isJawsClosedForCheck && (
                  <button
                    type="button"
                    onClick={onSnapToObject}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold shadow-xs transition-colors cursor-pointer"
                  >
                    <Magnet className="w-4 h-4 shrink-0" />
                    <span>{t.snapJawsToObject}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </aside>
  );
};
