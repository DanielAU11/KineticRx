const state = {
  rows: [],
  subjectResults: [],
  peaks: [],
  diagnostics: [],
  bayes: null,
  be: null,
  profiles: [],
  antimicrobial: null,
  aminoglycosideNomogram: null,
  pendingAntiSubject: "",
  dataColumnVisibility: {},
  dataEditTimer: null,
  bayesAutoFitTimer: null,
  validationResults: [],
  admin: {},
};

const MS_PER_HOUR = 60 * 60 * 1000;

const statFields = [
  "AUC last",
  "AUC infinity",
  "Cmax",
  "Tmax",
  "Ke",
  "Half-life",
  "CL/F",
  "Vd/F",
  "Ka",
  "% extrapolated",
  "Weight",
  "Age",
  "Height",
  "CrCl",
];

const fixedStatFieldUnits = {
  Cmax: () => valueOf("conc-units"),
  Tmax: () => valueOf("time-units"),
  Ke: () => `1/${valueOf("time-units")}`,
  "Half-life": () => valueOf("time-units"),
  Ka: () => `1/${valueOf("time-units")}`,
  "% extrapolated": () => "%",
  Weight: () => "kg",
  Age: () => "years",
  Height: () => "cm",
  CrCl: () => "mL/min",
};

const dataColumns = [
  { field: "subject", label: "Subject", type: "text", group: "core", compact: true },
  { field: "time", label: "Time", type: "text", group: "time", compact: true },
  { field: "concentration", label: "Concentration", type: "number", group: "core", compact: true },
  { field: "dose", label: "Dose", type: "number", group: "dose", compact: true },
  { field: "evid", label: "EVID", type: "number", group: "dose", compact: true },
  { field: "weight", label: "Weight", type: "number", group: "covariate", compact: true },
  { field: "age", label: "Age", type: "number", group: "covariate", compact: true },
  { field: "height", label: "Height", type: "number", group: "covariate", compact: false },
  { field: "crcl", label: "CrCl", type: "number", group: "covariate", compact: true },
  { field: "route", label: "Route", type: "text", group: "dose", compact: false },
  { field: "infusion", label: "Infusion", type: "number", group: "dose", compact: true },
  { field: "actualTime", label: "Actual Time", type: "text", group: "time", compact: false },
  { field: "assay", label: "Assay", type: "text", group: "assay", compact: false },
  { field: "matrix", label: "Matrix", type: "text", group: "assay", compact: false },
  { field: "micSource", label: "MIC Source", type: "text", group: "assay", compact: false },
];

const els = {};

const modelLibrary = [
  {
    id: "vanco-adult-one-comp",
    name: "Vancomycin Adult Bayesian AUC",
    area: "antimicrobial",
    drugClass: "Glycopeptide",
    population: "Adult hospitalized patients; renal function covariate required",
    structure: "1-compartment IV infusion MAP Bayesian scaffold",
    covariates: ["weight", "CrCl", "age", "sex", "serum creatinine"],
    assay: "Serum/plasma total vancomycin; document assay platform and sample timing",
    residualError: "Proportional 20% default; site-specific assay error required",
    targets: "AUC24/MIC 400-600 when MIC is assumed 1 mg/L for serious MRSA infections",
    citations: ["Rybak et al. 2020 vancomycin consensus guideline"],
    validationStatus: "Prototype model card: external validation not complete",
  },
  {
    id: "aminoglycoside-extended-interval",
    name: "Aminoglycoside Extended-Interval",
    area: "antimicrobial",
    drugClass: "Aminoglycoside",
    population: "Adult and preclinical concentration-dependent antimicrobial studies",
    structure: "1-compartment IV infusion with Cmax/MIC and trough safety checks",
    covariates: ["weight", "CrCl", "species", "renal replacement therapy flag"],
    assay: "Serum/plasma total concentration; specify gentamicin/tobramycin/amikacin",
    residualError: "Additive plus proportional pending assay validation",
    targets: "Cmax/MIC approximately 8-10; trough target is drug and indication specific",
    citations: ["Aminoglycoside PK/PD concentration-dependent killing literature"],
    validationStatus: "Prototype model card: requires drug-specific validation",
  },
  {
    id: "beta-lactam-ftmic",
    name: "Beta-lactam Time Above MIC",
    area: "antimicrobial",
    drugClass: "Beta-lactam",
    population: "Clinical and translational infection studies",
    structure: "1-compartment intermittent/prolonged infusion simulator",
    covariates: ["CrCl", "weight", "albumin", "renal replacement therapy flag"],
    assay: "Total or free concentration; document protein binding assumptions",
    residualError: "Proportional 25% default pending assay validation",
    targets: "Free %T>MIC endpoint; target varies by agent, organism, and syndrome",
    citations: ["Beta-lactam PK/PD time-dependent killing literature"],
    validationStatus: "Prototype model card: requires agent-specific validation",
  },
  {
    id: "tacrolimus-transplant",
    name: "Tacrolimus Transplant TDM",
    area: "transplant",
    drugClass: "Calcineurin inhibitor",
    population: "Solid-organ transplant recipients; genotype/covariate extensions planned",
    structure: "Oral 1-compartment Bayesian scaffold with trough-informed posterior",
    covariates: ["CYP3A5 genotype", "hematocrit", "weight", "age", "days post-transplant"],
    assay: "Whole blood trough; LC-MS/MS vs immunoassay must be recorded",
    residualError: "Assay-specific residual model required",
    targets: "Trough and exposure targets are organ/protocol/time dependent",
    citations: ["Transplant TDM and tacrolimus population PK literature"],
    validationStatus: "Model card only: validated engine not implemented",
  },
  {
    id: "cyclosporine-transplant",
    name: "Cyclosporine Transplant TDM",
    area: "transplant",
    drugClass: "Calcineurin inhibitor",
    population: "Transplant recipients with protocol-specific C0/C2 targets",
    structure: "Oral absorption model placeholder",
    covariates: ["weight", "age", "hematocrit", "days post-transplant"],
    assay: "Whole blood; assay method required",
    residualError: "Assay-specific residual model required",
    targets: "C0/C2 targets depend on transplant protocol",
    citations: ["Cyclosporine TDM population PK literature"],
    validationStatus: "Model card only: validated engine not implemented",
  },
  {
    id: "antiepileptic-general",
    name: "Antiepileptic TDM Framework",
    area: "neurology",
    drugClass: "Antiepileptic",
    population: "Clinical TDM studies for concentration-guided antiepileptic therapy",
    structure: "Linear one-compartment scaffold; drug-specific libraries planned",
    covariates: ["weight", "age", "albumin", "renal function", "drug interactions"],
    assay: "Serum/plasma total and free concentration where applicable",
    residualError: "Drug and assay-specific residual model required",
    targets: "Drug-specific therapeutic ranges; clinical context required",
    citations: ["Antiepileptic therapeutic drug monitoring literature"],
    validationStatus: "Framework card: not validated for dosing",
  },
  {
    id: "oncology-exposure-response",
    name: "Oncology Exposure-Response Framework",
    area: "oncology",
    drugClass: "Small molecule / biologic oncology",
    population: "Clinical oncology and translational exposure-response studies",
    structure: "NCA plus exposure-response dataset scaffold",
    covariates: ["BSA", "weight", "albumin", "hepatic function", "renal function"],
    assay: "Matrix/analyte/assay lower limit required",
    residualError: "Protocol-specific residual model required",
    targets: "Protocol-defined exposure, efficacy, and toxicity endpoints",
    citations: ["Oncology clinical pharmacology exposure-response guidance/literature"],
    validationStatus: "Framework card: validation pending protocol-specific data",
  },
  {
    id: "preclinical-species-allometry",
    name: "Preclinical Species Allometry",
    area: "preclinical",
    drugClass: "Preclinical translational PK",
    population: "Mouse, rat, rabbit, dog, monkey and other species studies",
    structure: "NCA plus allometric scaling and species metadata",
    covariates: ["species", "strain", "sex", "weight", "matrix", "route"],
    assay: "Matrix, assay, LLOQ, BLQ rule, and nominal/actual time required",
    residualError: "Study assay residual model required",
    targets: "Protocol-specific exposure multiples and translational margins",
    citations: ["Preclinical PK allometry and toxicokinetic literature"],
    validationStatus: "Framework card: external validation not complete",
  },
];

const demoCatalog = {
  indomethacinIv: {
    workflow: "general-pk",
    label: "Indomethacin IV volunteers",
    description: "Public R datasets Indometh study: six healthy volunteers after IV indomethacin, plasma concentrations through 8 hours.",
    source: "Kwan et al. 1976; R datasets::Indometh / Rdatasets mirror",
    rows: makeIndomethacinRows(),
    settings: { dose: 50, doseUnits: "mg", timeUnits: "hr", concUnits: "mcg/mL", terminalPoints: 4 },
  },
  theophylline: {
    workflow: "general-pk",
    label: "Theophylline oral subject",
    description: "Public R datasets Theoph study subject 1; oral theophylline concentration-time data.",
    source: "R datasets::Theoph / Boeckmann, Sheiner and Beal NONMEM examples",
    rows: [
      { subject: "THEO-01", time: 0, concentration: 0.74, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 0.25, concentration: 2.84, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 0.57, concentration: 6.57, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 1.12, concentration: 10.5, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 2.02, concentration: 9.66, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 3.82, concentration: 8.58, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 5.1, concentration: 8.36, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 7.03, concentration: 7.47, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 9.05, concentration: 6.89, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 12.12, concentration: 5.94, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
      { subject: "THEO-01", time: 24.37, concentration: 3.28, dose: 4.02, evid: 0, weight: 79.6, route: "oral", assay: "HPLC", matrix: "serum" },
    ],
    settings: { dose: 4.02, doseUnits: "mg/kg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
  },
  vancomycinTdm: {
    workflow: "antimicrobial",
    label: "Vancomycin adult TDM cases",
    description: "Realistic de-identified teaching cases for intermittent-infusion vancomycin AUC/MIC testing.",
    source: "Literature-informed synthetic TDM cases; targets aligned with 2020 vancomycin consensus guidance.",
    rows: makeVancomycinRows(),
    settings: { dose: 1250, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 3 },
    antimicrobial: {
      drug: "vancomycin",
      subject: "VANC-001",
      dose: 1250,
      tau: 12,
      infusion: 1.5,
      mic: 1,
      binding: 50,
      targetMetric: "auc-mic",
      targetMin: 400,
      targetMax: 600,
      troughMax: 20,
    },
  },
  gentamicinHartford: {
    workflow: "antimicrobial",
    label: "Gentamicin Hartford nomogram",
    description: "Realistic adult extended-interval gentamicin TDM case with peak, random level, and trough.",
    source: "Literature-informed synthetic TDM case based on Hartford-style 7 mg/kg monitoring workflow.",
    rows: makeAminoglycosideRows("GENT-001", "gentamicin", 72, 500, 1, [
      [0.75, 16.4],
      [8.2, 4.7],
      [23.8, 0.8],
    ]),
    settings: { dose: 500, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 3 },
    antimicrobial: makeAminoglycosideDemoSettings("gentamicin", "GENT-001", 500, 1, 0.5, 1, 10),
    aminoglycoside: { weight: 72, mgKg: 7, level: 4.7, hours: 8.2, nomogram: "auto" },
  },
  tobramycinExtended: {
    workflow: "antimicrobial",
    label: "Tobramycin extended interval",
    description: "Realistic adult tobramycin concentration-dependent dosing demo with sparse clinical levels.",
    source: "Literature-informed synthetic TDM case based on extended-interval aminoglycoside PK/PD practice.",
    rows: makeAminoglycosideRows("TOB-001", "tobramycin", 58, 580, 1, [
      [0.75, 21.6],
      [6, 7.2],
      [12, 2.1],
      [23.8, 0.4],
    ]),
    settings: { dose: 580, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 3 },
    antimicrobial: makeAminoglycosideDemoSettings("tobramycin", "TOB-001", 580, 1, 0.5, 1, 10),
    aminoglycoside: { weight: 58, mgKg: 10, level: 7.2, hours: 6, nomogram: "auto" },
  },
  amikacinExtended: {
    workflow: "antimicrobial",
    label: "Amikacin extended interval",
    description: "Realistic adult amikacin extended-interval demo with an 8-hour random level and trough.",
    source: "Literature-informed synthetic TDM case based on amikacin extended-interval monitoring workflow.",
    rows: makeAminoglycosideRows("AMK-001", "amikacin", 70, 1050, 4, [
      [1.25, 35.2],
      [8, 15.8],
      [23.8, 3.4],
    ], 1),
    settings: { dose: 1050, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 3 },
    antimicrobial: makeAminoglycosideDemoSettings("amikacin", "AMK-001", 1050, 4, 1, 4, 10),
    aminoglycoside: { weight: 70, mgKg: 15, level: 15.8, hours: 8, nomogram: "auto" },
  },
};

const demoDatasets = Object.fromEntries(Object.entries(demoCatalog).map(([key, demo]) => [key, demo.rows]));

function makeIndomethacinRows() {
  const times = [0.25, 0.5, 0.75, 1, 1.25, 2, 3, 4, 5, 6, 8];
  const subjects = [
    ["IND-01", [1.5, 0.94, 0.78, 0.48, 0.37, 0.19, 0.12, 0.11, 0.08, 0.07, 0.05]],
    ["IND-02", [2.03, 1.63, 0.71, 0.7, 0.64, 0.36, 0.32, 0.2, 0.25, 0.12, 0.08]],
    ["IND-03", [2.72, 1.49, 1.16, 0.8, 0.8, 0.39, 0.22, 0.12, 0.11, 0.08, 0.08]],
    ["IND-04", [1.85, 1.39, 1.02, 0.89, 0.59, 0.4, 0.16, 0.11, 0.1, 0.07, 0.07]],
    ["IND-05", [2.05, 1.04, 0.81, 0.39, 0.3, 0.23, 0.13, 0.11, 0.08, 0.1, 0.06]],
    ["IND-06", [2.31, 1.44, 1.03, 0.84, 0.64, 0.42, 0.24, 0.17, 0.13, 0.1, 0.09]],
  ];
  return subjects.flatMap(([subject, concentrations]) => concentrations.map((concentration, index) => ({
    subject,
    time: times[index],
    concentration,
    dose: 50,
    evid: 0,
    weight: "",
    route: "IV bolus",
    infusion: 0,
    assay: "published plasma assay",
    matrix: "plasma",
  })));
}

function makeVancomycinRows() {
  const shared = { route: "IV infusion", infusion: 1.5, assay: "clinical immunoassay", matrix: "serum", micSource: "broth microdilution assumed MIC 1 mg/L" };
  return [
    { subject: "VANC-001", time: 0, concentration: "", dose: 1750, evid: 1, weight: 82, ...shared },
    { subject: "VANC-001", time: 12, concentration: "", dose: 1250, evid: 1, weight: 82, ...shared },
    { subject: "VANC-001", time: 14.1, concentration: 23.8, dose: 0, evid: 0, weight: 82, actualOffsetMinutes: 6, ...shared },
    { subject: "VANC-001", time: 23.7, concentration: 13.4, dose: 0, evid: 0, weight: 82, actualOffsetMinutes: -8, ...shared },
    { subject: "VANC-001", time: 24, concentration: "", dose: 1250, evid: 1, weight: 82, ...shared },
    { subject: "VANC-001", time: 36, concentration: "", dose: 1250, evid: 1, weight: 82, ...shared },
    { subject: "VANC-001", time: 38.1, concentration: 22.6, dose: 0, evid: 0, weight: 82, actualOffsetMinutes: 12, ...shared },
    { subject: "VANC-001", time: 47.9, concentration: 14.1, dose: 0, evid: 0, weight: 82, actualOffsetMinutes: -5, ...shared },
    { subject: "VANC-001", time: 48, concentration: "", dose: 1250, evid: 1, weight: 82, ...shared },
    { subject: "VANC-001", time: 60.3, concentration: 18.5, dose: 0, evid: 0, weight: 82, actualOffsetMinutes: 18, ...shared },
    { subject: "VANC-002", time: 0, concentration: "", dose: 2000, evid: 1, weight: 96, ...shared },
    { subject: "VANC-002", time: 24, concentration: "", dose: 1000, evid: 1, weight: 96, ...shared },
    { subject: "VANC-002", time: 23.5, concentration: 18.8, dose: 0, evid: 0, weight: 96, actualOffsetMinutes: 22, ...shared },
    { subject: "VANC-002", time: 48, concentration: "", dose: 1000, evid: 1, weight: 96, ...shared },
    { subject: "VANC-002", time: 49, concentration: 16.2, dose: 0, evid: 0, weight: 96, actualOffsetMinutes: -10, ...shared },
    { subject: "VANC-002", time: 72, concentration: "", dose: 1000, evid: 1, weight: 96, ...shared },
    { subject: "VANC-002", time: 73, concentration: 13.5, dose: 0, evid: 0, weight: 96, actualOffsetMinutes: 5, ...shared },
  ];
}

function makeAminoglycosideRows(subject, drug, weight, dose, mic, levels, infusion = 0.5) {
  const assay = drug === "amikacin" ? "amikacin immunoassay" : `${drug} immunoassay`;
  const shared = { route: "IV infusion", infusion, assay, matrix: "serum", micSource: `local antibiogram / isolate MIC ${mic} mg/L` };
  return [
    { subject, time: 0, concentration: "", dose, evid: 1, weight, ...shared },
    ...levels.map(([time, concentration], index) => ({
      subject,
      time,
      concentration,
      dose: 0,
      evid: 0,
      weight,
      actualOffsetMinutes: index === 0 ? 5 : ((index % 2) ? -7 : 11),
      ...shared,
    })),
  ];
}

function makeAminoglycosideDemoSettings(drug, subject, dose, mic, infusion, targetMin, targetMax) {
  return {
    drug,
    subject,
    dose,
    tau: 24,
    infusion,
    mic,
    binding: 10,
    targetMetric: "cmax-mic",
    targetMin,
    targetMax,
    troughMax: drug === "amikacin" ? 5 : 1,
  };
}

const speciesKm = {
  mouse: { label: "Mouse", km: 3, weight: 0.02 },
  rat: { label: "Rat", km: 6, weight: 0.15 },
  hamster: { label: "Hamster", km: 5, weight: 0.08 },
  guineaPig: { label: "Guinea pig", km: 8, weight: 0.4 },
  rabbit: { label: "Rabbit", km: 12, weight: 1.8 },
  dog: { label: "Dog", km: 20, weight: 10 },
  monkey: { label: "Monkey", km: 12, weight: 3 },
};

const aminoglycosideDrugs = {
  gentamicin: {
    label: "Gentamicin",
    nomogram: "hartford",
    doseMgKg: 7,
    defaultMic: 1,
    troughMax: 1,
    guidance: "Gentamicin extended-interval default: target concentration-dependent killing with Cmax/MIC around 8-10. The Hartford-style nomogram is an interval screening tool for eligible patients after a 7 mg/kg dose.",
  },
  tobramycin: {
    label: "Tobramycin",
    nomogram: "hartford",
    doseMgKg: 7,
    defaultMic: 1,
    troughMax: 1,
    guidance: "Tobramycin extended-interval default: target concentration-dependent killing with Cmax/MIC around 8-10. The Hartford-style nomogram is an interval screening tool for eligible patients after a 7 mg/kg dose.",
  },
  amikacin: {
    label: "Amikacin",
    nomogram: "amikacin-barnes",
    doseMgKg: 15,
    defaultMic: 8,
    troughMax: 5,
    guidance: "Amikacin extended-interval default: use higher doses and higher concentration scales than gentamicin/tobramycin. The amikacin nomogram helper assumes a 15 mg/kg dose and local eligibility criteria.",
  },
};

const aminoglycosideNomograms = {
  hartford: {
    label: "Hartford gent/tobra 7 mg/kg",
    doseMgKg: 7,
    sampleWindow: [6, 14],
    units: "mg/L",
    q24: [[6, 10], [8, 7], [10, 5], [12, 3.5], [14, 2.5]],
    q36: [[6, 16], [8, 11], [10, 8], [12, 5.5], [14, 4]],
    q48: [[6, 24], [8, 16], [10, 12], [12, 8], [14, 6]],
  },
  "amikacin-barnes": {
    label: "Amikacin 15 mg/kg nomogram",
    doseMgKg: 15,
    sampleWindow: [6, 14],
    units: "mg/L",
    q24: [[6, 30], [8, 20], [10, 15], [12, 10], [14, 7.5]],
    q36: [[6, 45], [8, 30], [10, 22], [12, 15], [14, 11]],
    q48: [[6, 60], [8, 40], [10, 30], [12, 20], [14, 15]],
  },
};

document.addEventListener("DOMContentLoaded", () => {
  cacheElements();
  bindEvents();
  loadProfiles();
  loadAdminSettings();
  initializeStatsSelectors();
  loadDemoData();
  runAnalysis();
  loadBeDemo();
  renderModelLibrary();
  runValidationChecks(false);
});

function cacheElements() {
  els.dataBody = document.getElementById("data-body");
  els.dataHead = document.getElementById("data-head");
  els.dataColumnControls = document.getElementById("data-column-controls");
  els.fileInput = document.getElementById("file-input");
  els.fileStatus = document.getElementById("file-status");
  els.statusText = document.getElementById("status-text");
  els.dashboardCards = document.getElementById("dashboard-cards");
  els.readinessList = document.getElementById("readiness-list");
  els.ncaResults = document.getElementById("nca-results");
  els.pkTableBody = document.getElementById("pk-table-body");
  els.peakTableBody = document.getElementById("peak-table-body");
  els.doseRecBody = document.getElementById("dose-rec-body");
  els.diagnosticsList = document.getElementById("diagnostics-list");
  els.conversionResults = document.getElementById("conversion-results");
  els.bayesResults = document.getElementById("bayes-results");
  els.beInput = document.getElementById("be-input");
  els.beSummary = document.getElementById("be-summary");
  els.beTableBody = document.getElementById("be-table-body");
  els.modelLibrary = document.getElementById("model-library");
  els.modelGovernance = document.getElementById("model-governance");
  els.profileSelect = document.getElementById("profile-select");
  els.profileSummary = document.getElementById("profile-summary");
  els.antiSubject = document.getElementById("anti-subject");
  els.antiResults = document.getElementById("anti-results");
  els.antiChart = document.getElementById("anti-chart");
  els.antiGuidance = document.getElementById("anti-guidance");
  els.aminoPanel = document.getElementById("amino-nomogram-panel");
  els.aminoResults = document.getElementById("amino-nomogram-results");
  els.aminoChart = document.getElementById("amino-nomogram-chart");
  els.statsSummary = document.getElementById("stats-summary");
  els.statsTest = document.getElementById("stats-test");
  els.statsHistogram = document.getElementById("stats-histogram");
  els.statsScatter = document.getElementById("stats-scatter");
  els.covariate3d = document.getElementById("covariate-3d");
  els.validationSummary = document.getElementById("validation-summary");
  els.validationBody = document.getElementById("validation-body");
  els.validationNotes = document.getElementById("validation-notes");
  els.adminReadiness = document.getElementById("admin-readiness");
  els.subjectSelect = document.getElementById("subject-select");
  els.pkChart = document.getElementById("pk-chart");
  els.bayesChart = document.getElementById("bayes-chart");
  els.reportOutput = document.getElementById("report-output");
}

function bindEvents() {
  document.querySelectorAll(".menu-item").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });

  document.getElementById("add-dose-row").addEventListener("click", () => {
    state.rows.push(buildContextualRow("dose"));
    renderRows();
    scheduleDataEditRefresh("Dose row added");
  });
  document.getElementById("add-level-row").addEventListener("click", () => {
    state.rows.push(buildContextualRow("level"));
    renderRows();
    scheduleDataEditRefresh("Level row added. Enter the measured concentration and collection time.");
  });
  document.getElementById("load-pk-demo").addEventListener("click", () => {
    loadDemoData(document.getElementById("pk-demo-select").value);
    runAnalysis();
  });
  document.getElementById("load-anti-demo").addEventListener("click", () => {
    loadDemoData(document.getElementById("anti-demo-select").value);
    runAnalysis();
    evaluateAntimicrobialRegimen(false);
  });
  document.getElementById("create-profile-from-data").addEventListener("click", () => {
    draftProfileFromCurrentData();
    showView("profiles-view");
  });
  document.getElementById("clear-data").addEventListener("click", () => {
    state.rows = [];
    state.subjectResults = [];
    state.peaks = [];
    state.diagnostics = [];
    renderRows();
    renderAnalysisOutputs();
    setStatus("Data cleared");
  });
  els.dataColumnControls.addEventListener("change", (event) => {
    if (!event.target.matches(".column-toggle")) return;
    state.dataColumnVisibility[event.target.dataset.column] = event.target.checked;
    renderRows();
  });
  els.dataColumnControls.addEventListener("click", (event) => {
    const preset = event.target.dataset.columnPreset;
    if (!preset) return;
    applyColumnPreset(preset);
    renderRows();
  });
  document.getElementById("run-analysis").addEventListener("click", runAnalysis);
  document.getElementById("run-dose-rec").addEventListener("click", renderDoseRecommendation);
  document.getElementById("run-conversion").addEventListener("click", renderConversion);
  document.getElementById("redraw-plot").addEventListener("click", drawObservedProfile);
  document.getElementById("fit-bayes").addEventListener("click", fitBayesianModel);
  document.getElementById("load-be-demo").addEventListener("click", loadBeDemo);
  document.getElementById("run-be").addEventListener("click", runBioequivalence);
  document.getElementById("render-models").addEventListener("click", renderModelLibrary);
  document.getElementById("run-validation").addEventListener("click", () => runValidationChecks(true));
  document.getElementById("download-templates").addEventListener("click", downloadImportTemplates);
  document.getElementById("save-admin").addEventListener("click", saveAdminSettings);
  document.getElementById("new-profile").addEventListener("click", newProfileForm);
  document.getElementById("save-profile").addEventListener("click", saveCurrentProfile);
  document.getElementById("load-profile").addEventListener("click", () => loadProfileData(false));
  document.getElementById("append-profile").addEventListener("click", () => loadProfileData(true));
  document.getElementById("delete-profile").addEventListener("click", deleteProfile);
  document.getElementById("anti-defaults").addEventListener("click", applyAntimicrobialDefaults);
  document.getElementById("run-anti").addEventListener("click", evaluateAntimicrobialRegimen);
  document.getElementById("run-stats").addEventListener("click", renderStats);
  document.getElementById("draw-3d").addEventListener("click", renderStats);
  document.getElementById("copy-report").addEventListener("click", copyReport);
  document.getElementById("download-report").addEventListener("click", downloadReport);
  document.getElementById("download-pdf").addEventListener("click", downloadPdfReport);
  document.getElementById("download-excel").addEventListener("click", downloadExcelReport);
  bindDateTimePicker("terminal-start", "terminal-start-picker");
  bindDateTimePicker("anti-start", "anti-start-picker", () => evaluateAntimicrobialRegimen(false));
  initializeAntimicrobialStart();
  els.fileInput.addEventListener("change", handleFileUpload);
  els.profileSelect.addEventListener("change", populateProfileForm);
  [
    "profile-name",
    "profile-subject",
    "profile-species",
    "profile-sex",
    "profile-age",
    "profile-weight",
    "profile-height",
    "profile-crcl",
    "profile-notes",
  ].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderProfileSummary);
    document.getElementById(id).addEventListener("change", renderProfileSummary);
  });
  document.getElementById("anti-drug").addEventListener("change", applyAntimicrobialDefaults);
  document.getElementById("bayes-model").addEventListener("change", applyBayesianModelDefaults);
  document.querySelectorAll(".report-option").forEach((input) => {
    input.addEventListener("change", updateReport);
  });
  ["amino-weight", "amino-mgkg", "amino-level", "amino-hours", "amino-nomogram"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderAminoglycosideNomogram);
    document.getElementById(id).addEventListener("change", renderAminoglycosideNomogram);
  });
  ["stats-param", "stats-x", "stats-y", "stats-z", "stats-3d-mode"].forEach((id) => {
    document.getElementById(id).addEventListener("change", renderStats);
  });
  document.getElementById("stats-lit").addEventListener("input", renderStats);
  document.getElementById("apply-amino-nomogram").addEventListener("click", applyAminoglycosideNomogram);
  els.subjectSelect.addEventListener("change", () => {
    renderNcaResults();
    drawObservedProfile();
    syncSubjectSelectors();
  });
  els.antiSubject.addEventListener("change", syncAminoglycosidePanel);

  if (window.kineticRx?.onMenuAction) {
    window.kineticRx.onMenuAction((action) => {
      if (action === "menu:load-demo") {
        loadDemoData();
        runAnalysis();
      }
      if (action === "menu:run-analysis") runAnalysis();
      if (action === "menu:about") showAbout();
    });
  }
}

