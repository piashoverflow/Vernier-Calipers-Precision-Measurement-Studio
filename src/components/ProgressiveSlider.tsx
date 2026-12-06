import React from 'react';

interface ProgressiveSliderProps {
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  displayValue?: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  minLabel?: string;
  maxLabel?: string;
}

export const ProgressiveSlider: React.FC<ProgressiveSliderProps> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  unit = '',
  displayValue,
  disabled = false,
  onChange,
  minLabel,
  maxLabel,
}) => {
  const clamped = Math.min(max, Math.max(min, value));
  const fillPercent = max > min ? ((clamped - min) / (max - min)) * 100 : 0;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-sm font-semibold text-slate-900 leading-tight"
        >
          {label}
        </label>
        <span className="font-mono-tabular text-sm font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-lg whitespace-nowrap shrink-0">
          {displayValue ?? value.toFixed(1)}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>

      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={clamped}
        disabled={disabled}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="progressive-slider"
        style={
          {
            '--slider-fill': `${fillPercent.toFixed(2)}%`,
          } as React.CSSProperties
        }
      />

      {(minLabel || maxLabel) && (
        <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-500">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      )}
    </div>
  );
};
