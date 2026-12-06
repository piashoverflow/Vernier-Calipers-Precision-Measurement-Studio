import { AnatomyPartInfo, Language, TestObjectPreset } from '../types/caliper';

export const ANATOMY_PARTS: AnatomyPartInfo[] = [
  {
    id: 'main_scale',
    index: 1,
    name: {
      bn: 'প্রধান স্কেল (Main Scale)',
      en: 'Main Scale',
    },
    shortName: {
      bn: 'প্রধান স্কেল',
      en: 'Main Scale',
    },
    description: {
      bn: 'মসৃণ ইস্পাতের স্থির স্কেল, যাতে মিলিমিটার (mm) ও সেন্টিমিটার (cm) এককে সুক্ষ্ম দাগ কাটা থাকে।',
      en: 'Fixed stainless steel beam engraved with millimeter (mm) and centimeter (cm) graduations.',
    },
    metrologyTip: {
      bn: 'ভার্নিয়ার স্কেলের ০-দাগ প্রধান স্কেলের যে দাগের ঠিক ডানে থাকে, সেই দাগটিই প্রধান স্কেল পাঠ (M)।',
      en: 'The graduation immediately to the left of the Vernier zero mark gives the Main Scale Reading (M).',
    },
  },
  {
    id: 'vernier_scale',
    index: 2,
    name: {
      bn: 'ভার্নিয়ার স্কেল (Vernier Scale)',
      en: 'Vernier Scale',
    },
    shortName: {
      bn: 'ভার্নিয়ার স্কেল',
      en: 'Vernier Scale',
    },
    description: {
      bn: 'প্রধান স্কেলের ওপর স্লাইড করা যায় এমন সহায়ক স্কেল, যেখানে n টি ভাগ প্রধান স্কেলের (n−1) টি ভাগের সমান হয়।',
      en: 'Movable auxiliary sliding scale where n Vernier divisions span exactly (n − 1) Main Scale divisions.',
    },
    metrologyTip: {
      bn: 'ভার্নিয়ার স্কেলের সাহায্যে ১ মিলিমিটারের ভগ্নাংশও (যেমন 0.1 mm বা 0.02 mm) নিখুঁতভাবে মাপা যায়।',
      en: 'Allows resolving fractional millimeter lengths down to 0.1 mm, 0.05 mm, or 0.02 mm.',
    },
  },
  {
    id: 'outside_jaws',
    index: 3,
    name: {
      bn: 'বাইরের চোয়াল (Outside Jaws)',
      en: 'Outside Jaws',
    },
    shortName: {
      bn: 'বাইরের চোয়াল',
      en: 'Outside Jaws',
    },
    description: {
      bn: 'নিচের দিকের বড় দুটি চোয়াল, যা দিয়ে বস্তুর দৈর্ঘ্য, প্রস্থ, পুরুত্ব বা বাইরের ব্যাস (বহির্ব্যাস) মাপা হয়।',
      en: 'Lower measuring jaws used to clamp around solid objects to measure external diameter, width, or length.',
    },
    metrologyTip: {
      bn: 'বস্তুটিকে চোয়ালের সমতল প্রান্তের মাঝে আলতোভাবে কিন্তু দৃঢ়ভাবে আটকে পাঠ নিতে হয়।',
      en: 'Close gently until both flat faces make flush contact without compressing the specimen.',
    },
  },
  {
    id: 'inside_jaws',
    index: 4,
    name: {
      bn: 'ভেতরের চোয়াল (Inside Jaws)',
      en: 'Inside Jaws',
    },
    shortName: {
      bn: 'ভেতরের চোয়াল',
      en: 'Inside Jaws',
    },
    description: {
      bn: 'ওপরের দিকের সরু চোয়াল, যা ফাঁপা নল, বিকার বা বলয়ের ভেতরের ব্যাস (অন্তর্ব্যাস) মাপতে ব্যবহৃত হয়।',
      en: 'Upper knife-edge jaws that expand outward inside hollow pipes, rings, or beakers to measure internal diameter.',
    },
    metrologyTip: {
      bn: 'বিকার বা নলের ভেতরে চোয়াল ঢুকিয়ে দুই দেয়ালে স্পর্শ করা পর্যন্ত ধীরে ধীরে খুলতে হয়।',
      en: 'Insert the upper jaws inside the bore and expand outward until they touch opposite inner walls.',
    },
  },
  {
    id: 'depth_rod',
    index: 5,
    name: {
      bn: 'গভীরতা মাপার দণ্ড (Depth Rod)',
      en: 'Depth Rod',
    },
    shortName: {
      bn: 'গভীরতা দণ্ড',
      en: 'Depth Rod',
    },
    description: {
      bn: 'ডান প্রান্ত থেকে বের হয়ে আসা সরু ইস্পাতের পাত, যা টেস্ট টিউব বা ছিদ্রের গভীরতা পরিমাপ করে।',
      en: 'Thin sliding steel probe extending from the tail end of the beam to measure vessel or bore depth.',
    },
    metrologyTip: {
      bn: 'প্রধান স্কেলের ডান প্রান্ত পাত্রের মুখে ঠেকিয়ে দণ্ডটি তলদেশ স্পর্শ করা পর্যন্ত বাড়াতে হয়।',
      en: 'Rest the beam tail flat against the vessel rim and slide the probe until it touches the inner base.',
    },
  },
  {
    id: 'thumb_screw',
    index: 6,
    name: {
      bn: 'আটকানোর স্ক্রু (Thumb Screw)',
      en: 'Locking Thumb Screw',
    },
    shortName: {
      bn: 'আটকানোর স্ক্রু',
      en: 'Thumb Screw',
    },
    description: {
      bn: 'ভার্নিয়ার ক্যারেজের ওপরের স্ক্রু, যা ঘুরিয়ে চোয়ালকে নির্দিষ্ট অবস্থানে লক করে রাখা যায়।',
      en: 'Knurled locking screw on the carriage that secures the Vernier jaw in position while taking readings.',
    },
    metrologyTip: {
      bn: 'বস্তুটি সরিয়ে নেওয়ার আগে স্ক্রুটি আটকে দিলে পাঠ নেওয়ার সময় ভার্নিয়ার নড়ে যাওয়ার ঝুঁকি থাকে না।',
      en: 'Tighten the screw once clamped so the reading remains fixed when removing the caliper.',
    },
  },
];