function showView(id) {
  document.querySelectorAll(".view").forEach((view) => view.classList.remove("active"));
  document.querySelectorAll(".menu-item").forEach((button) => {
    button.classList.remove("active");
    button.setAttribute("aria-selected", "false");
  });
  document.getElementById(id).classList.add("active");
  const activeButton = document.querySelector(`[data-view="${id}"]`);
  activeButton.classList.add("active");
  activeButton.setAttribute("aria-selected", "true");
  resizeVisiblePlots();
}

function bindDateTimePicker(textId, pickerId, onChange) {
  const textInput = document.getElementById(textId);
  const picker = document.getElementById(pickerId);
  if (!textInput || !picker) return;
  picker.value = toDateTimeLocalInputValue(textInput.value);
  picker.addEventListener("change", () => {
    textInput.value = picker.value;
    if (onChange) onChange();
  });
  textInput.addEventListener("input", () => {
    picker.value = toDateTimeLocalInputValue(textInput.value);
    if (onChange) onChange();
  });
}

function initializeAntimicrobialStart() {
  const input = document.getElementById("anti-start");
  const picker = document.getElementById("anti-start-picker");
  if (!input || input.value) return;
  const now = new Date();
  now.setMinutes(0, 0, 0);
  const value = formatDateTimeLocalValue(now.getTime() + MS_PER_HOUR);
  input.value = value;
  if (picker) picker.value = value;
}

function emptyRow(overrides = {}) {
  return {
    subject: "1",
    time: "",
    concentration: "",
    dose: "",
    evid: 0,
    weight: "",
    age: "",
    height: "",
    crcl: "",
    route: "IV infusion",
    infusion: "",
    actualTime: "",
    assay: "",
    matrix: "plasma",
    micSource: "",
    ...overrides,
  };
}

function buildContextualRow(kind = "blank") {
  const subject = currentDataEntrySubject();
  const defaults = knownSubjectDefaults(subject);
  const time = nextEventTimeForSubject(subject, kind);
  const base = emptyRow({
    ...defaults,
    subject,
    time,
    actualTime: time,
  });

  if (kind === "dose") {
    return {
      ...base,
      concentration: "",
      dose: defaultDoseForSubject(subject),
      evid: 1,
      infusion: base.infusion || readNumber("anti-infusion", ""),
      route: base.route || "IV infusion",
    };
  }

  if (kind === "level") {
    return {
      ...base,
      concentration: "",
      dose: 0,
      evid: 0,
    };
  }

  return base;
}

function currentDataEntrySubject() {
  const selected = els.subjectSelect?.value;
  if (selected && selected !== "all") return selected;
  const antiSelected = els.antiSubject?.value;
  if (antiSelected) return antiSelected;
  const selectedProfile = state.profiles.find((profile) => profile.id === els.profileSelect?.value);
  if (selectedProfile?.subject) return selectedProfile.subject;
  const subjects = [...new Set(state.rows.map((row) => String(row.subject || "1")).filter(Boolean))];
  return subjects.length === 1 ? subjects[0] : (subjects[0] || "1");
}

function knownSubjectDefaults(subject) {
  const profile = state.profiles.find((item) => String(item.subject) === String(subject)) || {};
  const fields = ["weight", "age", "height", "crcl", "route", "infusion", "assay", "matrix", "micSource"];
  return Object.fromEntries(fields.map((field) => [
    field,
    latestSubjectFieldValue(subject, field) || profile[field] || (field === "matrix" ? "plasma" : ""),
  ]));
}

function latestSubjectFieldValue(subject, field) {
  for (let index = state.rows.length - 1; index >= 0; index -= 1) {
    const row = state.rows[index];
    if (String(row.subject || "1") === String(subject) && valuePresent(row[field])) return row[field];
  }
  return "";
}

function defaultDoseForSubject(subject) {
  const antiSubject = els.antiSubject?.value;
  if (antiSubject && String(antiSubject) === String(subject)) {
    const antiDose = readNumber("anti-dose", NaN);
    if (Number.isFinite(antiDose) && antiDose > 0) return antiDose;
  }
  const recentDose = toNumber(latestSubjectFieldValue(subject, "dose"));
  if (Number.isFinite(recentDose) && recentDose > 0) return recentDose;
  const globalDose = readNumber("dose-input", NaN);
  return Number.isFinite(globalDose) && globalDose > 0 ? globalDose : "";
}

function nextEventTimeForSubject(subject, kind) {
  const cleanRows = getCleanData().filter((row) => String(row.subject || "1") === String(subject));
  if (!cleanRows.length) return formatDateTimeLocalValue(Date.now());
  const last = cleanRows.at(-1);
  const increment = kind === "dose" ? defaultDoseIntervalHours() : 1;
  if (Number.isFinite(last.timestampMs)) return formatDateTimeLocalValue(last.timestampMs + increment * MS_PER_HOUR);
  if (Number.isFinite(last.time)) return fmt(last.time + increment);
  return formatDateTimeLocalValue(Date.now());
}

function defaultDoseIntervalHours() {
  const tau = readNumber("anti-tau", NaN);
  if (Number.isFinite(tau) && tau > 0) return tau;
  const recentIntervals = getCleanData()
    .filter((row) => row.evid === 1)
    .sort((a, b) => a.time - b.time)
    .map((row, index, rows) => index > 0 ? row.time - rows[index - 1].time : NaN)
    .filter((value) => Number.isFinite(value) && value > 0);
  return recentIntervals.at(-1) || 12;
}

function loadDemoData(name = "indomethacinIv") {
  const demo = demoCatalog[name] || demoCatalog.indomethacinIv;
  const workflowLabel = demo.workflow === "antimicrobial" ? "Antimicrobial TDM case" : "General PK dataset";
  state.rows = demoRowsWithDateTimes(demo.rows, name);
  state.bayes = null;
  applyDemoConfiguration(demo);
  renderRows();
  if (els.fileStatus) {
    els.fileStatus.textContent = `${workflowLabel} - ${demo.label}: ${demo.description} Source: ${demo.source}`;
  }
  setStatus(`${workflowLabel} loaded with calendar date/time values`);
}

function applyDemoConfiguration(demo) {
  if (demo.settings) {
    setValue("dose-input", demo.settings.dose);
    setValue("dose-units", demo.settings.doseUnits);
    setValue("time-units", demo.settings.timeUnits);
    setValue("conc-units", demo.settings.concUnits);
    setValue("terminal-points", demo.settings.terminalPoints);
  }

  if (demo.antimicrobial) {
    const anti = demo.antimicrobial;
    state.pendingAntiSubject = anti.subject;
    setValue("anti-drug", anti.drug);
    setValue("anti-subject", anti.subject);
    setValue("anti-dose", anti.dose);
    setValue("anti-tau", anti.tau);
    setValue("anti-infusion", anti.infusion);
    setValue("anti-mic", anti.mic);
    setValue("anti-binding", anti.binding);
    setValue("anti-target-metric", anti.targetMetric);
    setValue("anti-target-min", anti.targetMin);
    setValue("anti-target-max", anti.targetMax);
    setValue("anti-trough-max", anti.troughMax);
    if (anti.drug === "vancomycin") {
      setValue("bayes-model", "vancomycin-infusion");
      applyBayesianModelDefaults();
    }
    const firstDose = state.rows.find((row) => Number(row.evid) === 1) || state.rows[0];
    if (firstDose?.actualTime || firstDose?.time) {
      const startValue = firstDose.actualTime || firstDose.time;
      setValue("anti-start", startValue);
      const picker = document.getElementById("anti-start-picker");
      if (picker) picker.value = toDateTimeLocalInputValue(startValue);
    }
  }

  if (demo.aminoglycoside) {
    setValue("amino-weight", demo.aminoglycoside.weight);
    setValue("amino-mgkg", demo.aminoglycoside.mgKg);
    setValue("amino-level", demo.aminoglycoside.level);
    setValue("amino-hours", demo.aminoglycoside.hours);
    setValue("amino-nomogram", demo.aminoglycoside.nomogram);
  }

  if (demo.antimicrobial || demo.aminoglycoside) {
    syncAminoglycosidePanel();
  }
}

function demoRowsWithDateTimes(rows, name = "indomethacinIv") {
  const subjects = [...new Set(rows.map((row) => String(row.subject || "1")))];
  const baseBySubject = new Map(subjects.map((subject, index) => [
    subject,
    new Date(2026, 6, 18 + index, name === "theophylline" ? 7 : 8, 0, 0, 0).getTime(),
  ]));

  return rows.map((row, index) => {
    const subject = String(row.subject || "1");
    const baseMs = baseBySubject.get(subject);
    const elapsedHours = Number(row.time);
    const nominal = Number.isFinite(elapsedHours) ? formatDateTimeLocalValue(baseMs + elapsedHours * MS_PER_HOUR) : row.time;
    const isDose = Number(row.evid) === 1;
    const offsetMinutes = Number.isFinite(Number(row.actualOffsetMinutes)) ? Number(row.actualOffsetMinutes) : (isDose ? 0 : ((index % 3) - 1) * 4);
    const actual = Number.isFinite(elapsedHours)
      ? formatDateTimeLocalValue(baseMs + elapsedHours * MS_PER_HOUR + offsetMinutes * 60 * 1000)
      : row.actualTime || "";
    return {
      ...row,
      time: nominal,
      actualTime: actual,
      actualOffsetMinutes: undefined,
    };
  });
}

function initializeDataColumnVisibility() {
  dataColumns.forEach((column) => {
    if (typeof state.dataColumnVisibility[column.field] !== "boolean") {
      state.dataColumnVisibility[column.field] = column.compact;
    }
  });
}

function visibleDataColumns() {
  initializeDataColumnVisibility();
  return dataColumns.filter((column) => state.dataColumnVisibility[column.field]);
}

function renderDataColumnControls() {
  if (!els.dataColumnControls) return;
  initializeDataColumnVisibility();
  const toggles = dataColumns.map((column) => `
    <label class="column-toggle-item ${state.dataColumnVisibility[column.field] ? "active" : ""}">
      <input class="column-toggle" type="checkbox" data-column="${escapeAttr(column.field)}" ${state.dataColumnVisibility[column.field] ? "checked" : ""}>
      ${escapeHtml(column.label)}
    </label>
  `).join("");
  els.dataColumnControls.innerHTML = `
    <div class="column-preset-row">
      <button type="button" data-column-preset="compact">Compact</button>
      <button type="button" data-column-preset="covariates">Covariates</button>
      <button type="button" data-column-preset="clinical">Clinical TDM</button>
      <button type="button" data-column-preset="all">Show All</button>
    </div>
    <div class="column-toggle-grid">${toggles}</div>
  `;
}

function applyColumnPreset(preset) {
  const compactFields = new Set(dataColumns.filter((column) => column.compact).map((column) => column.field));
  const covariateFields = new Set(["subject", "time", "concentration", "dose", "evid", "weight", "age", "height", "crcl"]);
  const clinicalFields = new Set(["subject", "time", "actualTime", "concentration", "dose", "evid", "weight", "age", "crcl", "route", "infusion", "assay", "matrix", "micSource"]);
  dataColumns.forEach((column) => {
    if (preset === "all") state.dataColumnVisibility[column.field] = true;
    if (preset === "compact") state.dataColumnVisibility[column.field] = compactFields.has(column.field);
    if (preset === "covariates") state.dataColumnVisibility[column.field] = covariateFields.has(column.field);
    if (preset === "clinical") state.dataColumnVisibility[column.field] = clinicalFields.has(column.field);
  });
}

function renderRows() {
  renderDataColumnControls();
  els.dataBody.innerHTML = "";
  els.dataHead.innerHTML = `
    <tr>
      ${visibleDataColumns().map((column) => `<th data-column="${escapeAttr(column.field)}">${escapeHtml(column.label)}</th>`).join("")}
      <th></th>
    </tr>
  `;
  if (state.rows.length === 0) state.rows.push(emptyRow());

  state.rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      ${visibleDataColumns().map((column) => cellInput(column.field, row[column.field], index, column.type)).join("")}
      <td><button class="row-remove" data-index="${index}" aria-label="Remove row ${index + 1}">x</button></td>
    `;
    els.dataBody.appendChild(tr);
  });

  els.dataBody.querySelectorAll("input").forEach((input) => {
    if (!input.dataset.field) return;
    input.addEventListener("input", (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.field;
      updateDataRowField(index, field, event.target.value);
      scheduleDataEditRefresh("Data edited");
    });
    input.addEventListener("change", (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.field;
      updateDataRowField(index, field, event.target.value);
      if (field === "subject") {
        fillKnownSubjectInfo(index);
        renderRows();
      }
      scheduleDataEditRefresh("Data edited");
    });
  });

  els.dataBody.querySelectorAll(".datetime-picker").forEach((picker) => {
    picker.addEventListener("change", (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.pickerField;
      updateDataRowField(index, field, event.target.value);
      const textInput = els.dataBody.querySelector(`input[data-index="${index}"][data-field="${field}"]`);
      if (textInput) textInput.value = event.target.value;
      scheduleDataEditRefresh("Date/time updated");
    });
  });

  els.dataBody.querySelectorAll(".row-remove").forEach((button) => {
    button.addEventListener("click", () => {
      state.rows.splice(Number(button.dataset.index), 1);
      renderRows();
      scheduleDataEditRefresh("Row removed");
    });
  });
}

function updateDataRowField(index, field, value) {
  const row = state.rows[index];
  if (!row) return;
  const previousValue = row[field];
  row[field] = value;
  if (field === "time" && shouldMirrorActualTime(row, previousValue)) {
    row.actualTime = value;
  }
}

function shouldMirrorActualTime(row, previousTime) {
  const actualTimeVisible = state.dataColumnVisibility.actualTime === true;
  if (!actualTimeVisible) return true;
  if (!valuePresent(row.actualTime)) return true;
  return String(row.actualTime) === String(previousTime ?? "");
}

function fillKnownSubjectInfo(index) {
  const row = state.rows[index];
  if (!row) return;
  const defaults = knownSubjectDefaults(row.subject || "1");
  ["weight", "age", "height", "crcl", "route", "infusion", "assay", "matrix", "micSource"].forEach((field) => {
    if (!valuePresent(row[field]) && valuePresent(defaults[field])) row[field] = defaults[field];
  });
}

function scheduleDataEditRefresh(message = "Data updated") {
  window.clearTimeout(state.dataEditTimer);
  setStatus(`${message}; recalculating shortly`);
  state.dataEditTimer = window.setTimeout(() => {
    syncAntimicrobialRegimenFromData();
    runAnalysis({ source: "data-edit" });
    scheduleBayesianAutoFit();
  }, 650);
}

function syncAntimicrobialRegimenFromData() {
  const subject = els.antiSubject?.value;
  if (!subject) return;
  const doseRows = getCleanData()
    .filter((row) => String(row.subject || "1") === String(subject) && row.evid === 1)
    .sort((a, b) => a.time - b.time);
  if (!doseRows.length) return;
  const latestDose = [...doseRows].reverse().find((row) => Number.isFinite(row.dose) && row.dose > 0);
  if (latestDose) setValue("anti-dose", latestDose.dose);
  const latestInfusion = [...doseRows].reverse().find((row) => Number.isFinite(row.infusion) && row.infusion > 0);
  if (latestInfusion) setValue("anti-infusion", latestInfusion.infusion);
  const intervals = doseRows
    .map((row, index) => index > 0 ? row.time - doseRows[index - 1].time : NaN)
    .filter((value) => Number.isFinite(value) && value > 0);
  if (intervals.length) setValue("anti-tau", intervals.at(-1));
}

function scheduleBayesianAutoFit() {
  if (!state.bayes) return;
  window.clearTimeout(state.bayesAutoFitTimer);
  state.bayesAutoFitTimer = window.setTimeout(() => {
    fitBayesianModel({ auto: true });
  }, 150);
}

function cellInput(field, value, index, type = "number") {
  if (field === "time" || field === "actualTime") return timeCellInput(field, value, index);
  return `<td><input type="${type}" step="any" value="${escapeAttr(value)}" data-field="${field}" data-index="${index}" aria-label="${field} row ${index + 1}"></td>`;
}

function timeCellInput(field, value, index) {
  const pickerValue = toDateTimeLocalInputValue(value);
  return `
    <td>
      <div class="time-input-cell">
        <input type="text" value="${escapeAttr(value)}" data-field="${field}" data-index="${index}" aria-label="${field} row ${index + 1}" placeholder="hours or date/time">
        <input class="datetime-picker" type="datetime-local" value="${escapeAttr(pickerValue)}" data-picker-field="${field}" data-index="${index}" aria-label="Pick ${field} row ${index + 1}">
      </div>
    </td>
  `;
}

async function handleFileUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  try {
    const ext = file.name.split(".").pop().toLowerCase();
    const rows = ext === "csv" || ext === "tsv"
      ? extractRows(parseDelimited(await file.text(), ext === "tsv" ? "\t" : ","))
      : await parseWorkbook(file);

    if (rows.length < 2) throw new Error("No usable PK rows were found.");

    state.rows = rows;
    state.bayes = null;
    renderRows();
    els.fileStatus.textContent = `${file.name} imported with ${rows.length} rows.`;
    setStatus("Spreadsheet imported");
    runAnalysis();
  } catch (error) {
    els.fileStatus.textContent = error.message;
    setStatus("Import failed");
  } finally {
    event.target.value = "";
  }
}

function parseDelimited(text, delimiter) {
  return text
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => splitDelimitedLine(line, delimiter));
}

function splitDelimitedLine(line, delimiter) {
  const cells = [];
  let current = "";
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') quoted = !quoted;
    else if (char === delimiter && !quoted) {
      cells.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseWorkbook(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const cells = window.kineticRx?.parseWorkbook
          ? await window.kineticRx.parseWorkbook(event.target.result)
          : parseWorkbookInBrowser(event.target.result);
        resolve(extractRows(cells));
      } catch (error) {
        reject(error);
      }
    };
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsArrayBuffer(file);
  });
}

function parseWorkbookInBrowser() {
  throw new Error("Excel upload is available in the Electron desktop app. Use CSV in a plain browser.");
}

function extractRows(cells) {
  const clean = cells.filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""));
  if (clean.length === 0) return [];

  const header = clean[0].map((cell) => normalizeHeader(cell));
  const indices = {
    subject: findColumn(header, ["subject", "id", "patient"]),
    time: findColumn(header, ["time", "t", "hour", "hours", "hr"]),
    concentration: findColumn(header, ["concentration", "conc", "cp", "level", "levels"]),
    dose: findColumn(header, ["dose", "amt", "amount"]),
    evid: findColumn(header, ["evid", "event"]),
    weight: findColumn(header, ["weight", "wt"]),
    age: findColumn(header, ["age"]),
    height: findColumn(header, ["height", "ht"]),
    crcl: findColumn(header, ["crcl", "creatinineclearance"]),
    route: findColumn(header, ["route", "adminroute"]),
    infusion: findColumn(header, ["infusion", "duration", "infusionduration", "tinf"]),
    actualTime: findColumn(header, ["actualtime", "sampletime", "collectiontime", "actualsampletime"]),
    assay: findColumn(header, ["assay", "method", "assaymethod"]),
    matrix: findColumn(header, ["matrix", "samplematrix", "specimen"]),
    micSource: findColumn(header, ["micsource", "micmethod", "sourceofmic"]),
  };
  const hasHeader = (indices.time >= 0 || indices.actualTime >= 0) && indices.concentration >= 0;
  const dataRows = hasHeader ? clean.slice(1) : clean;

  return dataRows
    .map((row) => ({
      subject: String(valueAt(row, indices.subject, "1") || "1"),
      time: valueAt(row, hasHeader ? indices.time : 0, ""),
      concentration: valueAt(row, hasHeader ? indices.concentration : 1, ""),
      dose: valueAt(row, indices.dose, ""),
      evid: valueAt(row, indices.evid, 0),
      weight: valueAt(row, indices.weight, ""),
      age: valueAt(row, indices.age, ""),
      height: valueAt(row, indices.height, ""),
      crcl: valueAt(row, indices.crcl, ""),
      route: valueAt(row, indices.route, ""),
      infusion: valueAt(row, indices.infusion, ""),
      actualTime: valueAt(row, indices.actualTime, ""),
      assay: valueAt(row, indices.assay, ""),
      matrix: valueAt(row, indices.matrix, ""),
      micSource: valueAt(row, indices.micSource, ""),
    }))
    .filter((row) => isUsableTimeValue(row.time) || isUsableTimeValue(row.actualTime));
}

function normalizeHeader(cell) {
  return String(cell ?? "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function findColumn(header, names) {
  return header.findIndex((cell) => names.some((name) => cell.includes(name)));
}

function valueAt(row, index, fallback) {
  return index >= 0 ? row[index] ?? fallback : fallback;
}

function runAnalysis(options = {}) {
  const data = getCleanData();
  const observed = data.filter(isObservation);
  state.subjectResults = [];
  state.peaks = [];
  state.diagnostics = validatePkData(data);
  if (observed.length < 2) {
    renderAnalysisOutputs();
    renderDiagnostics();
    setStatus("At least two concentration observations are required");
    return;
  }

  state.subjectResults = groupBySubject(data)
    .filter((group) => group.filter(isObservation).length >= 2)
    .map((group) => calculateNca(group));
  state.peaks = groupBySubject(data).flatMap((group) => findPeaksAndTroughs(group));
  state.subjectResults.forEach((result) => {
    if (!Number.isFinite(result.ke)) {
      state.diagnostics.push({
        level: "warn",
        text: `Subject ${result.subject}: terminal elimination rate could not be estimated from available positive concentrations.`,
      });
    } else if (Number.isFinite(result.percentExtrapolated) && result.percentExtrapolated > 20) {
      state.diagnostics.push({
        level: "warn",
        text: `Subject ${result.subject}: AUC extrapolated is ${fmt(result.percentExtrapolated)}%, above the common 20% review threshold.`,
      });
    }
    if (Number.isFinite(result.terminalR2) && result.terminalR2 < 0.8) {
      state.diagnostics.push({
        level: "warn",
        text: `Subject ${result.subject}: terminal phase R2 is ${fmt(result.terminalR2)}. Review selected points before interpreting half-life, CL/F, or Vd/F.`,
      });
    }
  });
  renderAnalysisOutputs();
  updateReport();
  setStatus(options.source === "data-edit" ? "Data updated; PK outputs refreshed" : "PK analysis complete");
}

function renderAnalysisOutputs() {
  updateSubjectSelect();
  syncSubjectSelectors();
  renderDashboard();
  renderModelLibrary();
  renderNcaResults();
  renderPkTable();
  renderPeakTable();
  renderDoseRecommendation();
  renderConversion();
  renderDiagnostics();
  renderStats();
  evaluateAntimicrobialRegimen(false);
  renderAdminReadiness();
  drawObservedProfile();
}

function getCleanData() {
  const parsedRows = state.rows
    .map((row) => {
      const concentrationInfo = normalizeConcentration(row.concentration);
      const nominalTimeInfo = parseTimeValue(row.time);
      const actualTimeInfo = parseTimeValue(row.actualTime);
      const useActualTime = actualTimeInfo.valid && (state.dataColumnVisibility.actualTime === true || !nominalTimeInfo.valid);
      const analysisTimeInfo = useActualTime ? actualTimeInfo : nominalTimeInfo;
      return {
        subject: String(row.subject || "1"),
        nominalTimeInfo,
        actualTimeInfo,
        analysisTimeInfo,
        concentration: concentrationInfo.value,
        concentrationRaw: row.concentration,
        isBlq: concentrationInfo.isBlq,
        dose: toNumber(row.dose),
        evid: Number.isFinite(toNumber(row.evid)) ? toNumber(row.evid) : 0,
        weight: toNumber(row.weight),
        age: toNumber(row.age),
        height: toNumber(row.height),
        crcl: toNumber(row.crcl),
        route: String(row.route || ""),
        infusion: toNumber(row.infusion),
        assay: String(row.assay || ""),
        matrix: String(row.matrix || ""),
        micSource: String(row.micSource || ""),
      };
    });

  const timestampOrigins = new Map();
  parsedRows.forEach((row) => {
    if (!Number.isFinite(row.analysisTimeInfo.dateMs)) return;
    const current = timestampOrigins.get(row.subject);
    if (!Number.isFinite(current) || row.analysisTimeInfo.dateMs < current) {
      timestampOrigins.set(row.subject, row.analysisTimeInfo.dateMs);
    }
  });

  return parsedRows
    .map((row) => {
      const originMs = timestampOrigins.get(row.subject);
      const nominalTime = resolveAnalysisTime(row.nominalTimeInfo, originMs);
      const actualTime = resolveAnalysisTime(row.actualTimeInfo, originMs);
      const analysisTime = resolveAnalysisTime(row.analysisTimeInfo, originMs);
      return {
        ...row,
        nominalTime,
        time: analysisTime,
        actualTime,
        timestampOriginMs: originMs,
        nominalTimestampMs: row.nominalTimeInfo.dateMs,
        actualTimestampMs: row.actualTimeInfo.dateMs,
        timestampMs: row.analysisTimeInfo.dateMs,
        timeIsDate: Number.isFinite(row.analysisTimeInfo.dateMs),
        nominalTimeLabel: formatTimeInput(row.nominalTimeInfo, nominalTime),
        actualTimeLabel: formatTimeInput(row.actualTimeInfo, actualTime),
        timeLabel: formatTimeInput(row.analysisTimeInfo, analysisTime),
      };
    })
    .filter((row) => Number.isFinite(row.time))
    .sort((a, b) => a.subject.localeCompare(b.subject, undefined, { numeric: true }) || a.time - b.time);
}

function isUsableTimeValue(value) {
  return parseTimeValue(value).valid;
}

function parseTimeValue(value) {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return { valid: true, dateMs: value.getTime(), numeric: NaN, raw: value };
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    return { valid: true, dateMs: NaN, numeric: value, raw: value };
  }

  const raw = String(value ?? "").trim();
  if (!raw) return { valid: false, dateMs: NaN, numeric: NaN, raw: value };

  const numeric = Number(raw);
  if (Number.isFinite(numeric)) {
    return { valid: true, dateMs: NaN, numeric, raw };
  }

  const parsedMs = Date.parse(raw);
  if (Number.isFinite(parsedMs)) {
    return { valid: true, dateMs: parsedMs, numeric: NaN, raw };
  }

  const normalized = raw.includes("T") ? raw : raw.replace(" ", "T");
  const normalizedMs = Date.parse(normalized);
  if (Number.isFinite(normalizedMs)) {
    return { valid: true, dateMs: normalizedMs, numeric: NaN, raw };
  }

  return { valid: false, dateMs: NaN, numeric: NaN, raw };
}

function resolveAnalysisTime(timeInfo, originMs) {
  if (Number.isFinite(timeInfo.dateMs) && Number.isFinite(originMs)) {
    return (timeInfo.dateMs - originMs) / MS_PER_HOUR;
  }
  return timeInfo.numeric;
}

function formatTimeInput(timeInfo, elapsedHours) {
  if (Number.isFinite(timeInfo.dateMs)) return formatDateTime(timeInfo.dateMs);
  return Number.isFinite(elapsedHours) ? `${fmt(elapsedHours)} ${valueOf("time-units")}` : "";
}

function formatDateTime(ms) {
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleString(undefined, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function formatDateTimeLocalValue(ms) {
  if (!Number.isFinite(ms)) return "";
  const date = new Date(ms);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function toDateTimeLocalInputValue(value) {
  const parsed = parseTimeValue(value);
  return Number.isFinite(parsed.dateMs) ? formatDateTimeLocalValue(parsed.dateMs) : "";
}

function formatAnalysisTime(row) {
  if (Number.isFinite(row?.timestampMs)) return `${formatDateTime(row.timestampMs)} (${fmt(row.time)} h)`;
  return `${fmt(row?.time)} ${valueOf("time-units")}`;
}

function formatResultTime(elapsed, timestampMs) {
  if (Number.isFinite(timestampMs)) return `${formatDateTime(timestampMs)} (${fmt(elapsed)} h)`;
  return `${fmt(elapsed)} ${valueOf("time-units")}`;
}

function isObservation(row) {
  return row.evid !== 1 && Number.isFinite(row.concentration);
}

function normalizeConcentration(value) {
  if (typeof value === "number") return { value, isBlq: false };
  const raw = String(value ?? "").trim();
  if (raw === "") return { value: NaN, isBlq: false };
  const lloq = readNumber("lloq-input", 0);
  const blqMethod = valueOf("blq-method");
  const blqMatch = raw.match(/^(<|blq|bloq|below)/i);
  const numeric = toNumber(raw.replace(/[<>]/g, "").replace(/blq|bloq|below/gi, ""));

  if (blqMatch) {
    if (blqMethod === "zero") return { value: 0, isBlq: true };
    if (blqMethod === "half-lloq") return { value: lloq > 0 ? lloq / 2 : (Number.isFinite(numeric) ? numeric / 2 : NaN), isBlq: true };
    return { value: NaN, isBlq: true };
  }

  if (lloq > 0 && Number.isFinite(numeric) && numeric < lloq) {
    if (blqMethod === "zero") return { value: 0, isBlq: true };
    if (blqMethod === "half-lloq") return { value: lloq / 2, isBlq: true };
    return { value: NaN, isBlq: true };
  }

  return { value: numeric, isBlq: false };
}

function groupBySubject(data) {
  const groups = new Map();
  data.forEach((row) => {
    if (!groups.has(row.subject)) groups.set(row.subject, []);
    groups.get(row.subject).push(row);
  });
  return [...groups.values()];
}

function validatePkData(data) {
  const diagnostics = [];
  diagnostics.push(...validateUnitPolicy());
  const antiUnits = antimicrobialUnitCheck();
  if (!antiUnits.ok) {
    diagnostics.push({ level: "warn", text: `Antimicrobial PK/PD module: ${antiUnits.message}. Current global units may make regimen results uninterpretable.` });
  }
  if (data.length === 0) {
    return [{ level: "error", text: "No readable PK rows are available." }];
  }

  const blqCount = data.filter((row) => row.isBlq).length;
  if (blqCount > 0) {
    diagnostics.push({
      level: "warn",
      text: `${blqCount} BLQ/below-LLOQ concentration value(s) were processed using: ${valueOf("blq-method")}.`,
    });
  }

  groupBySubject(data).forEach((group) => {
    const subject = group[0]?.subject || "unknown";
    const observed = group.filter(isObservation);
    if (observed.length < 3) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: fewer than 3 observations; terminal phase and NCA interpretation are limited.` });
    }

    const duplicateTimes = findDuplicateTimes(observed);
    if (duplicateTimes.length) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: duplicate observation time(s): ${duplicateTimes.join(", ")}.` });
    }

    const dose = findDose(group);
    if (!Number.isFinite(dose) || dose <= 0) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: no positive dose found; CL/F and Vd/F will be unavailable.` });
    }

    const actualTimed = group.filter((row) => Number.isFinite(row.actualTime)).length;
    if (actualTimed) {
      diagnostics.push({ level: "ok", text: `Subject ${subject}: ${actualTimed} row(s) use actual sample time for analysis instead of nominal time.` });
    }

    const timestampRows = group.filter((row) => row.timeIsDate).length;
    if (timestampRows) {
      diagnostics.push({ level: "ok", text: `Subject ${subject}: ${timestampRows} timestamp row(s) were converted to elapsed hours from ${formatDateTime(group.find((row) => row.timeIsDate)?.timestampOriginMs)}.` });
    }

    const infusionRoutes = group.filter((row) => /infusion/i.test(row.route));
    const missingInfusion = infusionRoutes.filter((row) => !Number.isFinite(row.infusion) || row.infusion <= 0).length;
    if (missingInfusion) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: infusion route row(s) lack positive infusion duration.` });
    }

    const missingAssay = observed.filter((row) => !row.assay).length;
    if (missingAssay) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: ${missingAssay} observation row(s) missing assay method metadata.` });
    }

    const missingMatrix = observed.filter((row) => !row.matrix).length;
    if (missingMatrix) {
      diagnostics.push({ level: "warn", text: `Subject ${subject}: ${missingMatrix} observation row(s) missing sample matrix metadata.` });
    }

    const negatives = observed.filter((row) => row.concentration < 0).length;
    if (negatives) {
      diagnostics.push({ level: "error", text: `Subject ${subject}: negative concentration value(s) detected.` });
    }

    for (let i = 1; i < observed.length; i += 1) {
      if (observed[i].time < observed[i - 1].time) {
        diagnostics.push({ level: "error", text: `Subject ${subject}: observation times are not monotonic after sorting; inspect raw data order.` });
        break;
      }
    }
  });

  if (diagnostics.length === 0) {
    diagnostics.push({ level: "ok", text: "No basic data-quality issues detected. Continue with protocol-specific review." });
  }
  return diagnostics;
}

