import {
  MetrologyReading,
  ObjectKind,
  QuizEvaluation,
  QuizInputs,
  QuizProblem,
} from '../types/caliper';

/**
 * Computes exact Vernier Caliper metrology readings without floating-point drift.
 */
export function computeMetrology(
  jawOpeningMm: number,
  sMm: number,
  n: number,
  zeroErrorMm: number
): MetrologyReading {
  const vcMm = roundTo(sMm / n, 6);
  const vcCm = roundTo(vcMm / 10, 6);

  // Quantize jawOpening and zeroError to micro-precision
  const safeJawMm = Math.max(0, roundTo(jawOpeningMm, 4));
  const safeZeroErrMm = roundTo(zeroErrorMm, 4);
  const apparentMm = roundTo(safeJawMm + safeZeroErrMm, 4);
  const apparentCm = roundTo(apparentMm / 10, 5);

  const isBelowZero = apparentMm < -1e-6;

  // Compute exact main scale reading M and vernier coincidence V
  let mainScaleMm = 0;
  let vernierCoincidence = 0;

  if (!isBelowZero) {
    const totalVcSteps = Math.round(apparentMm / vcMm);
    const mSteps = Math.floor(totalVcSteps / n);
    mainScaleMm = roundTo(mSteps * sMm, 4);
    vernierCoincidence = ((totalVcSteps % n) + n) % n;
  } else {
    // Jaws are closed (or near zero) with a negative zero error
    // Vernier 0 lies to the left of Main Scale 0
    const negSteps = Math.round(Math.abs(apparentMm) / vcMm);
    const wrapped = negSteps % n;
    mainScaleMm = -sMm; // lies between -sMm and 0
    vernierCoincidence = wrapped === 0 ? 0 : n - wrapped;
  }

  // Zero-closed coincidence k
  const errSteps = Math.round(safeZeroErrMm / vcMm);
  let zeroErrorType: 'none' | 'positive' | 'negative' = 'none';
  let zeroErrorCoincidenceK = 0;

  if (errSteps > 0) {
    zeroErrorType = 'positive';
    zeroErrorCoincidenceK = errSteps % n;
  } else if (errSteps < 0) {
    zeroErrorType = 'negative';
    const absSteps = Math.abs(errSteps) % n;
    zeroErrorCoincidenceK = absSteps === 0 ? 0 : n - absSteps;
  }

  const correctedMm = roundTo(apparentMm - safeZeroErrMm, 4);

  return {
    sMm,
    n,
    vcMm,
    vcCm,
    jawOpeningMm: safeJawMm,
    zeroErrorMm: safeZeroErrMm,
    zeroErrorCm: roundTo(safeZeroErrMm / 10, 5),
    apparentMm,
    apparentCm,
    mainScaleMm,
    mainScaleCm: roundTo(mainScaleMm / 10, 5),
    vernierCoincidence,
    zeroErrorCoincidenceK,
    zeroErrorType,
    correctedMm,
    correctedCm: roundTo(correctedMm / 10, 5),
    isBelowZero,
  };
}

/**
 * Snap a millimeter value to an exact multiple of VC.
 */
export function snapToVc(valueMm: number, vcMm: number): number {
  return roundTo(Math.round(valueMm / vcMm) * vcMm, 4);
}