export const TEST_OBJECT_PRESETS: TestObjectPreset[] = [
  {
    id: 'brass_cylinder',
    mode: 'external',
    defaultSizeMm: 26.4,
    minMm: 8.0,
    maxMm: 62.0,
    label: { bn: 'পিতলের সিলিন্ডার', en: 'Solid Brass Cylinder' },
    subtitle: { bn: 'বহির্ব্যাস / দৈর্ঘ্য পরিমাপ', en: 'External Length / Diameter' },
    material: { bn: 'মসৃণ পিতল', en: 'Machined Brass' },
  },
  {
    id: 'steel_bob',
    mode: 'external',
    defaultSizeMm: 22.7,
    minMm: 10.0,
    maxMm: 46.0,
    label: { bn: 'ইস্পাতের দোলক পিণ্ড', en: 'Steel Pendulum Bob' },
    subtitle: { bn: 'গোলকের ব্যাস পরিমাপ', en: 'Sphere Diameter' },
    material: { bn: 'স্টেইনলেস স্টিল', en: 'Polished Steel' },
  },
  {
    id: 'glass_block',
    mode: 'external',
    defaultSizeMm: 34.8,
    minMm: 10.0,
    maxMm: 64.0,
    label: { bn: 'আয়তাকার কাচের ব্লক', en: 'Rectangular Glass Block' },
    subtitle: { bn: 'পুরুত্ব / প্রস্থ পরিমাপ', en: 'Optical Slab Width' },
    material: { bn: 'অপটিক্যাল কাচ', en: 'Optical Crown Glass' },
  },
  {
    id: 'glass_beaker',
    mode: 'internal',
    defaultSizeMm: 32.6,
    minMm: 14.0,
    maxMm: 58.0,
    label: { bn: 'ফাঁপা কাচের বিকার', en: 'Hollow Glass Beaker' },
    subtitle: { bn: 'অন্তর্ব্যাস পরিমাপ', en: 'Internal Bore Diameter' },
    material: { bn: 'বোরোসিলিকেট কাচ', en: 'Borosilicate Glass' },
  },
  {
    id: 'metal_pipe',
    mode: 'internal',
    defaultSizeMm: 24.3,
    minMm: 12.0,
    maxMm: 54.0,
    label: { bn: 'ধাতব ফাঁপা নল', en: 'Hollow Metal Pipe' },
    subtitle: { bn: 'নলের অন্তর্ব্যাস', en: 'Inner Pipe Diameter' },
    material: { bn: 'তামা-ইস্পাত সংকর', en: 'Machined Copper Alloy' },
  },
  {
    id: 'test_tube',
    mode: 'depth',
    defaultSizeMm: 36.5,
    minMm: 12.0,
    maxMm: 56.0,
    label: { bn: 'দাগাঙ্কিত টেস্ট টিউব', en: 'Graduated Test Tube' },
    subtitle: { bn: 'নলের গভীরতা পরিমাপ', en: 'Internal Vessel Depth' },
    material: { bn: 'ল্যাবরেটরি কাচ', en: 'Laboratory Glass' },
  },
  {
    id: 'metal_cup',
    mode: 'depth',
    defaultSizeMm: 28.2,
    minMm: 12.0,
    maxMm: 54.0,
    label: { bn: 'ফাঁপা ধাতব পাত্র', en: 'Hollow Metal Cup' },
    subtitle: { bn: 'পাত্রের গভীরতা', en: 'Machined Cavity Depth' },
    material: { bn: 'অ্যানোডাইজড অ্যালুমিনিয়াম', en: 'Anodized Alloy' },
  },
];