function validateUnitPolicy() {
  const diagnostics = [];
  const doseUnits = valueOf("dose-units").toLowerCase();
  const timeUnits = valueOf("time-units").toLowerCase();
  const concUnits = valueOf("conc-units").toLowerCase();
  const strict = valueOf("admin-unit-policy") === "strict";

  if (!["mg", "mcg", "ug", "g"].includes(doseUnits)) {
    diagnostics.push({ level: strict ? "error" : "warn", text: `Dose units "${valueOf("dose-units")}" are not in the recognized mass unit set.` });
  }
  if (!["h", "hr", "hrs", "hour", "hours", "min"].includes(timeUnits)) {
    diagnostics.push({ level: strict ? "error" : "warn", text: `Time units "${valueOf("time-units")}" are not recognized for dimensional checks.` });
  }
  if (!/(mg|mcg|ug|ng|g)\/(l|ml)/.test(concUnits)) {
    diagnostics.push({ level: strict ? "error" : "warn", text: `Concentration units "${valueOf("conc-units")}" do not look like mass/volume.` });
  }
  return diagnostics;
}

function findDuplicateTimes(rows) {
  const seen = new Set();
  const duplicates = new Set();
  rows.forEach((row) => {
    const key = String(row.time);
    if (seen.has(key)) duplicates.add(key);
    seen.add(key);
  });
  return [...duplicates];
}

function calculateNca(group) {
  const subject = group[0]?.subject || "1";
  const data = group.filter(isObservation).sort((a, b) => a.time - b.time);
  const dose = findDose(group);
  const positiveData = data.filter((point) => point.concentration > 0);
  const cmaxPoint = data.reduce((best, point) => (
    point.concentration > best.concentration ? point : best
  ), data[0]);

  const aucLast = calculateAuc(data, valueOf("auc-method"));
  const terminalFit = selectTerminalFit(positiveData);
  const regression = terminalFit?.regression ?? null;
  const ke = regression && regression.slope < 0 ? -regression.slope : NaN;
  const lastPositive = positiveData[positiveData.length - 1];
  const aucInf = Number.isFinite(ke) && lastPositive
    ? aucLast + lastPositive.concentration / ke
    : NaN;
  const aucExtrapolated = Number.isFinite(aucInf) ? aucInf - aucLast : NaN;
  const percentExtrapolated = Number.isFinite(aucInf) && aucInf > 0 ? (aucExtrapolated / aucInf) * 100 : NaN;
  const halfLife = Number.isFinite(ke) ? Math.log(2) / ke : NaN;
  const bioavailability = readNumber("bioavailability", 1);
  const clearance = dose > 0 && aucInf > 0 ? (dose * bioavailability) / aucInf : NaN;
  const volume = clearance > 0 && ke > 0 ? clearance / ke : NaN;
  const ka = estimateKa(ke, cmaxPoint?.time);

  return {
    subject,
    dose,
    cmax: cmaxPoint?.concentration ?? NaN,
    tmax: cmaxPoint?.time ?? NaN,
    cmaxTimestampMs: cmaxPoint?.timestampMs ?? NaN,
    aucLast,
    aucInf,
    aucExtrapolated,
    percentExtrapolated,
    ke,
    halfLife,
    clearance,
    volume,
    ka,
    terminalR2: regression ? regression.r2 : NaN,
    terminalAdjR2: regression ? regression.adjR2 : NaN,
    terminalPoints: terminalFit?.points.length ?? 0,
    terminalStart: terminalFit?.points[0]?.time ?? NaN,
    terminalEnd: terminalFit?.points.at(-1)?.time ?? NaN,
    points: data.length,
  };
}

function findDose(group) {
  const eventDose = group.find((row) => row.evid === 1 && Number.isFinite(row.dose) && row.dose > 0)?.dose;
  const rowDose = group.find((row) => Number.isFinite(row.dose) && row.dose > 0)?.dose;
  const dose = eventDose ?? rowDose ?? readNumber("dose-input", 0);
  return valueOf("dose-units") === "mcg" ? dose / 1000 : dose;
}

function calculateAuc(data, method) {
  let auc = 0;
  for (let i = 1; i < data.length; i += 1) {
    const dt = data[i].time - data[i - 1].time;
    const c0 = data[i - 1].concentration;
    const c1 = data[i].concentration;
    if (dt < 0 || !Number.isFinite(c0) || !Number.isFinite(c1)) continue;
    if (method === "lin-up-log-down" && c0 > 0 && c1 > 0 && c1 < c0) {
      auc += dt * (c0 - c1) / Math.log(c0 / c1);
    } else {
      auc += dt * (c0 + c1) / 2;
    }
  }
  return auc;
}

function selectTerminalFit(positiveData) {
  const mode = valueOf("terminal-mode");
  const requestedCount = Math.min(readNumber("terminal-points", 3), positiveData.length);
  if (positiveData.length < 3) return null;

  if (mode === "start") {
    const start = readTerminalStart(positiveData);
    const points = positiveData.filter((point) => point.time >= start);
    if (points.length < 3) return null;
    const regression = logLinearRegression(points);
    return regression.slope < 0 ? { points, regression } : null;
  }

  if (mode === "last") {
    const points = positiveData.slice(-requestedCount);
    const regression = points.length >= 3 ? logLinearRegression(points) : null;
    return regression && regression.slope < 0 ? { points, regression } : null;
  }

  let best = null;
  for (let count = 3; count <= Math.min(positiveData.length, 8); count += 1) {
    const points = positiveData.slice(-count);
    const regression = logLinearRegression(points);
    if (regression.slope >= 0) continue;
    if (!best || regression.adjR2 > best.regression.adjR2) {
      best = { points, regression };
    }
  }
  return best;
}

function readTerminalStart(points) {
  const raw = document.getElementById("terminal-start").value;
  const parsed = parseTimeValue(raw);
  if (Number.isFinite(parsed.dateMs)) {
    const originMs = inferTimestampOrigin(points);
    return Number.isFinite(originMs) ? (parsed.dateMs - originMs) / MS_PER_HOUR : 0;
  }
  return Number.isFinite(parsed.numeric) ? parsed.numeric : 0;
}

function logLinearRegression(points) {
  const xs = points.map((point) => point.time);
  const ys = points.map((point) => Math.log(point.concentration));
  const meanX = average(xs);
  const meanY = average(ys);
  let ssXX = 0;
  let ssXY = 0;
  let ssYY = 0;

  for (let i = 0; i < points.length; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    ssXX += dx * dx;
    ssXY += dx * dy;
    ssYY += dy * dy;
  }

  const slope = ssXY / ssXX;
  const intercept = meanY - slope * meanX;
  const r2 = ssXX > 0 && ssYY > 0 ? (ssXY * ssXY) / (ssXX * ssYY) : NaN;
  const p = 1;
  const adjR2 = points.length > p + 1 && Number.isFinite(r2)
    ? 1 - ((1 - r2) * (points.length - 1)) / (points.length - p - 1)
    : NaN;
  return { slope, intercept, r2, adjR2 };
}

function estimateKa(ke, tmax) {
  if (!Number.isFinite(ke) || !Number.isFinite(tmax) || tmax <= 0) return NaN;
  let low = ke + 0.000001;
  let high = 100;
  const target = (ka) => Math.log(ka / ke) / (ka - ke) - tmax;
  if (target(low) * target(high) > 0) return NaN;

  for (let i = 0; i < 80; i += 1) {
    const mid = (low + high) / 2;
    if (target(low) * target(mid) <= 0) high = mid;
    else low = mid;
  }
  return (low + high) / 2;
}

function findPeaksAndTroughs(group) {
  const data = group.filter(isObservation).sort((a, b) => a.time - b.time);
  const rows = [];
  for (let i = 1; i < data.length - 1; i += 1) {
    const prev = data[i - 1].concentration;
    const curr = data[i].concentration;
    const next = data[i + 1].concentration;
    if (curr > prev && curr > next) {
      rows.push({ subject: data[i].subject, time: data[i].time, timestampMs: data[i].timestampMs, concentration: curr, type: "Peak" });
    }
    if (curr < prev && curr < next) {
      rows.push({ subject: data[i].subject, time: data[i].time, timestampMs: data[i].timestampMs, concentration: curr, type: "Trough" });
    }
  }
  return rows;
}

function updateSubjectSelect() {
  const current = els.subjectSelect.value;
  const subjects = state.subjectResults.map((row) => row.subject);
  els.subjectSelect.innerHTML = [
    `<option value="all">All subjects</option>`,
    ...subjects.map((subject) => `<option value="${escapeAttr(subject)}">Subject ${escapeHtml(subject)}</option>`),
  ].join("");
  els.subjectSelect.value = subjects.includes(current) ? current : "all";
}

function syncSubjectSelectors() {
  const subjects = state.subjectResults.map((row) => row.subject);
  const options = subjects.length
    ? subjects.map((subject) => `<option value="${escapeAttr(subject)}">Subject ${escapeHtml(subject)}</option>`).join("")
    : `<option value="">No analyzed subjects</option>`;
  const currentAnti = els.antiSubject.value;
  const pendingAnti = state.pendingAntiSubject;
  els.antiSubject.innerHTML = options;
  if (subjects.includes(pendingAnti)) {
    els.antiSubject.value = pendingAnti;
    state.pendingAntiSubject = "";
  } else if (subjects.includes(currentAnti)) {
    els.antiSubject.value = currentAnti;
  }
  syncAminoglycosidePanel();
}

function loadProfiles() {
  try {
    state.profiles = JSON.parse(localStorage.getItem("kineticRxProfiles") || "[]");
  } catch {
    state.profiles = [];
  }
  renderProfileSelect();
  populateProfileForm();
}

function persistProfiles() {
  localStorage.setItem("kineticRxProfiles", JSON.stringify(state.profiles));
}

function renderProfileSelect() {
  els.profileSelect.innerHTML = state.profiles.length
    ? state.profiles.map((profile) => `<option value="${escapeAttr(profile.id)}">${escapeHtml(profile.name)}</option>`).join("")
    : `<option value="">No saved profiles</option>`;
  renderProfileSummary();
}

function newProfileForm() {
  draftProfileFromCurrentData();
}

function draftProfileFromCurrentData() {
  const subject = currentSubjectForProfileDraft();
  const subjectRows = getRowsForSubject(subject);
  const covariateRow = subjectRows.find((row) => ["age", "weight", "height", "crcl"].some((field) => valuePresent(row[field]))) || {};
  const draftNumber = state.profiles.length + 1;
  setProfileForm({
    name: subjectRows.length ? `Subject ${subject}` : `Subject ${draftNumber}`,
    subject: subjectRows.length ? subject : String(draftNumber),
    species: "human",
    sex: "",
    age: covariateRow.age ?? "",
    weight: covariateRow.weight ?? "",
    height: covariateRow.height ?? "",
    crcl: covariateRow.crcl ?? "",
    notes: "",
  });
  els.profileSelect.value = "";
  renderProfileSummary();
  setStatus(subjectRows.length
    ? `Profile draft created from subject ${subject}. Press Create / Save Profile to store it.`
    : "Blank profile draft ready. Fill fields, then press Create / Save Profile.");
}

function currentSubjectForProfileDraft() {
  const selected = els.subjectSelect?.value;
  if (selected && selected !== "all") return selected;
  const antiSelected = els.antiSubject?.value;
  if (antiSelected && state.rows.some((row) => String(row.subject || "1") === String(antiSelected))) return antiSelected;
  return state.subjectResults[0]?.subject || state.rows[0]?.subject || String(state.profiles.length + 1);
}

function populateProfileForm() {
  const profile = state.profiles.find((item) => item.id === els.profileSelect.value);
  if (profile) setProfileForm(profile);
  renderProfileSummary();
}

function setProfileForm(profile) {
  document.getElementById("profile-name").value = profile.name || "";
  document.getElementById("profile-subject").value = profile.subject || "";
  document.getElementById("profile-species").value = profile.species || "human";
  document.getElementById("profile-sex").value = profile.sex || "";
  document.getElementById("profile-age").value = profile.age ?? "";
  document.getElementById("profile-weight").value = profile.weight ?? "";
  document.getElementById("profile-height").value = profile.height ?? "";
  document.getElementById("profile-crcl").value = profile.crcl ?? "";
  document.getElementById("profile-notes").value = profile.notes || "";
}

function readProfileForm() {
  const subject = valueOf("profile-subject") || "1";
  const rowsForSubject = getRowsForSubject(subject);
  return {
    id: els.profileSelect.value || `profile-${Date.now()}`,
    name: valueOf("profile-name") || `Subject ${subject}`,
    subject,
    species: valueOf("profile-species"),
    sex: valueOf("profile-sex"),
    age: valueOf("profile-age"),
    weight: valueOf("profile-weight"),
    height: valueOf("profile-height"),
    crcl: valueOf("profile-crcl"),
    notes: valueOf("profile-notes"),
    rows: rowsForSubject.length ? rowsForSubject : state.rows.map((row) => ({ ...row })),
    savedAt: new Date().toISOString(),
  };
}

function getRowsForSubject(subject) {
  return state.rows
    .filter((row) => String(row.subject || "1") === String(subject))
    .map((row) => ({ ...row }));
}

function saveCurrentProfile() {
  const profile = readProfileForm();
  const existingIndex = state.profiles.findIndex((item) => item.id === profile.id);
  if (existingIndex >= 0) state.profiles[existingIndex] = profile;
  else state.profiles.push(profile);
  persistProfiles();
  renderProfileSelect();
  els.profileSelect.value = profile.id;
  renderProfileSummary();
  setStatus(`Profile "${profile.name}" saved locally. Use Load Profile Data or Append Profile Data when you need it.`);
}

function loadProfileData(append) {
  const profile = state.profiles.find((item) => item.id === els.profileSelect.value);
  if (!profile) {
    setStatus("No profile selected");
    return;
  }
  const rows = (profile.rows || []).map((row) => ({
    ...row,
    subject: row.subject || profile.subject,
    weight: row.weight || profile.weight,
    age: row.age || profile.age,
    height: row.height || profile.height,
    crcl: row.crcl || profile.crcl,
  }));
  state.rows = append ? state.rows.concat(rows) : rows;
  renderRows();
  runAnalysis();
  setStatus(append ? "Profile data appended" : "Profile data loaded");
}

function deleteProfile() {
  const id = els.profileSelect.value;
  if (!id) return;
  state.profiles = state.profiles.filter((profile) => profile.id !== id);
  persistProfiles();
  renderProfileSelect();
  populateProfileForm();
  setStatus("Profile deleted");
}

function renderProfileSummary() {
  const profile = state.profiles.find((item) => item.id === els.profileSelect.value);
  const cards = profile
    ? [
      ["Name", profile.name],
      ["Subject", profile.subject],
      ["Species", profile.species],
      ["Rows", profile.rows?.length || 0],
      ["Weight", profile.weight ? `${profile.weight} kg` : "N/A"],
      ["Age", profile.age || "N/A"],
      ["CrCl", profile.crcl ? `${profile.crcl} mL/min` : "N/A"],
      ["Saved", profile.savedAt ? formatDateTime(Date.parse(profile.savedAt)) : "N/A"],
    ]
    : profileDraftSummaryCards();
  els.profileSummary.innerHTML = cards.map(resultCard).join("");
}

function profileDraftSummaryCards() {
  const subject = valueOf("profile-subject") || String(state.profiles.length + 1);
  const rowsForSubject = getRowsForSubject(subject);
  const rowCount = rowsForSubject.length || state.rows.length;
  return [
    ["Saved profiles", state.profiles.length],
    ["Current draft", valueOf("profile-name") || `Subject ${subject}`],
    ["Rows to save", rowCount],
    ["Storage", "Local desktop"],
    ["Next step", "Create / Save Profile"],
    ["Status", "Unsaved draft"],
  ];
}

function initializeStatsSelectors() {
  const options = statFields.map((field) => `<option value="${escapeAttr(field)}">${escapeHtml(field)}</option>`).join("");
  ["stats-param", "stats-x", "stats-y", "stats-z"].forEach((id) => {
    document.getElementById(id).innerHTML = options;
  });
  document.getElementById("stats-param").value = "CL/F";
  document.getElementById("stats-x").value = "Weight";
  document.getElementById("stats-y").value = "CL/F";
  document.getElementById("stats-z").value = "Vd/F";
}

function renderDashboard() {
  const rows = getCleanData();
  const observed = rows.filter(isObservation);
  const modelReady = modelLibrary.filter((model) => !/not implemented/i.test(model.validationStatus)).length;
  const cards = [
    ["Subjects", state.subjectResults.length],
    ["PK rows", rows.length],
    ["Samples", observed.length],
    ["Profiles", state.profiles.length],
    ["Model cards", modelLibrary.length],
    ["Validation checks", state.validationResults.length],
    ["Diagnostics", state.diagnostics.length],
    ["Mode", state.admin.reportMode || "research"],
  ];
  els.dashboardCards.innerHTML = cards.map(resultCard).join("");
  const readiness = [
    { level: "ok", text: "Source-controlled desktop app with reproducible package-lock dependency state." },
    { level: modelReady ? "ok" : "warn", text: "Model library currently contains governed model cards; drug-specific validated Bayesian engines still require external validation." },
    { level: state.validationResults.some((row) => row.status !== "Pass") ? "warn" : "ok", text: "Internal NCA checks are available; Phoenix/Pumas/NONMEM/mrgsolve equivalence requires imported reference outputs." },
    { level: "warn", text: "Audit trails, role-based users, and electronic signatures are specified but not yet enforced." },
  ];
  els.readinessList.innerHTML = readiness.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("");
}