export function roundTo(value: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatNumber(value: number, decimals: number): string {
  const clean = Math.abs(value) < 1e-9 ? 0 : value;
  return clean.toFixed(decimals);
}

export function formatSigned(value: number, decimals: number): string {
  const clean = Math.abs(value) < 1e-9 ? 0 : value;
  if (clean > 0) return `+${clean.toFixed(decimals)}`;
  if (clean < 0) return clean.toFixed(decimals);
  return clean.toFixed(decimals);
}

/**
 * Determines decimal places needed for mm and cm readouts given VC.
 */
export function getPrecisionDigits(vcMm: number): { mm: number; cm: number } {
  if (vcMm >= 0.099) return { mm: 1, cm: 2 };
  if (vcMm >= 0.049) return { mm: 2, cm: 3 };
  return { mm: 2, cm: 3 };
}

/**
 * Generates a realistic random laboratory self-test problem for Module 3.
 */
export function generateQuizProblem(prevId = 0): QuizProblem {
  const sMm = 1.0;
  const n = 10;
  const vcMm = 0.1;

  const objects: ObjectKind[] = ['brass_cylinder', 'steel_bob', 'glass_block'];
  const objectKind = objects[Math.floor(Math.random() * objects.length)];

  // Pick a true length between 14.2 mm and 51.8 mm (exact multiple of 0.1 mm)
  const rawSteps = 142 + Math.floor(Math.random() * 376);
  const trueLengthMm = roundTo(rawSteps * vcMm, 1);

  // Pick a zero error from -0.5 mm to +0.5 mm (higher probability of non-zero error for pedagogical rigor)
  const errorPool = [-0.5, -0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5];
  const zeroErrorMm = errorPool[Math.floor(Math.random() * errorPool.length)];

  const reading = computeMetrology(trueLengthMm, sMm, n, zeroErrorMm);

  return {
    id: prevId + 1,
    objectKind,
    trueLengthMm,
    zeroErrorMm,
    sMm,
    n,
    expectedM_cm: reading.mainScaleCm,
    expectedV: reading.vernierCoincidence,
    expectedE_cm: reading.zeroErrorCm,
    expectedL_cm: reading.correctedCm,
  };
}

/**
 * Parses numeric student input robustly, supporting Bengali digits (০-৯) as well as ASCII digits!
 */
export function parseStudentNumber(raw: string): number {
  const bnToEnMap: Record<string, string> = {
    '০': '0',
    '১': '1',
    '২': '2',
    '৩': '3',
    '৪': '4',
    '৫': '5',
    '৬': '6',
    '৭': '7',
    '৮': '8',
    '৯': '9',
    '−': '-',
  };
  const normalized = raw
    .trim()
    .replace(/[০-৯−]/g, (ch) => bnToEnMap[ch] ?? ch)
    .replace(/\s+/g, '');
  if (normalized === '') return NaN;
  return Number(normalized);
}

/**
 * Evaluates student answers step-by-step with constructive diagnostic feedback.
 */
export function evaluateQuizSubmission(
  problem: QuizProblem,
  inputs: QuizInputs
): QuizEvaluation {
  const mVal = parseStudentNumber(inputs.mainScaleCm);
  const vVal = parseStudentNumber(inputs.vernierV);
  const eVal = parseStudentNumber(inputs.zeroErrorCm);
  const lVal = parseStudentNumber(inputs.finalLengthCm);

  const tolCm = 0.005;

  const mCorrect = Number.isFinite(mVal) && Math.abs(mVal - problem.expectedM_cm) < tolCm;
  const vCorrect = Number.isFinite(vVal) && Math.round(vVal) === problem.expectedV && Math.abs(vVal - problem.expectedV) < 0.01;
  const eCorrect = Number.isFinite(eVal) && Math.abs(eVal - problem.expectedE_cm) < tolCm;
  const lCorrect = Number.isFinite(lVal) && Math.abs(lVal - problem.expectedL_cm) < tolCm;

  // Helpful targeted hint if the student flipped the zero error sign on L
  const apparentCm = roundTo(problem.expectedM_cm + problem.expectedV * 0.01, 2);
  const wrongSignL = roundTo(apparentCm + problem.expectedE_cm, 2);
  const forgotErrorL = apparentCm;

  let lHintBn = `সঠিক সূত্র: L = ${formatNumber(problem.expectedM_cm, 2)} + (${problem.expectedV} × 0.01) − (${formatSigned(problem.expectedE_cm, 2)}) = ${formatNumber(problem.expectedL_cm, 2)} cm`;
  let lHintEn = `Formula: L = ${formatNumber(problem.expectedM_cm, 2)} + (${problem.expectedV} × 0.01) − (${formatSigned(problem.expectedE_cm, 2)}) = ${formatNumber(problem.expectedL_cm, 2)} cm`;

  if (!lCorrect && Number.isFinite(lVal)) {
    if (Math.abs(problem.expectedE_cm) > 0.001 && Math.abs(lVal - forgotErrorL) < tolCm) {
      lHintBn = `আপনি শূন্য ত্রুটি (${formatSigned(problem.expectedE_cm, 2)} cm) সমন্বয় করেননি। সঠিক L = ${formatNumber(problem.expectedL_cm, 2)} cm।`;
      lHintEn = `You forgot to apply the zero error (${formatSigned(problem.expectedE_cm, 2)} cm). Correct L = ${formatNumber(problem.expectedL_cm, 2)} cm.`;
    } else if (Math.abs(problem.expectedE_cm) > 0.001 && Math.abs(lVal - wrongSignL) < tolCm) {
      lHintBn = `চিহ্ন উল্টো হয়েছে! ধনাত্মক ত্রুটি বিয়োগ ও ঋণাত্মক ত্রুটি যোগ করতে হয়: L = ${formatNumber(problem.expectedL_cm, 2)} cm।`;
      lHintEn = `Sign error! Remember to subtract positive zero error and add negative zero error: L = ${formatNumber(problem.expectedL_cm, 2)} cm.`;
    }
  }

  return {
    allCorrect: mCorrect && vCorrect && eCorrect && lCorrect,
    mainScale: {
      correct: mCorrect,
      expected: `${formatNumber(problem.expectedM_cm, 2)} cm`,
      entered: inputs.mainScaleCm || '—',
      hint: {
        bn: mCorrect
          ? `সঠিক! ভার্নিয়ার ০-এর ঠিক বামের প্রধান স্কেল দাগ ${formatNumber(problem.expectedM_cm, 2)} cm।`
          : `ভার্নিয়ারের ০-দাগের ঠিক বামের প্রধান স্কেল দাগটি দেখুন: ${formatNumber(problem.expectedM_cm, 2)} cm।`,
        en: mCorrect
          ? `Correct! The main scale mark just left of Vernier 0 is ${formatNumber(problem.expectedM_cm, 2)} cm.`
          : `Read the main scale mark immediately to the left of Vernier 0: ${formatNumber(problem.expectedM_cm, 2)} cm.`,
      },
    },
    vernierV: {
      correct: vCorrect,
      expected: `${problem.expectedV}`,
      entered: inputs.vernierV || '—',
      hint: {
        bn: vCorrect
          ? `সঠিক! ভার্নিয়ারের ${problem.expectedV} নম্বর দাগটি প্রধান স্কেলের সাথে মিলেছে।`
          : `জুম লেন্সে দেখুন, ভার্নিয়ারের ${problem.expectedV} নম্বর দাগটি প্রধান স্কেলের সাথে এক সরলরেখায় রয়েছে।`,
        en: vCorrect
          ? `Correct! Vernier division ${problem.expectedV} aligns collinearly with the main scale.`
          : `Inspect the loupe: Vernier mark ${problem.expectedV} aligns collinearly with a main scale mark.`,
      },
    },
    zeroError: {
      correct: eCorrect,
      expected: `${formatSigned(problem.expectedE_cm, 2)} cm`,
      entered: inputs.zeroErrorCm || '—',
      hint: {
        bn: eCorrect
          ? `সঠিক! শূন্য ত্রুটি e = ${formatSigned(problem.expectedE_cm, 2)} cm।`
          : `"চোয়াল একসাথে লাগাও" বাটনে ক্লিক করে শূন্য-দাগের অবস্থান দেখুন। সঠিক e = ${formatSigned(problem.expectedE_cm, 2)} cm।`,
        en: eCorrect
          ? `Correct! Zero error is e = ${formatSigned(problem.expectedE_cm, 2)} cm.`
          : `Click "Close Jaws Completely" to inspect zero alignment. Correct e = ${formatSigned(problem.expectedE_cm, 2)} cm.`,
      },
    },
    finalLength: {
      correct: lCorrect,
      expected: `${formatNumber(problem.expectedL_cm, 2)} cm`,
      entered: inputs.finalLengthCm || '—',
      hint: {
        bn: lCorrect
          ? `অসাধারণ! চূড়ান্ত প্রকৃত দৈর্ঘ্য L = ${formatNumber(problem.expectedL_cm, 2)} cm।`
          : lHintBn,
        en: lCorrect
          ? `Excellent! Final corrected length is L = ${formatNumber(problem.expectedL_cm, 2)} cm.`
          : lHintEn,
      },
    },
  };
}