export const UI_TEXT: Record<
  Language,
  {
    studioTitle: string;
    tabs: { m1: string; m2: string; m3: string };
    reset: string;
    langToggle: string;
    // Left dock headers & labels
    controlsTitle: string;
    vernierDivisions: string;
    smallestMainDiv: string;
    showAnatomyLabels: string;
    slideJawsSmoothly: string;
    anatomyPartsList: string;
    measurementMode: string;
    modeExternal: string;
    modeInternal: string;
    modeDepth: string;
    testObject: string;
    customObjectSize: string;
    jawPosition: string;
    snapJawsToObject: string;
    zeroErrorControl: string;
    zeroErrorSlider: string;
    presetNoError: string;
    presetPosError: string;
    presetNegError: string;
    closeJawsCheck: string;
    measureObjectBtn: string;
    quizModeToggle: string;
    quizModeHint: string;
    newRandomProblem: string;
    showVisualGuides: string;
    // Right telemetry
    telemetryTitle: string;
    vcDerivationTitle: string;
    vcFormulaNote: string;
    partInspectorTitle: string;
    clampedStatus: string;
    openStatus: string;
    closedStatus: string;
    mainScaleM: string;
    vernierCoincidenceV: string;
    vernierConstantVC: string;
    apparentReading: string;
    zeroErrorE: string;
    correctedLengthL: string;
    universalFormula: string;
    zeroErrorDiagnostic: string;
    zeroErrorNone: string;
    zeroErrorPos: string;
    zeroErrorNeg: string;
    zeroErrorRuleNone: string;
    zeroErrorRulePos: string;
    zeroErrorRuleNeg: string;
    coincidingMarkK: string;
    // Quiz UI
    quizWorkbenchTitle: string;
    quizSolvedLabel: string;
    quizInstruction: string;
    inputM: string;
    inputV: string;
    inputE: string;
    inputL: string;
    checkAnswer: string;
    revealSolution: string;
    quizAllCorrect: string;
    quizNeedsReview: string;
    dragHint: string;
    loupeTitle: string;
    zeroZoomTitle: string;
    vcProofTitle: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    focusZero: string;
    focusVernier: string;
    panModeLabel: string;
    dragJawModeLabel: string;
    toggleOpticalBench: string;
    zoomHint: string;
    expandStage: string;
    collapseStage: string;
  }