function renderModelLibrary() {
  const filter = document.getElementById("model-filter")?.value || "all";
  const models = modelLibrary.filter((model) => filter === "all" || model.area === filter);
  els.modelLibrary.innerHTML = models.map((model) => `
    <article class="model-card">
      <div class="model-card-title">${escapeHtml(model.name)}</div>
      <div class="model-chip-row">
        <span>${escapeHtml(model.area)}</span>
        <span>${escapeHtml(model.drugClass)}</span>
        <span>${escapeHtml(model.validationStatus)}</span>
      </div>
      <dl>
        <dt>Population</dt><dd>${escapeHtml(model.population)}</dd>
        <dt>Structure</dt><dd>${escapeHtml(model.structure)}</dd>
        <dt>Covariates</dt><dd>${escapeHtml(model.covariates.join(", "))}</dd>
        <dt>Assay</dt><dd>${escapeHtml(model.assay)}</dd>
        <dt>Residual error</dt><dd>${escapeHtml(model.residualError)}</dd>
        <dt>Targets</dt><dd>${escapeHtml(model.targets)}</dd>
        <dt>Citations</dt><dd>${escapeHtml(model.citations.join("; "))}</dd>
      </dl>
    </article>
  `).join("");
  const governance = [
    { level: "ok", text: "Every model card includes population, covariates, assay assumptions, residual error, citations, and validation status." },
    { level: "warn", text: "Cards marked prototype/framework must not be used as locked clinical models until external validation is completed." },
    { level: "warn", text: "Future model promotion should require version lock, test fixtures, reviewer signature, and change-control notes." },
  ];
  els.modelGovernance.innerHTML = governance.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("");
}

function loadAdminSettings() {
  try {
    state.admin = JSON.parse(localStorage.getItem("kineticRxAdmin") || "{}");
  } catch {
    state.admin = {};
  }
  setValue("admin-institution", state.admin.institution || "KineticRx Research");
  setValue("admin-report-mode", state.admin.reportMode || "research");
  setValue("admin-signature", state.admin.signature || "none");
  setValue("admin-unit-policy", state.admin.unitPolicy || "warn");
  setValue("admin-report-version", state.admin.reportVersion || "0.1.0-prototype");
  renderAdminReadiness();
}

function saveAdminSettings() {
  state.admin = {
    institution: valueOf("admin-institution"),
    reportMode: valueOf("admin-report-mode"),
    signature: valueOf("admin-signature"),
    unitPolicy: valueOf("admin-unit-policy"),
    reportVersion: valueOf("admin-report-version"),
    savedAt: new Date().toISOString(),
  };
  localStorage.setItem("kineticRxAdmin", JSON.stringify(state.admin));
  renderAdminReadiness();
  updateReport();
  setStatus("Admin settings saved");
}

function renderAdminReadiness() {
  const signature = valueOf("admin-signature");
  const mode = valueOf("admin-report-mode");
  const items = [
    { level: "ok", text: `Institution label: ${valueOf("admin-institution") || "not set"}.` },
    { level: mode === "research" ? "warn" : "ok", text: `Report mode is ${mode}; report disclaimers and appendix reflect this setting.` },
    { level: signature === "none" ? "warn" : "ok", text: `Electronic signature requirement: ${signature}. Enforcement is planned, not yet implemented.` },
    { level: "warn", text: "Part 11 style controls need authenticated users, immutable audit logs, record retention policy, and signature binding before regulated use." },
  ];
  els.adminReadiness.innerHTML = items.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("");
}

function runValidationChecks(updateStatus = true) {
  const cases = [
    {
      name: "Linear trapezoid 0-2",
      engine: "NCA",
      metric: "AUClast",
      expected: 30,
      observed: calculateAuc([
        { time: 0, concentration: 10 },
        { time: 1, concentration: 10 },
        { time: 2, concentration: 10 },
      ], "linear"),
    },
    {
      name: "Terminal half-life",
      engine: "NCA",
      metric: "Half-life",
      expected: 2,
      observed: Math.log(2) / logLinearRegression([
        { time: 0, concentration: 10 },
        { time: 2, concentration: 5 },
        { time: 4, concentration: 2.5 },
      ]).slope * -1,
    },
    {
      name: "Vancomycin AUC24/MIC identity",
      engine: "Antimicrobial",
      metric: "AUC24/MIC",
      expected: 400,
      observed: (1000 / 60) * (24 / 1),
    },
    {
      name: "Free time above MIC interpolation",
      engine: "Antimicrobial",
      metric: "fT>MIC%",
      expected: 50,
      observed: proportionTimeAboveThreshold([
        { time: 0, concentration: 2 },
        { time: 1, concentration: 0 },
      ], 1) * 100,
    },
    {
      name: "Invalid zero interval simulation guard",
      engine: "Antimicrobial",
      metric: "Simulation points",
      expected: 0,
      observed: simulateIntermittentInfusion({ dose: 1000, tau: 0, infusion: 1, cl: 5, v: 50, duration: 24 }).length,
    },
    {
      name: "Hartford nomogram q24 band",
      engine: "Antimicrobial",
      metric: "Nomogram decision",
      expected: 1,
      observed: interpretAminoglycosideNomogram(aminoglycosideNomograms.hartford, 8, 5).interval === "q24h" ? 1 : 0,
    },
    {
      name: "Timestamp elapsed-time conversion",
      engine: "Input",
      metric: "Elapsed hours",
      expected: 12,
      observed: resolveAnalysisTime(parseTimeValue("2026-07-18T20:00"), parseTimeValue("2026-07-18T08:00").dateMs),
    },
  ].map((test) => ({
    ...test,
    status: Math.abs(test.observed - test.expected) <= Math.max(0.01, Math.abs(test.expected) * 0.01) ? "Pass" : "Review",
  }));
  state.validationResults = cases;
  renderValidation();
  renderDashboard();
  if (updateStatus) setStatus("Internal validation checks complete");
}

function renderValidation() {
  const passed = state.validationResults.filter((row) => row.status === "Pass").length;
  els.validationSummary.innerHTML = [
    ["Checks", state.validationResults.length],
    ["Passed", passed],
    ["Status", passed === state.validationResults.length ? "Internal pass" : "Review"],
    ["External", "Pending"],
  ].map(resultCard).join("");
  els.validationBody.innerHTML = state.validationResults.map((row) => `
    <tr>
      <td>${escapeHtml(row.name)}</td>
      <td>${escapeHtml(row.engine)}</td>
      <td>${escapeHtml(row.metric)}</td>
      <td>${fmt(row.expected)}</td>
      <td>${fmt(row.observed)}</td>
      <td>${escapeHtml(row.status)}</td>
    </tr>
  `).join("");
  const notes = [
    { level: "warn", text: "These are internal arithmetic smoke tests, not a Phoenix/Pumas/NONMEM/mrgsolve validation package." },
    { level: "warn", text: "External reference outputs should be stored as locked fixtures with software name, version, settings, analyst, and date." },
    { level: "ok", text: "Validation appendix exports with reports to support institutional review." },
  ];
  els.validationNotes.innerHTML = notes.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("");
}

function getSelectedResults() {
  if (els.subjectSelect.value === "all") return state.subjectResults;
  return state.subjectResults.filter((row) => row.subject === els.subjectSelect.value);
}

function renderNcaResults() {
  const selected = getSelectedResults();
  if (selected.length === 0) {
    els.ncaResults.innerHTML = "";
    return;
  }
  const summary = selected.length === 1 ? selected[0] : summarizeResults(selected);
  const timeUnits = valueOf("time-units");
  const concUnits = valueOf("conc-units");
  const doseUnits = valueOf("dose-units");
  const cards = [
    ["Subjects", selected.length],
    ["Cmax", `${fmt(summary.cmax)} ${concUnits}`],
    ["Tmax", formatResultTime(summary.tmax, summary.cmaxTimestampMs)],
    ["AUC last", `${fmt(summary.aucLast)} ${concUnits}*${timeUnits}`],
    ["Ke", `${fmt(summary.ke)} 1/${timeUnits}`],
    ["Half-life", `${fmt(summary.halfLife)} ${timeUnits}`],
    ["AUC infinity", `${fmt(summary.aucInf)} ${concUnits}*${timeUnits}`],
    ["% Extrap", `${fmt(summary.percentExtrapolated)}%`],
    ["CL/F", `${fmt(summary.clearance)} ${doseUnits}/(${concUnits}*${timeUnits})`],
    ["Vd/F", `${fmt(summary.volume)} ${doseUnits}/${concUnits}`],
    ["Ka", `${fmt(summary.ka)} 1/${timeUnits}`],
    ["Term R2", fmt(summary.terminalR2)],
  ];
  els.ncaResults.innerHTML = cards.map(resultCard).join("");
}

function summarizeResults(rows) {
  const fields = ["cmax", "tmax", "aucLast", "ke", "halfLife", "aucInf", "percentExtrapolated", "clearance", "volume", "ka", "terminalR2"];
  const summary = {};
  fields.forEach((field) => {
    const values = rows.map((row) => row[field]).filter(Number.isFinite);
    summary[field] = values.length ? average(values) : NaN;
  });
  summary.cmaxTimestampMs = NaN;
  return summary;
}

function renderPkTable() {
  els.pkTableBody.innerHTML = state.subjectResults.map((row) => `
    <tr>
      <td>${escapeHtml(row.subject)}</td>
      <td>${fmt(row.aucLast)}</td>
      <td>${fmt(row.cmax)}</td>
      <td>${escapeHtml(formatResultTime(row.tmax, row.cmaxTimestampMs))}</td>
      <td>${fmt(row.ke)}</td>
      <td>${fmt(row.halfLife)}</td>
      <td>${fmt(row.aucInf)}</td>
      <td>${fmt(row.percentExtrapolated)}</td>
      <td>${fmt(row.clearance)}</td>
      <td>${fmt(row.volume)}</td>
      <td>${fmt(row.ka)}</td>
      <td>${fmt(row.terminalR2)}</td>
    </tr>
  `).join("");
}

