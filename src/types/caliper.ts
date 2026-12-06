export type LabModule = 1 | 2 | 3;

export type Language = 'bn' | 'en';

export type MeasurementMode = 'external' | 'internal' | 'depth';

export type ObjectKind =
  | 'brass_cylinder'
  | 'steel_bob'
  | 'glass_block'
  | 'glass_beaker'
  | 'metal_pipe'
  | 'test_tube'
  | 'metal_cup';

export type AnatomyPartId =
  | 'main_scale'
  | 'vernier_scale'
  | 'outside_jaws'
  | 'inside_jaws'
  | 'depth_rod'
  | 'thumb_screw';

export interface TestObjectPreset {
  id: ObjectKind;
  mode: MeasurementMode;
  defaultSizeMm: number;
  minMm: number;
  maxMm: number;
  label: Record<Language, string>;
  subtitle: Record<Language, string>;
  material: Record<Language, string>;
}

export interface AnatomyPartInfo {
  id: AnatomyPartId;
  index: number;
  name: Record<Language, string>;
  shortName: Record<Language, string>;
  description: Record<Language, string>;
  metrologyTip: Record<Language, string>;
}

export interface MetrologyReading {
  /** Smallest main scale division in mm (1.0 or 0.5) */
  sMm: number;
  /** Number of vernier scale divisions (10, 20, or 50) */
  n: number;
  /** Vernier constant VC = s / n in mm */
  vcMm: number;
  /** Vernier constant in cm */
  vcCm: number;
  /** True jaw opening distance in mm (>= 0) */
  jawOpeningMm: number;
  /** Active zero error in mm (positive, negative, or 0) */
  zeroErrorMm: number;
  /** Zero error in cm */
  zeroErrorCm: number;
  /** Apparent position of vernier zero on main scale: jawOpeningMm + zeroErrorMm */
  apparentMm: number;
  /** Apparent reading in cm */
  apparentCm: number;
  /** Main scale reading immediately to the left of Vernier 0, in mm */
  mainScaleMm: number;
  /** Main scale reading in cm */
  mainScaleCm: number;
  /** Coinciding vernier division index (0 .. n-1) for current apparent position */
  vernierCoincidence: number;
  /** Zero-closed coinciding vernier division k (0 if e=0; e/VC if e>0; n - |e|/VC if e<0) */
  zeroErrorCoincidenceK: number;
  /** Zero error category */
  zeroErrorType: 'none' | 'positive' | 'negative';
  /** Corrected final length L = apparentMm - zeroErrorMm in mm */
  correctedMm: number;
  /** Corrected final length in cm */
  correctedCm: number;
  /** True when apparent position is below 0 mm (jaws closed with negative zero error) */
  isBelowZero: boolean;
}

export interface QuizProblem {
  id: number;
  objectKind: ObjectKind;
  trueLengthMm: number;
  zeroErrorMm: number;
  sMm: number;
  n: number;
  expectedM_cm: number;
  expectedV: number;
  expectedE_cm: number;
  expectedL_cm: number;
}

export interface QuizInputs {
  mainScaleCm: string;
  vernierV: string;
  zeroErrorCm: string;
  finalLengthCm: string;
}

export interface QuizFieldResult {
  correct: boolean;
  expected: string;
  entered: string;
  hint: Record<Language, string>;
}

export interface QuizEvaluation {
  allCorrect: boolean;
  mainScale: QuizFieldResult;
  vernierV: QuizFieldResult;
  zeroError: QuizFieldResult;
  finalLength: QuizFieldResult;
}