> = {
  bn: {
    studioTitle: 'ভার্নিয়ার স্কেল ও সূক্ষ্ম পরিমাপ স্টুডিও',
    tabs: {
      m1: 'মডিউল ১: গঠন ও ভার্নিয়ার ধ্রুবক',
      m2: 'মডিউল ২: বাস্তব বস্তুর পরিমাপ',
      m3: 'মডিউল ৩: শূন্য ত্রুটি ও অনুশীলন',
    },
    reset: 'রিসেট',
    langToggle: 'English',
    controlsTitle: 'ল্যাব কন্ট্রোল প্যানেল',
    vernierDivisions: 'ভার্নিয়ার স্কেলের মোট ভাগ (n)',
    smallestMainDiv: 'প্রধান স্কেলের ক্ষুদ্রতম ভাগ (s)',
    showAnatomyLabels: 'গঠনগত লেবেল পিন দেখাও',
    slideJawsSmoothly: 'চোয়াল মসৃণভাবে সরাও',
    anatomyPartsList: 'যন্ত্রের ৬টি প্রধান অংশ',
    measurementMode: 'পরিমাপ মোড নির্বাচন',
    modeExternal: 'বহির্ব্যাস',
    modeInternal: 'অন্তর্ব্যাস',
    modeDepth: 'গভীরতা',
    testObject: 'পরীক্ষণীয় বস্তু নির্বাচন',
    customObjectSize: 'বস্তুর প্রকৃত মাপ',
    jawPosition: 'ভার্নিয়ার চোয়ালের অবস্থান',
    snapJawsToObject: 'বস্তুর সাথে চোয়াল লাগাও',
    zeroErrorControl: 'শূন্য ত্রুটি ক্যালিব্রেশন (e)',
    zeroErrorSlider: 'শূন্য ত্রুটি নির্ধারণ',
    presetNoError: 'ত্রুটি নেই (0)',
    presetPosError: 'ধনাত্মক (+0.03 cm)',
    presetNegError: 'ঋণাত্মক (−0.04 cm)',
    closeJawsCheck: 'চোয়াল একসাথে লাগাও',
    measureObjectBtn: 'বস্তু পরিমাপ করো',
    quizModeToggle: 'নিজেকে যাচাই করো (অনুশীলন মোড)',
    quizModeHint: 'অজানা বস্তু ও শূন্য ত্রুটি নিজে মেপে উত্তর যাচাই করুন',
    newRandomProblem: 'নতুন প্রশ্ন দাও',
    showVisualGuides: 'জুম লেন্সে নির্দেশক দাগ দেখাও',
    telemetryTitle: 'লাইভ পরিমাপ বিশ্লেষণ',
    vcDerivationTitle: 'ভার্নিয়ার ধ্রুবক (VC) প্রতিপাদন',
    vcFormulaNote: 'n টি ভার্নিয়ার ভাগ = (n−1) টি প্রধান স্কেল ভাগ',
    partInspectorTitle: 'নির্বাচিত অংশের বিবরণ',
    clampedStatus: 'বস্তুর সাথে নিখুঁতভাবে আটকে আছে',
    openStatus: 'চোয়াল খোলা — টেনে বস্তুর সাথে লাগাও',
    closedStatus: 'চোয়াল সম্পূর্ণ বন্ধ — শূন্য ত্রুটি যাচাই',
    mainScaleM: 'প্রধান স্কেল পাঠ (M)',
    vernierCoincidenceV: 'ভার্নিয়ার সমপাতন (V)',
    vernierConstantVC: 'ভার্নিয়ার ধ্রুবক (VC)',
    apparentReading: 'আপাত পাঠ M + (V × VC)',
    zeroErrorE: 'শূন্য ত্রুটি (±e)',
    correctedLengthL: 'চূড়ান্ত প্রকৃত দৈর্ঘ্য (L)',
    universalFormula: 'L = M + (V × VC) − (±e)',
    zeroErrorDiagnostic: 'শূন্য ত্রুটি বিশ্লেষণ',
    zeroErrorNone: 'কোনো শূন্য ত্রুটি নেই (e = 0)',
    zeroErrorPos: 'ধনাত্মক শূন্য ত্রুটি (+e)',
    zeroErrorNeg: 'ঋণাত্মক শূন্য ত্রুটি (−e)',
    zeroErrorRuleNone: 'চোয়াল লাগালে উভয় স্কেলের ০ দাগ মিলে যায়। কোনো সংশোধন লাগবে না।',
    zeroErrorRulePos: 'ভার্নিয়ারের ০ দাগ ডানে সরে আছে। e = +k × VC (আপাত পাঠ থেকে বিয়োগ করতে হবে)।',
    zeroErrorRuleNeg: 'ভার্নিয়ারের ০ দাগ বামে সরে আছে। e = −(n−k) × VC (আপাত পাঠের সাথে যোগ করতে হবে)।',
    coincidingMarkK: 'সমপাতিত ভার্নিয়ার দাগ (k)',
    quizWorkbenchTitle: 'শিক্ষার্থী অনুশীলন ও মূল্যায়ন',
    quizSolvedLabel: 'সঠিক উত্তর',
    quizInstruction: 'প্রথমে চোয়াল বন্ধ করে শূন্য ত্রুটি (e) দেখুন, তারপর বস্তু মেপে M, V ও L লিখুন।',
    inputM: 'প্রধান স্কেল পাঠ M (cm)',
    inputV: 'ভার্নিয়ার সমপাতন V (দাগ নং)',
    inputE: 'শূন্য ত্রুটি e (cm, চিহ্নসহ)',
    inputL: 'সংশোধিত দৈর্ঘ্য L (cm)',
    checkAnswer: 'উত্তর যাচাই করো',
    revealSolution: 'সমাধান দেখো',
    quizAllCorrect: 'চমৎকার! প্রতিটি ধাপ নিখুঁতভাবে সঠিক হয়েছে।',
    quizNeedsReview: 'কিছু ধাপে ভুল আছে — নিচের ব্যাখ্যা দেখে সংশোধন করুন।',
    dragHint: 'ক্যারেজ টেনে চোয়াল সরান · স্ক্রল করে জুম ও খালি জায়গায় টেনে যেকোনো অবস্থানে যান',
    loupeTitle: '৩.৫× ম্যাগনিফাইং লেন্স',
    zeroZoomTitle: 'শূন্য-দাগ ক্যালিব্রেশন জুম',
    vcProofTitle: 'শূন্য-অবস্থায় স্কেল তুলনা (VC প্রমাণ)',
    zoomIn: 'জুম ইন',
    zoomOut: 'জুম আউট',
    resetView: 'ফিট ১×',
    focusZero: '০-দাগ',
    focusVernier: 'ভার্নিয়ার',
    panModeLabel: 'প্যান মোড',
    dragJawModeLabel: 'চোয়াল মোড',
    toggleOpticalBench: 'জুম বক্স',
    zoomHint: 'স্ক্রল করে জুম · টেনে স্কেল ঘোরান',
    expandStage: 'বড় স্ক্রিন',
    collapseStage: 'স্বাভাবিক স্ক্রিন',
  },
  en: {
    studioTitle: 'Vernier Calipers & Precision Measurement Studio',
    tabs: {
      m1: 'Module 1: Anatomy & VC',
      m2: 'Module 2: Real-Object Lab',
      m3: 'Module 3: Zero Error & Quiz',
    },
    reset: 'Reset',
    langToggle: 'বাংলা',
    controlsTitle: 'Laboratory Controls',
    vernierDivisions: 'Vernier Total Divisions (n)',
    smallestMainDiv: 'Smallest Main Division (s)',
    showAnatomyLabels: 'Show Interactive Anatomy Labels',
    slideJawsSmoothly: 'Slide Jaws Smoothly',
    anatomyPartsList: '6 Core Caliper Components',
    measurementMode: 'Measurement Mode',
    modeExternal: 'External',
    modeInternal: 'Internal',
    modeDepth: 'Depth',
    testObject: 'Test Specimen',
    customObjectSize: 'Specimen True Size',
    jawPosition: 'Vernier Jaw Position',
    snapJawsToObject: 'Snap Jaws to Object',
    zeroErrorControl: 'Zero Error Calibration (e)',
    zeroErrorSlider: 'Set Zero Error',
    presetNoError: 'No Error (0)',
    presetPosError: 'Positive (+0.03 cm)',
    presetNegError: 'Negative (−0.04 cm)',
    closeJawsCheck: 'Close Jaws Completely',
    measureObjectBtn: 'Measure Object',
    quizModeToggle: 'Student Practice / Quiz Mode',
    quizModeHint: 'Measure a mystery object with hidden zero error and verify your work',
    newRandomProblem: 'New Random Problem',
    showVisualGuides: 'Show Loupe Helper Guides',
    telemetryTitle: 'Live Measurement Telemetry',
    vcDerivationTitle: 'Vernier Constant (VC) Proof',
    vcFormulaNote: 'n Vernier divisions = (n − 1) Main Scale divisions',
    partInspectorTitle: 'Component Inspector',
    clampedStatus: 'Clamped Flush to Specimen',
    openStatus: 'Jaws Open — Slide to Clamp',
    closedStatus: 'Jaws Closed — Inspect Zero Alignment',
    mainScaleM: 'Main Scale Reading (M)',
    vernierCoincidenceV: 'Vernier Coincidence (V)',
    vernierConstantVC: 'Vernier Constant (VC)',
    apparentReading: 'Apparent Reading M + (V × VC)',
    zeroErrorE: 'Zero Error (±e)',
    correctedLengthL: 'Corrected Length (L)',
    universalFormula: 'L = M + (V × VC) − (±e)',
    zeroErrorDiagnostic: 'Zero Error Diagnostic',
    zeroErrorNone: 'No Zero Error (e = 0)',
    zeroErrorPos: 'Positive Zero Error (+e)',
    zeroErrorNeg: 'Negative Zero Error (−e)',
    zeroErrorRuleNone: 'Vernier 0 aligns exactly with Main Scale 0 when jaws touch. No correction needed.',
    zeroErrorRulePos: 'Vernier 0 lies to the right of Main 0. e = +k × VC (subtract from apparent reading).',
    zeroErrorRuleNeg: 'Vernier 0 lies to the left of Main 0. e = −(n−k) × VC (add magnitude to apparent reading).',
    coincidingMarkK: 'Coinciding Vernier Mark (k)',
    quizWorkbenchTitle: 'Student Self-Test Workbench',
    quizSolvedLabel: 'Solved',
    quizInstruction: 'First close the jaws to read zero error (e), then measure the object to find M, V, and L.',
    inputM: 'Main Scale M (cm)',
    inputV: 'Vernier Coincidence V (div)',
    inputE: 'Zero Error e (cm, signed)',
    inputL: 'Corrected Length L (cm)',
    checkAnswer: 'Check Answer',
    revealSolution: 'Reveal Solution',
    quizAllCorrect: 'Spot on! Every measurement step and correction is exact.',
    quizNeedsReview: 'Review the highlighted steps below to fix your calculation.',
    dragHint: 'Drag carriage to move jaws · Scroll to zoom & drag background to pan anywhere',
    loupeTitle: '3.5× Magnifying Loupe',
    zeroZoomTitle: 'Zero-Alignment Calibration Zoom',
    vcProofTitle: 'Closed-Zero Scale Comparison (VC Derivation)',
    zoomIn: 'Zoom In',
    zoomOut: 'Zoom Out',
    resetView: 'Fit 1×',
    focusZero: 'Zero Mark',
    focusVernier: 'Vernier',
    panModeLabel: 'Pan Tool',
    dragJawModeLabel: 'Jaw Tool',
    toggleOpticalBench: 'Zoom Box',
    zoomHint: 'Scroll to zoom · Drag to pan',
    expandStage: 'Large View',
    collapseStage: 'Normal View',
  },
};