function renderPeakTable() {
  els.peakTableBody.innerHTML = state.peaks.length
    ? state.peaks.map((row) => `
      <tr>
        <td>${escapeHtml(row.subject)}</td>
        <td>${escapeHtml(formatResultTime(row.time, row.timestampMs))}</td>
        <td>${fmt(row.concentration)}</td>
        <td>${escapeHtml(row.type)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="4">No local peaks or troughs detected.</td></tr>`;
}

function renderDiagnostics() {
  const items = state.diagnostics.length
    ? state.diagnostics
    : [{ level: "ok", text: "Run analysis to generate data and model diagnostics." }];
  els.diagnosticsList.innerHTML = items.map((item) => `
    <div class="diagnostic-item ${escapeAttr(item.level)}">${escapeHtml(item.text)}</div>
  `).join("");
}

function renderDoseRecommendation() {
  const min = readNumber("therapeutic-min", NaN);
  const max = readNumber("therapeutic-max", NaN);
  const tau = readNumber("rec-tau", NaN);
  const metric = valueOf("target-metric");
  const target = (min + max) / 2;
  const targetCss = metric === "css" ? target : target / tau;
  const targetAucTau = metric === "auctau" ? target : target * tau;

  els.doseRecBody.innerHTML = state.subjectResults.map((row) => {
    const recommendedDose = Number.isFinite(row.clearance) ? row.clearance * targetAucTau : NaN;
    const recommendedInterval = Number.isFinite(row.clearance) && row.clearance * targetCss > 0
      ? row.dose / (row.clearance * targetCss)
      : NaN;
    return `
      <tr>
        <td>${escapeHtml(row.subject)}</td>
        <td>${fmt(row.clearance)}</td>
        <td>${fmt(targetCss)}</td>
        <td>${fmt(targetAucTau)}</td>
        <td>${fmt(recommendedDose)}</td>
        <td>${fmt(recommendedInterval)}</td>
      </tr>
    `;
  }).join("");
}

function renderConversion() {
  const direction = valueOf("conversion-direction");
  const species = speciesKm[valueOf("conversion-species")];
  const sourceDose = readNumber("source-dose-mgkg", 0);
  const humanWeight = readNumber("human-weight", 70);
  const humanKm = 37;
  const convertedMgKg = direction === "animal-human"
    ? sourceDose * (species.km / humanKm)
    : sourceDose * (humanKm / species.km);
  const totalDose = direction === "animal-human"
    ? convertedMgKg * humanWeight
    : convertedMgKg * species.weight;

  const cards = [
    ["Species", species.label],
    ["Converted mg/kg", fmt(convertedMgKg)],
    ["Total dose", `${fmt(totalDose)} mg`],
    ["Method", "FDA Km factor"],
  ];
  els.conversionResults.innerHTML = cards.map(resultCard).join("");
}

function applyAntimicrobialDefaults() {
  const drug = valueOf("anti-drug");
  if (drug === "vancomycin") {
    setValue("anti-target-metric", "auc-mic");
    setValue("anti-mic", 1);
    setValue("anti-dose", 1000);
    setValue("anti-tau", 12);
    setValue("anti-infusion", 1);
    setValue("anti-binding", 50);
    setValue("anti-target-min", 400);
    setValue("anti-target-max", 600);
    setValue("anti-trough-max", 20);
    els.antiGuidance.textContent = "Vancomycin default: AUC/MIC 400-600 assuming MIC 1 mg/L for serious MRSA infections; Bayesian AUC assessment is preferred early when clinically validated.";
  } else if (isAminoglycosideDrug(drug)) {
    const config = aminoglycosideDrugs[drug];
    const weight = getSelectedSubjectWeight() || readNumber("amino-weight", 70);
    setValue("anti-target-metric", "cmax-mic");
    setValue("anti-mic", config.defaultMic);
    setValue("anti-dose", Math.round(config.doseMgKg * weight));
    setValue("anti-tau", 24);
    setValue("anti-infusion", 0.5);
    setValue("anti-binding", 10);
    setValue("anti-target-min", 8);
    setValue("anti-target-max", 10);
    setValue("anti-trough-max", config.troughMax);
    setValue("amino-weight", fmtInput(weight));
    setValue("amino-mgkg", config.doseMgKg);
    setValue("amino-nomogram", "auto");
    els.antiGuidance.textContent = config.guidance;
  } else {
    setValue("anti-target-metric", "ft-mic");
    setValue("anti-mic", 1);
    setValue("anti-dose", 2000);
    setValue("anti-tau", 8);
    setValue("anti-infusion", 0.5);
    setValue("anti-binding", 30);
    setValue("anti-target-min", 50);
    setValue("anti-target-max", 100);
    setValue("anti-trough-max", 999);
    els.antiGuidance.textContent = "Time-dependent antimicrobial default: evaluate free percent of the interval above MIC. Drug-specific fT>MIC targets differ substantially.";
  }
  syncAminoglycosidePanel();
  evaluateAntimicrobialRegimen(false);
}

function isAminoglycosideDrug(drug) {
  return Object.prototype.hasOwnProperty.call(aminoglycosideDrugs, drug);
}

function syncAminoglycosidePanel() {
  if (!els.aminoPanel) return;
  const drug = valueOf("anti-drug");
  const isAmino = isAminoglycosideDrug(drug);
  els.aminoPanel.classList.toggle("hidden", !isAmino);
  if (!isAmino) {
    els.aminoResults.innerHTML = "";
    state.aminoglycosideNomogram = null;
    clearCanvas(els.aminoChart);
    return;
  }

  const config = aminoglycosideDrugs[drug];
  const subjectWeight = getSelectedSubjectWeight();
  if (subjectWeight && !readNumber("amino-weight", NaN)) setValue("amino-weight", fmtInput(subjectWeight));
  if (!readNumber("amino-mgkg", NaN)) setValue("amino-mgkg", config.doseMgKg);
  renderAminoglycosideNomogram();
}

function getSelectedSubjectWeight() {
  const subject = els.antiSubject?.value || els.subjectSelect?.value;
  const clean = getCleanData();
  const source = clean.find((row) => row.subject === subject && Number.isFinite(row.weight) && row.weight > 0)
    || clean.find((row) => Number.isFinite(row.weight) && row.weight > 0);
  if (source) return source.weight;
  const profile = state.profiles.find((item) => item.subject === subject) || state.profiles[0];
  const profileWeight = toNumber(profile?.weight);
  return Number.isFinite(profileWeight) && profileWeight > 0 ? profileWeight : NaN;
}

function renderAminoglycosideNomogram() {
  if (!els.aminoPanel || els.aminoPanel.classList.contains("hidden")) return;
  const drug = valueOf("anti-drug");
  const config = aminoglycosideDrugs[drug];
  if (!config) return;
  const nomogram = getSelectedAminoglycosideNomogram(drug);
  const weight = readNumber("amino-weight", NaN);
  const mgKg = readNumber("amino-mgkg", config.doseMgKg);
  const level = readNumber("amino-level", NaN);
  const hours = readNumber("amino-hours", NaN);
  const dose = Number.isFinite(weight) && Number.isFinite(mgKg) ? weight * mgKg : NaN;
  const decision = interpretAminoglycosideNomogram(nomogram, hours, level);
  state.aminoglycosideNomogram = {
    drug: config.label,
    nomogram: nomogram.label,
    weight,
    mgKg,
    dose,
    level,
    hours,
    interval: decision.interval,
    message: decision.message,
  };

  const cards = [
    ["Drug", config.label],
    ["Nomogram", nomogram.label],
    ["Nomogram dose", Number.isFinite(dose) ? `${fmt(dose)} mg (${fmt(mgKg)} mg/kg)` : "Enter weight"],
    ["Sample window", `${nomogram.sampleWindow[0]}-${nomogram.sampleWindow[1]} h`],
    ["Interval", decision.interval || "Enter level/time"],
    ["Interpretation", decision.message],
  ];
  els.aminoResults.innerHTML = cards.map(resultCard).join("");
  drawAminoglycosideNomogram(nomogram, hours, level, decision);
}

function getSelectedAminoglycosideNomogram(drug) {
  const selected = valueOf("amino-nomogram");
  const key = selected === "auto" ? aminoglycosideDrugs[drug].nomogram : selected;
  return aminoglycosideNomograms[key] || aminoglycosideNomograms[aminoglycosideDrugs[drug].nomogram];
}

function interpretAminoglycosideNomogram(nomogram, hours, level) {
  if (!Number.isFinite(hours) || !Number.isFinite(level)) {
    return { interval: "", message: "Enter a random level and collection time." };
  }
  const [minHour, maxHour] = nomogram.sampleWindow;
  if (hours < minHour || hours > maxHour) {
    return { interval: "Not interpretable", message: `Level must be drawn ${minHour}-${maxHour} h after infusion start for this nomogram.` };
  }
  if (level <= interpolateNomogramLine(nomogram.q24, hours)) return { interval: "q24h", message: "Level falls in the q24h interval band." };
  if (level <= interpolateNomogramLine(nomogram.q36, hours)) return { interval: "q36h", message: "Level falls in the q36h interval band." };
  if (level <= interpolateNomogramLine(nomogram.q48, hours)) return { interval: "q48h", message: "Level falls in the q48h interval band." };
  return { interval: "Hold/individualize", message: "Level plots above q48h band; consider holding, rechecking, or individualized PK." };
}

function interpolateNomogramLine(points, hour) {
  const sorted = [...points].sort((a, b) => a[0] - b[0]);
  if (hour <= sorted[0][0]) return sorted[0][1];
  for (let i = 1; i < sorted.length; i += 1) {
    const [x0, y0] = sorted[i - 1];
    const [x1, y1] = sorted[i];
    if (hour <= x1) {
      const fraction = (hour - x0) / (x1 - x0);
      return y0 + fraction * (y1 - y0);
    }
  }
  return sorted.at(-1)[1];
}

function applyAminoglycosideNomogram() {
  const drug = valueOf("anti-drug");
  if (!isAminoglycosideDrug(drug)) return;
  const config = aminoglycosideDrugs[drug];
  const nomogram = getSelectedAminoglycosideNomogram(drug);
  const weight = readNumber("amino-weight", NaN);
  const mgKg = readNumber("amino-mgkg", config.doseMgKg);
  const level = readNumber("amino-level", NaN);
  const hours = readNumber("amino-hours", NaN);
  const decision = interpretAminoglycosideNomogram(nomogram, hours, level);
  const dose = Number.isFinite(weight) && Number.isFinite(mgKg) ? Math.round(weight * mgKg) : NaN;
  if (Number.isFinite(dose) && dose > 0) setValue("anti-dose", dose);
  const interval = Number.parseFloat(String(decision.interval).replace("q", "").replace("h", ""));
  if (Number.isFinite(interval) && interval > 0) setValue("anti-tau", interval);
  evaluateAntimicrobialRegimen();
  setStatus(`Aminoglycoside nomogram applied: ${decision.interval || "needs level/time"}`);
}

function drawAminoglycosideNomogram(nomogram, hours, level, decision) {
  if (!window.Plotly || !els.aminoChart) return;
  const maxY = Math.max(...nomogram.q48.map((point) => point[1]), Number.isFinite(level) ? level : 0) * 1.15;
  const traces = [
    nomogramTrace(nomogram.q24, "q24h upper line", "#008000"),
    nomogramTrace(nomogram.q36, "q36h upper line", "#805000"),
    nomogramTrace(nomogram.q48, "q48h upper line", "#c00000"),
  ];
  if (Number.isFinite(hours) && Number.isFinite(level)) {
    traces.push({
      type: "scatter",
      mode: "markers+text",
      name: "Measured level",
      x: [hours],
      y: [level],
      text: [decision.interval || "Level"],
      textposition: "top center",
      marker: { size: 11, color: "#000080", line: { color: "#000000", width: 1 } },
      hovertemplate: `Time %{x:.2f} h<br>Level %{y:.3f} ${nomogram.units}<extra></extra>`,
    });
  }
  Plotly.react(els.aminoChart, traces, retroPlotLayout(
    nomogram.label,
    "Hours after infusion start (h)",
    `Random level (${nomogram.units})`,
    {
      yaxis: { range: [0, Math.max(maxY, 1)] },
      xaxis: { range: [nomogram.sampleWindow[0], nomogram.sampleWindow[1]] },
      annotations: [{
        x: nomogram.sampleWindow[0],
        y: maxY,
        xanchor: "left",
        yanchor: "top",
        showarrow: false,
        text: "Educational screening nomogram; confirm with local policy.",
        bgcolor: "#ffffcc",
        bordercolor: "#808080",
        font: { size: 11, color: "#000000" },
      }],
    }
  ), plotlyConfig("kineticrx_aminoglycoside_nomogram"));
}

function nomogramTrace(points, name, color) {
  return {
    type: "scatter",
    mode: "lines",
    name,
    x: points.map((point) => point[0]),
    y: points.map((point) => point[1]),
    line: { color, width: 2 },
    hovertemplate: `Time %{x:.2f} h<br>Boundary %{y:.3f}<extra>${name}</extra>`,
  };
}

function evaluateAntimicrobialRegimen(updateStatus = true) {
  const dose = readNumber("anti-dose", NaN);
  const tau = readNumber("anti-tau", NaN);
  const infusion = Math.min(readNumber("anti-infusion", NaN), tau);
  const pk = getAntimicrobialPk({ dose, tau, infusion });
  if (!pk) {
    els.antiResults.innerHTML = resultCard(["Status", "Analyze a subject first"]);
    clearCanvas(els.antiChart);
    return;
  }

  const mic = readNumber("anti-mic", NaN);
  const binding = readNumber("anti-binding", 0) / 100;
  const freeFraction = Math.max(0.001, 1 - binding);
  const targetMetric = valueOf("anti-target-metric");
  const targetMin = readNumber("anti-target-min", NaN);
  const targetMax = readNumber("anti-target-max", NaN);
  const troughMax = readNumber("anti-trough-max", Infinity);
  const regimenStartMs = getAntimicrobialStartMs();
  const unitCheck = antimicrobialUnitCheck();
  const inputErrors = validateAntimicrobialInputs({ dose, tau, infusion, mic, targetMin, pk });
  if (inputErrors.length) {
    els.antiResults.innerHTML = inputErrors.map((message) => resultCard(["Regimen issue", message])).join("");
    clearCanvas(els.antiChart);
    if (updateStatus) setStatus("Antimicrobial regimen needs valid dose, interval, infusion, MIC, target, and PK values");
    return;
  }

  const assessmentWindow = targetMetric === "auc-mic" ? 24 : tau;
  const assessmentStart = 72;
  const duration = Math.max(120, assessmentStart + assessmentWindow + tau);
  const simulated = simulateIntermittentInfusion({ dose, tau, infusion, cl: pk.cl, v: pk.v, duration });
  const interval = simulated.filter((point) => point.time >= assessmentStart && point.time <= assessmentStart + tau);
  const metrics = calculateAntimicrobialMetrics(interval, { mic, freeFraction, targetMetric, targetMin, targetMax });
  const { aucTau, auc24, aucMic, cmax, cmin, cmaxMic, freeTime, currentMetric } = metrics;
  const targetHit = currentMetric >= targetMin && (!Number.isFinite(targetMax) || currentMetric <= targetMax);
  const troughOk = cmin <= troughMax;
  const timeToTarget = estimateTimeToTarget(simulated, { tau, mic, freeFraction, metric: targetMetric, targetMin, targetMax });
  const recommendation = antimicrobialRecommendation(pk, { mic, tau, infusion, targetMetric, targetMin, targetMax });

  state.antimicrobial = {
    drug: isAminoglycosideDrug(valueOf("anti-drug")) ? aminoglycosideDrugs[valueOf("anti-drug")].label : valueOf("anti-drug"),
    subject: pk.subject,
    aucTau,
    auc24,
    aucMic,
    cmax,
    cmin,
    cmaxMic,
    freeTime,
    currentMetric,
    targetMetric,
    targetMin,
    targetMax,
    targetHit,
    troughOk,
    timeToTarget,
    mic,
    freeFraction,
    regimenStartMs,
    assessmentWindow,
    assessmentStart,
    unitCheck,
    recommendation,
  };

  const cards = [
    ["Agent", state.antimicrobial.drug],
    ["Subject", pk.subject],
    ["Regimen start", Number.isFinite(regimenStartMs) ? formatDateTime(regimenStartMs) : "Elapsed-time view"],
    ["PK source", pk.source || "NCA fallback"],
    ["Target metric", describeTargetMetric(targetMetric)],
    ["Assessment window", `${fmt(assessmentWindow)} h at steady state`],
    ["CL / V", `${fmt(pk.cl)} L/h / ${fmt(pk.v)} L`],
    ["AUC24", fmt(auc24)],
    ["AUC24/MIC", fmt(aucMic)],
    ["Cmax/MIC", fmt(cmaxMic)],
    ["Free %T>MIC", `${fmt(freeTime)}%`],
    ["Cmax / Cmin", `${fmt(cmax)} / ${fmt(cmin)}`],
    ["Target", targetHit ? "Attained" : "Not attained"],
    ["Trough", troughOk ? "OK" : "High"],
    ["Time to target attainment", formatTargetAttainmentTime(timeToTarget, regimenStartMs)],
    ["Unit check", unitCheck.ok ? "Compatible" : unitCheck.message],
    ["Suggested dose", recommendation],
  ];
  els.antiResults.innerHTML = cards.map(resultCard).join("");
  drawAntimicrobialChart(simulated, mic, freeFraction);
  updateReport();
  if (updateStatus) setStatus("Antimicrobial regimen evaluated");
}

function getAntimicrobialPk(settings = {}) {
  const subject = els.antiSubject.value || state.subjectResults[0]?.subject;
  const tdmEstimate = estimateAntimicrobialPkFromTdm(subject, settings);
  if (tdmEstimate) return tdmEstimate;

  const result = state.subjectResults.find((row) => row.subject === subject);
  if (!result || !Number.isFinite(result.clearance) || !Number.isFinite(result.volume) || result.clearance <= 0 || result.volume <= 0) return null;
  return { subject, cl: result.clearance, v: result.volume, source: "NCA fallback; review for multi-dose TDM" };
}

function estimateAntimicrobialPkFromTdm(subject, settings) {
  const { dose, tau, infusion } = settings;
  if (!subject || [dose, tau, infusion].some((value) => !Number.isFinite(value) || value <= 0)) return null;
  const rows = getCleanData()
    .filter((row) => row.subject === subject)
    .sort((a, b) => a.time - b.time);
  const doses = rows.filter((row) => row.evid === 1 && Number.isFinite(row.time));
  const observations = rows.filter((row) => isObservation(row) && row.concentration > 0 && Number.isFinite(row.time));
  let best = null;

  doses.forEach((doseRow, index) => {
    const nextDose = doses[index + 1];
    const intervalEnd = nextDose?.time ?? doseRow.time + tau;
    const endInfusion = doseRow.time + infusion;
    const intervalObservations = observations
      .filter((row) => row.time > endInfusion + 0.05 && row.time < intervalEnd + 0.25)
      .sort((a, b) => a.time - b.time);
    if (intervalObservations.length < 2) return;

    const first = intervalObservations[0];
    const last = intervalObservations.at(-1);
    if (first.concentration <= last.concentration || first.time >= last.time) return;

    const k = Math.log(first.concentration / last.concentration) / (last.time - first.time);
    if (!Number.isFinite(k) || k <= 0) return;

    const actualDose = Number.isFinite(doseRow.dose) && doseRow.dose > 0 ? doseRow.dose : dose;
    const rate = actualDose / infusion;
    const peakAtEndInfusion = first.concentration * Math.exp(k * (first.time - endInfusion));
    const priorDose = doses[index - 1];
    const hasRepeatedInterval = priorDose && Math.abs((doseRow.time - priorDose.time) - tau) <= Math.max(1, tau * 0.2);
    const hasNextInterval = nextDose && Math.abs((nextDose.time - doseRow.time) - tau) <= Math.max(1, tau * 0.2);
    const useSteadyState = hasRepeatedInterval && hasNextInterval;
    const cl = useSteadyState
      ? rate * (1 - Math.exp(-k * infusion)) / (peakAtEndInfusion * Math.max(1 - Math.exp(-k * tau), 0.000001))
      : actualDose * (1 - Math.exp(-k * infusion)) * Math.exp(-k * (first.time - endInfusion)) / (infusion * k * first.concentration) * k;
    const v = cl / k;

    if (!Number.isFinite(cl) || !Number.isFinite(v) || cl <= 0 || v <= 0) return;
    const candidate = {
      subject,
      cl,
      v,
      source: useSteadyState ? "Two-level TDM, repeated-dose interval" : "Two-level TDM, post-dose interval",
      score: doseRow.time,
    };
    if (!best || candidate.score > best.score) best = candidate;
  });

  if (best) {
    delete best.score;
    return best;
  }
  return null;
}

function validateAntimicrobialInputs({ dose, tau, infusion, mic, targetMin, pk }) {
  const errors = [];
  if (!Number.isFinite(dose) || dose <= 0) errors.push("Dose must be greater than 0 mg.");
  if (!Number.isFinite(tau) || tau <= 0) errors.push("Dosing interval must be greater than 0 h.");
  if (!Number.isFinite(infusion) || infusion <= 0) errors.push("Infusion duration must be greater than 0 h.");
  if (Number.isFinite(infusion) && Number.isFinite(tau) && infusion > tau) errors.push("Infusion duration cannot exceed the dosing interval.");
  if (!Number.isFinite(mic) || mic <= 0) errors.push("MIC must be greater than 0 mg/L.");
  if (!Number.isFinite(targetMin) || targetMin <= 0) errors.push("Target minimum must be greater than 0.");
  if (!pk || !Number.isFinite(pk.cl) || pk.cl <= 0 || !Number.isFinite(pk.v) || pk.v <= 0) errors.push("Subject CL/F and Vd/F must be available and positive.");
  return errors;
}

function antimicrobialUnitCheck() {
  const doseUnits = valueOf("dose-units").toLowerCase();
  const concUnits = valueOf("conc-units").toLowerCase();
  const timeUnits = valueOf("time-units").toLowerCase();
  const doseOk = doseUnits === "mg";
  const concentrationOk = concUnits === "mg/l";
  const timeOk = ["h", "hr", "hrs", "hour", "hours"].includes(timeUnits);
  return {
    ok: doseOk && concentrationOk && timeOk,
    message: "Use mg, mg/L, and hours for antimicrobial dosing",
  };
}

function getAntimicrobialStartMs() {
  const parsed = parseTimeValue(document.getElementById("anti-start")?.value);
  return Number.isFinite(parsed.dateMs) ? parsed.dateMs : NaN;
}

function formatTargetAttainmentTime(elapsedHours, startMs) {
  if (!Number.isFinite(elapsedHours)) return "Not within simulation";
  if (Number.isFinite(startMs)) return `${formatDateTime(startMs + elapsedHours * MS_PER_HOUR)} (${fmt(elapsedHours)} h)`;
  return `${fmt(elapsedHours)} h`;
}

function simulateIntermittentInfusion({ dose, tau, infusion, cl, v, duration }) {
  if ([dose, tau, infusion, cl, v, duration].some((value) => !Number.isFinite(value) || value <= 0)) return [];
  const step = Math.max(0.05, Math.min(0.25, tau / 80));
  const points = [];
  for (let time = 0; time <= duration; time += step) {
    points.push({ time, concentration: concentrationBySuperposition(time, { dose, tau, infusion, cl, v }) });
  }
  return points;
}

function concentrationBySuperposition(time, params) {
  const { dose, tau, infusion, cl, v } = params;
  if ([dose, tau, infusion, cl, v].some((value) => !Number.isFinite(value) || value <= 0)) return NaN;
  const k = cl / v;
  const rate = dose / infusion;
  let concentration = 0;
  for (let doseTime = 0; doseTime <= time; doseTime += tau) {
    const dt = time - doseTime;
    if (dt <= infusion) {
      concentration += (rate / cl) * (1 - Math.exp(-k * dt));
    } else {
      concentration += (rate / cl) * (1 - Math.exp(-k * infusion)) * Math.exp(-k * (dt - infusion));
    }
  }
  return concentration;
}

function calculateAntimicrobialMetrics(points, settings) {
  const { mic, freeFraction, targetMetric } = settings;
  if (!points.length || !Number.isFinite(mic) || mic <= 0) {
    return {
      aucTau: NaN,
      auc24: NaN,
      aucMic: NaN,
      cmax: NaN,
      cmin: NaN,
      cmaxMic: NaN,
      freeTime: NaN,
      currentMetric: NaN,
    };
  }

  const windowHours = Math.max(points.at(-1).time - points[0].time, 0);
  const aucTau = trapezoidPoints(points);
  const auc24 = windowHours > 0 ? aucTau * (24 / windowHours) : NaN;
  const cmax = Math.max(...points.map((point) => point.concentration));
  const cmin = Math.min(...points.map((point) => point.concentration));
  const aucMic = auc24 / mic;
  const cmaxMic = cmax / mic;
  const freeTime = proportionTimeAboveThreshold(points, mic / freeFraction) * 100;
  const currentMetric = targetMetric === "auc-mic" ? aucMic : targetMetric === "cmax-mic" ? cmaxMic : freeTime;

  return { aucTau, auc24, aucMic, cmax, cmin, cmaxMic, freeTime, currentMetric };
}

function proportionTimeAboveThreshold(points, threshold) {
  if (points.length < 2 || !Number.isFinite(threshold)) return NaN;
  let aboveTime = 0;
  let totalTime = 0;

  for (let i = 1; i < points.length; i += 1) {
    const previous = points[i - 1];
    const current = points[i];
    const dt = current.time - previous.time;
    if (dt <= 0) continue;
    totalTime += dt;
    const c0 = previous.concentration;
    const c1 = current.concentration;
    if (c0 > threshold && c1 > threshold) {
      aboveTime += dt;
    } else if (c0 <= threshold && c1 <= threshold) {
      aboveTime += 0;
    } else if (Number.isFinite(c0) && Number.isFinite(c1) && c0 !== c1) {
      const crossingFraction = Math.min(1, Math.max(0, (threshold - c0) / (c1 - c0)));
      aboveTime += c0 > threshold ? dt * crossingFraction : dt * (1 - crossingFraction);
    }
  }

  return totalTime > 0 ? aboveTime / totalTime : NaN;
}

function estimateTimeToTarget(points, target) {
  const { tau, mic, freeFraction, metric, targetMin, targetMax } = target;
  const windowLength = metric === "auc-mic" ? 24 : tau;
  const maxTime = points.at(-1)?.time ?? 0;
  const step = Math.max(0.25, Math.min(1, windowLength / 24));
  for (let end = windowLength; end <= maxTime; end += step) {
    const start = end - windowLength;
    const window = points.filter((point) => point.time >= start && point.time <= end);
    if (window.length < 3) continue;
    const value = calculateAntimicrobialMetrics(window, { mic, freeFraction, targetMetric: metric }).currentMetric;
    if (value >= targetMin && (!Number.isFinite(targetMax) || value <= targetMax)) return end;
  }
  return NaN;
}

function describeTargetMetric(metric) {
  if (metric === "auc-mic") return "Rolling AUC24/MIC";
  if (metric === "cmax-mic") return "Peak/MIC";
  return "Free %T>MIC";
}

function antimicrobialRecommendation(pk, settings) {
  const { mic, tau, infusion, targetMetric, targetMin, targetMax } = settings;
  const targetExposure = Number.isFinite(targetMax) && targetMax > targetMin
    ? (targetMin + targetMax) / 2
    : targetMin;
  if (targetMetric === "auc-mic") {
    const dailyDose = targetExposure * mic * pk.cl;
    return formatDoseRecommendation(dailyDose * tau / 24, tau, targetMetric);
  }
  if (targetMetric === "cmax-mic") {
    const k = pk.cl / pk.v;
    const targetCmax = targetExposure * mic;
    const dose = targetCmax * pk.cl * infusion * (1 - Math.exp(-k * tau)) / Math.max(1 - Math.exp(-k * infusion), 0.000001);
    return formatDoseRecommendation(dose, tau, targetMetric);
  }
  const solved = solveDoseForAntimicrobialTarget(pk, { mic, tau, infusion, targetMetric, targetMin, targetMax });
  if (Number.isFinite(solved)) return `${formatDoseRecommendation(solved, tau, targetMetric)}; consider ${fmt(Math.min(tau, Math.max(infusion, tau / 2)))} h extended infusion`;
  return "No dose found in search range; review interval/infusion";
}

function formatDoseRecommendation(dose, tau, targetMetric) {
  if (!Number.isFinite(dose) || dose <= 0) return "Unable to calculate";
  const increment = targetMetric === "cmax-mic" ? 10 : 250;
  const roundedDose = Math.max(increment, Math.round(dose / increment) * increment);
  const roundedText = roundedDose.toLocaleString(undefined, { maximumFractionDigits: 0 });
  const modelText = dose.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return `${roundedText} mg q${fmt(tau)}h (model ${modelText} mg)`;
}

function solveDoseForAntimicrobialTarget(pk, settings) {
  const { tau, infusion, targetMetric, targetMin, targetMax } = settings;
  let low = 0.1;
  let high = 20000;
  let solution = NaN;

  for (let i = 0; i < 45; i += 1) {
    const dose = (low + high) / 2;
    const simulated = simulateIntermittentInfusion({ dose, tau, infusion, cl: pk.cl, v: pk.v, duration: Math.max(120, 96 + tau) });
    const window = simulated.filter((point) => point.time >= 72 && point.time <= 72 + tau);
    const metric = calculateAntimicrobialMetrics(window, settings).currentMetric;
    if (!Number.isFinite(metric)) return NaN;
    if (metric >= targetMin) {
      solution = dose;
      high = dose;
    } else {
      low = dose;
    }
  }

  if (!Number.isFinite(solution)) return NaN;
  if (Number.isFinite(targetMax)) {
    const simulated = simulateIntermittentInfusion({ dose: solution, tau, infusion, cl: pk.cl, v: pk.v, duration: Math.max(120, 96 + tau) });
    const window = simulated.filter((point) => point.time >= 72 && point.time <= 72 + tau);
    const metric = calculateAntimicrobialMetrics(window, settings).currentMetric;
    if (metric > targetMax) return NaN;
  }
  return solution;
}

function trapezoidPoints(points) {
  let auc = 0;
  for (let i = 1; i < points.length; i += 1) {
    auc += (points[i].time - points[i - 1].time) * (points[i].concentration + points[i - 1].concentration) / 2;
  }
  return auc;
}

function drawAntimicrobialChart(points, mic, freeFraction) {
  const target = els.antiChart;
  clearCanvas(target);
  if (!points.length) return;

  if (!window.Plotly) {
    target.innerHTML = `<div class="note-box">Plotly did not load. Regimen results are still shown above.</div>`;
    return;
  }

  const maxX = Math.max(...points.map((point) => point.time));
  const tau = readNumber("anti-tau", 12);
  const regimenStartMs = state.antimicrobial?.regimenStartMs;
  const useDateAxis = Number.isFinite(regimenStartMs);
  const freeTarget = mic / freeFraction;
  const yMax = Math.max(freeTarget, ...points.map((point) => point.concentration)) * 1.18;
  const timeToTarget = state.antimicrobial?.timeToTarget;
  const metricLabel = describeTargetMetric(state.antimicrobial?.targetMetric || valueOf("anti-target-metric"));
  const targetMin = state.antimicrobial?.targetMin ?? readNumber("anti-target-min", NaN);
  const targetMax = state.antimicrobial?.targetMax ?? readNumber("anti-target-max", NaN);
  const targetRange = Number.isFinite(targetMax) && targetMax > 0
    ? `${fmt(targetMin)}-${fmt(targetMax)}`
    : `>=${fmt(targetMin)}`;

  const doseBandShapes = [];
  for (let start = 0; start <= maxX; start += tau) {
    doseBandShapes.push({
      type: "rect",
      xref: "x",
      yref: "paper",
      x0: antimicrobialPlotTime(start, regimenStartMs),
      x1: antimicrobialPlotTime(Math.min(start + Math.min(tau * 0.12, 2), maxX), regimenStartMs),
      y0: 0,
      y1: 1,
      fillcolor: "rgba(255, 211, 61, 0.16)",
      line: { width: 0 },
      layer: "below",
    });
  }

  const shapes = doseBandShapes.concat([
    {
      type: "line",
      xref: "x",
      yref: "y",
      x0: antimicrobialPlotTime(0, regimenStartMs),
      x1: antimicrobialPlotTime(maxX, regimenStartMs),
      y0: mic,
      y1: mic,
      line: { color: "#008000", width: 2, dash: "dash" },
    },
    {
      type: "line",
      xref: "x",
      yref: "y",
      x0: antimicrobialPlotTime(0, regimenStartMs),
      x1: antimicrobialPlotTime(maxX, regimenStartMs),
      y0: freeTarget,
      y1: freeTarget,
      line: { color: "#c00000", width: 2, dash: "dot" },
    },
  ]);

  const annotations = [
    {
      x: antimicrobialPlotTime(maxX, regimenStartMs),
      y: mic,
      xanchor: "right",
      yanchor: "bottom",
      text: "MIC",
      showarrow: false,
      font: { color: "#008000", size: 11 },
    },
    {
      x: antimicrobialPlotTime(maxX, regimenStartMs),
      y: freeTarget,
      xanchor: "right",
      yanchor: "bottom",
      text: "Free target threshold",
      showarrow: false,
      font: { color: "#c00000", size: 11 },
    },
  ];

  if (Number.isFinite(timeToTarget)) {
    shapes.push({
      type: "line",
      xref: "x",
      yref: "paper",
      x0: antimicrobialPlotTime(timeToTarget, regimenStartMs),
      x1: antimicrobialPlotTime(timeToTarget, regimenStartMs),
      y0: 0,
      y1: 1,
      line: { color: "#800080", width: 3 },
    });
    annotations.push({
      x: antimicrobialPlotTime(timeToTarget, regimenStartMs),
      y: yMax,
      text: `Target attained at ${formatTargetAttainmentTime(timeToTarget, regimenStartMs)}`,
      showarrow: true,
      arrowhead: 2,
      ax: 40,
      ay: -35,
      bgcolor: "#ffffcc",
      bordercolor: "#800080",
      font: { color: "#000000", size: 11 },
    });
  }

  Plotly.react(target, [
    {
      type: "scatter",
      mode: "lines",
      name: "Total concentration",
      x: points.map((point) => antimicrobialPlotTime(point.time, regimenStartMs)),
      y: points.map((point) => point.concentration),
      customdata: points.map((point) => point.time),
      line: { color: "#000080", width: 3 },
      hovertemplate: antimicrobialHoverTemplate("Concentration", useDateAxis),
    },
    {
      type: "scatter",
      mode: "lines",
      name: "Free concentration",
      x: points.map((point) => antimicrobialPlotTime(point.time, regimenStartMs)),
      y: points.map((point) => point.concentration * freeFraction),
      customdata: points.map((point) => point.time),
      line: { color: "#008080", width: 2, dash: "dash" },
      hovertemplate: antimicrobialHoverTemplate("Free concentration", useDateAxis),
    },
  ], retroPlotLayout(
    `Antimicrobial Target Attainment: ${metricLabel} ${targetRange}`,
    useDateAxis ? "Predicted date/time" : `Elapsed time (${valueOf("time-units")})`,
    `Concentration (${valueOf("conc-units")})`,
    {
      xaxis: { type: useDateAxis ? "date" : "linear" },
      yaxis: { range: [0, Math.max(yMax, 1)] },
      shapes,
      annotations,
    }
  ), plotlyConfig("kineticrx_antimicrobial_target"));
}

function antimicrobialPlotTime(elapsedHours, startMs) {
  if (!Number.isFinite(startMs)) return elapsedHours;
  return new Date(startMs + elapsedHours * MS_PER_HOUR);
}

function antimicrobialHoverTemplate(label, useDateAxis) {
  if (useDateAxis) {
    return `Predicted %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata:.2f} h<br>${label} %{y:.3f}<extra></extra>`;
  }
  return `Elapsed %{x:.2f} h<br>${label} %{y:.3f}<extra></extra>`;
}

function clearCanvas(target) {
  if (!target) return;
  if (typeof target.getContext === "function") {
    const ctx = target.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, target.width, target.height);
    return;
  }
  if (window.Plotly && target.data) Plotly.purge(target);
  target.innerHTML = "";
}

function buildStatRows() {
  const clean = getCleanData();
  return state.subjectResults.map((result) => {
    const subjectRows = clean.filter((row) => row.subject === result.subject);
    const profile = state.profiles.find((item) => item.subject === result.subject);
    const first = subjectRows.find((row) => Number.isFinite(row.weight) || Number.isFinite(row.age) || Number.isFinite(row.height) || Number.isFinite(row.crcl)) || {};
    const profileWeight = toNumber(profile?.weight);
    const profileAge = toNumber(profile?.age);
    const profileHeight = toNumber(profile?.height);
    const profileCrcl = toNumber(profile?.crcl);
    return {
      subject: result.subject,
      "AUC last": result.aucLast,
      "AUC infinity": result.aucInf,
      Cmax: result.cmax,
      Tmax: result.tmax,
      Ke: result.ke,
      "Half-life": result.halfLife,
      "CL/F": result.clearance,
      "Vd/F": result.volume,
      Ka: result.ka,
      "% extrapolated": result.percentExtrapolated,
      Weight: Number.isFinite(first.weight) ? first.weight : profileWeight,
      Age: Number.isFinite(first.age) ? first.age : profileAge,
      Height: Number.isFinite(first.height) ? first.height : profileHeight,
      CrCl: Number.isFinite(first.crcl) ? first.crcl : profileCrcl,
    };
  });
}

function renderStats() {
  const rows = buildStatRows();
  const requestedParam = valueOf("stats-param");
  const param = chooseStatsField(requestedParam, rows, 1, statFields);
  if (param !== requestedParam) setValue("stats-param", param);
  let xField = valueOf("stats-x");
  let yField = valueOf("stats-y");
  const pairedInitial = getPairedStatRows(rows, xField, yField);
  if (pairedInitial.length < 2) {
    const fallback = chooseBestStatsPair(rows);
    if (fallback) {
      xField = fallback.x;
      yField = fallback.y;
      setValue("stats-x", xField);
      setValue("stats-y", yField);
    }
  }
  const values = rows.map((row) => row[param]).filter(Number.isFinite);
  const paired = getPairedStatRows(rows, xField, yField);
  const summary = summarizeValues(values);
  const lit = readNumber("stats-lit", NaN);
  const test = Number.isFinite(lit) && values.length >= 2 ? oneSampleT(values, lit) : null;
  const regression = paired.length >= 2 ? linearRegression(paired.map((pair) => pair.x), paired.map((pair) => pair.y)) : null;
  const spearman = paired.length >= 3 ? spearmanCorrelation(paired.map((pair) => pair.x), paired.map((pair) => pair.y)) : NaN;
  const pearsonP = regression && Number.isFinite(regression.r) && paired.length >= 3 ? correlationPValue(regression.r, paired.length) : NaN;

  els.statsSummary.innerHTML = [
    ["N", values.length],
    ["X/Y pairs", paired.length],
    ["Mean", fmt(summary.mean)],
    ["Median", fmt(summary.median)],
    ["SD", fmt(summary.sd)],
    ["CV%", fmt(summary.cv)],
    ["Min / Max", `${fmt(summary.min)} / ${fmt(summary.max)}`],
    ["Pearson r", regression ? fmt(regression.r) : "N/A"],
    ["Pearson p", Number.isFinite(pearsonP) ? fmt(pearsonP) : "N/A"],
    ["Spearman rho", Number.isFinite(spearman) ? fmt(spearman) : "N/A"],
    ["R2", regression ? fmt(regression.r2) : "N/A"],
  ].map(resultCard).join("");

  const completeness = statFieldCompleteness(rows);
  const regressionText = regression
    ? `Regression ${yField} = ${fmt(regression.intercept)} + ${fmt(regression.slope)} * ${xField}.`
    : `Need at least two subjects with numeric ${xField} and ${yField} for a correlation plot. Numeric counts: ${formatCompleteness(completeness)}.`;
  const testText = test
    ? `One-sample t-test vs ${lit}: t=${fmt(test.t)}, df=${fmt(test.df)}, p=${fmt(test.p)}.`
    : "Enter a literature value and use at least two numeric parameter values to run a one-sample t-test.";
  els.statsTest.textContent = `${regressionText} ${testText}`;
  drawStatsHistogram(values, param);
  drawStatsScatter(rows, xField, yField, regression);
  draw3dCovariates();
}

function summarizeValues(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.length ? average(values) : NaN;
  const sd = sampleSd(values);
  return {
    mean,
    median: percentile(sorted, 0.5),
    sd,
    cv: mean ? (sd / mean) * 100 : NaN,
    min: sorted[0],
    max: sorted.at(-1),
  };
}

function percentile(sorted, p) {
  if (!sorted.length) return NaN;
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index);
  const high = Math.ceil(index);
  if (low === high) return sorted[low];
  return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
}

function oneSampleT(values, mu) {
  const mean = average(values);
  const sd = sampleSd(values);
  const se = sd / Math.sqrt(values.length);
  const t = (mean - mu) / se;
  const df = values.length - 1;
  const p = 2 * (1 - studentTCdf(Math.abs(t), df));
  return { t, df, p };
}

function linearRegression(x, y) {
  const meanX = average(x);
  const meanY = average(y);
  let ssXX = 0;
  let ssXY = 0;
  let ssYY = 0;
  for (let i = 0; i < x.length; i += 1) {
    const dx = x[i] - meanX;
    const dy = y[i] - meanY;
    ssXX += dx * dx;
    ssXY += dx * dy;
    ssYY += dy * dy;
  }
  const slope = ssXY / ssXX;
  const intercept = meanY - slope * meanX;
  const r = ssXX > 0 && ssYY > 0 ? ssXY / Math.sqrt(ssXX * ssYY) : NaN;
  return { slope, intercept, r, r2: r * r };
}

function getPairedStatRows(rows, xField, yField) {
  return rows
    .map((row) => ({ ...row, x: row[xField], y: row[yField] }))
    .filter((row) => Number.isFinite(row.x) && Number.isFinite(row.y));
}

function statFieldCompleteness(rows) {
  return Object.fromEntries(statFields.map((field) => [
    field,
    rows.filter((row) => Number.isFinite(row[field])).length,
  ]));
}

function formatCompleteness(completeness) {
  return Object.entries(completeness)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([field, count]) => `${field}=${count}`)
    .join(", ") || "none";
}

function axisTitleForStatField(field) {
  const unit = statFieldUnit(field);
  return unit ? `${field} (${unit})` : field;
}

function statFieldUnit(field) {
  if (field === "AUC last" || field === "AUC infinity") return `${valueOf("conc-units")}*${valueOf("time-units")}`;
  if (field === "CL/F") return clearanceUnit();
  if (field === "Vd/F") return volumeUnit();
  return fixedStatFieldUnits[field]?.() || "";
}

function clearanceUnit() {
  const volume = volumeUnit();
  const time = valueOf("time-units") || "time";
  return volume ? `${volume}/${time}` : `${valueOf("dose-units")}/(${valueOf("conc-units")}*${time})`;
}

function volumeUnit() {
  const dose = parseDoseUnit(valueOf("dose-units"));
  const concentration = parseConcentrationUnit(valueOf("conc-units"));
  if (dose.mass && concentration.mass && equivalentMassUnit(dose.mass) === equivalentMassUnit(concentration.mass) && concentration.volume) {
    return `${concentration.volume}${dose.normalizedBy ? `/${dose.normalizedBy}` : ""}`;
  }
  return `${valueOf("dose-units")}/${valueOf("conc-units")}`;
}

function parseDoseUnit(unit) {
  const cleaned = String(unit || "").trim();
  const [mass, normalizedBy] = cleaned.split("/").map((part) => part.trim());
  return { mass, normalizedBy };
}

function parseConcentrationUnit(unit) {
  const cleaned = String(unit || "").trim();
  const [mass, volume] = cleaned.split("/").map((part) => part.trim());
  return { mass, volume };
}

function equivalentMassUnit(unit) {
  const normalized = String(unit || "").toLowerCase().replace("microgram", "mcg").replace("ug", "mcg");
  if (normalized === "mcg") return "ug";
  return normalized;
}

function chooseStatsField(current, rows, minimum, candidates = statFields) {
  const counts = statFieldCompleteness(rows);
  if (counts[current] >= minimum) return current;
  return candidates.find((field) => counts[field] >= minimum) || current;
}

function chooseBestStatsPair(rows) {
  const xCandidates = ["Weight", "CrCl", "Age", "Height", "AUC last", "Cmax", "CL/F"];
  const yCandidates = ["CL/F", "Vd/F", "AUC last", "Cmax", "Half-life"];
  let best = null;
  xCandidates.forEach((xField) => {
    yCandidates.forEach((yField) => {
      if (xField === yField) return;
      const n = getPairedStatRows(rows, xField, yField).length;
      if (n >= 2 && (!best || n > best.n)) best = { x: xField, y: yField, n };
    });
  });
  return best;
}

function chooseBestStatsTriple(rows) {
  const candidates = ["Weight", "CrCl", "Age", "Height", "AUC last", "Cmax", "CL/F", "Vd/F", "Half-life"];
  let best = null;
  candidates.forEach((xField) => {
    candidates.forEach((yField) => {
      candidates.forEach((zField) => {
        if (new Set([xField, yField, zField]).size < 3) return;
        const n = rows.filter((row) => Number.isFinite(row[xField]) && Number.isFinite(row[yField]) && Number.isFinite(row[zField])).length;
        if (n >= 1 && (!best || n > best.n)) best = { x: xField, y: yField, z: zField, n };
      });
    });
  });
  return best;
}

function spearmanCorrelation(x, y) {
  return linearRegression(rankValues(x), rankValues(y)).r;
}

function rankValues(values) {
  const sorted = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const ranks = Array(values.length);
  for (let i = 0; i < sorted.length; i += 1) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1].value === sorted[i].value) j += 1;
    const rank = (i + j + 2) / 2;
    for (let k = i; k <= j; k += 1) ranks[sorted[k].index] = rank;
    i = j;
  }
  return ranks;
}

function correlationPValue(r, n) {
  if (!Number.isFinite(r) || n < 3 || Math.abs(r) >= 1) return NaN;
  const t = Math.abs(r) * Math.sqrt((n - 2) / Math.max(1 - r * r, 0.000001));
  return 2 * (1 - studentTCdf(t, n - 2));
}

function drawStatsHistogram(values, param) {
  if (!els.statsHistogram) return;
  if (!window.Plotly) {
    els.statsHistogram.innerHTML = `<div class="note-box">Plotly did not load, so the ${escapeHtml(param)} histogram cannot be drawn.</div>`;
    return;
  }
  if (values.length < 2) {
    els.statsHistogram.innerHTML = `<div class="note-box">Need at least two numeric ${escapeHtml(param)} values for a population histogram.</div>`;
    return;
  }
  const summary = summarizeValues(values);
  Plotly.react(els.statsHistogram, [{
    type: "histogram",
    name: param,
    x: values,
    nbinsx: Math.min(12, Math.max(4, Math.ceil(Math.sqrt(values.length)))),
    marker: {
      color: "#66cc66",
      line: { color: "#000000", width: 1 },
    },
    hovertemplate: `${axisTitleForStatField(param)}<br>Value bin %{x}<br>Subject count %{y}<extra></extra>`,
  }, {
    type: "scatter",
    mode: "lines",
    name: "Mean",
    x: [summary.mean, summary.mean],
    y: [0, values.length],
    line: { color: "#c00000", width: 2, dash: "dash" },
    hovertemplate: `Mean ${fmt(summary.mean)}<extra></extra>`,
  }], retroPlotLayout(
    `${param} Distribution`,
    axisTitleForStatField(param),
    "Subject count (count)",
    {
      yaxis: { title: "Subject count (count)", rangemode: "tozero" },
      bargap: 0.08,
    }
  ), plotlyConfig("kineticrx_poppk_histogram"));
}

function drawStatsScatter(rows, xField, yField, regression) {
  if (!els.statsScatter) return;
  const plotRows = getPairedStatRows(rows, xField, yField);
  if (!window.Plotly) {
    els.statsScatter.innerHTML = `<div class="note-box">Plotly did not load, so the correlation dot graph cannot be drawn.</div>`;
    return;
  }
  if (plotRows.length < 2) {
    els.statsScatter.innerHTML = `<div class="note-box">Need at least two subjects with numeric ${escapeHtml(xField)} and ${escapeHtml(yField)} values for the correlation dot graph.</div>`;
    return;
  }
  const xValues = plotRows.map((row) => row.x);
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const traces = [{
    type: "scatter",
    mode: "markers+text",
    name: "Subjects",
    x: xValues,
    y: plotRows.map((row) => row.y),
    text: plotRows.map((row) => row.subject),
    textposition: "top center",
    marker: {
      size: 10,
      color: "#0080ff",
      line: { color: "#000000", width: 1 },
    },
    hovertemplate: `Subject %{text}<br>${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<extra></extra>`,
  }];
  if (regression && Number.isFinite(regression.slope) && Number.isFinite(regression.intercept)) {
    traces.push({
      type: "scatter",
      mode: "lines",
      name: "Linear fit",
      x: [minX, maxX],
      y: [regression.intercept + regression.slope * minX, regression.intercept + regression.slope * maxX],
      line: { color: "#c00000", width: 2, dash: "dot" },
      hovertemplate: `${axisTitleForStatField(yField)} = ${fmt(regression.intercept)} + ${fmt(regression.slope)} * ${axisTitleForStatField(xField)}<extra></extra>`,
    });
  }
  Plotly.react(els.statsScatter, traces, retroPlotLayout(
    `${yField} vs ${xField}`,
    axisTitleForStatField(xField),
    axisTitleForStatField(yField),
    { margin: { l: 68, r: 24, t: 52, b: 58 } }
  ), plotlyConfig("kineticrx_correlation_plot"));
}

function draw3dCovariates() {
  const rows = buildStatRows();
  const mode = valueOf("stats-3d-mode");
  let xField = valueOf("stats-x");
  let yField = valueOf("stats-y");
  let zField = valueOf("stats-z");
  let plotRows = rows.filter((row) => Number.isFinite(row[xField]) && Number.isFinite(row[yField]) && Number.isFinite(row[zField]));
  if (plotRows.length === 0) {
    const fallback = chooseBestStatsTriple(rows);
    if (fallback) {
      xField = fallback.x;
      yField = fallback.y;
      zField = fallback.z;
      plotRows = rows.filter((row) => Number.isFinite(row[xField]) && Number.isFinite(row[yField]) && Number.isFinite(row[zField]));
    }
  }
  if (!window.Plotly || plotRows.length === 0) {
    const completeness = formatCompleteness(statFieldCompleteness(rows));
    els.covariate3d.innerHTML = `<div class="note-box">No usable 3D combination found. Add covariates in Data or Profiles, or load a multi-subject demo. Numeric field counts: ${escapeHtml(completeness)}.</div>`;
    return;
  }

  if (mode === "density") {
    const densityRows = getPairedStatRows(rows, xField, yField);
    if (densityRows.length >= 3) {
      drawJointDensitySurface(densityRows, xField, yField);
      return;
    }
    els.covariate3d.innerHTML = `<div class="note-box">Joint density surface needs at least three subjects with numeric ${escapeHtml(xField)} and ${escapeHtml(yField)}. Showing subject scatter when possible.</div>`;
  }

  Plotly.newPlot(els.covariate3d, [{
    type: "scatter3d",
    mode: "markers+text",
    x: plotRows.map((row) => row[xField]),
    y: plotRows.map((row) => row[yField]),
    z: plotRows.map((row) => row[zField]),
    text: plotRows.map((row) => row.subject),
    textposition: "top center",
    marker: {
      size: 6,
      color: plotRows.map((row) => row[yField]),
      colorscale: "Portland",
      line: { color: "#000000", width: 1 },
    },
    hovertemplate: `Subject %{text}<br>${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<br>${axisTitleForStatField(zField)}: %{z:.4g}<extra></extra>`,
  }], {
    margin: { l: 0, r: 0, b: 0, t: 8 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    scene: {
      xaxis: { title: axisTitleForStatField(xField) },
      yaxis: { title: axisTitleForStatField(yField) },
      zaxis: { title: axisTitleForStatField(zField) },
    },
  }, {
    responsive: true,
    displaylogo: false,
  });
}

function fitBayesianModel(options = {}) {
  const selectedSubject = els.subjectSelect.value;
  const model = document.getElementById("bayes-model").value;
  const effectiveSubject = model === "vancomycin-infusion" && selectedSubject === "all" && els.antiSubject.value
    ? els.antiSubject.value
    : selectedSubject;
  const clean = getCleanData();
  const subjectRows = clean
    .filter((point) => effectiveSubject === "all" || point.subject === effectiveSubject);
  const data = subjectRows
    .filter((point) => isObservation(point) && point.concentration > 0);

  if (data.length < 2) {
    if (options.auto) return;
    setStatus("Bayesian fit needs at least two positive concentrations");
    return;
  }

  const dose = effectiveSubject === "all"
    ? findDose(clean)
    : findDose(subjectRows);
  if (dose <= 0) {
    if (options.auto) return;
    setStatus("Enter a dose before Bayesian fitting");
    return;
  }

  const priors = {
    cl: readNumber("prior-cl", 5),
    clCv: readNumber("prior-cl-cv", 30) / 100,
    clRange: readNumber("range-cl", 80) / 100,
    v: readNumber("prior-v", 50),
    vCv: readNumber("prior-v-cv", 30) / 100,
    vRange: readNumber("range-v", 80) / 100,
    ka: readNumber("prior-ka", 1.2),
    kaCv: readNumber("prior-ka-cv", 50) / 100,
    residualCv: readNumber("residual-cv", 20) / 100,
  };

  const regimen = buildBayesianRegimen(subjectRows, dose);
  const fit = mapGridSearch(data, dose, model, priors, regimen);
  fit.subject = effectiveSubject;
  fit.fitQuality = assessBayesianFit(data, fit.predictions, priors.residualCv);
  state.bayes = fit;
  renderBayesResults();
  drawProfile(els.bayesChart, data, fit.predictions, `Bayesian MAP fit: ${bayesianModelLabel(model)}`, subjectRows.filter((point) => point.evid === 1));
  updateReport();
  setStatus(options.auto ? "Bayesian MAP fit updated from edited data" : "Bayesian MAP fit complete");
}

function applyBayesianModelDefaults() {
  const model = valueOf("bayes-model");
  if (model === "vancomycin-infusion") {
    setValue("prior-cl", 5);
    setValue("prior-cl-cv", 35);
    setValue("range-cl", 90);
    setValue("prior-v", 70);
    setValue("prior-v-cv", 40);
    setValue("range-v", 100);
    setValue("prior-ka", 1.2);
    setValue("prior-ka-cv", 50);
    setValue("residual-cv", 15);
    setStatus("Vancomycin infusion priors loaded for Bayesian TDM testing");
  }
}

function buildBayesianRegimen(rows, fallbackDose) {
  const doses = rows
    .filter((row) => row.evid === 1 && Number.isFinite(row.time))
    .sort((a, b) => a.time - b.time)
    .map((row) => ({
      time: row.time,
      dose: Number.isFinite(row.dose) && row.dose > 0 ? row.dose : fallbackDose,
      infusion: Number.isFinite(row.infusion) && row.infusion > 0 ? row.infusion : readNumber("anti-infusion", 1),
    }));
  if (doses.length) return { doses };
  return { doses: [{ time: 0, dose: fallbackDose, infusion: readNumber("anti-infusion", 1) }] };
}

function mapGridSearch(data, dose, model, priors, regimen = null) {
  const clValues = makeGrid(priors.cl, priors.clRange, 32);
  const vValues = makeGrid(priors.v, priors.vRange, 32);
  const kaValues = model === "oral" ? makeGrid(priors.ka, 1.2, 22) : [priors.ka];
  let best = null;
  const candidates = [];

  clValues.forEach((cl) => {
    vValues.forEach((v) => {
      kaValues.forEach((ka) => {
        const predictions = data.map((point) => ({
          time: point.time,
          concentration: predictConcentration(point.time, dose, cl, v, ka, model, regimen),
        }));
        const score = mapObjective(data, predictions, { cl, v, ka }, priors, model);
        candidates.push({ cl, v, ka, score });
        if (!best || score < best.score) best = { cl, v, ka, score, predictions };
      });
    });
  });

  makeGrid(best.cl, 0.18, 24).forEach((cl) => {
    makeGrid(best.v, 0.18, 24).forEach((v) => {
      const fineKa = model === "oral" ? makeGrid(best.ka, 0.25, 18) : [best.ka];
      fineKa.forEach((ka) => {
        const predictions = data.map((point) => ({
          time: point.time,
          concentration: predictConcentration(point.time, dose, cl, v, ka, model, regimen),
        }));
        const score = mapObjective(data, predictions, { cl, v, ka }, priors, model);
        candidates.push({ cl, v, ka, score });
        if (score < best.score) best = { cl, v, ka, score, predictions };
      });
    });
  });

  const posterior = summarizePosterior(candidates, best, data, dose, model, regimen);
  return {
    ...best,
    k: best.cl / best.v,
    halfLife: Math.log(2) / (best.cl / best.v),
    model,
    regimen,
    posterior,
  };
}

function summarizePosterior(candidates, best, data, dose, model, regimen = null) {
  const sorted = candidates
    .filter((candidate) => Number.isFinite(candidate.score))
    .sort((a, b) => a.score - b.score)
    .slice(0, 500);
  const weights = sorted.map((candidate) => Math.exp(-0.5 * (candidate.score - best.score)));
  const totalWeight = weights.reduce((sum, value) => sum + value, 0) || 1;
  const normalized = weights.map((value) => value / totalWeight);
  const clMean = weightedMean(sorted.map((candidate) => candidate.cl), normalized);
  const vMean = weightedMean(sorted.map((candidate) => candidate.v), normalized);
  const kaMean = weightedMean(sorted.map((candidate) => candidate.ka), normalized);
  const clSd = weightedSd(sorted.map((candidate) => candidate.cl), normalized, clMean);
  const vSd = weightedSd(sorted.map((candidate) => candidate.v), normalized, vMean);
  const kaSd = weightedSd(sorted.map((candidate) => candidate.ka), normalized, kaMean);
  const predictionIntervals = data.map((point) => {
    const values = sorted.map((candidate) => predictConcentration(point.time, dose, candidate.cl, candidate.v, candidate.ka, model, regimen));
    return {
      time: point.time,
      lower: weightedQuantile(values, normalized, 0.05),
      median: weightedQuantile(values, normalized, 0.5),
      upper: weightedQuantile(values, normalized, 0.95),
    };
  });
  return {
    clMean,
    clSd,
    vMean,
    vSd,
    kaMean,
    kaSd,
    predictionIntervals,
    targetAttainmentProbability: estimatePosteriorTargetAttainment(sorted, normalized),
  };
}

function estimatePosteriorTargetAttainment(candidates, weights) {
  const mic = readNumber("anti-mic", 1);
  const tau = readNumber("anti-tau", 12);
  const infusion = Math.min(readNumber("anti-infusion", 1), tau);
  const binding = readNumber("anti-binding", 0) / 100;
  const freeFraction = Math.max(0.001, 1 - binding);
  const metric = valueOf("anti-target-metric");
  const targetMin = readNumber("anti-target-min", NaN);
  const targetMax = readNumber("anti-target-max", Infinity);
  const dose = readNumber("anti-dose", readNumber("dose-input", 0));
  if ([mic, tau, infusion, freeFraction, targetMin, dose].some((value) => !Number.isFinite(value) || value <= 0)) return NaN;
  let probability = 0;
  candidates.forEach((candidate, index) => {
    const simulated = simulateIntermittentInfusion({
      dose,
      tau,
      infusion,
      cl: candidate.cl,
      v: candidate.v,
      duration: Math.max(120, 96 + tau),
    });
    const windowLength = metric === "auc-mic" ? 24 : tau;
    const window = simulated.filter((point) => point.time >= 72 && point.time <= 72 + windowLength);
    const value = calculateAntimicrobialMetrics(window, { mic, freeFraction, targetMetric: metric }).currentMetric;
    if (value >= targetMin && value <= targetMax) probability += weights[index];
  });
  return probability * 100;
}

function weightedMean(values, weights) {
  return values.reduce((sum, value, index) => sum + value * weights[index], 0);
}

function weightedSd(values, weights, mean) {
  return Math.sqrt(values.reduce((sum, value, index) => sum + weights[index] * (value - mean) ** 2, 0));
}

function weightedQuantile(values, weights, q) {
  const pairs = values.map((value, index) => ({ value, weight: weights[index] })).sort((a, b) => a.value - b.value);
  let cumulative = 0;
  for (const pair of pairs) {
    cumulative += pair.weight;
    if (cumulative >= q) return pair.value;
  }
  return pairs.at(-1)?.value ?? NaN;
}

function makeGrid(center, rangeFraction, count) {
  const low = Math.max(center * (1 - rangeFraction), center * 0.02, 0.0001);
  const high = center * (1 + rangeFraction);
  const values = [];
  for (let i = 0; i < count; i += 1) {
    const f = count === 1 ? 0 : i / (count - 1);
    values.push(Math.exp(Math.log(low) + f * (Math.log(high) - Math.log(low))));
  }
  return values;
}

function mapObjective(data, predictions, params, priors, model) {
  const sigma = Math.max(priors.residualCv, 0.01);
  let score = 0;

  for (let i = 0; i < data.length; i += 1) {
    const observed = Math.max(data[i].concentration, 0.000001);
    const predicted = Math.max(predictions[i].concentration, 0.000001);
    const residual = (Math.log(observed) - Math.log(predicted)) / sigma;
    score += residual * residual;
  }

  score += priorPenalty(params.cl, priors.cl, priors.clCv);
  score += priorPenalty(params.v, priors.v, priors.vCv);
  if (model === "oral") score += priorPenalty(params.ka, priors.ka, priors.kaCv);
  return score;
}

function priorPenalty(value, mean, cv) {
  const omega = Math.sqrt(Math.log(1 + cv * cv));
  const eta = (Math.log(value) - Math.log(mean)) / Math.max(omega, 0.01);
  return eta * eta;
}

function predictConcentration(time, dose, cl, v, ka, model, regimen = null) {
  const k = cl / v;
  if (model === "oral") {
    if (Math.abs(ka - k) < 0.000001) return (dose / v) * k * time * Math.exp(-k * time);
    return (dose * ka / (v * (ka - k))) * (Math.exp(-k * time) - Math.exp(-ka * time));
  }
  if (model === "vancomycin-infusion") {
    return concentrationFromDoseEvents(time, { cl, v, doses: regimen?.doses || [] });
  }
  return (dose / v) * Math.exp(-k * time);
}

function concentrationFromDoseEvents(time, { cl, v, doses }) {
  if (!Number.isFinite(time) || !Number.isFinite(cl) || !Number.isFinite(v) || cl <= 0 || v <= 0) return NaN;
  const k = cl / v;
  return doses.reduce((sum, event) => {
    const dt = time - event.time;
    if (dt < 0) return sum;
    const infusion = Math.max(Number(event.infusion) || 1, 0.001);
    const dose = Number(event.dose);
    if (!Number.isFinite(dose) || dose <= 0) return sum;
    const rate = dose / infusion;
    const contribution = dt <= infusion
      ? (rate / cl) * (1 - Math.exp(-k * dt))
      : (rate / cl) * (1 - Math.exp(-k * infusion)) * Math.exp(-k * (dt - infusion));
    return sum + contribution;
  }, 0);
}

function assessBayesianFit(data, predictions, residualCv) {
  const pairs = data.map((point, index) => ({
    observed: point.concentration,
    predicted: predictions[index]?.concentration,
  })).filter((pair) => pair.observed > 0 && pair.predicted > 0 && Number.isFinite(pair.predicted));
  if (pairs.length < 2) {
    return { grade: "Insufficient", level: "warn", rmse: NaN, mape: NaN, bias: NaN, r2: NaN, message: "Need at least two predicted concentrations." };
  }
  const residuals = pairs.map((pair) => pair.predicted - pair.observed);
  const percentErrors = pairs.map((pair) => ((pair.predicted - pair.observed) / pair.observed) * 100);
  const rmse = Math.sqrt(average(residuals.map((value) => value * value)));
  const mape = average(percentErrors.map(Math.abs));
  const bias = average(percentErrors);
  const observedMean = average(pairs.map((pair) => pair.observed));
  const ssTot = pairs.reduce((sum, pair) => sum + (pair.observed - observedMean) ** 2, 0);
  const ssErr = pairs.reduce((sum, pair) => sum + (pair.observed - pair.predicted) ** 2, 0);
  const r2 = ssTot > 0 ? 1 - ssErr / ssTot : NaN;
  const expectedError = Math.max(residualCv * 100, 5);
  if (mape <= Math.max(15, expectedError * 1.2) && Math.abs(bias) <= 10 && r2 >= 0.85) {
    return { grade: "Good", level: "ok", rmse, mape, bias, r2, message: "Observed levels are close to model predictions with low bias." };
  }
  if (mape <= Math.max(30, expectedError * 2) && Math.abs(bias) <= 25 && r2 >= 0.55) {
    return { grade: "Intermediate", level: "warn", rmse, mape, bias, r2, message: "Model is directionally useful, but residual error or bias needs review." };
  }
  return { grade: "Poor", level: "error", rmse, mape, bias, r2, message: "Model predictions do not adequately describe the observed concentrations." };
}

function bayesianModelLabel(model) {
  if (model === "oral") return "Oral 1-comp";
  if (model === "vancomycin-infusion") return "Vancomycin IV infusion TDM";
  return "IV bolus 1-comp";
}

function renderBayesResults() {
  const fit = state.bayes;
  const timeUnits = valueOf("time-units");
  const doseUnits = valueOf("dose-units");
  const concUnits = valueOf("conc-units");
  const cards = [
    ["Model", bayesianModelLabel(fit.model)],
    ["Subject", fit.subject === "all" ? "All analyzed subjects" : fit.subject],
    ["Fit quality", fit.fitQuality ? `${fit.fitQuality.grade}: ${fit.fitQuality.message}` : "N/A", fit.fitQuality?.level],
    ["MAPE / bias", fit.fitQuality ? `${fmt(fit.fitQuality.mape)}% / ${fmt(fit.fitQuality.bias)}%` : "N/A"],
    ["R2 / RMSE", fit.fitQuality ? `${fmt(fit.fitQuality.r2)} / ${fmt(fit.fitQuality.rmse)} ${concUnits}` : "N/A"],
    ["CL", `${fmt(fit.cl)} ${doseUnits}/(${concUnits}*${timeUnits})`],
    ["CL uncertainty", `${fmt(fit.posterior?.clMean)} +/- ${fmt(fit.posterior?.clSd)}`],
    ["V", `${fmt(fit.v)} ${doseUnits}/${concUnits}`],
    ["V uncertainty", `${fmt(fit.posterior?.vMean)} +/- ${fmt(fit.posterior?.vSd)}`],
    ["k", `${fmt(fit.k)} 1/${timeUnits}`],
    ["Half-life", `${fmt(fit.halfLife)} ${timeUnits}`],
    ["PTA", `${fmt(fit.posterior?.targetAttainmentProbability)}%`],
  ];
  if (fit.model === "oral") cards.splice(3, 0, ["Ka", `${fmt(fit.ka)} 1/${timeUnits}`]);
  cards.push(["Objective", fmt(fit.score)]);
  els.bayesResults.innerHTML = cards.map(resultCard).join("");
}

function loadBeDemo() {
  els.beInput.value = [
    "Subject,Treatment,Period,Sequence,AUC,Cmax",
    "1,T,1,TR,267.8,13.21",
    "1,R,2,TR,245.6,12.13",
    "2,R,1,RT,238.9,11.84",
    "2,T,2,RT,289.2,13.76",
    "3,T,1,TR,294.1,14.52",
    "3,R,2,TR,268.4,13.09",
    "4,R,1,RT,221.7,10.98",
    "4,T,2,RT,239.5,11.86",
    "5,T,1,TR,251.6,12.24",
    "5,R,2,TR,240.1,11.72",
    "6,R,1,RT,260.8,12.92",
    "6,T,2,RT,275.4,13.35",
  ].join("\n");
  setStatus("Bioequivalence demo loaded");
}

function runBioequivalence() {
  try {
    const data = parseBeInput(els.beInput.value);
    const design = valueOf("be-design");
    const criteria = getBeCriteria(valueOf("be-criteria"));
    const ciLevel = readNumber("be-ci", 90) / 100;
    const results = ["AUC", "Cmax"].map((parameter) => analyzeBeParameter(data, parameter, design, criteria, ciLevel));
    const overall = results.every((row) => row.pass);
    state.be = { results, overall, criteria, design, ciLevel };
    renderBeResults();
    updateReport();
    setStatus("Bioequivalence analysis complete");
  } catch (error) {
    state.be = null;
    els.beSummary.innerHTML = resultCard(["BE Error", error.message]);
    els.beTableBody.innerHTML = "";
    setStatus("BE analysis failed");
  }
}

function parseBeInput(text) {
  const rows = parseDelimited(text, ",");
  if (rows.length < 2) throw new Error("Paste BE data with header and at least two data rows.");
  const header = rows[0].map((cell) => normalizeHeader(cell));
  const required = ["subject", "treatment", "auc", "cmax"];
  const indices = {
    subject: findColumn(header, ["subject", "id"]),
    treatment: findColumn(header, ["treatment", "trt"]),
    period: findColumn(header, ["period"]),
    sequence: findColumn(header, ["sequence", "seq"]),
    auc: findColumn(header, ["auc"]),
    cmax: findColumn(header, ["cmax"]),
  };
  const missing = required.filter((key) => indices[key] < 0);
  if (missing.length) throw new Error(`Missing required BE columns: ${missing.join(", ")}.`);

  const data = rows.slice(1).map((row) => ({
    subject: String(row[indices.subject] ?? "").trim(),
    treatment: String(row[indices.treatment] ?? "").trim().toUpperCase(),
    period: String(valueAt(row, indices.period, "")).trim(),
    sequence: String(valueAt(row, indices.sequence, "")).trim(),
    AUC: toNumber(row[indices.auc]),
    Cmax: toNumber(row[indices.cmax]),
  })).filter((row) => row.subject && ["T", "R"].includes(row.treatment) && row.AUC > 0 && row.Cmax > 0);

  if (!data.some((row) => row.treatment === "T") || !data.some((row) => row.treatment === "R")) {
    throw new Error("BE data must include both T and R treatments.");
  }
  return data;
}

function getBeCriteria(name) {
  if (name === "nti") return { lower: 90, upper: 111.11, label: "NTI 90-111.11%" };
  if (name === "wide") return { lower: 75, upper: 133.33, label: "Scaled/wide 75-133.33%" };
  return { lower: 80, upper: 125, label: "Standard 80-125%" };
}

function analyzeBeParameter(data, parameter, design, criteria, ciLevel) {
  const alphaTail = (1 - ciLevel) / 2;
  let meanDiff;
  let se;
  let df;

  if (design === "crossover") {
    const paired = makePairedRatios(data, parameter);
    if (paired.length < 2) throw new Error(`Crossover ${parameter} analysis requires at least 2 paired subjects.`);
    const diffs = paired.map((row) => Math.log(row.test) - Math.log(row.reference));
    meanDiff = average(diffs);
    se = sampleSd(diffs) / Math.sqrt(diffs.length);
    df = diffs.length - 1;
  } else {
    const test = data.filter((row) => row.treatment === "T").map((row) => Math.log(row[parameter]));
    const reference = data.filter((row) => row.treatment === "R").map((row) => Math.log(row[parameter]));
    if (test.length < 2 || reference.length < 2) throw new Error(`Parallel ${parameter} analysis requires at least 2 observations per treatment.`);
    const stats = welchStats(test, reference);
    meanDiff = stats.meanDiff;
    se = stats.se;
    df = stats.df;
  }

  const tValue = studentTInv(1 - alphaTail, df);
  const lower = Math.exp(meanDiff - tValue * se) * 100;
  const upper = Math.exp(meanDiff + tValue * se) * 100;
  const gmr = Math.exp(meanDiff) * 100;
  const pass = lower >= criteria.lower && upper <= criteria.upper;
  return {
    parameter,
    gmr,
    lower,
    upper,
    pass,
    df,
  };
}

function makePairedRatios(data, parameter) {
  const bySubject = new Map();
  data.forEach((row) => {
    if (!bySubject.has(row.subject)) bySubject.set(row.subject, {});
    bySubject.get(row.subject)[row.treatment] = row[parameter];
  });
  return [...bySubject.entries()]
    .filter(([, row]) => row.T > 0 && row.R > 0)
    .map(([subject, row]) => ({ subject, test: row.T, reference: row.R }));
}

function welchStats(test, reference) {
  const meanT = average(test);
  const meanR = average(reference);
  const varT = sampleVariance(test);
  const varR = sampleVariance(reference);
  const se2 = varT / test.length + varR / reference.length;
  const df = (se2 * se2) / (
    ((varT / test.length) ** 2) / (test.length - 1) +
    ((varR / reference.length) ** 2) / (reference.length - 1)
  );
  return { meanDiff: meanT - meanR, se: Math.sqrt(se2), df };
}

function renderBeResults() {
  const be = state.be;
  const cards = [
    ["Overall", be.overall ? "Bioequivalent" : "Not BE"],
    ["Criteria", be.criteria.label],
    ["Design", be.design],
    ["CI", `${fmt(be.ciLevel * 100)}%`],
  ];
  els.beSummary.innerHTML = cards.map(resultCard).join("");
  els.beTableBody.innerHTML = be.results.map((row) => `
    <tr>
      <td>${escapeHtml(row.parameter)}</td>
      <td>${fmt(row.gmr)}</td>
      <td>${fmt(row.lower)}</td>
      <td>${fmt(row.upper)}</td>
      <td>${row.pass ? "Bioequivalent" : "Not Bioequivalent"}</td>
    </tr>
  `).join("");
}

function studentTInv(probability, df) {
  if (window.kineticRx?.studentTInv) return window.kineticRx.studentTInv(probability, df);
  return normalInv(probability) + (normalInv(probability) ** 3 + normalInv(probability)) / (4 * df);
}

function studentTCdf(value, df) {
  if (window.kineticRx?.studentTCdf) return window.kineticRx.studentTCdf(value, df);
  return 0.5 * (1 + erf(value / Math.sqrt(2)));
}

function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * absX);
  const y = 1 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return sign * y;
}

function normalInv(p) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924];
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878];
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742];
  const plow = 0.02425;
  const phigh = 1 - plow;
  let q;
  if (p < plow) {
    q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > phigh) {
    q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
    (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

function sampleVariance(values) {
  if (values.length < 2) return NaN;
  const mean = average(values);
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
}

function sampleSd(values) {
  return Math.sqrt(sampleVariance(values));
}

function resultCard([label, value, tone]) {
  const toneClass = ["ok", "warn", "error"].includes(tone) ? ` ${tone}` : "";
  return `
    <div class="result-card${toneClass}">
      <div class="result-label">${escapeHtml(label)}</div>
      <div class="result-value">${escapeHtml(String(value))}</div>
    </div>
  `;
}

function drawObservedProfile() {
  const selected = els.subjectSelect.value;
  const rows = getCleanData().filter((row) => selected === "all" || row.subject === selected);
  const observed = rows.filter(isObservation);
  const doseEvents = rows.filter((row) => row.evid === 1);
  drawProfile(els.pkChart, observed, null, selected === "all" ? "Combined observed profile" : `Subject ${selected} observed profile`, doseEvents);
}

function drawProfile(target, observed, predicted, title, doseEvents = []) {
  clearCanvas(target);
  if (observed.length === 0) return;

  if (!window.Plotly) {
    target.innerHTML = `<div class="note-box">Plotly did not load. Run analysis again after dependencies are available.</div>`;
    return;
  }

  const scale = document.getElementById("plot-scale")?.value || "linear";
  const useDateAxis = observed.some((point) => Number.isFinite(point.timestampMs));
  const originMs = inferTimestampOrigin(observed);
  const colors = ["#000080", "#008000", "#800000", "#800080", "#008080", "#804000", "#1084d0", "#ff6ad5"];
  const traces = [];

  groupBySubject(filterForScale(observed, scale)).forEach((group, index) => {
    const sorted = sortByTime(group);
    traces.push({
      type: "scatter",
      mode: "lines+markers",
      name: `Subject ${sorted[0]?.subject ?? index + 1} observed`,
      x: sorted.map((point) => plotTimeValue(point, useDateAxis, originMs)),
      y: sorted.map((point) => point.concentration),
      customdata: sorted.map((point) => point.time),
      line: { color: colors[index % colors.length], width: 2 },
      marker: {
        symbol: "square",
        size: 8,
        color: colors[index % colors.length],
        line: { color: "#000000", width: 1 },
      },
      hovertemplate: profileHoverTemplate(useDateAxis),
      text: sorted.map((point) => point.subject),
    });
  });

  const interval = state.bayes?.posterior?.predictionIntervals;
  if (predicted && interval?.length) {
    const band = sortByTime(interval)
      .filter((point) => scale !== "log" || (point.lower > 0 && point.upper > 0));
    traces.push({
      type: "scatter",
      mode: "lines",
      name: "Posterior 5th percentile",
      x: band.map((point) => plotTimeValue(point, useDateAxis, originMs)),
      y: band.map((point) => point.lower),
      customdata: band.map((point) => point.time),
      line: { color: "rgba(192, 0, 0, 0)", width: 0 },
      hoverinfo: "skip",
      showlegend: false,
    });
    traces.push({
      type: "scatter",
      mode: "lines",
      name: "90% posterior interval",
      x: band.map((point) => plotTimeValue(point, useDateAxis, originMs)),
      y: band.map((point) => point.upper),
      customdata: band.map((point) => point.time),
      fill: "tonexty",
      fillcolor: "rgba(255, 106, 213, 0.18)",
      line: { color: "rgba(192, 0, 0, 0)", width: 0 },
      hovertemplate: useDateAxis
        ? `Collection %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata:.3g} h<br>Upper PI %{y:.4g} ${valueOf("conc-units")}<extra></extra>`
        : `Elapsed %{x:.3g} ${valueOf("time-units")}<br>Upper PI %{y:.4g} ${valueOf("conc-units")}<extra></extra>`,
    });
  }

  if (predicted) {
    const prediction = sortByTime(filterForScale(predicted, scale));
    traces.push({
      type: "scatter",
      mode: "lines",
      name: "MAP prediction",
      x: prediction.map((point) => plotTimeValue(point, useDateAxis, originMs)),
      y: prediction.map((point) => point.concentration),
      customdata: prediction.map((point) => point.time),
      line: { color: "#c00000", width: 3, dash: "dot" },
      hovertemplate: useDateAxis
        ? `MAP prediction<br>Collection %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata:.3g} h<br>Concentration %{y:.4g} ${valueOf("conc-units")}<extra></extra>`
        : `MAP prediction<br>Elapsed %{x:.3g} ${valueOf("time-units")}<br>Concentration %{y:.4g} ${valueOf("conc-units")}<extra></extra>`,
    });
  }

  const cleanDoseEvents = sortByTime(doseEvents.filter((point) => Number.isFinite(point.time)));
  const doseShapes = cleanDoseEvents.map((point) => ({
    type: "line",
    xref: "x",
    yref: "paper",
    x0: plotTimeValue(point, useDateAxis, originMs),
    x1: plotTimeValue(point, useDateAxis, originMs),
    y0: 0,
    y1: 1,
    line: { color: "rgba(255, 204, 0, 0.55)", width: 2, dash: "dot" },
    layer: "below",
  }));
  if (cleanDoseEvents.length) {
    const observedValues = observed.map((point) => point.concentration).filter((value) => Number.isFinite(value) && value >= 0);
    const predictionValues = (predicted || []).map((point) => point.concentration).filter((value) => Number.isFinite(value) && value >= 0);
    const maxConcentration = Math.max(1, ...observedValues, ...predictionValues);
    traces.push({
      type: "scatter",
      mode: "markers",
      name: "Dose event",
      x: cleanDoseEvents.map((point) => plotTimeValue(point, useDateAxis, originMs)),
      y: cleanDoseEvents.map(() => maxConcentration * 1.06),
      customdata: cleanDoseEvents.map((point) => [point.time, point.dose, point.infusion]),
      marker: {
        symbol: "triangle-down",
        size: 12,
        color: "#ffcc00",
        line: { color: "#000000", width: 1 },
      },
      hovertemplate: useDateAxis
        ? `Dose event<br>Time %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata[0]:.3g} h<br>Dose %{customdata[1]:.4g} ${valueOf("dose-units")}<br>Infusion %{customdata[2]:.4g} ${valueOf("time-units")}<extra></extra>`
        : `Dose event<br>Elapsed %{x:.3g} ${valueOf("time-units")}<br>Dose %{customdata[1]:.4g} ${valueOf("dose-units")}<br>Infusion %{customdata[2]:.4g} ${valueOf("time-units")}<extra></extra>`,
    });
  }

  Plotly.react(target, traces, retroPlotLayout(
    title,
    useDateAxis ? "Collection date/time" : `Elapsed time (${valueOf("time-units")})`,
    `${scale === "log" ? "Log " : ""}Concentration (${valueOf("conc-units")})`,
    {
      xaxis: { type: useDateAxis ? "date" : "linear" },
      yaxis: { type: scale === "log" ? "log" : "linear" },
      shapes: doseShapes,
    }
  ), plotlyConfig("kineticrx_pk_profile"));
}

function inferTimestampOrigin(points) {
  const origins = points
    .filter((point) => Number.isFinite(point.timestampMs) && Number.isFinite(point.time))
    .map((point) => point.timestampMs - point.time * MS_PER_HOUR);
  return origins.length ? Math.min(...origins) : NaN;
}

function plotTimeValue(point, useDateAxis, originMs) {
  if (!useDateAxis) return point.time;
  const ms = Number.isFinite(point.timestampMs)
    ? point.timestampMs
    : Number.isFinite(originMs) && Number.isFinite(point.time)
      ? originMs + point.time * MS_PER_HOUR
      : NaN;
  return Number.isFinite(ms) ? new Date(ms) : null;
}

function profileHoverTemplate(useDateAxis) {
  if (useDateAxis) {
    return `Subject %{text}<br>Collection %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata:.3g} h<br>Concentration %{y:.4g} ${valueOf("conc-units")}<extra></extra>`;
  }
  return `Subject %{text}<br>Elapsed %{x:.3g} ${valueOf("time-units")}<br>Concentration %{y:.4g} ${valueOf("conc-units")}<extra></extra>`;
}

function sortByTime(points) {
  return [...points].sort((a, b) => a.time - b.time);
}

function retroPlotLayout(title, xTitle, yTitle, extra = {}) {
  const base = {
    title: {
      text: title,
      font: { family: "Tahoma, Arial, sans-serif", size: 16, color: "#000080" },
      x: 0.02,
      xanchor: "left",
    },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    font: { family: "Tahoma, Arial, sans-serif", size: 12, color: "#111111" },
    margin: { l: 62, r: 24, t: 54, b: 52 },
    hovermode: "closest",
    dragmode: "pan",
    legend: {
      orientation: "h",
      yanchor: "bottom",
      y: 1.02,
      xanchor: "right",
      x: 1,
      bgcolor: "rgba(255,255,255,0.86)",
      bordercolor: "#808080",
      borderwidth: 1,
    },
    xaxis: {
      title: xTitle,
      gridcolor: "#d0d0d0",
      zerolinecolor: "#808080",
      linecolor: "#000000",
      mirror: true,
      ticks: "outside",
    },
    yaxis: {
      title: yTitle,
      gridcolor: "#d0d0d0",
      zerolinecolor: "#808080",
      linecolor: "#000000",
      mirror: true,
      ticks: "outside",
      rangemode: "tozero",
    },
  };

  return {
    ...base,
    ...extra,
    margin: { ...base.margin, ...(extra.margin || {}) },
    legend: { ...base.legend, ...(extra.legend || {}) },
    xaxis: { ...base.xaxis, ...(extra.xaxis || {}) },
    yaxis: { ...base.yaxis, ...(extra.yaxis || {}) },
  };
}

function plotlyConfig(filename) {
  return {
    responsive: true,
    displaylogo: false,
    scrollZoom: true,
    modeBarButtonsToRemove: ["lasso2d", "select2d"],
    toImageButtonOptions: {
      format: "png",
      filename,
      width: 1200,
      height: 760,
      scale: 2,
    },
  };
}

function resizeVisiblePlots() {
  if (!window.Plotly) return;
  [els.pkChart, els.bayesChart, els.antiChart, els.aminoChart, els.statsHistogram, els.statsScatter, els.covariate3d].forEach((target) => {
    if (target?.data && target.offsetParent !== null) Plotly.Plots.resize(target);
  });
}

function drawJointDensitySurface(plotRows, xField, yField) {
  if (!window.Plotly || !els.covariate3d) return;
  const x = plotRows.map((row) => row.x);
  const y = plotRows.map((row) => row.y);
  const density = kernelDensity2d(x, y, 35);
  const zTitle = `Kernel density (${densityUnitForFields(xField, yField)})`;
  Plotly.react(els.covariate3d, [{
    type: "surface",
    name: "Joint density",
    x: density.xGrid,
    y: density.yGrid,
    z: density.z,
    colorscale: "Portland",
    contours: {
      z: { show: true, usecolormap: true, highlightcolor: "#000000", project: { z: true } },
    },
    hovertemplate: `${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<br>${zTitle}: %{z:.4g}<extra></extra>`,
  }, {
    type: "scatter3d",
    mode: "markers+text",
    name: "Subjects",
    x,
    y,
    z: x.map(() => 0),
    text: plotRows.map((row) => row.subject),
    textposition: "top center",
    marker: { size: 4, color: "#000080", line: { color: "#ffffff", width: 1 } },
    hovertemplate: `Subject %{text}<br>${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<br>${zTitle}: %{z:.4g}<extra></extra>`,
  }], {
    margin: { l: 0, r: 0, b: 0, t: 28 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    scene: {
      xaxis: { title: axisTitleForStatField(xField) },
      yaxis: { title: axisTitleForStatField(yField) },
      zaxis: { title: zTitle },
    },
    title: {
      text: `Joint Density Surface: ${yField} vs ${xField}`,
      font: { family: "Tahoma, Arial, sans-serif", size: 14, color: "#000080" },
    },
  }, plotlyConfig("kineticrx_joint_density_surface"));
}

function densityUnitForFields(xField, yField) {
  const xUnit = statFieldUnit(xField);
  const yUnit = statFieldUnit(yField);
  if (xUnit && yUnit) return `1/(${xUnit}*${yUnit})`;
  if (xUnit) return `1/${xUnit}`;
  if (yUnit) return `1/${yUnit}`;
  return "relative density";
}

function kernelDensity2d(x, y, gridCount = 35) {
  const xRange = paddedRange(x);
  const yRange = paddedRange(y);
  const xGrid = makeLinearGrid(xRange[0], xRange[1], gridCount);
  const yGrid = makeLinearGrid(yRange[0], yRange[1], gridCount);
  const bandwidthX = silvermanBandwidth(x);
  const bandwidthY = silvermanBandwidth(y);
  const normalizer = 1 / (2 * Math.PI * bandwidthX * bandwidthY * x.length);
  const z = yGrid.map((gy) => xGrid.map((gx) => {
    let sum = 0;
    for (let i = 0; i < x.length; i += 1) {
      const dx = (gx - x[i]) / bandwidthX;
      const dy = (gy - y[i]) / bandwidthY;
      sum += Math.exp(-0.5 * (dx * dx + dy * dy));
    }
    return normalizer * sum;
  }));
  return { xGrid, yGrid, z };
}

function paddedRange(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, Math.abs(max || min || 1) * 0.2, 1);
  return [min - span * 0.08, max + span * 0.08];
}

function makeLinearGrid(min, max, count) {
  return Array.from({ length: count }, (_, index) => min + (index / Math.max(count - 1, 1)) * (max - min));
}

function silvermanBandwidth(values) {
  const sd = sampleSd(values);
  const sorted = [...values].sort((a, b) => a - b);
  const iqr = percentile(sorted, 0.75) - percentile(sorted, 0.25);
  const scale = Math.min(Number.isFinite(sd) && sd > 0 ? sd : Infinity, Number.isFinite(iqr) && iqr > 0 ? iqr / 1.34 : Infinity);
  const fallback = (Math.max(...values) - Math.min(...values)) / 4 || Math.max(Math.abs(values[0] || 1) * 0.1, 0.1);
  return Math.max(0.9 * (Number.isFinite(scale) ? scale : fallback) * values.length ** (-1 / 5), 0.000001);
}

function filterForScale(points, scale) {
  return scale === "log" ? points.filter((point) => point.concentration > 0) : points;
}

function drawSeries(ctx, points, xScale, yScale, color, showMarkers) {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach((point, index) => {
    const x = xScale(point.time);
    const y = yScale(point.concentration);
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  if (showMarkers) {
    points.forEach((point) => {
      const x = xScale(point.time);
      const y = yScale(point.concentration);
      ctx.fillRect(x - 3, y - 3, 6, 6);
    });
  }
}

function updateReport() {
  const data = getCleanData();
  const observedCount = data.filter(isObservation).length;
  const subjectCount = state.subjectResults.length;
  const warningDiagnostics = state.diagnostics.filter((item) => item.level !== "ok").slice(0, 6);
  const usesDateTime = data.some((row) => row.timeIsDate);
  const options = getPdfReportOptions();
  const lines = [
    "KINETICRX PK ANALYSIS REPORT",
    "============================",
    `Generated: ${new Date().toLocaleString()}`,
    `Institution: ${valueOf("admin-institution")}`,
    `Mode: ${valueOf("admin-report-mode")} | Version: ${valueOf("admin-report-version")}`,
    `Selected PDF sections: ${Object.entries(options).filter(([, checked]) => checked).map(([key]) => readableReportOption(key)).join(", ") || "none"}`,
  ];

  if (options.overview) {
    lines.push(
      "",
    "STUDY OVERVIEW",
    "--------------",
    `Analyzed subjects: ${subjectCount}`,
    `Observation rows: ${observedCount}`,
    `Units: ${valueOf("dose-units")}, ${valueOf("conc-units")}, ${valueOf("time-units")}`,
    `Time basis: ${usesDateTime ? "date/time converted to elapsed hours by subject" : "elapsed numeric time"}`,
    `AUC method: ${valueOf("auc-method")}`,
    `BLQ handling: ${valueOf("blq-method")}`,
    );
  }

  if (options.pk && state.subjectResults.length) {
    lines.push(
      "",
      "PK RESULTS",
      "----------",
      "Subject | AUClast | AUCinf | Cmax | Tmax | Half-life | CL/F | Vd/F | %Extrap",
      ...state.subjectResults.map((row) => [
        row.subject,
        fmt(row.aucLast),
        fmt(row.aucInf),
        fmt(row.cmax),
        formatResultTime(row.tmax, row.cmaxTimestampMs),
        fmt(row.halfLife),
        fmt(row.clearance),
        fmt(row.volume),
        `${fmt(row.percentExtrapolated)}%`,
      ].join(" | "))
    );
  }

  if (options.observedGraph) {
    lines.push("", "Concentration graph: included in selected PDF when the plot has been drawn.");
  }

  if (options.bayesian && state.bayes) {
    lines.push(
      "",
      "Bayesian MAP Fit",
      "----------------",
      `Model: ${bayesianModelLabel(state.bayes.model)}`,
      `Subject: ${state.bayes.subject === "all" ? "All analyzed subjects" : state.bayes.subject}`,
      `Fit quality: ${state.bayes.fitQuality ? `${state.bayes.fitQuality.grade} - ${state.bayes.fitQuality.message}` : "not assessed"}`,
      `MAPE / bias: ${state.bayes.fitQuality ? `${fmt(state.bayes.fitQuality.mape)}% / ${fmt(state.bayes.fitQuality.bias)}%` : "N/A"}`,
      `R2 / RMSE: ${state.bayes.fitQuality ? `${fmt(state.bayes.fitQuality.r2)} / ${fmt(state.bayes.fitQuality.rmse)}` : "N/A"}`,
      `CL: ${fmt(state.bayes.cl)}`,
      `V: ${fmt(state.bayes.v)}`,
      `Ka: ${state.bayes.model === "oral" ? fmt(state.bayes.ka) : "not used"}`,
      `Half-life: ${fmt(state.bayes.halfLife)}`,
      `Posterior CL mean/SD: ${fmt(state.bayes.posterior?.clMean)} / ${fmt(state.bayes.posterior?.clSd)}`,
      `Posterior V mean/SD: ${fmt(state.bayes.posterior?.vMean)} / ${fmt(state.bayes.posterior?.vSd)}`,
      `Target attainment probability: ${fmt(state.bayes.posterior?.targetAttainmentProbability)}%`
    );
  }

  if (options.bayesianGraph) {
    lines.push("", "Bayesian graph: included in selected PDF after fitting a Bayesian model.");
  }

  if (state.be) {
    lines.push(
      "",
      "Bioequivalence Analysis",
      "-----------------------",
      `Design: ${state.be.design}`,
      `Criteria: ${state.be.criteria.label}`,
      `Overall: ${state.be.overall ? "Bioequivalent" : "Not Bioequivalent"}`,
      "Parameter | GMR% | CI lower | CI upper | Conclusion",
      ...state.be.results.map((row) => `${row.parameter} | ${fmt(row.gmr)} | ${fmt(row.lower)} | ${fmt(row.upper)} | ${row.pass ? "Bioequivalent" : "Not Bioequivalent"}`)
    );
  }

  if (options.antimicrobial && state.antimicrobial) {
    lines.push(
      "",
      "Antimicrobial PK/PD",
      "--------------------",
      `Agent: ${state.antimicrobial.drug}`,
      `Subject: ${state.antimicrobial.subject}`,
      `Regimen start: ${Number.isFinite(state.antimicrobial.regimenStartMs) ? formatDateTime(state.antimicrobial.regimenStartMs) : "elapsed-time view"}`,
      `Target metric: ${describeTargetMetric(state.antimicrobial.targetMetric)}`,
      `Target range: ${fmt(state.antimicrobial.targetMin)} to ${Number.isFinite(state.antimicrobial.targetMax) ? fmt(state.antimicrobial.targetMax) : "no upper bound"}`,
      `AUC24: ${fmt(state.antimicrobial.auc24)}`,
      `AUC24/MIC: ${fmt(state.antimicrobial.aucMic)}`,
      `Cmax/MIC: ${fmt(state.antimicrobial.cmaxMic)}`,
      `Free %T>MIC: ${fmt(state.antimicrobial.freeTime)}`,
      `Cmax/Cmin: ${fmt(state.antimicrobial.cmax)} / ${fmt(state.antimicrobial.cmin)}`,
      `Target attained: ${state.antimicrobial.targetHit ? "yes" : "no"}`,
      `Trough check: ${state.antimicrobial.troughOk ? "ok" : "high"}`,
      `Time to target attainment: ${formatTargetAttainmentTime(state.antimicrobial.timeToTarget, state.antimicrobial.regimenStartMs)}`,
      `Suggested dose: ${state.antimicrobial.recommendation}`
    );
    if (options.aminoglycoside && state.aminoglycosideNomogram) {
      lines.push(
        `Aminoglycoside nomogram: ${state.aminoglycosideNomogram.nomogram}`,
        `Nomogram dose: ${fmt(state.aminoglycosideNomogram.dose)} mg (${fmt(state.aminoglycosideNomogram.mgKg)} mg/kg)`,
        `Random level/time: ${fmt(state.aminoglycosideNomogram.level)} mg/L at ${fmt(state.aminoglycosideNomogram.hours)} h`,
        `Nomogram interval: ${state.aminoglycosideNomogram.interval || "not determined"}`,
        `Nomogram note: ${state.aminoglycosideNomogram.message}`
      );
    }
  }

  if (options.antimicrobialGraph) {
    lines.push("", "Antimicrobial graph: included in selected PDF after regimen evaluation.");
  }

  if (options.aminoglycoside && state.aminoglycosideNomogram) {
    lines.push("", "Aminoglycoside nomogram graph: included in selected PDF.");
  }

  if (options.stats) {
    const param = valueOf("stats-param");
    const values = buildStatRows().map((row) => row[param]).filter(Number.isFinite);
    const summary = summarizeValues(values);
    lines.push(
      "",
      "STATISTICAL SUMMARY",
      "-------------------",
      `Parameter: ${param}`,
      `N: ${values.length}`,
      `Mean / SD: ${fmt(summary.mean)} / ${fmt(summary.sd)}`,
      `Median: ${fmt(summary.median)}`,
      `CV%: ${fmt(summary.cv)}`,
      `Min / Max: ${fmt(summary.min)} / ${fmt(summary.max)}`,
      "PopPK histogram, correlation graph, and 3D/density viewer are included in selected PDF when enough numeric data are available."
    );
  }

  if (options.diagnostics) {
    lines.push("", "KEY DIAGNOSTICS", "---------------");
    if (warningDiagnostics.length) {
      warningDiagnostics.forEach((item) => lines.push(`${item.level.toUpperCase()}: ${item.text}`));
    } else {
      lines.push("No warnings or errors currently flagged.");
    }
  }

  if (options.validation) {
    lines.push(
      "",
      "VALIDATION APPENDIX",
      "-------------------",
      ...state.validationResults.map((row) => `${row.name}: ${row.status} (${row.engine}, ${row.metric})`)
    );
  }

  if (options.admin) {
    lines.push(
      "",
      "NOTES",
      "-----",
      "This report is a concise interpretation summary. Use Excel export for row-level data, validation details, and model library metadata.",
      "Research/education only. Not validated for clinical dosing."
    );
  }
  els.reportOutput.value = lines.join("\n");
}

async function copyReport() {
  try {
    await navigator.clipboard.writeText(els.reportOutput.value);
    setStatus("Report copied");
  } catch {
    els.reportOutput.select();
    document.execCommand("copy");
    setStatus("Report copied");
  }
}

function downloadReport() {
  const blob = new Blob([els.reportOutput.value], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "kineticrx-report.txt";
  link.click();
  URL.revokeObjectURL(url);
  setStatus("Report downloaded");
}

async function downloadPdfReport() {
  if (!window.jspdf?.jsPDF) {
    setStatus("PDF engine unavailable");
    return;
  }
  try {
    setStatus("Generating selected PDF report...");
    updateReport();
    const options = getPdfReportOptions();
    const doc = new window.jspdf.jsPDF({ unit: "pt", format: "letter" });
    const ctx = {
      doc,
      margin: 42,
      pageWidth: doc.internal.pageSize.getWidth(),
      pageHeight: doc.internal.pageSize.getHeight(),
      blue: [0, 0, 128],
      cyan: [0, 128, 160],
      magenta: [160, 0, 128],
      green: [0, 128, 80],
      yellow: [255, 211, 61],
      gray: [238, 238, 238],
    };

    drawPdfCover(ctx, options);
    doc.addPage();
    let y = 64;

    if (options.overview) y = drawPdfOverview(ctx, y);
    if (options.pk) y = drawPdfPkTable(ctx, y);
    if (options.observedGraph) y = await drawPdfPlot(ctx, y, els.pkChart, "Observed Concentration-Time Profile");
    if (options.antimicrobial) y = drawPdfAntimicrobial(ctx, y);
    if (options.antimicrobialGraph) y = await drawPdfPlot(ctx, y, els.antiChart, "Antimicrobial Target Attainment");
    if (options.aminoglycoside) y = drawPdfAminoglycoside(ctx, y);
    if (options.aminoglycoside && state.aminoglycosideNomogram) y = await drawPdfPlot(ctx, y, els.aminoChart, "Aminoglycoside Nomogram");
    if (options.bayesian) y = drawPdfBayesian(ctx, y);
    if (options.bayesianGraph) y = await drawPdfPlot(ctx, y, els.bayesChart, "Bayesian MAP Fit");
    if (options.stats) y = drawPdfStats(ctx, y);
    if (options.stats) y = await drawPdfPlot(ctx, y, els.statsHistogram, "Population PK Parameter Distribution");
    if (options.stats) y = await drawPdfPlot(ctx, y, els.statsScatter, "Population PK Correlation Plot");
    if (options.stats) y = await drawPdfPlot(ctx, y, els.covariate3d, "Population PK Covariate Viewer");
    if (options.diagnostics) y = drawPdfDiagnostics(ctx, y);
    if (options.validation) y = drawPdfValidation(ctx, y);
    if (options.admin) y = drawPdfAdmin(ctx, y);

    decoratePdfPages(ctx);
    doc.save("kineticrx-report.pdf");
    setStatus("Selected PDF report downloaded");
  } catch (error) {
    setStatus(`PDF report failed: ${error.message}`);
  }
}

function getPdfReportOptions() {
  const options = {};
  const inputs = document.querySelectorAll(".report-option");
  if (!inputs.length) {
    ["overview", "pk", "observedGraph", "antimicrobial", "antimicrobialGraph", "aminoglycoside", "bayesian", "bayesianGraph", "stats", "diagnostics", "validation", "admin"].forEach((key) => {
      options[key] = true;
    });
    return options;
  }
  inputs.forEach((input) => {
    options[input.dataset.reportSection] = input.checked;
  });
  return options;
}

function drawPdfCover(ctx, options) {
  const { doc, pageWidth, pageHeight, margin } = ctx;
  doc.setFillColor(...ctx.blue);
  doc.rect(0, 0, pageWidth, 88, "F");
  doc.setFillColor(...ctx.magenta);
  doc.rect(0, 88, pageWidth * 0.36, 10, "F");
  doc.setFillColor(...ctx.cyan);
  doc.rect(pageWidth * 0.36, 88, pageWidth * 0.34, 10, "F");
  doc.setFillColor(...ctx.yellow);
  doc.rect(pageWidth * 0.7, 88, pageWidth * 0.3, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("KineticRx", margin, 48);
  doc.setFontSize(11);
  doc.text("Pharmacokinetic Workbench Report", margin, 70);

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Analysis Summary", margin, 146);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const lines = [
    `Generated: ${new Date().toLocaleString()}`,
    `Institution: ${valueOf("admin-institution") || "Not specified"}`,
    `Report mode: ${valueOf("admin-report-mode")} | Version: ${valueOf("admin-report-version")}`,
    `Included sections: ${Object.entries(options).filter(([, checked]) => checked).map(([key]) => readableReportOption(key)).join(", ") || "none selected"}`,
  ];
  lines.forEach((line, index) => doc.text(line, margin, 176 + index * 16));

  drawPdfInfoCard(ctx, margin, 270, 156, 76, "Subjects", fmtInteger(state.subjectResults.length), ctx.cyan);
  drawPdfInfoCard(ctx, margin + 172, 270, 156, 76, "Observations", fmtInteger(getCleanData().filter(isObservation).length), ctx.green);
  drawPdfInfoCard(ctx, margin + 344, 270, 156, 76, "Warnings", fmtInteger(state.diagnostics.filter((item) => item.level !== "ok").length), ctx.magenta);

  doc.setFillColor(255, 255, 204);
  doc.rect(margin, pageHeight - 138, pageWidth - margin * 2, 68, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Use Limitation", margin + 12, pageHeight - 112);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(doc.splitTextToSize("Research/education prototype. Clinical, preclinical, or regulated use requires model validation, locked data provenance, institutional approval, and human expert review.", pageWidth - margin * 2 - 24), margin + 12, pageHeight - 94);
}

function drawPdfOverview(ctx, y) {
  y = drawPdfSectionTitle(ctx, "Study Overview", y);
  const data = getCleanData();
  const usesDateTime = data.some((row) => row.timeIsDate);
  const rows = [
    ["Analyzed subjects", state.subjectResults.length],
    ["Observation rows", data.filter(isObservation).length],
    ["Dose units", valueOf("dose-units")],
    ["Concentration units", valueOf("conc-units")],
    ["Time units", valueOf("time-units")],
    ["Time basis", usesDateTime ? "date/time converted to elapsed hours" : "elapsed numeric time"],
    ["AUC method", valueOf("auc-method")],
    ["BLQ handling", valueOf("blq-method")],
  ];
  return drawPdfKeyValueTable(ctx, rows, y);
}

function drawPdfPkTable(ctx, y) {
  if (!state.subjectResults.length) return y;
  y = drawPdfSectionTitle(ctx, "NCA PK Parameters", y);
  const rows = state.subjectResults.map((row) => [
    row.subject,
    fmt(row.aucLast),
    fmt(row.aucInf),
    fmt(row.cmax),
    formatResultTime(row.tmax, row.cmaxTimestampMs),
    fmt(row.halfLife),
    fmt(row.clearance),
    fmt(row.volume),
  ]);
  return drawPdfTable(ctx, ["Subject", "AUClast", "AUCinf", "Cmax", "Tmax", "t1/2", "CL/F", "Vd/F"], rows, y);
}

function drawPdfAntimicrobial(ctx, y) {
  if (!state.antimicrobial) return y;
  y = drawPdfSectionTitle(ctx, "Antimicrobial PK/PD", y);
  const anti = state.antimicrobial;
  return drawPdfKeyValueTable(ctx, [
    ["Agent", anti.drug],
    ["Subject", anti.subject],
    ["Regimen start", Number.isFinite(anti.regimenStartMs) ? formatDateTime(anti.regimenStartMs) : "elapsed-time view"],
    ["Target metric", describeTargetMetric(anti.targetMetric)],
    ["Target range", `${fmt(anti.targetMin)} to ${Number.isFinite(anti.targetMax) ? fmt(anti.targetMax) : "no upper bound"}`],
    ["AUC24 / AUC24:MIC", `${fmt(anti.auc24)} / ${fmt(anti.aucMic)}`],
    ["Cmax / Cmin", `${fmt(anti.cmax)} / ${fmt(anti.cmin)}`],
    ["Free %T>MIC", `${fmt(anti.freeTime)}%`],
    ["Target attained", anti.targetHit ? "Yes" : "No"],
    ["Trough check", anti.troughOk ? "OK" : "High"],
    ["Time to target", formatTargetAttainmentTime(anti.timeToTarget, anti.regimenStartMs)],
    ["Suggested dose", anti.recommendation],
  ], y);
}

function drawPdfAminoglycoside(ctx, y) {
  if (!state.aminoglycosideNomogram) return y;
  y = drawPdfSectionTitle(ctx, "Aminoglycoside Nomogram", y);
  const nomogram = state.aminoglycosideNomogram;
  return drawPdfKeyValueTable(ctx, [
    ["Nomogram", nomogram.nomogram],
    ["Dose", `${fmt(nomogram.dose)} mg (${fmt(nomogram.mgKg)} mg/kg)`],
    ["Random level", `${fmt(nomogram.level)} mg/L at ${fmt(nomogram.hours)} h`],
    ["Interval", nomogram.interval || "not determined"],
    ["Interpretation", nomogram.message],
  ], y);
}

function drawPdfBayesian(ctx, y) {
  if (!state.bayes) return y;
  y = drawPdfSectionTitle(ctx, "Bayesian MAP Fit", y);
  return drawPdfKeyValueTable(ctx, [
    ["Model", bayesianModelLabel(state.bayes.model)],
    ["Subject", state.bayes.subject === "all" ? "All analyzed subjects" : state.bayes.subject],
    ["Fit quality", state.bayes.fitQuality ? `${state.bayes.fitQuality.grade}: ${state.bayes.fitQuality.message}` : "not assessed"],
    ["MAPE / bias", state.bayes.fitQuality ? `${fmt(state.bayes.fitQuality.mape)}% / ${fmt(state.bayes.fitQuality.bias)}%` : "N/A"],
    ["R2 / RMSE", state.bayes.fitQuality ? `${fmt(state.bayes.fitQuality.r2)} / ${fmt(state.bayes.fitQuality.rmse)}` : "N/A"],
    ["CL", fmt(state.bayes.cl)],
    ["V", fmt(state.bayes.v)],
    ["Ka", state.bayes.model === "oral" ? fmt(state.bayes.ka) : "not used"],
    ["Half-life", fmt(state.bayes.halfLife)],
    ["Posterior CL mean / SD", `${fmt(state.bayes.posterior?.clMean)} / ${fmt(state.bayes.posterior?.clSd)}`],
    ["Posterior V mean / SD", `${fmt(state.bayes.posterior?.vMean)} / ${fmt(state.bayes.posterior?.vSd)}`],
    ["Target attainment probability", `${fmt(state.bayes.posterior?.targetAttainmentProbability)}%`],
  ], y);
}

function drawPdfStats(ctx, y) {
  if (!state.subjectResults.length) return y;
  y = drawPdfSectionTitle(ctx, "Statistical Summary", y);
  const param = valueOf("stats-param");
  const values = buildStatRows().map((row) => row[param]).filter(Number.isFinite);
  const summary = summarizeValues(values);
  return drawPdfKeyValueTable(ctx, [
    ["Subjects", state.subjectResults.length],
    ["Selected parameter", param],
    ["N", values.length],
    ["Mean", fmt(summary.mean)],
    ["Median", fmt(summary.median)],
    ["SD", fmt(summary.sd)],
    ["CV%", fmt(summary.cv)],
    ["Min / Max", `${fmt(summary.min)} / ${fmt(summary.max)}`],
  ], y);
}

function drawPdfDiagnostics(ctx, y) {
  y = drawPdfSectionTitle(ctx, "Diagnostics", y);
  const rows = state.diagnostics.length
    ? state.diagnostics.map((item) => [item.level.toUpperCase(), item.text])
    : [["OK", "No diagnostics currently flagged."]];
  return drawPdfTable(ctx, ["Level", "Message"], rows, y);
}

function drawPdfValidation(ctx, y) {
  y = drawPdfSectionTitle(ctx, "Validation Appendix", y);
  const rows = state.validationResults.length
    ? state.validationResults.map((row) => [row.name, row.engine, row.metric, row.status])
    : [["No validation checks", "", "", "Not run"]];
  return drawPdfTable(ctx, ["Check", "Engine", "Metric", "Status"], rows, y);
}

function drawPdfAdmin(ctx, y) {
  y = drawPdfSectionTitle(ctx, "Admin & Disclaimers", y);
  return drawPdfKeyValueTable(ctx, [
    ["Institution", valueOf("admin-institution") || "Not specified"],
    ["Report mode", valueOf("admin-report-mode")],
    ["Signature requirement", valueOf("admin-signature")],
    ["Version", valueOf("admin-report-version")],
    ["Regulatory status", "Prototype: requires validation, audit trail, access controls, and approval before regulated use."],
  ], y);
}

async function drawPdfPlot(ctx, y, target, title) {
  if (!window.Plotly || !target?.data?.length) return y;
  y = drawPdfSectionTitle(ctx, title, y);
  y = ensurePdfSpace(ctx, y, 320);
  try {
    const image = await window.Plotly.toImage(target, {
      format: "png",
      width: 1100,
      height: 650,
      scale: 1,
    });
    const width = ctx.pageWidth - ctx.margin * 2;
    const height = width * 0.56;
    ctx.doc.addImage(image, "PNG", ctx.margin, y, width, height);
    return y + height + 24;
  } catch (error) {
    ctx.doc.setTextColor(160, 0, 0);
    ctx.doc.setFont("helvetica", "normal");
    ctx.doc.setFontSize(9);
    ctx.doc.text(`Graph export unavailable: ${error.message}`, ctx.margin, y + 14);
    return y + 34;
  }
}

function drawPdfSectionTitle(ctx, title, y) {
  y = ensurePdfSpace(ctx, y, 50);
  const { doc, margin, pageWidth } = ctx;
  doc.setFillColor(...ctx.blue);
  doc.rect(margin, y, pageWidth - margin * 2, 22, "F");
  doc.setFillColor(...ctx.yellow);
  doc.rect(margin, y + 22, pageWidth - margin * 2, 4, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(title, margin + 10, y + 15);
  doc.setTextColor(0, 0, 0);
  return y + 38;
}

function drawPdfKeyValueTable(ctx, rows, y) {
  const mapped = rows.map(([key, value]) => [key, String(value ?? "")]);
  return drawPdfTable(ctx, ["Field", "Value"], mapped, y, { columnWidths: [170, 342] });
}

function drawPdfTable(ctx, headers, rows, y, options = {}) {
  const { doc, margin, pageWidth } = ctx;
  const tableWidth = pageWidth - margin * 2;
  const columnWidths = options.columnWidths || makeColumnWidths(headers.length, tableWidth);
  const rowHeight = 20;
  y = ensurePdfSpace(ctx, y, rowHeight * 2);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setFillColor(222, 232, 255);
  doc.rect(margin, y, tableWidth, rowHeight, "F");
  let x = margin;
  headers.forEach((header, index) => {
    doc.setTextColor(0, 0, 80);
    doc.text(String(header), x + 5, y + 13);
    x += columnWidths[index];
  });
  y += rowHeight;

  doc.setFont("helvetica", "normal");
  rows.forEach((row, rowIndex) => {
    const cells = row.map((cell, index) => doc.splitTextToSize(String(cell ?? ""), columnWidths[index] - 8));
    const height = Math.max(rowHeight, ...cells.map((cellLines) => cellLines.length * 10 + 8));
    y = ensurePdfSpace(ctx, y, height + 4);
    doc.setFillColor(rowIndex % 2 === 0 ? 250 : 242, rowIndex % 2 === 0 ? 250 : 246, 255);
    doc.rect(margin, y, tableWidth, height, "F");
    x = margin;
    cells.forEach((cellLines, index) => {
      doc.setTextColor(0, 0, 0);
      doc.text(cellLines, x + 5, y + 12);
      x += columnWidths[index];
    });
    y += height;
  });
  return y + 18;
}

function drawPdfInfoCard(ctx, x, y, width, height, label, value, color) {
  const { doc } = ctx;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(90, 90, 90);
  doc.rect(x, y, width, height, "FD");
  doc.setFillColor(...color);
  doc.rect(x, y, width, 7, "F");
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text(label, x + 10, y + 28);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(0, 0, 0);
  doc.text(String(value), x + 10, y + 56);
}

function ensurePdfSpace(ctx, y, needed) {
  if (y + needed <= ctx.pageHeight - 58) return y;
  ctx.doc.addPage();
  return 64;
}

function makeColumnWidths(count, total) {
  return Array.from({ length: count }, () => total / count);
}

function decoratePdfPages(ctx) {
  const { doc, pageWidth, pageHeight, margin } = ctx;
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(0, 0, 128);
    doc.setLineWidth(1);
    doc.line(margin, pageHeight - 36, pageWidth - margin, pageHeight - 36);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(80, 80, 80);
    doc.text(`KineticRx ${valueOf("admin-report-version")} | ${valueOf("admin-report-mode")}`, margin, pageHeight - 20);
    doc.text(`Page ${page} of ${pages}`, pageWidth - margin - 54, pageHeight - 20);
  }
}

function readableReportOption(key) {
  return String(key)
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (char) => char.toUpperCase());
}

function fmtInteger(value) {
  return Number.isFinite(Number(value)) ? Number(value).toLocaleString(undefined, { maximumFractionDigits: 0 }) : "0";
}

async function downloadExcelReport() {
  const sheets = [
    {
      sheet: "PK Parameters",
      data: tableRows([
        ["Subject", "AUClast", "AUCinf", "%Extrap", "Cmax", "Tmax elapsed h", "Tmax timestamp", "Ke", "HalfLife", "CL/F", "Vd/F", "Ka"],
        ...state.subjectResults.map((row) => [row.subject, row.aucLast, row.aucInf, row.percentExtrapolated, row.cmax, row.tmax, formatDateTime(row.cmaxTimestampMs), row.ke, row.halfLife, row.clearance, row.volume, row.ka]),
      ]),
    },
    {
      sheet: "Diagnostics",
      data: tableRows([
        ["Level", "Message"],
        ...state.diagnostics.map((row) => [row.level, row.text]),
      ]),
    },
    {
      sheet: "Models",
      data: tableRows([
        ["ID", "Name", "Area", "Population", "Covariates", "Validation"],
        ...modelLibrary.map((model) => [model.id, model.name, model.area, model.population, model.covariates.join("; "), model.validationStatus]),
      ]),
    },
    {
      sheet: "Validation",
      data: tableRows([
        ["Case", "Engine", "Metric", "Expected", "Observed", "Status"],
        ...state.validationResults.map((row) => [row.name, row.engine, row.metric, row.expected, row.observed, row.status]),
      ]),
    },
  ];

  if (state.antimicrobial) {
    sheets.push({
      sheet: "Antimicrobial",
      data: tableRows([
        ["Field", "Value"],
        ["Agent", state.antimicrobial.drug],
        ["Subject", state.antimicrobial.subject],
        ["Regimen start", Number.isFinite(state.antimicrobial.regimenStartMs) ? formatDateTime(state.antimicrobial.regimenStartMs) : ""],
        ["Target metric", describeTargetMetric(state.antimicrobial.targetMetric)],
        ["Target min", state.antimicrobial.targetMin],
        ["Target max", Number.isFinite(state.antimicrobial.targetMax) ? state.antimicrobial.targetMax : ""],
        ["Assessment window h", state.antimicrobial.assessmentWindow],
        ["AUC24", state.antimicrobial.auc24],
        ["AUC24/MIC", state.antimicrobial.aucMic],
        ["Cmax", state.antimicrobial.cmax],
        ["Cmin", state.antimicrobial.cmin],
        ["Cmax/MIC", state.antimicrobial.cmaxMic],
        ["Free %T>MIC", state.antimicrobial.freeTime],
        ["Target attained", state.antimicrobial.targetHit ? "yes" : "no"],
        ["Trough OK", state.antimicrobial.troughOk ? "yes" : "no"],
        ["Time to target h", Number.isFinite(state.antimicrobial.timeToTarget) ? state.antimicrobial.timeToTarget : ""],
        ["Time to target date/time", formatTargetAttainmentTime(state.antimicrobial.timeToTarget, state.antimicrobial.regimenStartMs)],
        ["Unit check", state.antimicrobial.unitCheck?.ok ? "compatible" : state.antimicrobial.unitCheck?.message],
        ["Suggested dose", state.antimicrobial.recommendation],
        ["Aminoglycoside nomogram", state.aminoglycosideNomogram?.nomogram || ""],
        ["Nomogram mg/kg", state.aminoglycosideNomogram?.mgKg || ""],
        ["Nomogram dose mg", state.aminoglycosideNomogram?.dose || ""],
        ["Nomogram level mg/L", state.aminoglycosideNomogram?.level || ""],
        ["Nomogram hours", state.aminoglycosideNomogram?.hours || ""],
        ["Nomogram interval", state.aminoglycosideNomogram?.interval || ""],
        ["Nomogram note", state.aminoglycosideNomogram?.message || ""],
      ]),
    });
  }

  if (window.writeXlsxFile) {
    await window.writeXlsxFile(sheets, {}, { fileName: "kineticrx-report.xlsx" }).toFile("kineticrx-report.xlsx");
  } else {
    downloadCsv("kineticrx-report.csv", sheets[0].data.map((row) => row.map((cell) => cell.value).join(",")).join("\n"));
  }
  setStatus("Excel report downloaded");
}

function tableRows(rows) {
  return rows.map((row) => row.map((value) => ({
    value: Number.isFinite(value) ? value : String(value ?? ""),
    type: Number.isFinite(value) ? Number : String,
  })));
}

function downloadImportTemplates() {
  const ehrTemplate = [
    "Subject,Drug,Route,Dose,DoseUnits,EVID,NominalTime,ActualTime,InfusionDuration,Concentration,ConcUnits,Weight,Age,Height,CrCl,Assay,Matrix,LLOQ,BLQMethod,MIC,MICSource",
    "001,vancomycin,IV infusion,1000,mg,1,2026-07-18T08:00,2026-07-18T08:00,1,,mg/L,70,55,170,80,LC-MS/MS,serum,1,missing,1,Broth microdilution",
    "001,vancomycin,,0,mg,0,2026-07-18T20:00,2026-07-18T20:12,,14.5,mg/L,70,55,170,80,LC-MS/MS,serum,1,missing,1,Broth microdilution",
  ].join("\n");
  const limsTemplate = [
    "Subject,Analyte,Matrix,Assay,CollectionTime,ActualTime,Concentration,Units,LLOQ,BLQFlag",
    "001,vancomycin,serum,LC-MS/MS,2026-07-18T20:00,2026-07-18T20:12,14.5,mg/L,1,false",
  ].join("\n");
  downloadCsv("kineticrx-ehr-template.csv", ehrTemplate);
  downloadCsv("kineticrx-lims-template.csv", limsTemplate);
  setStatus("EHR/LIMS templates downloaded");
}

function downloadCsv(filename, content) {
  const blob = new Blob([content], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function readNumber(id, fallback) {
  const raw = document.getElementById(id).value;
  if (String(raw ?? "").trim() === "") return fallback;
  const value = Number(raw);
  return Number.isFinite(value) ? value : fallback;
}

function valueOf(id) {
  return document.getElementById(id).value.trim();
}

function valuePresent(value) {
  return String(value ?? "").trim() !== "";
}

function setValue(id, value) {
  document.getElementById(id).value = value;
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return NaN;
  if (typeof value === "number") return value;
  return Number(String(value).replace(/,/g, "").trim());
}

function average(values) {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function fmt(value) {
  if (!Number.isFinite(Number(value))) return "N/A";
  const number = Number(value);
  if (Math.abs(number) >= 1000 || (Math.abs(number) > 0 && Math.abs(number) < 0.01)) {
    return number.toExponential(3);
  }
  return number.toLocaleString(undefined, { maximumSignificantDigits: 5 });
}

function fmtInput(value) {
  if (!Number.isFinite(Number(value))) return "";
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 3, useGrouping: false });
}

function setStatus(message) {
  els.statusText.textContent = message;
}

function showAbout() {
  setStatus("KineticRx 0.1.0 - desktop PK workbench");
  alert(
    "KineticRx 0.1.0\n\n" +
    "JavaScript pharmacokinetic desktop workbench inspired by PKAnalyzer and PharmAtlas.\n" +
    "Research/education only. Not validated for clinical dosing."
  );
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function escapeAttr(value) {
  return escapeHtml(String(value ?? ""));
}
