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
  pendingBayesSubject: "",
  dataColumnVisibility: {},
  dataEditTimer: null,
  bayesAutoFitTimer: null,
  antiNotes: [],
  customBayesianModels: [],
  activePopulationTemplate: null,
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
  "SCr",
  "PMA",
  "PNA",
  "Hematocrit",
  "Albumin",
  "BMI",
  "BSA",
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
  SCr: () => "mg/dL",
  PMA: () => "weeks",
  PNA: () => "days",
  Hematocrit: () => "%",
  Albumin: () => "g/dL",
  BMI: () => "kg/m^2",
  BSA: () => "m^2",
};

const statsCovariateFields = ["Weight", "Age", "Height", "CrCl", "SCr", "PMA", "PNA", "Hematocrit", "Albumin", "BMI", "BSA"];
const statsPkParameterFields = ["CL/F", "Vd/F", "AUC last", "AUC infinity", "Cmax", "Ke", "Half-life"];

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
  { field: "scr", label: "SCr", type: "number", group: "covariate", compact: false },
  { field: "pma", label: "PMA", type: "number", group: "covariate", compact: false },
  { field: "pna", label: "PNA", type: "number", group: "covariate", compact: false },
  { field: "hematocrit", label: "Hct", type: "number", group: "covariate", compact: false },
  { field: "albumin", label: "Albumin", type: "number", group: "covariate", compact: false },
  { field: "bsa", label: "BSA", type: "number", group: "covariate", compact: false },
  { field: "cyp3a5", label: "CYP3A5", type: "text", group: "covariate", compact: false },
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
    id: "vanco-obese-crass",
    bayesTemplate: "vanco-obese-crass",
    name: "Vancomycin Obese / Super-Obese Adult",
    area: "antimicrobial",
    drugClass: "Glycopeptide",
    population: "Adults with obesity or super-obesity; use measured renal function, age, sex, weight, and local SCr assay context",
    structure: "One-compartment IV infusion fitting scaffold with obesity-informed CL and V priors",
    covariates: ["total body weight", "age", "CrCl", "serum creatinine", "sex", "BMI"],
    assay: "Serum/plasma total vancomycin; actual dose and sample times required",
    residualError: "15-20% proportional default until local TDM assay error is validated",
    targets: "AUC24/MIC 400-600, with toxicity review for high AUC and trough",
    citations: ["Crass et al. 2018 obese/super-obese vancomycin PopPK; Rybak et al. 2020 consensus guideline"],
    validationStatus: "Literature-informed prior template: local validation required",
  },
  {
    id: "vanco-neonate-frymoyer",
    bayesTemplate: "vanco-neonate-frymoyer",
    name: "Vancomycin Neonate / Infant",
    area: "antimicrobial",
    drugClass: "Glycopeptide",
    population: "Neonates and young infants; requires weight, PMA, SCr, and exact postnatal timing",
    structure: "One-compartment IV infusion template using maturation and renal-function covariates",
    covariates: ["weight", "postmenstrual age", "serum creatinine", "postnatal age"],
    assay: "Serum/plasma total vancomycin; neonatal SCr interpretation must be reviewed",
    residualError: "15-25% proportional plus additive residual error recommended after site validation",
    targets: "Neonatal AUC target depends on indication and institutional protocol",
    citations: ["Frymoyer neonatal vancomycin model; Dao/Jacqz-Aigrain neonatal model evaluations"],
    validationStatus: "Literature-informed prior template: neonatal specialist review required",
  },
  {
    id: "gentamicin-neonate-neogent",
    bayesTemplate: "gentamicin-neonate-neogent",
    name: "Gentamicin Neonate / Infant",
    area: "antimicrobial",
    drugClass: "Aminoglycoside",
    population: "Neonates and infants; requires weight, PMA/PNA, renal marker, and concentration timing",
    structure: "Two-compartment IV infusion surrogate of published multi-compartment neonatal gentamicin models",
    covariates: ["weight", "postmenstrual age", "postnatal age", "serum creatinine"],
    assay: "Serum/plasma gentamicin; specify immunoassay platform and BLQ method",
    residualError: "Combined proportional/additive error preferred; proportional scaffold used here",
    targets: "Peak/MIC and trough safety endpoints are indication and age dependent",
    citations: ["Germovsek et al. neoGent model; infant gentamicin PopPK literature"],
    validationStatus: "Template only: two-compartment surrogate, not a validated neonatal engine",
  },
  {
    id: "amikacin-icu-renal",
    bayesTemplate: "amikacin-icu-renal",
    name: "Amikacin ICU Renal Function",
    area: "antimicrobial",
    drugClass: "Aminoglycoside",
    population: "Critically ill adult and pediatric patients with renal-function variability",
    structure: "Two-compartment IV infusion scaffold with CrCl and weight-informed priors",
    covariates: ["weight", "CrCl", "age", "critical illness", "renal replacement therapy flag"],
    assay: "Serum/plasma amikacin; actual infusion and sample times required",
    residualError: "Assay-specific combined residual error recommended",
    targets: "Cmax/MIC efficacy and trough safety; target varies by pathogen and site",
    citations: ["Amikacin ICU population PK/Bayesian fitting literature"],
    validationStatus: "Literature-informed prior template: local validation required",
  },
  {
    id: "tacrolimus-cyp3a5-renal-transplant",
    bayesTemplate: "tacrolimus-cyp3a5-renal-transplant",
    name: "Tacrolimus CYP3A5 Renal Transplant",
    area: "transplant",
    drugClass: "Calcineurin inhibitor",
    population: "Adult renal transplant recipients; genotype, hematocrit, albumin, BSA, and post-transplant day influence exposure",
    structure: "Oral absorption MAP scaffold with CYP3A5 clearance prior",
    covariates: ["CYP3A5 genotype", "hematocrit", "BSA", "age", "albumin", "days post-transplant"],
    assay: "Whole blood tacrolimus; LC-MS/MS vs immunoassay must be recorded",
    residualError: "Assay and protocol-specific residual model required",
    targets: "Trough/exposure targets depend on organ, time post-transplant, and protocol",
    citations: ["Tacrolimus CYP3A5 renal transplant PopPK models"],
    validationStatus: "Literature-informed prior template: transplant protocol validation required",
  },
  {
    id: "busulfan-pediatric-bsa",
    bayesTemplate: "busulfan-pediatric-bsa",
    name: "Busulfan Pediatric BSA",
    area: "oncology",
    drugClass: "Alkylating agent",
    population: "Pediatric conditioning regimens; BSA and age-dependent clearance are important",
    structure: "One-compartment IV infusion scaffold with BSA-informed clearance prior",
    covariates: ["BSA", "weight", "age", "infant flag", "conditioning protocol"],
    assay: "Plasma busulfan; protocol-specific sampling and AUC target required",
    residualError: "Protocol-specific residual error and calibration required",
    targets: "Protocol-defined cumulative AUC and toxicity limits",
    citations: ["Pediatric busulfan population PK and BSA dosing literature"],
    validationStatus: "Literature-informed prior template: protocol validation required",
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

const specialPopulationTemplates = [
  {
    id: "vanco-obese-crass",
    name: "Vancomycin obese/super-obese adult",
    engine: "vancomycin-infusion",
    note: "Obesity-informed vancomycin prior. Uses an intentionally conservative approximation from published covariate directionality; validate locally before dosing.",
    derive(ctx) {
      const weight = clamp(ctx.weight || 100, 45, 300);
      const crcl = clamp(ctx.crcl || 90, 10, 220);
      const age = clamp(ctx.age || 55, 18, 95);
      return {
        cl: roundTo(clamp(3.7 * (crcl / 90) ** 0.65 * (weight / 100) ** 0.25 * (age / 55) ** -0.18, 0.6, 12), 0.05),
        v: roundTo(clamp(0.62 * weight, 25, 180), 0.5),
        q: 4,
        vp: roundTo(clamp(0.25 * weight, 12, 90), 0.5),
        residualCv: 15,
        clCv: 35,
        vCv: 40,
        qCv: 45,
        vpCv: 45,
      };
    },
  },
  {
    id: "vanco-neonate-frymoyer",
    name: "Vancomycin neonate/infant maturation",
    engine: "vancomycin-infusion",
    note: "Neonatal vancomycin template using weight, PMA, and SCr maturation logic reported in neonatal model evaluations.",
    derive(ctx) {
      const weight = clamp(ctx.weight || 3.5, 0.4, 15);
      const pma = clamp(ctx.pma || 40, 22, 60);
      const scr = clamp(ctx.scr || 0.6, 0.1, 3);
      const maturation = 1 / (1 + (pma / 34.8) ** -4.53);
      return {
        cl: roundTo(clamp(0.345 * (weight / 2.9) ** 0.75 * maturation * (1 / scr) ** 0.267, 0.01, 1.8), 0.005),
        v: roundTo(clamp(0.72 * weight, 0.2, 14), 0.05),
        q: roundTo(clamp(0.08 * weight, 0.01, 1.5), 0.01),
        vp: roundTo(clamp(0.25 * weight, 0.1, 8), 0.05),
        residualCv: 20,
        clCv: 30,
        vCv: 30,
        qCv: 55,
        vpCv: 55,
      };
    },
  },
  {
    id: "gentamicin-neonate-neogent",
    name: "Gentamicin neonate/infant",
    engine: "custom-2comp-infusion",
    note: "Two-compartment surrogate for published neonatal gentamicin multi-compartment models; useful for learning and sensitivity checks.",
    derive(ctx) {
      const weight = clamp(ctx.weight || 3.5, 0.4, 25);
      const pma = clamp(ctx.pma || 38, 22, 80);
      const pna = clamp(ctx.pna || 7, 0, 730);
      const scr = clamp(ctx.scr || 0.6, 0.1, 3);
      const maturation = clamp((pma / 40) ** 1.5 * (1 + Math.min(pna, 60) / 180) * (0.6 / scr) ** 0.25, 0.25, 2.2);
      return {
        cl: roundTo(clamp(6.2 * (weight / 70) ** 0.75 * maturation, 0.01, 2.5), 0.005),
        v: roundTo(clamp(26.5 * (weight / 70), 0.15, 18), 0.05),
        q: roundTo(clamp(2.2 * (weight / 70) ** 0.75, 0.01, 1.8), 0.01),
        vp: roundTo(clamp(21.2 * (weight / 70), 0.1, 16), 0.05),
        residualCv: 22,
        clCv: 35,
        vCv: 35,
        qCv: 55,
        vpCv: 55,
      };
    },
  },
  {
    id: "amikacin-icu-renal",
    name: "Amikacin ICU renal function",
    engine: "custom-2comp-infusion",
    note: "Renal-function and weight-informed two-compartment amikacin template for sparse concentration fitting.",
    derive(ctx) {
      const weight = clamp(ctx.weight || 75, 3, 180);
      const crcl = clamp(ctx.crcl || 80, 5, 220);
      return {
        cl: roundTo(clamp(0.055 * crcl * (weight / 75) ** 0.2, 0.05, 12), 0.05),
        v: roundTo(clamp(0.28 * weight, 1, 70), 0.5),
        q: roundTo(clamp(0.035 * crcl, 0.05, 8), 0.05),
        vp: roundTo(clamp(0.18 * weight, 1, 50), 0.5),
        residualCv: 20,
        clCv: 40,
        vCv: 35,
        qCv: 55,
        vpCv: 55,
      };
    },
  },
  {
    id: "tacrolimus-cyp3a5-renal-transplant",
    name: "Tacrolimus CYP3A5 renal transplant",
    engine: "oral",
    note: "CYP3A5-informed tacrolimus oral prior. Whole-blood units, formulation, interactions, and transplant protocol must be reconciled.",
    derive(ctx) {
      const cyp = ctx.cyp3a5 || "poor";
      const hct = clamp(ctx.hct || 40, 15, 60);
      const bsa = clamp(ctx.bsa || estimateBsa(ctx.weight, ctx.height) || 1.8, 0.2, 3.2);
      const age = clamp(ctx.age || 50, 18, 85);
      const genotypeCl = cyp === "extensive" ? 45 : cyp === "intermediate" ? 29.5 : 19.8;
      return {
        cl: roundTo(clamp(genotypeCl * (bsa / 1.8) ** 0.75 * (40 / hct) ** 0.4 * (age / 50) ** -0.15, 3, 80) / 1000, 0.0001),
        v: roundTo(clamp(690 * (bsa / 1.8), 100, 2500) / 1000, 0.001),
        ka: 3.6,
        q: 0.02,
        vp: 0.5,
        residualCv: 25,
        clCv: 45,
        vCv: 50,
        kaCv: 60,
      };
    },
  },
  {
    id: "busulfan-pediatric-bsa",
    name: "Busulfan pediatric BSA",
    engine: "custom-iv-infusion",
    note: "BSA-informed pediatric busulfan template for study/protocol exploration; cumulative AUC targets are protocol specific.",
    derive(ctx) {
      const weight = clamp(ctx.weight || 20, 2, 90);
      const height = clamp(ctx.height || 110, 40, 190);
      const bsa = clamp(ctx.bsa || estimateBsa(weight, height) || 0.8, 0.15, 2.3);
      const age = clamp(ctx.age || 6, 0.1, 18);
      const infantFactor = age <= 1 ? 0.78 : age <= 3 ? 1.08 : 1;
      return {
        cl: roundTo(clamp(5.47 * bsa * infantFactor, 0.3, 20), 0.05),
        v: roundTo(clamp(0.65 * weight, 1.5, 80), 0.5),
        q: roundTo(clamp(0.12 * weight, 0.1, 8), 0.05),
        vp: roundTo(clamp(0.25 * weight, 1, 40), 0.5),
        residualCv: 18,
        clCv: 25,
        vCv: 30,
      };
    },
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
  tacrolimusTransplantPopulation: {
    workflow: "general-pk",
    label: "Large tacrolimus CYP3A5 transplant cohort",
    description: "Twenty-four renal-transplant TDM subjects with oral doses, trough/peak-ish samples, genotype, hematocrit, albumin, BSA, renal function, and age spread.",
    source: "Literature-informed synthetic cohort for tacrolimus CYP3A5/BSA Bayesian-template testing; not a validated clinical dosing dataset.",
    rows: makeTacrolimusTransplantRows(),
    settings: { dose: 4, doseUnits: "mg", timeUnits: "hr", concUnits: "ng/mL", terminalPoints: 4 },
    bayesian: { model: "oral", template: "tacrolimus-cyp3a5-renal-transplant", subject: "TAC-012" },
  },
  cyclosporineTransplantPopulation: {
    workflow: "general-pk",
    label: "Large cyclosporine transplant TDM cohort",
    description: "Twenty transplant subjects with oral cyclosporine dosing, C0/C2-style samples, hematocrit, albumin, age, BSA, and renal-function covariates.",
    source: "Synthetic teaching cohort for transplant TDM model-card and oral Bayesian workflow testing.",
    rows: makeCyclosporineTransplantRows(),
    settings: { dose: 175, doseUnits: "mg", timeUnits: "hr", concUnits: "ng/mL", terminalPoints: 4 },
    bayesian: { model: "oral", subject: "CSA-010" },
  },
  antiepilepticTdmPopulation: {
    workflow: "general-pk",
    label: "Large antiepileptic TDM cohort",
    description: "Twenty-six subjects with oral antiepileptic concentrations, albumin/renal covariates, dose history, and variable sparse sampling for TDM education.",
    source: "Synthetic teaching cohort for antiepileptic model-card testing and PopPK/Stats exploration.",
    rows: makeAntiepilepticTdmRows(),
    settings: { dose: 1000, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    bayesian: { model: "oral", subject: "AED-013" },
  },
  busulfanPediatricPopulation: {
    workflow: "general-pk",
    label: "Large pediatric busulfan BSA cohort",
    description: "Twenty-four pediatric conditioning subjects with IV infusion dose events, rich early samples, BSA, age, weight, and protocol-style assay notes.",
    source: "Literature-informed synthetic cohort for busulfan BSA template testing; not a protocol-validated dataset.",
    rows: makeBusulfanPediatricRows(),
    settings: { dose: 80, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    bayesian: { model: "custom-iv-infusion", template: "busulfan-pediatric-bsa", subject: "BUS-012" },
  },
  preclinicalAllometryPopulation: {
    workflow: "general-pk",
    label: "Large preclinical species allometry set",
    description: "Mouse, rat, rabbit, dog, and monkey IV datasets with species-scale weights, rich sampling, and intentional allometric clearance trends.",
    source: "Synthetic preclinical PK cohort for NCA, PopPK/Stats, 3D covariate viewer, and animal-human conversion testing.",
    rows: makePreclinicalAllometryRows(),
    settings: { dose: 10, doseUnits: "mg/kg", timeUnits: "hr", concUnits: "ng/mL", terminalPoints: 4 },
    bayesian: { model: "iv", subject: "RAT-004" },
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
  vancomycinPopulationStudy: {
    workflow: "antimicrobial",
    label: "Large vancomycin multipatient cohort",
    description: "Thirty-two realistic de-identified adult TDM subjects with dose events, timed levels, covariates, renal-function spread, and intentional variability for PopPK/Stats exploration.",
    source: "Literature-informed synthetic cohort for KineticRx feature testing; not a clinical validation dataset.",
    rows: makeVancomycinPopulationStudyRows(),
    settings: { dose: 1250, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: {
      drug: "vancomycin",
      subject: "VPOP-012",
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
  vancomycinObesePopulation: {
    workflow: "antimicrobial",
    label: "Large obese/super-obese vancomycin cohort",
    description: "Twenty-four obese adult vancomycin TDM subjects with weight 95-230 kg, renal-function spread, SCr, timed peaks/troughs, and AUC/MIC testing.",
    source: "Literature-informed synthetic cohort for obese vancomycin population-template testing; not a clinical validation dataset.",
    rows: makeVancomycinObeseRows(),
    settings: { dose: 1750, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: {
      drug: "vancomycin",
      subject: "VOB-012",
      dose: 1750,
      tau: 12,
      infusion: 2,
      mic: 1,
      binding: 50,
      targetMetric: "auc-mic",
      targetMin: 400,
      targetMax: 600,
      troughMax: 20,
    },
    bayesian: { model: "vancomycin-infusion", template: "vanco-obese-crass", subject: "VOB-012" },
  },
  vancomycinNeonatePopulation: {
    workflow: "antimicrobial",
    label: "Large neonatal vancomycin cohort",
    description: "Twenty-two neonate/infant subjects with PMA, PNA, SCr, weight, exact infusion events, and sparse TDM levels.",
    source: "Literature-informed synthetic neonatal cohort for vancomycin maturation-template testing; neonatal specialist validation required.",
    rows: makeVancomycinNeonateRows(),
    settings: { dose: 45, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: {
      drug: "vancomycin",
      subject: "VNEO-011",
      dose: 45,
      tau: 12,
      infusion: 1,
      mic: 1,
      binding: 50,
      targetMetric: "auc-mic",
      targetMin: 400,
      targetMax: 600,
      troughMax: 15,
    },
    bayesian: { model: "vancomycin-infusion", template: "vanco-neonate-frymoyer", subject: "VNEO-011" },
  },
  gentamicinNeonatePopulation: {
    workflow: "antimicrobial",
    label: "Large neonatal gentamicin cohort",
    description: "Twenty-four neonate/infant gentamicin subjects with PMA/PNA/SCr covariates, dose events, random levels, and trough safety testing.",
    source: "Literature-informed synthetic cohort for neoGent-style template testing; two-compartment surrogate, not a validated engine.",
    rows: makeGentamicinNeonateRows(),
    settings: { dose: 14, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: makeAminoglycosideDemoSettings("gentamicin", "GNEO-012", 14, 1, 0.5, 8, 12),
    aminoglycoside: { weight: 3.1, mgKg: 4.5, level: 2.1, hours: 8, nomogram: "auto" },
    bayesian: { model: "custom-2comp-infusion", template: "gentamicin-neonate-neogent", subject: "GNEO-012" },
  },
  amikacinIcuPopulation: {
    workflow: "antimicrobial",
    label: "Large ICU amikacin renal-function cohort",
    description: "Twenty-four ICU subjects with renal-function spread, high-dose amikacin infusion events, peak/random/trough levels, and two-compartment template testing.",
    source: "Literature-informed synthetic ICU cohort for amikacin template and Cmax/MIC workflow testing.",
    rows: makeAmikacinIcuRows(),
    settings: { dose: 1500, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: makeAminoglycosideDemoSettings("amikacin", "AICU-012", 1500, 4, 1, 8, 12),
    aminoglycoside: { weight: 82, mgKg: 18, level: 18, hours: 8, nomogram: "auto" },
    bayesian: { model: "custom-2comp-infusion", template: "amikacin-icu-renal", subject: "AICU-012" },
  },
  betaLactamCritIllPopulation: {
    workflow: "antimicrobial",
    label: "Large beta-lactam critical-care cohort",
    description: "Twenty ICU beta-lactam subjects with intermittent/prolonged infusions, renal covariates, albumin, MIC assumptions, and free %T>MIC testing.",
    source: "Synthetic critical-care beta-lactam PK/PD cohort for time-above-MIC workflow testing.",
    rows: makeBetaLactamCritIllRows(),
    settings: { dose: 2000, doseUnits: "mg", timeUnits: "hr", concUnits: "mg/L", terminalPoints: 4 },
    antimicrobial: {
      drug: "beta-lactam",
      subject: "BLAC-010",
      dose: 2000,
      tau: 8,
      infusion: 3,
      mic: 4,
      binding: 20,
      targetMetric: "ft-mic",
      targetMin: 50,
      targetMax: 100,
      troughMax: 80,
    },
    bayesian: { model: "custom-iv-infusion", subject: "BLAC-010" },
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

function makeVancomycinPopulationStudyRows() {
  const rows = [];
  for (let i = 1; i <= 32; i += 1) {
    const subject = `VPOP-${String(i).padStart(3, "0")}`;
    const age = 24 + ((i * 7) % 58);
    const weight = roundTo(50 + ((i * 13) % 58) + (i % 4) * 1.8, 0.1);
    const height = 150 + ((i * 5) % 42);
    const crclBase = 32 + ((i * 17) % 112);
    const crcl = roundTo(Math.max(18, crclBase - (age > 68 ? 20 : 0) + ((i % 5) - 2) * 2.5), 0.1);
    const tau = crcl < 40 ? 24 : crcl < 70 ? 18 : 12;
    const doseMgKg = crcl < 40 ? 11 : crcl < 70 ? 13 : 15;
    const dose = clamp(Math.round((weight * doseMgKg) / 250) * 250, 750, 2000);
    const infusion = dose >= 1500 ? 1.5 : 1;
    const cl = roundTo(Math.max(1.1, 0.9 + crcl * 0.035 + weight * 0.008 - Math.max(age - 65, 0) * 0.012 + (((i * 11) % 9) - 4) * 0.12), 0.01);
    const v = roundTo(Math.max(25, weight * 0.68 + ((i % 7) - 3) * 2.1), 0.1);
    const shared = {
      weight,
      age,
      height,
      crcl,
      route: "IV infusion",
      infusion,
      assay: i % 4 === 0 ? "LC-MS/MS vancomycin assay" : "clinical immunoassay",
      matrix: "serum",
      micSource: i % 5 === 0 ? "Etest MIC 1 mg/L" : "broth microdilution assumed MIC 1 mg/L",
    };

    [0, tau, tau * 2, tau * 3, tau * 4].forEach((time, doseIndex) => {
      rows.push({
        subject,
        time,
        concentration: "",
        dose: doseIndex === 0 && i % 6 === 0 ? dose + 250 : dose,
        evid: 1,
        actualOffsetMinutes: doseIndex % 2 === 0 ? 0 : 5,
        ...shared,
      });
    });

    const observationTimes = [
      tau + infusion + 1,
      tau * 2 - 0.35,
      tau * 3 + infusion + 0.75,
      tau * 4 - 0.25,
      tau * 4 + Math.min(8, tau / 2),
    ];
    observationTimes.forEach((time, obsIndex) => {
      const raw = concentrationBySuperposition(time, { dose, tau, infusion, cl, v });
      const residual = 1 + ((((i * 19) + (obsIndex * 7)) % 13) - 6) / 100;
      const outlierMultiplier = i === 24 && obsIndex === 2 ? 1.45 : i === 29 && obsIndex === 1 ? 0.68 : 1;
      rows.push({
        subject,
        time: roundTo(time, 0.01),
        concentration: roundTo(Math.max(0.2, raw * residual * outlierMultiplier), 0.1),
        dose: 0,
        evid: 0,
        actualOffsetMinutes: ((i + obsIndex) % 5 - 2) * 6,
        ...shared,
      });
    });
  }
  return rows;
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

function makeVancomycinObeseRows() {
  const rows = [];
  for (let i = 1; i <= 24; i += 1) {
    const subject = `VOB-${String(i).padStart(3, "0")}`;
    const age = 31 + ((i * 5) % 50);
    const weight = roundTo(95 + ((i * 23) % 128), 0.1);
    const height = 158 + ((i * 7) % 35);
    const crcl = roundTo(clamp(35 + ((i * 19) % 150) - Math.max(age - 65, 0) * 0.7, 18, 210), 0.1);
    const scr = roundTo(clamp(0.55 + (100 / Math.max(crcl, 20)) + ((i % 5) - 2) * 0.08, 0.5, 3.2), 0.01);
    const tau = crcl < 45 ? 24 : crcl < 75 ? 18 : 12;
    const infusion = weight > 150 ? 2.5 : weight > 120 ? 2 : 1.5;
    const dose = clamp(Math.round((weight * (crcl < 45 ? 10 : 13)) / 250) * 250, 1000, 3000);
    const cl = roundTo(clamp(3.7 * (crcl / 90) ** 0.65 * (weight / 100) ** 0.25 * (age / 55) ** -0.18 * residualFactor(i, 1, 0.12), 0.8, 11.5), 0.01);
    const v = roundTo(clamp(0.62 * weight * residualFactor(i, 2, 0.08), 45, 170), 0.1);
    const shared = {
      weight,
      age,
      height,
      crcl,
      scr,
      bsa: bsaFromWeightHeight(weight, height),
      route: "IV infusion",
      infusion,
      assay: i % 3 === 0 ? "LC-MS/MS vancomycin assay" : "clinical immunoassay",
      matrix: "serum",
      micSource: i % 4 === 0 ? "Etest MIC 1 mg/L" : "broth microdilution assumed MIC 1 mg/L",
    };
    addDoseSeries(rows, subject, { dose, tau, infusion, count: 6, shared });
    [tau + infusion + 1, tau * 2 - 0.4, tau * 3 + infusion + 0.75, tau * 4 - 0.3, tau * 5 - 0.5].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, concentrationBySuperposition(time, { dose, tau, infusion, cl, v }), shared, i, obsIndex, 0.09);
    });
  }
  return rows;
}

function makeVancomycinNeonateRows() {
  const rows = [];
  for (let i = 1; i <= 22; i += 1) {
    const subject = `VNEO-${String(i).padStart(3, "0")}`;
    const weight = roundTo(0.75 + ((i * 37) % 58) / 10, 0.01);
    const pma = roundTo(27 + ((i * 5) % 24), 0.1);
    const pna = 1 + ((i * 11) % 90);
    const age = roundTo(pna / 365, 0.01);
    const height = roundTo(34 + weight * 8 + (i % 4), 0.1);
    const scr = roundTo(clamp(0.25 + (50 - pma) * 0.025 + (18 - Math.min(pna, 18)) * 0.012 + (i % 3) * 0.03, 0.18, 1.6), 0.01);
    const maturation = 1 / (1 + (pma / 34.8) ** -4.53);
    const cl = roundTo(clamp(0.345 * (weight / 2.9) ** 0.75 * maturation * (1 / scr) ** 0.267 * residualFactor(i, 1, 0.1), 0.015, 1.6), 0.001);
    const v = roundTo(clamp(0.72 * weight * residualFactor(i, 2, 0.08), 0.3, 9), 0.01);
    const tau = pma < 30 || scr > 1.1 ? 24 : pma < 36 ? 18 : 12;
    const infusion = 1;
    const dose = roundTo(weight * (pma < 34 ? 12.5 : 15), 1);
    const shared = {
      weight,
      age,
      height,
      scr,
      pma,
      pna,
      route: "IV infusion",
      infusion,
      assay: "neonatal vancomycin immunoassay",
      matrix: "serum",
      micSource: "assumed MIC 1 mg/L; neonatal protocol review required",
    };
    addDoseSeries(rows, subject, { dose, tau, infusion, count: 5, shared });
    [tau + infusion + 1, tau * 2 - 0.25, tau * 3 + infusion + 1.5, tau * 4 - 0.2].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, concentrationBySuperposition(time, { dose, tau, infusion, cl, v }), shared, i, obsIndex, 0.11);
    });
  }
  return rows;
}

function makeGentamicinNeonateRows() {
  const rows = [];
  for (let i = 1; i <= 24; i += 1) {
    const subject = `GNEO-${String(i).padStart(3, "0")}`;
    const weight = roundTo(0.9 + ((i * 29) % 52) / 10, 0.01);
    const pma = roundTo(28 + ((i * 4) % 28), 0.1);
    const pna = 1 + ((i * 13) % 120);
    const scr = roundTo(clamp(0.25 + (48 - pma) * 0.018 + (i % 5) * 0.03, 0.15, 1.4), 0.01);
    const maturation = clamp((pma / 40) ** 1.5 * (1 + Math.min(pna, 60) / 180) * (0.6 / scr) ** 0.25, 0.25, 2.2);
    const params = {
      cl: roundTo(clamp(6.2 * (weight / 70) ** 0.75 * maturation * residualFactor(i, 1, 0.12), 0.015, 2.2), 0.001),
      v: roundTo(clamp(26.5 * (weight / 70) * residualFactor(i, 2, 0.08), 0.2, 14), 0.01),
      q: roundTo(clamp(2.2 * (weight / 70) ** 0.75, 0.01, 1.5), 0.001),
      vp: roundTo(clamp(21.2 * (weight / 70), 0.15, 12), 0.01),
    };
    const tau = pma < 32 || scr > 0.9 ? 48 : pma < 38 ? 36 : 24;
    const infusion = 0.5;
    const dose = roundTo(weight * (pma < 34 ? 4 : 5), 0.1);
    const shared = {
      weight,
      age: roundTo(pna / 365, 0.01),
      scr,
      pma,
      pna,
      route: "IV infusion",
      infusion,
      assay: "gentamicin immunoassay",
      matrix: "serum",
      micSource: "assumed MIC 1 mg/L for teaching",
    };
    const doseEvents = addDoseSeries(rows, subject, { dose, tau, infusion, count: 4, shared });
    [0.75, 6 + (i % 5), tau - 0.5, tau + 0.75, tau * 2 - 0.5].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, predictTwoCompartmentInfusion(time, params, doseEvents), shared, i, obsIndex, 0.12);
    });
  }
  return rows;
}

function makeAmikacinIcuRows() {
  const rows = [];
  for (let i = 1; i <= 24; i += 1) {
    const subject = `AICU-${String(i).padStart(3, "0")}`;
    const age = 19 + ((i * 6) % 68);
    const weight = roundTo(45 + ((i * 17) % 75), 0.1);
    const height = 150 + ((i * 7) % 40);
    const crcl = roundTo(clamp(12 + ((i * 23) % 138), 8, 160), 0.1);
    const scr = roundTo(clamp(0.55 + 90 / Math.max(crcl, 12), 0.5, 5.5), 0.01);
    const tau = crcl < 25 ? 48 : crcl < 55 ? 36 : 24;
    const infusion = 1;
    const dose = Math.round(weight * (crcl > 90 ? 25 : crcl > 45 ? 20 : 15) / 50) * 50;
    const params = {
      cl: roundTo(clamp(0.055 * crcl * (weight / 75) ** 0.2 * residualFactor(i, 1, 0.15), 0.08, 11), 0.01),
      v: roundTo(clamp(0.28 * weight * residualFactor(i, 2, 0.1), 8, 45), 0.1),
      q: roundTo(clamp(0.035 * crcl, 0.05, 7), 0.01),
      vp: roundTo(clamp(0.18 * weight, 5, 35), 0.1),
    };
    const shared = {
      weight,
      age,
      height,
      crcl,
      scr,
      bsa: bsaFromWeightHeight(weight, height),
      albumin: roundTo(1.8 + ((i * 5) % 22) / 10, 0.1),
      route: "IV infusion",
      infusion,
      assay: "amikacin immunoassay",
      matrix: "serum",
      micSource: i % 3 === 0 ? "isolate MIC 8 mg/L" : "assumed MIC 4 mg/L",
    };
    const doseEvents = addDoseSeries(rows, subject, { dose, tau, infusion, count: 4, shared });
    [1.5, 6 + (i % 4), 12, tau - 0.5, tau + 1.5].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, predictTwoCompartmentInfusion(time, params, doseEvents), shared, i, obsIndex, 0.1);
    });
  }
  return rows;
}

function makeBetaLactamCritIllRows() {
  const rows = [];
  for (let i = 1; i <= 20; i += 1) {
    const subject = `BLAC-${String(i).padStart(3, "0")}`;
    const age = 22 + ((i * 7) % 62);
    const weight = roundTo(48 + ((i * 13) % 70), 0.1);
    const height = 152 + ((i * 6) % 38);
    const crcl = roundTo(clamp(18 + ((i * 31) % 165), 8, 190), 0.1);
    const albumin = roundTo(1.7 + ((i * 4) % 22) / 10, 0.1);
    const tau = crcl > 130 ? 6 : crcl < 35 ? 12 : 8;
    const infusion = crcl > 120 ? 4 : 3;
    const dose = crcl > 130 ? 2000 : crcl < 35 ? 1000 : 2000;
    const cl = roundTo(clamp(0.06 * crcl * residualFactor(i, 1, 0.18), 0.5, 16), 0.01);
    const v = roundTo(clamp(0.32 * weight * (albumin < 2.5 ? 1.25 : 1) * residualFactor(i, 2, 0.08), 10, 55), 0.1);
    const shared = {
      weight,
      age,
      height,
      crcl,
      scr: roundTo(clamp(0.5 + 80 / Math.max(crcl, 10), 0.45, 6), 0.01),
      albumin,
      bsa: bsaFromWeightHeight(weight, height),
      route: "extended IV infusion",
      infusion,
      assay: "beta-lactam LC-MS/MS",
      matrix: "plasma",
      micSource: i % 4 === 0 ? "isolate MIC 8 mg/L" : "assumed MIC 4 mg/L",
    };
    addDoseSeries(rows, subject, { dose, tau, infusion, count: 6, shared });
    [infusion - 0.1, tau / 2, tau - 0.25, tau * 2 + infusion - 0.1, tau * 3 - 0.25].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, concentrationBySuperposition(time, { dose, tau, infusion, cl, v }), shared, i, obsIndex, 0.12);
    });
  }
  return rows;
}

function makeTacrolimusTransplantRows() {
  const rows = [];
  for (let i = 1; i <= 24; i += 1) {
    const subject = `TAC-${String(i).padStart(3, "0")}`;
    const age = 20 + ((i * 5) % 58);
    const weight = roundTo(48 + ((i * 11) % 65), 0.1);
    const height = 150 + ((i * 7) % 42);
    const hct = roundTo(26 + ((i * 3) % 22), 0.1);
    const albumin = roundTo(2.5 + ((i * 5) % 20) / 10, 0.1);
    const cyp3a5 = i % 5 === 0 ? "extensive" : i % 3 === 0 ? "intermediate" : "poor";
    const bsa = bsaFromWeightHeight(weight, height);
    const cl = roundTo(clamp((cyp3a5 === "extensive" ? 45 : cyp3a5 === "intermediate" ? 29.5 : 19.8) * (bsa / 1.8) ** 0.75 * (40 / hct) ** 0.4 * (age / 50) ** -0.15 * residualFactor(i, 1, 0.15), 5, 75) / 1000, 0.0001);
    const v = roundTo(clamp(690 * (bsa / 1.8) * residualFactor(i, 2, 0.12), 180, 1800) / 1000, 0.001);
    const ka = 3.6;
    const dose = cyp3a5 === "extensive" ? 6 : cyp3a5 === "intermediate" ? 4 : 3;
    const tau = 12;
    const shared = {
      weight,
      age,
      height,
      crcl: roundTo(35 + ((i * 17) % 85), 0.1),
      hematocrit: hct,
      albumin,
      bsa,
      cyp3a5,
      route: "oral immediate release",
      infusion: 0,
      assay: i % 4 === 0 ? "LC-MS/MS tacrolimus whole blood" : "tacrolimus immunoassay whole blood",
      matrix: "whole blood",
    };
    addOralDoseSeries(rows, subject, { dose, tau, count: 8, shared });
    [12, 13.5, 24, 36, 48, 72, 96].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, oralRepeatedConcentration(time, { dose, tau, cl, v, ka }), shared, i, obsIndex, 0.16);
    });
  }
  return rows;
}

function makeCyclosporineTransplantRows() {
  const rows = [];
  for (let i = 1; i <= 20; i += 1) {
    const subject = `CSA-${String(i).padStart(3, "0")}`;
    const age = 18 + ((i * 6) % 62);
    const weight = roundTo(45 + ((i * 13) % 72), 0.1);
    const height = 150 + ((i * 9) % 40);
    const hct = roundTo(28 + ((i * 4) % 20), 0.1);
    const bsa = bsaFromWeightHeight(weight, height);
    const dose = Math.round((2.5 * weight) / 25) * 25;
    const tau = 12;
    const cl = roundTo(clamp(22 * (bsa / 1.8) ** 0.75 * (40 / hct) ** 0.2 * residualFactor(i, 1, 0.18), 6, 55) / 1000, 0.0001);
    const v = roundTo(clamp(260 * (bsa / 1.8) * residualFactor(i, 2, 0.15), 80, 750) / 1000, 0.001);
    const ka = 1.1 + (i % 4) * 0.25;
    const shared = {
      weight,
      age,
      height,
      crcl: roundTo(30 + ((i * 19) % 95), 0.1),
      hematocrit: hct,
      albumin: roundTo(2.8 + ((i * 3) % 17) / 10, 0.1),
      bsa,
      route: "oral capsule",
      infusion: 0,
      assay: "cyclosporine whole-blood immunoassay",
      matrix: "whole blood",
    };
    addOralDoseSeries(rows, subject, { dose, tau, count: 7, shared });
    [12, 14, 24, 26, 36, 48, 72].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, oralRepeatedConcentration(time, { dose, tau, cl, v, ka }), shared, i, obsIndex, 0.15);
    });
  }
  return rows;
}

function makeAntiepilepticTdmRows() {
  const rows = [];
  for (let i = 1; i <= 26; i += 1) {
    const subject = `AED-${String(i).padStart(3, "0")}`;
    const age = 6 + ((i * 4) % 72);
    const weight = roundTo(18 + ((i * 9) % 82), 0.1);
    const height = 95 + ((i * 8) % 95);
    const albumin = roundTo(2.4 + ((i * 5) % 22) / 10, 0.1);
    const dose = Math.round(weight * (12 + (i % 5) * 2) / 50) * 50;
    const tau = i % 3 === 0 ? 8 : 12;
    const cl = roundTo(clamp(2.4 * (weight / 70) ** 0.75 * (age < 12 ? 1.35 : 1) * (albumin < 3 ? 1.15 : 1) * residualFactor(i, 1, 0.18), 0.4, 8), 0.01);
    const v = roundTo(clamp(0.65 * weight * residualFactor(i, 2, 0.12), 8, 85), 0.1);
    const ka = 0.7 + (i % 4) * 0.18;
    const shared = {
      weight,
      age,
      height,
      crcl: roundTo(45 + ((i * 11) % 100), 0.1),
      albumin,
      bsa: bsaFromWeightHeight(weight, height),
      route: "oral tablet/suspension",
      infusion: 0,
      assay: i % 2 === 0 ? "antiepileptic LC-MS/MS panel" : "clinical immunoassay",
      matrix: "serum",
    };
    addOralDoseSeries(rows, subject, { dose, tau, count: 8, shared });
    [tau - 0.25, tau + 2, tau * 2 - 0.25, tau * 3 - 0.5, tau * 4 + 1, tau * 5 - 0.5].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, oralRepeatedConcentration(time, { dose, tau, cl, v, ka }), shared, i, obsIndex, 0.14);
    });
  }
  return rows;
}

function makeBusulfanPediatricRows() {
  const rows = [];
  for (let i = 1; i <= 24; i += 1) {
    const subject = `BUS-${String(i).padStart(3, "0")}`;
    const age = roundTo(0.4 + ((i * 7) % 170) / 10, 0.1);
    const weight = roundTo(5 + ((i * 6) % 55), 0.1);
    const height = roundTo(58 + weight * 2 + ((i * 3) % 28), 0.1);
    const bsa = bsaFromWeightHeight(weight, height);
    const infusion = 2;
    const tau = 6;
    const dose = roundTo(100 * bsa, 1);
    const infantFactor = age <= 1 ? 0.78 : age <= 3 ? 1.08 : 1;
    const cl = roundTo(clamp(5.47 * bsa * infantFactor * residualFactor(i, 1, 0.12), 0.25, 18), 0.01);
    const v = roundTo(clamp(0.65 * weight * residualFactor(i, 2, 0.1), 1.5, 60), 0.1);
    const shared = {
      weight,
      age,
      height,
      bsa,
      albumin: roundTo(2.8 + ((i * 5) % 18) / 10, 0.1),
      route: "IV infusion",
      infusion,
      assay: "busulfan GC/MS or LC-MS/MS",
      matrix: "plasma",
    };
    addDoseSeries(rows, subject, { dose, tau, infusion, count: 5, shared });
    [2.1, 2.5, 3, 4, 5, 6, 8].forEach((time, obsIndex) => {
      addObservation(rows, subject, time, concentrationBySuperposition(time, { dose, tau, infusion, cl, v }), shared, i, obsIndex, 0.1);
    });
  }
  return rows;
}

function makePreclinicalAllometryRows() {
  const rows = [];
  const species = [
    ["mouse", 0.022, 0.08, 0.018],
    ["rat", 0.25, 0.42, 0.09],
    ["rabbit", 2.2, 1.8, 0.75],
    ["dog", 10, 5.2, 3.5],
    ["monkey", 4.5, 2.8, 1.7],
  ];
  species.forEach(([speciesName, typicalWeight, clRef, vRef], speciesIndex) => {
    for (let i = 1; i <= 8; i += 1) {
      const subject = `${speciesName.toUpperCase().slice(0, 3)}-${String(i).padStart(3, "0")}`;
      const weight = roundTo(typicalWeight * residualFactor(i, speciesIndex + 1, 0.22), typicalWeight < 0.1 ? 0.001 : 0.01);
      const doseMgKg = 10;
      const dose = roundTo(doseMgKg * weight, weight < 0.1 ? 0.001 : 0.01);
      const cl = roundTo(clRef * (weight / typicalWeight) ** 0.75 * residualFactor(i, 2, 0.12), 0.001);
      const v = roundTo(vRef * (weight / typicalWeight) * residualFactor(i, 3, 0.1), 0.001);
      const shared = {
        weight,
        route: "IV bolus",
        infusion: 0,
        assay: "validated LC-MS/MS preclinical assay",
        matrix: "plasma",
        micSource: speciesName,
      };
      rows.push({
        subject,
        time: 0,
        concentration: "",
        dose,
        evid: 1,
        actualOffsetMinutes: 0,
        ...shared,
      });
      [0.083, 0.25, 0.5, 1, 2, 4, 8, 12, 24].forEach((time, obsIndex) => {
        addObservation(rows, subject, time, (dose / v) * Math.exp(-(cl / v) * time) * 1000, shared, i + speciesIndex * 10, obsIndex, 0.1);
      });
    }
  });
  return rows;
}

function addDoseSeries(rows, subject, { dose, tau, infusion, count, shared }) {
  const events = [];
  for (let doseIndex = 0; doseIndex < count; doseIndex += 1) {
    const event = {
      subject,
      time: roundTo(tau * doseIndex, 0.01),
      concentration: "",
      dose,
      evid: 1,
      actualOffsetMinutes: doseIndex % 2 === 0 ? 0 : 3,
      ...shared,
    };
    rows.push(event);
    events.push({ time: event.time, dose, infusion });
  }
  return events;
}

function addOralDoseSeries(rows, subject, { dose, tau, count, shared }) {
  for (let doseIndex = 0; doseIndex < count; doseIndex += 1) {
    rows.push({
      subject,
      time: roundTo(tau * doseIndex, 0.01),
      concentration: "",
      dose,
      evid: 1,
      actualOffsetMinutes: doseIndex % 2 === 0 ? 0 : 5,
      ...shared,
    });
  }
}

function addObservation(rows, subject, time, concentration, shared, subjectIndex, obsIndex, residualScale) {
  const rounded = roundTo(
    Math.max(0.00001, concentration * residualFactor(subjectIndex, obsIndex + 3, residualScale)),
    concentration > 100 ? 1 : concentration > 10 ? 0.1 : concentration > 1 ? 0.01 : concentration > 0.1 ? 0.001 : 0.0001
  );
  rows.push({
    subject,
    time: roundTo(time, 0.01),
    concentration: rounded,
    dose: 0,
    evid: 0,
    actualOffsetMinutes: ((subjectIndex + obsIndex) % 5 - 2) * 4,
    ...shared,
  });
}

function oralRepeatedConcentration(time, { dose, tau, cl, v, ka }) {
  const k = cl / v;
  let concentration = 0;
  for (let doseTime = 0; doseTime <= time; doseTime += tau) {
    const dt = time - doseTime;
    if (dt < 0) continue;
    concentration += Math.abs(ka - k) < 0.000001
      ? (dose / v) * k * dt * Math.exp(-k * dt)
      : (dose * ka / (v * (ka - k))) * (Math.exp(-k * dt) - Math.exp(-ka * dt));
  }
  return concentration;
}

function residualFactor(subjectIndex, obsIndex, scale = 0.1) {
  return 1 + ((((subjectIndex * 17 + obsIndex * 11) % 17) - 8) / 8) * scale;
}

function bsaFromWeightHeight(weight, height) {
  return roundTo(Math.sqrt((weight * height) / 3600), 0.01);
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
    peakTarget: [16, 20],
    troughMax: 1,
    guidance: "Gentamicin extended-interval default: target concentration-dependent killing with Cmax/MIC around 8-10. The Hartford-style nomogram is an interval screening tool for eligible patients after a 7 mg/kg dose.",
  },
  tobramycin: {
    label: "Tobramycin",
    nomogram: "hartford",
    doseMgKg: 7,
    defaultMic: 1,
    peakTarget: [16, 20],
    troughMax: 1,
    guidance: "Tobramycin extended-interval default: target concentration-dependent killing with Cmax/MIC around 8-10. The Hartford-style nomogram is an interval screening tool for eligible patients after a 7 mg/kg dose.",
  },
  amikacin: {
    label: "Amikacin",
    nomogram: "amikacin-barnes",
    doseMgKg: 15,
    defaultMic: 8,
    peakTarget: [48, 64],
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
  loadThemeMode();
  bindEvents();
  loadProfiles();
  loadCustomBayesianModels();
  populatePopulationTemplateSelect();
  loadAdminSettings();
  loadAntimicrobialNotes();
  initializeStatsSelectors();
  loadDemoData();
  runAnalysis();
  loadBeDemo();
  renderModelLibrary();
  runValidationChecks(false);
});

function loadThemeMode() {
  const stored = localStorage.getItem("kineticRxThemeMode") || "classic";
  applyThemeMode(stored, false);
}

function applyThemeMode(mode, persist = false) {
  const normalized = mode === "clinical" ? "clinical" : "classic";
  document.body.classList.toggle("theme-clinical", normalized === "clinical");
  document.body.classList.toggle("theme-classic", normalized !== "clinical");
  if (els.themeMode) els.themeMode.value = normalized;
  if (persist) localStorage.setItem("kineticRxThemeMode", normalized);
  if (window.Plotly) resizeVisiblePlots();
}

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
  els.antiAdvice = document.getElementById("anti-advice-card");
  els.antiReferenceBody = document.getElementById("anti-reference-body");
  els.antiPkSummary = document.getElementById("anti-pk-summary");
  els.antiVancoSummary = document.getElementById("anti-vanco-summary");
  els.antiNoteList = document.getElementById("anti-note-list");
  els.antiNoteInput = document.getElementById("anti-note-input");
  els.aminoPanel = document.getElementById("amino-nomogram-panel");
  els.aminoResults = document.getElementById("amino-nomogram-results");
  els.aminoChart = document.getElementById("amino-nomogram-chart");
  els.statsSummary = document.getElementById("stats-summary");
  els.statsTest = document.getElementById("stats-test");
  els.statsHistogram = document.getElementById("stats-histogram");
  els.statsWaterfall = document.getElementById("stats-waterfall");
  els.statsScatter = document.getElementById("stats-scatter");
  els.statsHeatmap = document.getElementById("stats-heatmap");
  els.statsOutliers = document.getElementById("stats-outliers");
  els.statsCovariateBody = document.getElementById("stats-covariate-body");
  els.covariate3d = document.getElementById("covariate-3d");
  els.validationSummary = document.getElementById("validation-summary");
  els.validationBody = document.getElementById("validation-body");
  els.validationNotes = document.getElementById("validation-notes");
  els.adminReadiness = document.getElementById("admin-readiness");
  els.subjectSelect = document.getElementById("subject-select");
  els.bayesSubject = document.getElementById("bayes-subject");
  els.bayesPopulationTemplate = document.getElementById("bayes-pop-template");
  els.customModelSelect = document.getElementById("custom-model-select");
  els.pkChart = document.getElementById("pk-chart");
  els.bayesChart = document.getElementById("bayes-chart");
  els.reportOutput = document.getElementById("report-output");
  els.analysisIntent = document.getElementById("analysis-intent");
  els.themeMode = document.getElementById("theme-mode");
  els.workflowCommandCenter = document.getElementById("workflow-command-center");
  els.clinicalWorkflowPanel = document.getElementById("clinical-workflow-panel");
  els.bayesDiagnostics = document.getElementById("bayes-diagnostics");
}

function bindEvents() {
  document.querySelectorAll(".menu-item").forEach((button) => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });
  els.themeMode?.addEventListener("change", () => {
    applyThemeMode(els.themeMode.value, true);
    setStatus(`Visual mode: ${els.themeMode.value === "clinical" ? "Clinical" : "Classic"}`);
  });
  els.workflowCommandCenter?.addEventListener("click", (event) => {
    const action = event.target.dataset.workflowAction;
    if (!action) return;
    handleWorkflowAction(action);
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
  document.getElementById("plot-subject-mode").addEventListener("change", drawObservedProfile);
  els.analysisIntent?.addEventListener("change", () => {
    renderDashboard();
    updateReport();
    setStatus(`Analysis workflow: ${analysisIntentLabel(effectiveAnalysisIntent())}`);
  });
  document.getElementById("fit-bayes").addEventListener("click", fitBayesianModel);
  document.getElementById("load-be-demo").addEventListener("click", loadBeDemo);
  document.getElementById("run-be").addEventListener("click", runBioequivalence);
  document.getElementById("render-models").addEventListener("click", renderModelLibrary);
  els.modelLibrary.addEventListener("click", (event) => {
    const templateId = event.target.dataset.loadTemplate;
    if (!templateId) return;
    showView("bayes-view");
    setValue("bayes-pop-template", templateId);
    applyPopulationTemplate();
  });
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
  document.getElementById("anti-add-note").addEventListener("click", addAntimicrobialNote);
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
  ["anti-range-low", "anti-range-high"].forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener("input", () => {
      if (state.antimicrobial) evaluateAntimicrobialRegimen(false);
      drawObservedProfile();
      redrawBayesianChart();
    });
    input.addEventListener("change", () => {
      if (state.antimicrobial) evaluateAntimicrobialRegimen(false);
      drawObservedProfile();
      redrawBayesianChart();
    });
  });
  ["therapeutic-min", "therapeutic-max"].forEach((id) => {
    const input = document.getElementById(id);
    input.addEventListener("input", () => {
      drawObservedProfile();
      redrawBayesianChart();
    });
    input.addEventListener("change", () => {
      drawObservedProfile();
      redrawBayesianChart();
    });
  });
  document.getElementById("bayes-model").addEventListener("change", applyBayesianModelDefaults);
  document.getElementById("apply-pop-template").addEventListener("click", applyPopulationTemplate);
  document.getElementById("save-custom-model").addEventListener("click", saveCustomBayesianModel);
  document.getElementById("load-custom-model").addEventListener("click", loadSelectedCustomBayesianModel);
  document.getElementById("delete-custom-model").addEventListener("click", deleteSelectedCustomBayesianModel);
  document.getElementById("apply-custom-model").addEventListener("click", applyCustomModelDraft);
  els.bayesSubject.addEventListener("change", () => setStatus(`Bayesian fit subject: ${els.bayesSubject.value === "all" ? "All analyzed subjects" : els.bayesSubject.value}`));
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
  const fields = ["weight", "age", "height", "crcl", "scr", "pma", "pna", "hematocrit", "albumin", "bsa", "cyp3a5", "route", "infusion", "assay", "matrix", "micSource"];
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
  setStatus(`${workflowLabel} loaded with historical calendar date/time values`);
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
      setValue("anti-range-low", 10);
      setValue("anti-range-high", 20);
    } else if (isAminoglycosideDrug(anti.drug)) {
      const config = aminoglycosideDrugs[anti.drug];
      setValue("anti-range-low", config.peakTarget?.[0] || 6);
      setValue("anti-range-high", config.peakTarget?.[1] || 20);
    }
    if (anti.drug === "vancomycin") {
      setValue("bayes-model", "vancomycin-infusion");
      applyBayesianModelDefaults();
    }
    const plannedStart = suggestedDemoAntimicrobialStart(anti.subject);
    if (plannedStart) {
      setValue("anti-start", plannedStart);
      const picker = document.getElementById("anti-start-picker");
      if (picker) picker.value = toDateTimeLocalInputValue(plannedStart);
    }
  }

  if (demo.bayesian) {
    if (demo.bayesian.model) setValue("bayes-model", demo.bayesian.model);
    if (demo.bayesian.template) {
      setValue("bayes-pop-template", demo.bayesian.template);
      applyPopulationTemplate();
    } else {
      state.activePopulationTemplate = null;
    }
    if (demo.bayesian.subject) state.pendingBayesSubject = demo.bayesian.subject;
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

function suggestedDemoAntimicrobialStart(subject) {
  const subjectRows = state.rows.filter((row) => String(row.subject || "1") === String(subject));
  const observations = subjectRows
    .filter((row) => Number(row.evid) !== 1)
    .map((row) => parseTimeValue(row.actualTime || row.time).dateMs)
    .filter(Number.isFinite);
  const doses = subjectRows
    .filter((row) => Number(row.evid) === 1)
    .map((row) => parseTimeValue(row.actualTime || row.time).dateMs)
    .filter(Number.isFinite);
  const anchor = observations.length
    ? Math.max(...observations)
    : doses.length
      ? Math.max(...doses)
      : Date.now();
  const nextStartMs = Math.max(anchor + 2 * MS_PER_HOUR, Date.now() + 1 * MS_PER_HOUR);
  const roundedMs = Math.ceil(nextStartMs / MS_PER_HOUR) * MS_PER_HOUR;
  return formatDateTimeLocalValue(roundedMs);
}

function demoRowsWithDateTimes(rows, name = "indomethacinIv") {
  const subjects = [...new Set(rows.map((row) => String(row.subject || "1")))];
  const nowMs = Date.now();
  const maxObservationTime = Math.max(0, ...rows
    .filter((row) => Number(row.evid) !== 1)
    .map((row) => Number(row.time))
    .filter(Number.isFinite));
  const demoEndBufferHours = subjects.length > 1 ? 24 : 6;
  const baseBySubject = new Map(subjects.map((subject, index) => [
    subject,
    nowMs - (maxObservationTime + demoEndBufferHours + index * 12) * MS_PER_HOUR,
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
  const covariateFields = new Set(["subject", "time", "concentration", "dose", "evid", "weight", "age", "height", "crcl", "scr", "pma", "pna", "hematocrit", "albumin", "bsa", "cyp3a5"]);
  const clinicalFields = new Set(["subject", "time", "actualTime", "concentration", "dose", "evid", "weight", "age", "crcl", "scr", "route", "infusion", "assay", "matrix", "micSource"]);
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
    scr: findColumn(header, ["scr", "serumcreatinine", "creatinine"]),
    pma: findColumn(header, ["pma", "postmenstrualage"]),
    pna: findColumn(header, ["pna", "postnatalage"]),
    hematocrit: findColumn(header, ["hematocrit", "hct"]),
    albumin: findColumn(header, ["albumin"]),
    bsa: findColumn(header, ["bsa", "bodysurfacearea"]),
    cyp3a5: findColumn(header, ["cyp3a5", "cyp"]),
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
      scr: valueAt(row, indices.scr, ""),
      pma: valueAt(row, indices.pma, ""),
      pna: valueAt(row, indices.pna, ""),
      hematocrit: valueAt(row, indices.hematocrit, ""),
      albumin: valueAt(row, indices.albumin, ""),
      bsa: valueAt(row, indices.bsa, ""),
      cyp3a5: valueAt(row, indices.cyp3a5, ""),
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
    if (result.ncaInterpretation?.level && result.ncaInterpretation.level !== "ok") {
      state.diagnostics.push({
        level: result.ncaInterpretation.level,
        text: `Subject ${result.subject}: ${result.ncaInterpretation.message}`,
      });
    }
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
  renderClinicalWorkflowPanel();
  renderModelLibrary();
  renderNcaResults();
  renderPkTable();
  renderPeakTable();
  renderDoseRecommendation();
  renderConversion();
  renderDiagnostics();
  renderStats();
  renderBayesResults();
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
        scr: toNumber(row.scr),
        pma: toNumber(row.pma),
        pna: toNumber(row.pna),
        hematocrit: toNumber(row.hematocrit),
        albumin: toNumber(row.albumin),
        bsa: toNumber(row.bsa),
        cyp3a5: String(row.cyp3a5 || ""),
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

  const result = {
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
  result.ncaInterpretation = assessNcaInterpretation(group, result);
  return result;
}

function assessNcaInterpretation(group, result) {
  const doseEvents = group
    .filter((row) => row.evid === 1 && Number.isFinite(row.dose) && row.dose > 0)
    .sort((a, b) => a.time - b.time);
  const repeatedDose = doseEvents.length >= 2;
  const highExtrapolation = Number.isFinite(result.percentExtrapolated) && result.percentExtrapolated > 20;
  const poorTerminalFit = Number.isFinite(result.terminalR2) && result.terminalR2 < 0.8;
  if (repeatedDose && (highExtrapolation || poorTerminalFit)) {
    return {
      grade: "Not suitable",
      level: "error",
      message: "NCA terminal estimates are not reliable for this repeated-dose TDM profile. Use the repeated-dose TDM/Bayesian PK source for CL, V, half-life, and AUC assessment.",
    };
  }
  if (repeatedDose) {
    return {
      grade: "Use caution",
      level: "warn",
      message: "Repeated-dose data detected. NCA can summarize observed exposure, but terminal half-life, AUCinf, CL/F, and Vd/F require careful protocol review.",
    };
  }
  if (highExtrapolation || poorTerminalFit) {
    return {
      grade: "Use caution",
      level: "warn",
      message: "NCA terminal phase quality is weak. Review terminal points before interpreting half-life, AUCinf, CL/F, or Vd/F.",
    };
  }
  return {
    grade: "Reasonable",
    level: "ok",
    message: "NCA appears mechanically suitable, pending protocol and assay review.",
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
  updateBayesianSubjectSelect(subjects);
}

function updateBayesianSubjectSelect(subjects = state.subjectResults.map((row) => row.subject)) {
  if (!els.bayesSubject) return;
  const current = els.bayesSubject.value || "all";
  const pending = state.pendingBayesSubject;
  els.bayesSubject.innerHTML = [
    `<option value="all">All analyzed subjects</option>`,
    ...subjects.map((subject) => `<option value="${escapeAttr(subject)}">Subject ${escapeHtml(subject)}</option>`),
  ].join("");
  if (subjects.includes(pending)) {
    els.bayesSubject.value = pending;
    state.pendingBayesSubject = "";
  } else {
    els.bayesSubject.value = current === "all" || subjects.includes(current) ? current : "all";
  }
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

function effectiveAnalysisIntent() {
  const selected = els.analysisIntent?.value || "auto";
  if (selected === "individual" || selected === "cohort") return selected;
  const subjectsWithAnalysis = state.subjectResults.length;
  const subjectsInData = new Set(getCleanData().map((row) => row.subject)).size;
  const subjectCount = Math.max(subjectsWithAnalysis, subjectsInData);
  return subjectCount <= 1 ? "individual" : "cohort";
}

function analysisIntentLabel(intent = effectiveAnalysisIntent()) {
  return intent === "cohort"
    ? "Cohort / drug analysis"
    : "Individual TDM / model fit";
}

function analysisIntentGuidance(intent = effectiveAnalysisIntent()) {
  if (intent === "cohort") {
    return "Cohort mode summarizes between-subject variability, covariate signals, and drug-level PK behavior. Use PopPK/Stats, NCA tables, outlier checks, and validation reports before drawing study-level conclusions.";
  }
  return "Individual mode focuses on a single subject's dose history, exact sample times, Bayesian MAP fit, posterior uncertainty, and dose advice against the selected model. Use cohort plots only as context.";
}

function handleWorkflowAction(action) {
  const actions = {
    individual: () => {
      setValue("analysis-intent", "individual");
      renderDashboard();
      showView("data-view");
    },
    cohort: () => {
      setValue("analysis-intent", "cohort");
      renderDashboard();
      showView("stats-view");
    },
    fit: () => showView("bayes-view"),
    anti: () => showView("anti-view"),
    models: () => showView("models-view"),
    report: () => showView("report-view"),
  };
  actions[action]?.();
}

function renderDashboard() {
  const rows = getCleanData();
  const observed = rows.filter(isObservation);
  const intent = effectiveAnalysisIntent();
  renderWorkflowCommandCenter(intent, rows, observed);
  const modelReady = modelLibrary.filter((model) => !/not implemented/i.test(model.validationStatus)).length;
  const cards = [
    ["Workflow", analysisIntentLabel(intent), intent === "cohort" ? "ok" : "warn"],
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
    { level: "ok", text: analysisIntentGuidance(intent) },
    { level: "ok", text: "Source-controlled desktop app with reproducible package-lock dependency state." },
    { level: modelReady ? "ok" : "warn", text: "Model library currently contains governed model cards; drug-specific validated Bayesian engines still require external validation." },
    { level: state.validationResults.some((row) => row.status !== "Pass") ? "warn" : "ok", text: "Internal NCA checks are available; Phoenix/Pumas/NONMEM/mrgsolve equivalence requires imported reference outputs." },
    { level: "warn", text: "Audit trails, role-based users, and electronic signatures are specified but not yet enforced." },
  ];
  els.readinessList.innerHTML = readiness.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("");
}

function renderWorkflowCommandCenter(intent, rows, observed) {
  if (!els.workflowCommandCenter) return;
  const subjectCount = new Set(rows.map((row) => row.subject)).size;
  const doseCount = rows.filter((row) => row.evid === 1).length;
  const fit = state.bayes;
  const bayesReady = fit?.fitQuality?.grade || fit?.batch;
  const tdmTone = intent === "individual" ? "active" : "";
  const cohortTone = intent === "cohort" ? "active" : "";
  els.workflowCommandCenter.innerHTML = `
    <article class="workflow-lane ${tdmTone}">
      <div class="workflow-lane-title">Patient TDM / Precision Dosing</div>
      <p>Use for one subject, exact dose history, timed levels, Bayesian MAP fit, target attainment, and a defensible clinical note.</p>
      <div class="workflow-step-row">
        ${workflowBadge("Data", doseCount && observed.length >= 2)}
        ${workflowBadge("Model", Boolean(valueOf("bayes-model")))}
        ${workflowBadge("Fit", bayesReady)}
        ${workflowBadge("Decision", state.antimicrobial)}
      </div>
      <div class="toolbar workflow-actions">
        <button type="button" data-workflow-action="individual">Use TDM Lane</button>
        <button type="button" data-workflow-action="fit">Fit Bayesian PK</button>
        <button type="button" data-workflow-action="anti">PK/PD Target</button>
      </div>
    </article>
    <article class="workflow-lane ${cohortTone}">
      <div class="workflow-lane-title">Cohort / Drug Study Analysis</div>
      <p>Use for many subjects, NCA summaries, variability, covariate screening, preclinical translation, validation appendices, and study reports.</p>
      <div class="workflow-step-row">
        ${workflowBadge("Subjects", subjectCount >= 2)}
        ${workflowBadge("NCA", state.subjectResults.length >= 2)}
        ${workflowBadge("Stats", state.subjectResults.length >= 3)}
        ${workflowBadge("Report", state.validationResults.length)}
      </div>
      <div class="toolbar workflow-actions">
        <button type="button" data-workflow-action="cohort">Use Cohort Lane</button>
        <button type="button" data-workflow-action="models">Review Models</button>
        <button type="button" data-workflow-action="report">Build Report</button>
      </div>
    </article>
  `;
}

function workflowBadge(label, ready) {
  return `<span class="workflow-badge ${ready ? "ok" : "warn"}">${escapeHtml(label)}: ${ready ? "ready" : "review"}</span>`;
}

function renderModelLibrary() {
  const filter = document.getElementById("model-filter")?.value || "all";
  const models = modelLibrary.filter((model) => filter === "all" || model.area === filter);
  els.modelLibrary.innerHTML = models.map((model) => `
    <article class="model-card ${modelValidationMeta(model).className}">
      <div class="model-card-title">${escapeHtml(model.name)}</div>
      <div class="model-chip-row">
        <span>${escapeHtml(model.area)}</span>
        <span>${escapeHtml(model.drugClass)}</span>
        <span>${escapeHtml(modelValidationMeta(model).label)}</span>
        <span>${escapeHtml(modelCommercialReadiness(model))}</span>
      </div>
      <dl>
        <dt>Population</dt><dd>${escapeHtml(model.population)}</dd>
        <dt>Structure</dt><dd>${escapeHtml(model.structure)}</dd>
        <dt>Covariates</dt><dd>${escapeHtml(model.covariates.join(", "))}</dd>
        <dt>Assay</dt><dd>${escapeHtml(model.assay)}</dd>
        <dt>Residual error</dt><dd>${escapeHtml(model.residualError)}</dd>
        <dt>Targets</dt><dd>${escapeHtml(model.targets)}</dd>
        <dt>Validation</dt><dd>${escapeHtml(model.validationStatus)}</dd>
        <dt>Registry gap</dt><dd>${escapeHtml(modelRegistryGap(model))}</dd>
        <dt>Citations</dt><dd>${escapeHtml(model.citations.join("; "))}</dd>
      </dl>
      ${model.bayesTemplate ? `<div class="toolbar model-card-actions"><button type="button" data-load-template="${escapeAttr(model.bayesTemplate)}">Load Template</button></div>` : ""}
    </article>
  `).join("");
  const counts = summarizeModelValidationRegistry(models);
  const governance = [
    { level: counts.locked ? "ok" : "warn", text: `Locked/externally validated models: ${counts.locked}. Literature/prototype/framework models: ${counts.notLocked}.` },
    { level: "warn", text: "A sellable clinical library needs locked model versions, validation datasets, bias/imprecision metrics, assay scope, change-control history, and reviewer approval for each promoted model." },
    { level: "ok", text: "Every model card includes population, covariates, assay assumptions, residual error, citations, and validation status." },
    { level: "warn", text: "Cards marked prototype/framework must not be used as locked clinical models until external validation is completed." },
    { level: "warn", text: "Future model promotion should require version lock, test fixtures, reviewer signature, and change-control notes." },
  ];
  els.modelGovernance.innerHTML = `
    ${governance.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("")}
    <div class="workflow-subtitle">Promotion Criteria</div>
    <dl class="workflow-definition-list compact-definition-list">
      <dt>Teaching</dt><dd>Equations/templates are transparent but not validated for decisions.</dd>
      <dt>Research</dt><dd>Validated against local examples and suitable for exploratory analysis.</dd>
      <dt>Internal</dt><dd>Locked version, reference outputs, analyst review, and site-specific assay/data-flow validation.</dd>
      <dt>Clinical</dt><dd>External validation, institution approval, monitoring plan, audit trail, and change control.</dd>
    </dl>
  `;
}

function modelValidationMeta(model) {
  const status = String(model.validationStatus || "").toLowerCase();
  if (/externally validated|locked clinical|validated engine/.test(status) && !/not|pending|required/.test(status)) {
    return { label: "Clinical candidate", className: "model-validated" };
  }
  if (/literature-informed|local validation|protocol validation/.test(status)) {
    return { label: "Literature prior", className: "model-literature" };
  }
  if (/prototype|template/.test(status)) return { label: "Prototype", className: "model-prototype" };
  return { label: "Framework", className: "model-framework" };
}

function modelCommercialReadiness(model) {
  const meta = modelValidationMeta(model).label;
  if (meta === "Clinical candidate") return "Buyer-ready after site setup";
  if (meta === "Literature prior") return "Needs local validation";
  if (meta === "Prototype") return "Research/teaching only";
  return "Model-development scaffold";
}

function modelRegistryGap(model) {
  const gaps = [];
  if (!/bias|rmse|imprecision|validation dataset/i.test(model.validationStatus)) gaps.push("validation metrics");
  if (!/version/i.test(model.validationStatus)) gaps.push("locked version");
  if (!/review|approval|validated/i.test(model.validationStatus)) gaps.push("review signoff");
  return gaps.length ? `Add ${gaps.join(", ")} before promotion.` : "Registry metadata appears promotion-ready.";
}

function summarizeModelValidationRegistry(models) {
  return models.reduce((summary, model) => {
    const meta = modelValidationMeta(model).label;
    if (meta === "Clinical candidate") summary.locked += 1;
    else summary.notLocked += 1;
    return summary;
  }, { locked: 0, notLocked: 0 });
}

function populatePopulationTemplateSelect() {
  if (!els.bayesPopulationTemplate) return;
  els.bayesPopulationTemplate.innerHTML = [
    `<option value="">No population template</option>`,
    ...specialPopulationTemplates.map((template) => `<option value="${escapeAttr(template.id)}">${escapeHtml(template.name)}</option>`),
  ].join("");
  renderCustomModelSelect();
}

function loadCustomBayesianModels() {
  try {
    state.customBayesianModels = JSON.parse(localStorage.getItem("kineticRxCustomBayesianModels") || "[]");
  } catch {
    state.customBayesianModels = [];
  }
  renderCustomModelSelect();
}

function persistCustomBayesianModels() {
  localStorage.setItem("kineticRxCustomBayesianModels", JSON.stringify(state.customBayesianModels));
}

function renderCustomModelSelect() {
  if (!els.customModelSelect) return;
  els.customModelSelect.innerHTML = state.customBayesianModels.length
    ? state.customBayesianModels.map((model) => `<option value="${escapeAttr(model.id)}">${escapeHtml(model.name)}</option>`).join("")
    : `<option value="">No custom models saved</option>`;
}

function renderClinicalWorkflowPanel() {
  if (!els.clinicalWorkflowPanel) return;
  const selected = els.bayesSubject?.value || els.subjectSelect?.value || "all";
  const rows = getCleanData().filter((row) => selected === "all" || row.subject === selected);
  const observations = rows.filter(isObservation);
  const doses = rows.filter((row) => row.evid === 1);
  const hasDateTime = rows.some((row) => Number.isFinite(row.timestampMs));
  const covariates = ["weight", "age", "crcl", "scr"].filter((field) => rows.some((row) => Number.isFinite(row[field])));
  const fit = state.bayes;
  const fitMatches = fit?.batch || (fit?.subject && (selected === "all" || String(fit.subject) === String(selected)));
  const items = [
    { label: "Dose history", ok: doses.length > 0, detail: `${doses.length} dose event(s)` },
    { label: "TDM levels", ok: observations.length >= 2, detail: `${observations.length} measured concentration(s)` },
    { label: "Actual timing", ok: hasDateTime, detail: hasDateTime ? "calendar timestamps available" : "elapsed-time only; verify collection timing" },
    { label: "Covariates", ok: covariates.length >= 2, detail: covariates.length ? covariates.join(", ") : "none detected" },
    { label: "Model/template", ok: Boolean(valueOf("bayes-model")), detail: state.activePopulationTemplate?.name || bayesianModelLabel(valueOf("bayes-model")) },
    { label: "MAP fit", ok: fitMatches, detail: fitMatches ? bayesianFitSummaryText(fit) : "not fitted for this scope" },
    { label: "Target decision", ok: Boolean(state.antimicrobial), detail: state.antimicrobial ? targetDecisionText(state.antimicrobial) : "optional; run PK/PD target attainment" },
  ];
  const readyCount = items.filter((item) => item.ok).length;
  const tone = readyCount >= 6 ? "ok" : readyCount >= 4 ? "warn" : "error";
  els.clinicalWorkflowPanel.innerHTML = `
    <div class="workflow-card-title ${tone}">Clinical Readiness: ${readyCount}/${items.length} checks ready</div>
    <div class="clinical-checklist">
      ${items.map((item) => `
        <div class="clinical-check ${item.ok ? "ok" : "warn"}">
          <span>${item.ok ? "Ready" : "Review"}</span>
          <strong>${escapeHtml(item.label)}</strong>
          <small>${escapeHtml(item.detail)}</small>
        </div>
      `).join("")}
    </div>
  `;
}

function bayesianFitSummaryText(fit) {
  if (!fit) return "not fitted";
  if (fit.batch) return fit.fitQuality?.message || "batch fit available";
  return fit.fitQuality ? `${fit.fitQuality.grade}; MAPE ${fmt(fit.fitQuality.mape)}%` : "fit available";
}

function targetDecisionText(anti) {
  return `${anti.targetHit ? "target attained" : "target not attained"}; ${anti.troughOk ? "trough OK" : "trough high"}`;
}

function applyPopulationTemplate() {
  const template = specialPopulationTemplates.find((item) => item.id === valueOf("bayes-pop-template"));
  if (!template) {
    state.activePopulationTemplate = null;
    setStatus("No population model template selected");
    return;
  }
  const covariates = readPopulationTemplateCovariates();
  const priors = template.derive(covariates);
  applyBayesianPriorSet(priors);
  setValue("bayes-model", template.engine);
  state.activePopulationTemplate = {
    id: template.id,
    name: template.name,
    covariates,
    note: template.note,
  };
  setStatus(`${template.name} priors applied; verify covariates and validation status before fitting`);
  updateReport();
}

function readPopulationTemplateCovariates() {
  const selected = els.bayesSubject?.value || "all";
  const subjects = state.subjectResults.map((row) => row.subject);
  const subject = selected === "all" ? subjects[0] : selected;
  return readPopulationTemplateCovariatesForSubject(subject);
}

function readPopulationTemplateCovariatesForSubject(subject) {
  const rows = getCleanData().filter((row) => String(row.subject) === String(subject));
  const profile = state.profiles.find((item) => String(item.subject) === String(subject)) || {};
  const rowCovariates = {
    weight: firstFinite(rows.map((row) => row.weight)),
    age: firstFinite(rows.map((row) => row.age)),
    height: firstFinite(rows.map((row) => row.height)),
    crcl: firstFinite(rows.map((row) => row.crcl)),
    scr: firstFinite(rows.map((row) => row.scr)),
    pma: firstFinite(rows.map((row) => row.pma)),
    pna: firstFinite(rows.map((row) => row.pna)),
    hct: firstFinite(rows.map((row) => row.hematocrit)),
    albumin: firstFinite(rows.map((row) => row.albumin)),
    bsa: firstFinite(rows.map((row) => row.bsa)),
  };
  const weight = rowCovariates.weight || toNumber(profile.weight);
  const age = rowCovariates.age || toNumber(profile.age);
  const height = rowCovariates.height || toNumber(profile.height);
  const crcl = rowCovariates.crcl || toNumber(profile.crcl);
  const estimatedBsa = estimateBsa(weight, height);
  const bsa = rowCovariates.bsa || (Number.isFinite(estimatedBsa) ? estimatedBsa : readNumber("pop-bsa", NaN));
  const cyp3a5 = rows.find((row) => valuePresent(row.cyp3a5))?.cyp3a5 || valueOf("pop-cyp3a5");
  if (Number.isFinite(bsa) && String(subject) === String((els.bayesSubject?.value === "all" ? state.subjectResults[0]?.subject : els.bayesSubject?.value))) {
    setValue("pop-bsa", roundTo(bsa, 0.01));
  }
  return {
    subject,
    weight,
    age,
    height,
    crcl,
    bsa,
    scr: rowCovariates.scr || readNumber("pop-scr", 1),
    pma: rowCovariates.pma || readNumber("pop-pma", 40),
    pna: rowCovariates.pna || readNumber("pop-pna", 7),
    hct: rowCovariates.hct || readNumber("pop-hct", 40),
    albumin: rowCovariates.albumin || readNumber("pop-albumin", 3.5),
    cyp3a5,
  };
}

function firstFinite(values) {
  return values.find((value) => Number.isFinite(value));
}

function estimateBsa(weight, height) {
  if (!Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0) return NaN;
  return Math.sqrt((height * weight) / 3600);
}

function applyBayesianPriorSet(priors) {
  setValue("prior-cl", priors.cl);
  setValue("prior-cl-cv", cvToPercent(priors.clCv, 30));
  setValue("range-cl", (priors.clRange ?? 0.9) * 100);
  setValue("prior-v", priors.v);
  setValue("prior-v-cv", cvToPercent(priors.vCv, 35));
  setValue("range-v", (priors.vRange ?? 1) * 100);
  setValue("prior-ka", priors.ka ?? readNumber("prior-ka", 1.2));
  setValue("prior-ka-cv", cvToPercent(priors.kaCv, 50));
  setValue("prior-q", priors.q ?? readNumber("prior-q", 3));
  setValue("prior-q-cv", cvToPercent(priors.qCv, 45));
  setValue("range-q", (priors.qRange ?? 0.9) * 100);
  setValue("prior-vp", priors.vp ?? readNumber("prior-vp", 35));
  setValue("prior-vp-cv", cvToPercent(priors.vpCv, 45));
  setValue("range-vp", (priors.vpRange ?? 1) * 100);
  setValue("residual-cv", priors.residualCv ?? readNumber("residual-cv", 20));
}

function cvToPercent(value, fallbackPercent) {
  if (!Number.isFinite(value)) return fallbackPercent;
  return value > 1 ? value : value * 100;
}

function readCustomModelDraft() {
  return {
    id: els.customModelSelect?.value || `custom-model-${Date.now()}`,
    name: valueOf("custom-model-name") || "Custom compartment model",
    engine: valueOf("custom-model-structure"),
    assay: valueOf("custom-model-assay"),
    cl: readNumber("prior-cl", 5),
    clCv: readNumber("prior-cl-cv", 30) / 100,
    clRange: readNumber("range-cl", 80) / 100,
    v: readNumber("prior-v", 50),
    vCv: readNumber("prior-v-cv", 30) / 100,
    vRange: readNumber("range-v", 80) / 100,
    ka: readNumber("prior-ka", 1.2),
    kaCv: readNumber("prior-ka-cv", 50) / 100,
    q: readNumber("custom-model-q", readNumber("prior-q", 3)),
    qCv: readNumber("prior-q-cv", 45) / 100,
    qRange: readNumber("range-q", 90) / 100,
    vp: readNumber("custom-model-vp", readNumber("prior-vp", 35)),
    vpCv: readNumber("prior-vp-cv", 45) / 100,
    vpRange: readNumber("range-vp", 100) / 100,
    residualCv: readNumber("residual-cv", 20),
    status: valueOf("custom-model-status") || "User-defined exploratory model",
    notes: valueOf("custom-model-notes"),
  };
}

function saveCustomBayesianModel() {
  const draft = readCustomModelDraft();
  const existingIndex = state.customBayesianModels.findIndex((model) => model.id === draft.id);
  if (existingIndex >= 0) state.customBayesianModels[existingIndex] = draft;
  else state.customBayesianModels.push(draft);
  persistCustomBayesianModels();
  renderCustomModelSelect();
  els.customModelSelect.value = draft.id;
  setStatus(`Custom model saved: ${draft.name}`);
}

function loadSelectedCustomBayesianModel() {
  const model = state.customBayesianModels.find((item) => item.id === els.customModelSelect.value);
  if (!model) {
    setStatus("No custom Bayesian model selected");
    return;
  }
  setValue("custom-model-name", model.name);
  setValue("custom-model-structure", model.engine);
  setValue("custom-model-assay", model.assay);
  setValue("custom-model-q", model.q);
  setValue("custom-model-vp", model.vp);
  setValue("custom-model-status", model.status);
  setValue("custom-model-notes", model.notes);
  applyBayesianPriorSet(model);
  applyCustomModelDraft();
}

function deleteSelectedCustomBayesianModel() {
  const id = els.customModelSelect.value;
  state.customBayesianModels = state.customBayesianModels.filter((model) => model.id !== id);
  persistCustomBayesianModels();
  renderCustomModelSelect();
  setStatus("Custom model deleted");
}

function applyCustomModelDraft() {
  const model = readCustomModelDraft();
  setValue("bayes-model", model.engine);
  applyBayesianPriorSet(model);
  state.activePopulationTemplate = {
    id: model.id,
    name: model.name,
    covariates: readPopulationTemplateCovariates(),
    note: `${model.status}. ${model.notes || ""}`.trim(),
    custom: true,
  };
  setStatus(`${model.name} applied to Bayesian fitting`);
  updateReport();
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
    ["NCA suitability", summary.ncaInterpretation?.grade || "Review", summary.ncaInterpretation?.level || "warn"],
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
  const interpretations = rows.map((row) => row.ncaInterpretation).filter(Boolean);
  const errors = interpretations.filter((item) => item.level === "error").length;
  const warnings = interpretations.filter((item) => item.level === "warn").length;
  summary.ncaInterpretation = errors
    ? { grade: "Mixed/Not suitable", level: "error", message: `${errors} subject(s) have NCA patterns that are not suitable for interpretation.` }
    : warnings
      ? { grade: "Mixed caution", level: "warn", message: `${warnings} subject(s) need cautious NCA interpretation.` }
      : { grade: "Reasonable", level: "ok", message: "Cohort NCA appears mechanically suitable, pending protocol review." };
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
    setValue("anti-range-low", 10);
    setValue("anti-range-high", 20);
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
    setValue("anti-range-low", config.peakTarget?.[0] || 6);
    setValue("anti-range-high", config.peakTarget?.[1] || 20);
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
    setValue("anti-range-low", "");
    setValue("anti-range-high", "");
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
      margin: { l: 72, r: 28, t: 86, b: 74 },
      legend: {
        yanchor: "bottom",
        y: 1.03,
        xanchor: "center",
        x: 0.5,
      },
      yaxis: { range: [0, Math.max(maxY, 1)] },
      xaxis: { range: [nomogram.sampleWindow[0], nomogram.sampleWindow[1]] },
      annotations: [{
        xref: "paper",
        yref: "paper",
        x: 0.99,
        y: 0.99,
        xanchor: "right",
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
    els.antiResults.innerHTML = resultCard(["Status", "Analyze a subject first", "warn"]);
    clearCanvas(els.antiChart);
    clearAntimicrobialWorkflowPanels();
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
    els.antiResults.innerHTML = inputErrors.map((message) => resultCard(["Regimen issue", message, "error"])).join("");
    clearCanvas(els.antiChart);
    clearAntimicrobialWorkflowPanels();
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
    pk: {
      subject: pk.subject,
      cl: pk.cl,
      v: pk.v,
      source: pk.source,
    },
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
    ["Target", targetHit ? "Attained" : "Not attained", targetHit ? "ok" : "error"],
    ["Trough", troughOk ? "OK" : "High", troughOk ? "ok" : "warn"],
    ["Time to target attainment", formatTargetAttainmentTime(timeToTarget, regimenStartMs)],
    ["Unit check", unitCheck.ok ? "Compatible" : unitCheck.message],
    ["Suggested dose", recommendation],
  ];
  els.antiResults.innerHTML = cards.map(resultCard).join("");
  renderAntimicrobialWorkflowPanels({
    pk,
    dose,
    tau,
    infusion,
    mic,
    freeFraction,
    targetMetric,
    targetMin,
    targetMax,
    troughMax,
    targetHit,
    troughOk,
    recommendation,
  });
  drawAntimicrobialChart(simulated, mic, freeFraction, { pk, dose, tau, infusion });
  updateReport();
  if (updateStatus) setStatus("Antimicrobial regimen evaluated");
}

function clearAntimicrobialWorkflowPanels() {
  if (els.antiAdvice) els.antiAdvice.innerHTML = "";
  if (els.antiReferenceBody) els.antiReferenceBody.innerHTML = "";
  if (els.antiPkSummary) els.antiPkSummary.innerHTML = "";
  if (els.antiVancoSummary) els.antiVancoSummary.innerHTML = "";
  renderAntimicrobialNotes();
}

function renderAntimicrobialWorkflowPanels(settings) {
  renderAntimicrobialAdvice(settings);
  renderAntimicrobialReferenceTable(settings);
  renderAntimicrobialPkSummary(settings);
  renderVancomycinModelComparison(settings);
  renderAntimicrobialNotes();
}

function renderAntimicrobialAdvice(settings) {
  if (!els.antiAdvice) return;
  const { pk, targetHit, troughOk, recommendation, dose, tau, infusion, mic, targetMetric, targetMin, targetMax } = settings;
  const fit = antimicrobialFitSummary(pk.subject);
  const targetText = `${describeTargetMetric(targetMetric)} ${fmt(targetMin)}${Number.isFinite(targetMax) ? `-${fmt(targetMax)}` : "+"}`;
  const decision = targetHit && troughOk ? "No change advised" : "Change advised";
  const tone = targetHit && troughOk ? "ok" : "error";
  els.antiAdvice.innerHTML = `
    <div class="workflow-card-title ${tone}">${escapeHtml(decision)}</div>
    <dl class="workflow-definition-list">
      <dt>Current regimen</dt><dd>${fmt(dose)} mg every ${fmt(tau)} h as a ${fmt(infusion)} h infusion</dd>
      <dt>Dose advice</dt><dd>${escapeHtml(recommendation)}</dd>
      <dt>Target</dt><dd>${escapeHtml(targetText)} at MIC ${fmt(mic)} mg/L</dd>
      <dt>Model fit</dt><dd class="${escapeAttr(fit.level)}">${escapeHtml(fit.text)}</dd>
      <dt>PK source</dt><dd>${escapeHtml(pk.source || "NCA fallback")}</dd>
    </dl>
  `;
}

function antimicrobialFitSummary(subject) {
  const fit = state.bayes;
  if (fit?.fitQuality && fit.subject === subject) {
    return { text: `${fit.fitQuality.grade}: ${fit.fitQuality.message}`, level: fit.fitQuality.level || "" };
  }
  if (fit?.batch && fit.fitQuality) {
    return { text: `Batch Bayesian review available: ${fit.fitQuality.message}`, level: fit.fitQuality.level || "" };
  }
  return { text: "Fit not available; run Bayesian PK after levels return.", level: "warn" };
}

function renderAntimicrobialReferenceTable(settings) {
  if (!els.antiReferenceBody) return;
  els.antiReferenceBody.innerHTML = makeAntimicrobialDoseStrategies(settings).map((row) => `
    <tr class="${row.targetHit ? "strategy-ok" : "strategy-error"}">
      <td>${escapeHtml(row.label)}</td>
      <td>${formatDoseDisplay(row.dose)}</td>
      <td>${formatHoursDisplay(row.tau)}</td>
      <td>${formatHoursDisplay(row.infusion)}</td>
      <td>${formatClinicalNumber(row.metrics.auc24)}</td>
      <td>${formatClinicalNumber(row.metrics.cmax)} / ${formatClinicalNumber(row.metrics.cmin)}</td>
      <td>${row.targetHit ? "Attained" : "Not attained"}</td>
      <td>${row.troughOk ? "OK" : "High"}</td>
    </tr>
  `).join("");
}

function makeAntimicrobialDoseStrategies(settings) {
  const { pk, dose, tau, infusion, mic, freeFraction, targetMetric, targetMin, targetMax, troughMax } = settings;
  const multipliers = [
    ["-50%", 0.5],
    ["-25%", 0.75],
    ["Current", 1],
    ["+25%", 1.25],
    ["+50%", 1.5],
  ];
  return multipliers.map(([label, multiplier]) => {
    const candidateDose = Math.max(1, Math.round((dose * multiplier) / 10) * 10);
    const simulated = simulateIntermittentInfusion({ dose: candidateDose, tau, infusion, cl: pk.cl, v: pk.v, duration: Math.max(120, 96 + tau) });
    const interval = simulated.filter((point) => point.time >= 72 && point.time <= 72 + tau);
    const metrics = calculateAntimicrobialMetrics(interval, { mic, freeFraction, targetMetric, targetMin, targetMax });
    const targetHit = metrics.currentMetric >= targetMin && (!Number.isFinite(targetMax) || metrics.currentMetric <= targetMax);
    const troughOk = metrics.cmin <= troughMax;
    return { label, dose: candidateDose, tau, infusion, metrics, targetHit, troughOk };
  });
}

function formatDoseDisplay(value) {
  return Number.isFinite(value) ? `${Math.round(value).toLocaleString(undefined, { maximumFractionDigits: 0 })} mg` : "N/A";
}

function formatHoursDisplay(value) {
  return Number.isFinite(value) ? `${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2, useGrouping: false })} h` : "N/A";
}

function formatClinicalNumber(value) {
  if (!Number.isFinite(value)) return "N/A";
  if (Math.abs(value) >= 100) return value.toLocaleString(undefined, { maximumFractionDigits: 0 });
  if (Math.abs(value) >= 10) return value.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function renderAntimicrobialPkSummary(settings) {
  if (!els.antiPkSummary) return;
  const { pk, targetHit, troughOk } = settings;
  const subjectRows = getCleanData().filter((row) => row.subject === pk.subject);
  const covariateRow = subjectRows.find((row) => Number.isFinite(row.weight) || Number.isFinite(row.age) || Number.isFinite(row.crcl)) || {};
  const observedCount = subjectRows.filter(isObservation).length;
  const doseCount = subjectRows.filter((row) => row.evid === 1).length;
  els.antiPkSummary.innerHTML = `
    <div class="workflow-subtitle">Patient Descriptors & PK Estimates</div>
    <div class="anti-param-grid">
      ${resultCard(["CL", `${fmt(pk.cl)} L/h`])}
      ${resultCard(["V", `${fmt(pk.v)} L`])}
      ${resultCard(["Half-life", `${fmt(Math.log(2) / (pk.cl / pk.v))} h`])}
      ${resultCard(["Target", targetHit ? "Attained" : "Not attained", targetHit ? "ok" : "error"])}
      ${resultCard(["Trough", troughOk ? "OK" : "High", troughOk ? "ok" : "warn"])}
      ${resultCard(["Dose / levels", `${doseCount} / ${observedCount}`])}
    </div>
    <dl class="workflow-definition-list compact-definition-list">
      <dt>Weight</dt><dd>${Number.isFinite(covariateRow.weight) ? `${fmt(covariateRow.weight)} kg` : "not entered"}</dd>
      <dt>Age</dt><dd>${Number.isFinite(covariateRow.age) ? `${fmt(covariateRow.age)} years` : "not entered"}</dd>
      <dt>CrCl</dt><dd>${Number.isFinite(covariateRow.crcl) ? `${fmt(covariateRow.crcl)} mL/min` : "not entered"}</dd>
      <dt>Latest level</dt><dd>${formatLatestAntimicrobialLevel(subjectRows)}</dd>
    </dl>
  `;
}

function renderVancomycinModelComparison(settings) {
  if (!els.antiVancoSummary) return;
  if (valueOf("anti-drug") !== "vancomycin") {
    els.antiVancoSummary.innerHTML = "";
    return;
  }
  const { pk, dose, tau, infusion } = settings;
  const rows = getCleanData().filter((row) => row.subject === pk.subject);
  const covariates = antimicrobialCovariates(rows);
  const comparison = vancomycinPkModelComparison(covariates, { dose, tau, infusion, patientCl: pk.cl, patientV: pk.v });
  if (!comparison) {
    els.antiVancoSummary.innerHTML = `
      <div class="workflow-subtitle">Vancomycin Empiric Model Comparison</div>
      <div class="note-box">Enter weight, age, and CrCl to compare patient-specific TDM estimates with published empiric vancomycin CL and Vd models.</div>
    `;
    return;
  }
  els.antiVancoSummary.innerHTML = `
    <div class="workflow-subtitle">Vancomycin Empiric Model Comparison</div>
    <div class="help-text">These are population estimates for context. Patient-specific TDM or validated Bayesian fitting should override empiric models when reliable levels and dose times are available.</div>
    <div class="anti-param-grid vanco-plausibility-grid">
      ${comparison.flags.map((flag) => resultCard([flag.label, flag.value, flag.tone])).join("")}
    </div>
    <div class="table-wrap compact-wrap">
      <table class="data-table">
        <thead><tr><th>CL model</th><th>CL L/h</th><th>AUC24 at current dose</th><th>Difference vs TDM CL</th></tr></thead>
        <tbody>
          ${comparison.clearanceModels.map((model) => `
            <tr class="${Math.abs(model.diffPercent) > 30 ? "strategy-warn" : ""}">
              <td>${escapeHtml(model.name)}</td>
              <td>${fmt(model.cl)}</td>
              <td>${fmt(model.auc24)}</td>
              <td>${fmt(model.diffPercent)}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    <div class="table-wrap compact-wrap">
      <table class="data-table">
        <thead><tr><th>Vd model</th><th>Vd L</th><th>Vd L/kg</th><th>Difference vs TDM V</th></tr></thead>
        <tbody>
          ${comparison.volumeModels.map((model) => `
            <tr class="${Math.abs(model.diffPercent) > 40 ? "strategy-warn" : ""}">
              <td>${escapeHtml(model.name)}</td>
              <td>${fmt(model.v)}</td>
              <td>${fmt(model.lPerKg)}</td>
              <td>${fmt(model.diffPercent)}%</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
    <div class="diagnostics-list compact-diagnostics">
      ${comparison.notes.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("")}
    </div>
  `;
}

function antimicrobialCovariates(rows) {
  const first = rows.find((row) => [row.weight, row.age, row.crcl, row.scr].some(Number.isFinite)) || {};
  return {
    weight: firstFinite(rows.map((row) => row.weight)) || first.weight,
    age: firstFinite(rows.map((row) => row.age)) || first.age,
    crcl: firstFinite(rows.map((row) => row.crcl)) || first.crcl,
    scr: firstFinite(rows.map((row) => row.scr)) || first.scr,
  };
}

function vancomycinPkModelComparison(covariates, settings) {
  const { weight, age, crcl } = covariates;
  const { dose, tau, infusion, patientCl, patientV } = settings;
  if (![weight, age, crcl, dose, tau, infusion, patientCl, patientV].every(Number.isFinite) || weight <= 0 || crcl <= 0 || tau <= 0) return null;
  const dailyDose = dose * (24 / tau);
  const clearanceModels = [
    ["Patient-specific TDM", patientCl],
    ["VancoPK 0.75*CrCl+4", 0.06 * (0.75 * crcl + 4)],
    ["Matzke 0.689*CrCl+3.66", 0.06 * (0.689 * crcl + 3.66)],
    ["Ambrose CrCl", 0.06 * crcl],
    ["Birt 0.674*CrCl+13.45", 0.06 * (0.674 * crcl + 13.45)],
    ["Buelga 1.08*CrCl", 0.06 * (1.08 * crcl)],
    ["Burton revised 0.80*CrCl", 0.06 * (0.8 * crcl)],
  ].map(([name, cl]) => ({
    name,
    cl,
    auc24: cl > 0 ? dailyDose / cl : NaN,
    diffPercent: patientCl > 0 ? ((cl - patientCl) / patientCl) * 100 : NaN,
  }));
  const volumeModels = [
    ["Patient-specific TDM", patientV],
    ["VancoPK 0.29*age+0.33*ABW+11", 0.29 * age + 0.33 * weight + 11],
    ["Birt 0.54 L/kg", 0.54 * weight],
    ["Winter 0.70 L/kg", 0.7 * weight],
    ["Tanaka 0.864 L/kg", 0.864 * weight],
  ].map(([name, v]) => ({
    name,
    v,
    lPerKg: v / weight,
    diffPercent: patientV > 0 ? ((v - patientV) / patientV) * 100 : NaN,
  }));
  const patientAuc24 = dailyDose / patientCl;
  const patientVPerKg = patientV / weight;
  const doseMgKg = dose / weight;
  const infusionRate = dose / infusion;
  const flags = [
    ["TDM CL", `${fmt(patientCl)} L/h`, patientCl >= 0.5 && patientCl <= 12 ? "ok" : "warn"],
    ["TDM Vd", `${fmt(patientV)} L (${fmt(patientVPerKg)} L/kg)`, patientV >= 25 && patientV <= 130 && patientVPerKg >= 0.5 && patientVPerKg <= 1 ? "ok" : "warn"],
    ["AUC24", fmt(patientAuc24), patientAuc24 >= 400 && patientAuc24 <= 600 ? "ok" : patientAuc24 > 650 ? "error" : "warn"],
    ["Dose intensity", `${fmt(doseMgKg)} mg/kg/dose`, doseMgKg <= 20 && dose <= 2000 ? "ok" : "warn"],
    ["Infusion rate", `${fmt(infusionRate)} mg/h`, infusionRate <= 1000 ? "ok" : "warn"],
    ["Population CL spread", `${fmt(range(clearanceModels.slice(1).map((model) => model.cl))[0])}-${fmt(range(clearanceModels.slice(1).map((model) => model.cl))[1])} L/h`, "warn"],
  ].map(([label, value, tone]) => ({ label, value, tone }));
  const notes = [
    {
      level: "warn",
      text: "CrCl-based vancomycin CL models can disagree substantially; levels remain important because renal function explains only part of vancomycin clearance variability.",
    },
  ];
  if (patientVPerKg > 1 || patientV > 130) {
    notes.push({ level: "warn", text: `Patient-specific Vd is high (${fmt(patientVPerKg)} L/kg). Review level timing, distribution phase, edema/critical illness, obesity, and whether the first level is a true post-distribution peak.` });
  }
  if (patientAuc24 > 650) notes.push({ level: "error", text: "Predicted AUC24 exceeds 650, a range associated with higher nephrotoxicity risk in many vancomycin reviews." });
  if (doseMgKg > 20 || dose > 1500) notes.push({ level: "warn", text: "Large vancomycin doses can produce deceptively acceptable troughs while AUC is high; interpret trough and AUC together." });
  if (infusionRate > 1000) notes.push({ level: "warn", text: "Infusion rate is above 1000 mg/h. Many protocols standardize around 750-1000 mg/h to reduce infusion reactions." });
  return { clearanceModels, volumeModels, flags, notes };
}

function range(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? [Math.min(...finite), Math.max(...finite)] : [NaN, NaN];
}

function formatLatestAntimicrobialLevel(rows) {
  const latest = rows.filter(isObservation).sort((a, b) => b.time - a.time)[0];
  if (!latest) return "no level entered";
  return `${fmt(latest.concentration)} ${valueOf("conc-units")} at ${formatAnalysisTime(latest)}`;
}

function loadAntimicrobialNotes() {
  try {
    state.antiNotes = JSON.parse(localStorage.getItem("kineticRxAntiNotes") || "[]");
  } catch {
    state.antiNotes = [];
  }
}

function persistAntimicrobialNotes() {
  localStorage.setItem("kineticRxAntiNotes", JSON.stringify(state.antiNotes));
}

function addAntimicrobialNote() {
  const text = els.antiNoteInput?.value.trim();
  if (!text) return;
  state.antiNotes.unshift({
    id: `anti-note-${Date.now()}`,
    subject: els.antiSubject?.value || "unknown",
    drug: valueOf("anti-drug"),
    text,
    savedAt: new Date().toISOString(),
  });
  els.antiNoteInput.value = "";
  persistAntimicrobialNotes();
  renderAntimicrobialNotes();
  setStatus("Antimicrobial note added");
}

function renderAntimicrobialNotes() {
  if (!els.antiNoteList) return;
  const subject = els.antiSubject?.value;
  const notes = state.antiNotes.filter((note) => !subject || note.subject === subject).slice(0, 5);
  els.antiNoteList.innerHTML = notes.length
    ? notes.map((note) => `
      <div class="workflow-note">
        <strong>${escapeHtml(note.drug)} ${escapeHtml(note.subject)}</strong>
        <span>${formatDateTime(Date.parse(note.savedAt))}</span>
        <p>${escapeHtml(note.text)}</p>
      </div>
    `).join("")
    : `<div class="workflow-note empty">No notes for this subject yet.</div>`;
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

function therapeuticConcentrationRange(source = "general") {
  if (source === "antimicrobial" || source === "bayesian") {
    const antiLow = readNumber("anti-range-low", NaN);
    const antiHigh = readNumber("anti-range-high", NaN);
    if (Number.isFinite(antiLow) && Number.isFinite(antiHigh) && antiHigh > antiLow) {
      return { low: antiLow, high: antiHigh, label: "Concentration range" };
    }
  }

  const metric = valueOf("target-metric");
  const low = readNumber("therapeutic-min", NaN);
  const high = readNumber("therapeutic-max", NaN);
  if (metric === "css" && Number.isFinite(low) && Number.isFinite(high) && high > low) {
    return { low, high, label: "Therapeutic range" };
  }
  return null;
}

function concentrationRangeShapes(range) {
  if (!range) return [];
  return [
    {
      type: "rect",
      xref: "paper",
      yref: "y",
      x0: 0,
      x1: 1,
      y0: range.low,
      y1: range.high,
      fillcolor: "rgba(0, 160, 70, 0.12)",
      line: { width: 0 },
      layer: "below",
    },
    {
      type: "line",
      xref: "paper",
      yref: "y",
      x0: 0,
      x1: 1,
      y0: range.low,
      y1: range.low,
      line: { color: "#008000", width: 2, dash: "dot" },
    },
    {
      type: "line",
      xref: "paper",
      yref: "y",
      x0: 0,
      x1: 1,
      y0: range.high,
      y1: range.high,
      line: { color: "#008000", width: 2, dash: "dot" },
    },
  ];
}

function concentrationRangeAnnotations(range) {
  if (!range) return [];
  return [
    {
      xref: "paper",
      yref: "y",
      x: 0.995,
      y: range.high,
      xanchor: "right",
      yanchor: "bottom",
      text: `${range.label} high`,
      showarrow: false,
      font: { color: "#006b2d", size: 11 },
      bgcolor: "rgba(255,255,255,0.75)",
    },
    {
      xref: "paper",
      yref: "y",
      x: 0.995,
      y: range.low,
      xanchor: "right",
      yanchor: "top",
      text: `${range.label} low`,
      showarrow: false,
      font: { color: "#006b2d", size: 11 },
      bgcolor: "rgba(255,255,255,0.75)",
    },
  ];
}

function buildAntimicrobialHistoryTraces(pk, regimenStartMs, freeFraction) {
  if (!pk || !Number.isFinite(pk.cl) || !Number.isFinite(pk.v)) return { traces: [], yValues: [], xMsValues: [] };
  const rows = getCleanData().filter((row) => row.subject === pk.subject);
  if (!rows.length) return { traces: [], yValues: [], xMsValues: [] };

  const observed = sortByTime(rows.filter((row) => isObservation(row) && Number.isFinite(row.concentration)));
  const doseEvents = sortByTime(rows.filter((row) => row.evid === 1 && Number.isFinite(row.time) && Number.isFinite(row.dose)));
  const originMs = inferTimestampOrigin(rows);
  const useDateAxis = Number.isFinite(regimenStartMs) && Number.isFinite(originMs);
  const traces = [];
  const yValues = [];
  const xMsValues = [];

  if (doseEvents.length) {
    const observedTimes = observed.map((point) => point.time).filter(Number.isFinite);
    const proposedStartTime = useDateAxis ? (regimenStartMs - originMs) / MS_PER_HOUR : NaN;
    const historyEnd = Number.isFinite(proposedStartTime)
      ? proposedStartTime
      : observedTimes.length
        ? Math.max(...observedTimes)
        : Math.max(...doseEvents.map((point) => point.time));
    const historyStart = Math.max(0, Math.min(...doseEvents.map((point) => point.time)));
    const historyDuration = historyEnd - historyStart;
    if (historyDuration > 0) {
      const step = Math.max(0.25, Math.min(1, historyDuration / 160));
      const predictedHistory = [];
      for (let time = historyStart; time <= historyEnd; time += step) {
        const concentration = concentrationFromDoseEvents(time, { cl: pk.cl, v: pk.v, doses: doseEvents });
        if (Number.isFinite(concentration)) predictedHistory.push({ time, concentration });
      }
      if (predictedHistory.length) {
        yValues.push(...predictedHistory.map((point) => point.concentration));
        if (useDateAxis) xMsValues.push(...predictedHistory.map((point) => originMs + point.time * MS_PER_HOUR));
        traces.push({
          type: "scatter",
          mode: "lines",
          name: "Previous regimen prediction",
          x: predictedHistory.map((point) => useDateAxis ? new Date(originMs + point.time * MS_PER_HOUR) : point.time),
          y: predictedHistory.map((point) => point.concentration),
          customdata: predictedHistory.map((point) => point.time),
          line: { color: "#666666", width: 2, dash: "dash" },
          hovertemplate: antimicrobialHoverTemplate("Previous regimen", useDateAxis),
        });
      }
    }
  }

  if (observed.length) {
    yValues.push(...observed.map((point) => point.concentration));
    if (useDateAxis) {
      xMsValues.push(...observed.map((point) => (
        Number.isFinite(point.timestampMs) ? point.timestampMs : originMs + point.time * MS_PER_HOUR
      )));
    }
    traces.push({
      type: "scatter",
      mode: "markers",
      name: "Observed levels",
      x: observed.map((point) => useDateAxis ? plotTimeValue(point, true, originMs) : point.time),
      y: observed.map((point) => point.concentration),
      customdata: observed.map((point) => point.time),
      marker: {
        symbol: "circle",
        size: 9,
        color: "#111111",
        line: { color: "#ffffff", width: 1 },
      },
      hovertemplate: antimicrobialHoverTemplate("Observed concentration", useDateAxis),
    });
  }

  return { traces, yValues, xMsValues };
}

function drawAntimicrobialChart(points, mic, freeFraction, options = {}) {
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
  const timeToTarget = state.antimicrobial?.timeToTarget;
  const metricLabel = describeTargetMetric(state.antimicrobial?.targetMetric || valueOf("anti-target-metric"));
  const targetMin = state.antimicrobial?.targetMin ?? readNumber("anti-target-min", NaN);
  const targetMax = state.antimicrobial?.targetMax ?? readNumber("anti-target-max", NaN);
  const targetRange = Number.isFinite(targetMax) && targetMax > 0
    ? `${fmt(targetMin)}-${fmt(targetMax)}`
    : `>=${fmt(targetMin)}`;
  const concentrationRange = therapeuticConcentrationRange("antimicrobial");
  const history = buildAntimicrobialHistoryTraces(options.pk || state.antimicrobial?.pk, regimenStartMs, freeFraction);
  const yMax = Math.max(
    freeTarget,
    concentrationRange?.high || 0,
    ...history.yValues,
    ...points.map((point) => point.concentration)
  ) * 1.18;
  const nowMs = Date.now();
  const futureMsValues = useDateAxis
    ? points.map((point) => regimenStartMs + point.time * MS_PER_HOUR)
    : [];
  const allMsValues = futureMsValues.concat(history.xMsValues || []).filter(Number.isFinite);
  const plottedMinMs = allMsValues.length ? Math.min(...allMsValues) : regimenStartMs;
  const plottedMaxMs = allMsValues.length ? Math.max(...allMsValues) : regimenStartMs + maxX * MS_PER_HOUR;
  const showNowMarker = useDateAxis
    && Number.isFinite(nowMs)
    && nowMs >= plottedMinMs - 96 * MS_PER_HOUR
    && nowMs <= plottedMaxMs + 96 * MS_PER_HOUR;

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

  const shapes = concentrationRangeShapes(concentrationRange).concat(doseBandShapes, [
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

  const annotations = concentrationRangeAnnotations(concentrationRange).concat([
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
  ]);

  if (showNowMarker) {
    const nowDate = new Date(nowMs);
    shapes.push({
      type: "line",
      xref: "x",
      yref: "paper",
      x0: nowDate,
      x1: nowDate,
      y0: 0,
      y1: 1,
      line: { color: "#404040", width: 2, dash: "dashdot" },
    });
    annotations.push({
      x: nowDate,
      y: 1,
      xref: "x",
      yref: "paper",
      yanchor: "bottom",
      text: "Now",
      showarrow: false,
      bgcolor: "#ffffff",
      bordercolor: "#404040",
      font: { color: "#404040", size: 11 },
    });
  }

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
      y: yMax * 0.9,
      text: `Target attained at ${formatTargetAttainmentTime(timeToTarget, regimenStartMs)}`,
      showarrow: true,
      arrowhead: 2,
      xanchor: "left",
      yanchor: "top",
      ax: 60,
      ay: 42,
      bgcolor: "#ffffcc",
      bordercolor: "#800080",
      font: { color: "#000000", size: 11 },
    });
  }

  const xaxisRange = showNowMarker
    ? [
      new Date(Math.min(plottedMinMs, nowMs) - 2 * MS_PER_HOUR),
      new Date(Math.max(plottedMaxMs, nowMs) + 2 * MS_PER_HOUR),
    ]
    : undefined;

  Plotly.react(target, [
    ...history.traces,
    {
      type: "scatter",
      mode: "lines",
      name: "Future total concentration",
      x: points.map((point) => antimicrobialPlotTime(point.time, regimenStartMs)),
      y: points.map((point) => point.concentration),
      customdata: points.map((point) => point.time),
      line: { color: "#000080", width: 3 },
      hovertemplate: antimicrobialHoverTemplate("Concentration", useDateAxis),
    },
    {
      type: "scatter",
      mode: "lines",
      name: "Future free concentration",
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
      margin: { l: 72, r: 34, t: 72, b: 152 },
      legend: { y: -0.46 },
      xaxis: { type: useDateAxis ? "date" : "linear", ...(xaxisRange ? { range: xaxisRange } : {}) },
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
    const first = subjectRows.find((row) => [
      row.weight,
      row.age,
      row.height,
      row.crcl,
      row.scr,
      row.pma,
      row.pna,
      row.hematocrit,
      row.albumin,
      row.bsa,
    ].some(Number.isFinite)) || {};
    const profileWeight = toNumber(profile?.weight);
    const profileAge = toNumber(profile?.age);
    const profileHeight = toNumber(profile?.height);
    const profileCrcl = toNumber(profile?.crcl);
    const weight = Number.isFinite(first.weight) ? first.weight : profileWeight;
    const height = Number.isFinite(first.height) ? first.height : profileHeight;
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
      Weight: weight,
      Age: Number.isFinite(first.age) ? first.age : profileAge,
      Height: height,
      CrCl: Number.isFinite(first.crcl) ? first.crcl : profileCrcl,
      SCr: first.scr,
      PMA: first.pma,
      PNA: first.pna,
      Hematocrit: first.hematocrit,
      Albumin: first.albumin,
      BMI: calculateBmi(weight, height),
      BSA: Number.isFinite(first.bsa) ? first.bsa : calculateBsa(weight, height),
    };
  });
}

function calculateBmi(weightKg, heightCm) {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) return NaN;
  return weightKg / ((heightCm / 100) ** 2);
}

function calculateBsa(weightKg, heightCm) {
  if (!Number.isFinite(weightKg) || !Number.isFinite(heightCm) || weightKg <= 0 || heightCm <= 0) return NaN;
  return Math.sqrt((heightCm * weightKg) / 3600);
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
  drawStatsWaterfall(rows, param);
  drawStatsScatter(rows, xField, yField, regression);
  drawStatsCorrelationHeatmap(rows);
  renderStatsOutliers(rows, param);
  renderCovariateScreen(rows);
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

function plotAxisTitle(text) {
  return { text, standoff: 18 };
}

function plotLabelMode(count, maxLabeled = 14) {
  return count <= maxLabeled ? "markers+text" : "markers";
}

function rankedAxisTicks(count, maxTicks = 12) {
  if (count <= maxTicks) {
    const tickvals = Array.from({ length: count }, (_, index) => index + 1);
    return { tickmode: "array", tickvals, ticktext: tickvals.map(String) };
  }
  const step = Math.max(1, Math.ceil(count / maxTicks));
  const tickvals = [];
  for (let index = 1; index <= count; index += step) tickvals.push(index);
  if (tickvals[tickvals.length - 1] !== count) tickvals.push(count);
  return { tickmode: "array", tickvals, ticktext: tickvals.map(String) };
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
  const candidates = ["Weight", "CrCl", "SCr", "PMA", "PNA", "Age", "Height", "Hematocrit", "Albumin", "BMI", "BSA", "AUC last", "Cmax", "CL/F", "Vd/F", "Half-life"];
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
  const showLabels = plotRows.length <= 14;
  const traces = [{
    type: "scatter",
    mode: plotLabelMode(plotRows.length),
    name: "Subjects",
    x: xValues,
    y: plotRows.map((row) => row.y),
    text: plotRows.map((row) => row.subject),
    textposition: showLabels ? "top center" : undefined,
    marker: {
      size: plotRows.length > 40 ? 7 : 10,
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
    {
      margin: { l: 78, r: 34, t: 62, b: 92 },
      xaxis: { title: plotAxisTitle(axisTitleForStatField(xField)) },
      yaxis: { title: plotAxisTitle(axisTitleForStatField(yField)) },
    }
  ), plotlyConfig("kineticrx_correlation_plot"));
}

function drawStatsWaterfall(rows, param) {
  if (!els.statsWaterfall) return;
  const plotRows = rows
    .filter((row) => Number.isFinite(row[param]))
    .sort((a, b) => a[param] - b[param]);
  if (!window.Plotly) {
    els.statsWaterfall.innerHTML = `<div class="note-box">Plotly did not load, so the ${escapeHtml(param)} waterfall cannot be drawn.</div>`;
    return;
  }
  if (plotRows.length < 2) {
    els.statsWaterfall.innerHTML = `<div class="note-box">Need at least two numeric ${escapeHtml(param)} values for subject variability waterfall.</div>`;
    return;
  }
  const values = plotRows.map((row) => row[param]);
  const summary = summarizeValues(values);
  const ranks = plotRows.map((_, index) => index + 1);
  const percentFromMedian = values.map((value) => summary.median ? ((value - summary.median) / summary.median) * 100 : NaN);
  const ticks = rankedAxisTicks(plotRows.length);
  Plotly.react(els.statsWaterfall, [{
    type: "bar",
    name: param,
    x: ranks,
    y: values,
    marker: {
      color: values.map((value) => value >= summary.median ? "#356df3" : "#14c8b7"),
      line: { color: "#000000", width: 1 },
    },
    customdata: plotRows.map((row, index) => [row.subject, percentFromMedian[index]]),
    hovertemplate: `Rank %{x}<br>Subject %{customdata[0]}<br>${axisTitleForStatField(param)}: %{y:.4g}<br>Difference from median %{customdata[1]:.2f}%<extra></extra>`,
  }], retroPlotLayout(
    `${param} Subject Variability`,
    `Subjects ranked by ${axisTitleForStatField(param)}`,
    axisTitleForStatField(param),
    {
      margin: { l: 78, r: 28, t: 62, b: 94 },
      xaxis: {
        ...ticks,
        title: plotAxisTitle(`Subject rank, lowest to highest ${axisTitleForStatField(param)}`),
        tickangle: 0,
      },
      shapes: [{
        type: "line",
        xref: "paper",
        yref: "y",
        x0: 0,
        x1: 1,
        y0: summary.median,
        y1: summary.median,
        line: { color: "#c00000", width: 2, dash: "dash" },
      }],
      annotations: [{
        xref: "paper",
        yref: "y",
        x: 1,
        y: summary.median,
        text: `Median ${fmt(summary.median)}`,
        showarrow: false,
        xanchor: "right",
        yanchor: "bottom",
        bgcolor: "#ffffcc",
        bordercolor: "#808080",
        font: { size: 11, color: "#000000" },
      }],
    }
  ), plotlyConfig("kineticrx_subject_waterfall"));
}

function renderStatsOutliers(rows, param) {
  if (!els.statsOutliers) return;
  const values = rows.map((row) => row[param]).filter(Number.isFinite);
  if (values.length < 3) {
    els.statsOutliers.innerHTML = `<div class="diagnostic-item warn">Need at least three numeric ${escapeHtml(param)} values for outlier screening.</div>`;
    return;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 0.25);
  const median = percentile(sorted, 0.5);
  const q3 = percentile(sorted, 0.75);
  const iqr = q3 - q1;
  const mad = percentile(values.map((value) => Math.abs(value - median)).sort((a, b) => a - b), 0.5);
  const lower = q1 - 1.5 * iqr;
  const upper = q3 + 1.5 * iqr;
  const findings = rows
    .filter((row) => Number.isFinite(row[param]))
    .map((row) => {
      const modifiedZ = mad > 0 ? 0.6745 * (row[param] - median) / mad : 0;
      const iqrFlag = row[param] < lower || row[param] > upper;
      const zFlag = Math.abs(modifiedZ) > 3.5;
      return { row, modifiedZ, iqrFlag, zFlag };
    })
    .filter((item) => item.iqrFlag || item.zFlag);

  const baseline = `<div class="diagnostic-item ok">Screened ${values.length} ${escapeHtml(param)} values. Median ${fmt(median)}, IQR ${fmt(iqr)}.</div>`;
  if (!findings.length) {
    els.statsOutliers.innerHTML = `${baseline}<div class="diagnostic-item ok">No IQR or modified-z outliers detected for ${escapeHtml(param)}.</div>`;
    return;
  }
  els.statsOutliers.innerHTML = baseline + findings.map((item) => `
    <div class="diagnostic-item warn">
      Subject ${escapeHtml(item.row.subject)}: ${escapeHtml(param)} ${fmt(item.row[param])}; modified z ${fmt(item.modifiedZ)}.
      Review dose/time/BLQ handling, assay, covariates, and terminal phase selection.
    </div>
  `).join("");
}

function renderCovariateScreen(rows) {
  if (!els.statsCovariateBody) return;
  const signals = covariateScreenSignals(rows);
  els.statsCovariateBody.innerHTML = signals.length
    ? signals.slice(0, 12).map((signal) => `
      <tr class="${signal.tone === "ok" ? "strategy-ok" : signal.tone === "warn" ? "strategy-warn" : ""}">
        <td>${escapeHtml(signal.covariate)}</td>
        <td>${escapeHtml(signal.parameter)}</td>
        <td>${signal.n}</td>
        <td>${fmt(signal.r)}</td>
        <td>${Number.isFinite(signal.p) ? fmt(signal.p) : "N/A"}</td>
        <td>${Number.isFinite(signal.impactPercent) ? `${fmt(signal.impactPercent)}%` : "N/A"}</td>
        <td>${escapeHtml(signal.label)}</td>
      </tr>
    `).join("")
    : `<tr><td colspan="7">Add at least three subjects with covariates and PK parameters for screening.</td></tr>`;
}

function covariateScreenSignals(rows) {
  const signals = [];
  statsCovariateFields.forEach((covariate) => {
    statsPkParameterFields.forEach((parameter) => {
      const paired = getPairedStatRows(rows, covariate, parameter);
      if (paired.length < 3) return;
      const x = paired.map((item) => item.x);
      const y = paired.map((item) => item.y);
      const regression = linearRegression(x, y);
      const p = correlationPValue(regression.r, paired.length);
      const impactPercent = iqrImpactPercent(x, y, regression.slope);
      const magnitude = Math.abs(regression.r);
      const strong = magnitude >= 0.7 || (Number.isFinite(p) && p < 0.05 && magnitude >= 0.5);
      const moderate = magnitude >= 0.45 || Math.abs(impactPercent) >= 20;
      signals.push({
        covariate,
        parameter,
        n: paired.length,
        r: regression.r,
        p,
        impactPercent,
        label: strong ? "Strong signal" : moderate ? "Moderate signal" : "Weak/no signal",
        tone: strong ? "ok" : moderate ? "warn" : "",
      });
    });
  });
  return signals.sort((a, b) => {
    const aScore = Math.abs(a.r || 0) + Math.abs(a.impactPercent || 0) / 100;
    const bScore = Math.abs(b.r || 0) + Math.abs(b.impactPercent || 0) / 100;
    return bScore - aScore;
  });
}

function iqrImpactPercent(x, y, slope) {
  if (!Number.isFinite(slope)) return NaN;
  const sortedX = [...x].sort((a, b) => a - b);
  const sortedY = [...y].sort((a, b) => a - b);
  const iqrX = percentile(sortedX, 0.75) - percentile(sortedX, 0.25);
  const medianY = percentile(sortedY, 0.5);
  if (!Number.isFinite(iqrX) || !Number.isFinite(medianY) || medianY === 0) return NaN;
  return (slope * iqrX / medianY) * 100;
}

function drawStatsCorrelationHeatmap(rows) {
  if (!els.statsHeatmap) return;
  if (!window.Plotly) {
    els.statsHeatmap.innerHTML = `<div class="note-box">Plotly did not load, so the covariate heatmap cannot be drawn.</div>`;
    return;
  }
  const fields = [...statsCovariateFields, ...statsPkParameterFields];
  const usable = fields.filter((field) => rows.filter((row) => Number.isFinite(row[field])).length >= 3);
  if (usable.length < 2) {
    els.statsHeatmap.innerHTML = `<div class="note-box">Need at least two numeric fields with three subjects for the correlation heatmap.</div>`;
    return;
  }
  const z = usable.map((yField) => usable.map((xField) => {
    const paired = getPairedStatRows(rows, xField, yField);
    if (paired.length < 3) return NaN;
    return linearRegression(paired.map((row) => row.x), paired.map((row) => row.y)).r;
  }));
  Plotly.react(els.statsHeatmap, [{
    type: "heatmap",
    x: usable,
    y: usable,
    z,
    zmin: -1,
    zmax: 1,
    colorscale: [
      [0, "#2f5bd5"],
      [0.5, "#ffffff"],
      [1, "#e3342f"],
    ],
    colorbar: { title: "r" },
    hovertemplate: "%{y} vs %{x}<br>Pearson r %{z:.3f}<extra></extra>",
  }], retroPlotLayout(
    "PK/Covariate Correlation Heatmap",
    "Field",
    "Field",
    {
      margin: { l: 110, r: 40, t: 54, b: 100 },
      xaxis: { tickangle: -35 },
      yaxis: { autorange: "reversed" },
    }
  ), plotlyConfig("kineticrx_covariate_heatmap"));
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

  const showLabels = plotRows.length <= 18;
  Plotly.react(els.covariate3d, [{
    type: "scatter3d",
    mode: showLabels ? "markers+text" : "markers",
    x: plotRows.map((row) => row[xField]),
    y: plotRows.map((row) => row[yField]),
    z: plotRows.map((row) => row[zField]),
    text: plotRows.map((row) => row.subject),
    textposition: showLabels ? "top center" : undefined,
    marker: {
      size: 6,
      color: plotRows.map((row) => row[yField]),
      colorscale: "Portland",
      line: { color: "#000000", width: 1 },
      colorbar: { title: { text: axisTitleForStatField(yField) } },
    },
    hovertemplate: `Subject %{text}<br>${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<br>${axisTitleForStatField(zField)}: %{z:.4g}<extra></extra>`,
  }], {
    title: {
      text: `3D Covariate Viewer: ${zField} by ${xField} and ${yField}`,
      font: { family: "Tahoma, Arial, sans-serif", size: 14, color: "#000080" },
      x: 0.02,
      xanchor: "left",
    },
    margin: { l: 0, r: 24, b: 0, t: 46 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    scene: {
      xaxis: { title: { text: axisTitleForStatField(xField), font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      yaxis: { title: { text: axisTitleForStatField(yField), font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      zaxis: { title: { text: axisTitleForStatField(zField), font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      camera: { eye: { x: 1.55, y: 1.45, z: 1.1 } },
    },
  }, plotlyConfig("kineticrx_3d_covariate_viewer"));
}

function fitBayesianModel(options = {}) {
  const effectiveSubject = els.bayesSubject?.value || "all";
  const model = document.getElementById("bayes-model").value;
  const clean = getCleanData();
  const priors = readBayesianPriors();

  if (effectiveSubject === "all") {
    const fits = state.subjectResults
      .map((result) => fitBayesianSubject(clean.filter((point) => point.subject === result.subject), result.subject, model, priors))
      .filter(Boolean);
    if (!fits.length) {
      if (options.auto) return;
      setStatus("All-subject Bayesian fit needs at least one subject with dose and two positive concentrations");
      return;
    }
    state.bayes = summarizeBayesianBatch(fits, model);
    renderBayesResults();
    drawBayesianBatchChart(fits, model);
    updateReport();
    setStatus(options.auto ? "Bayesian batch fit updated from edited data" : `Bayesian batch fit complete for ${fits.length} subjects`);
    return;
  }

  const subjectRows = clean
    .filter((point) => effectiveSubject === "all" || point.subject === effectiveSubject);
  const fit = fitBayesianSubject(subjectRows, effectiveSubject, model, priors);

  if (!fit) {
    if (options.auto) return;
    setStatus("Bayesian fit needs at least two positive concentrations");
    return;
  }

  state.bayes = fit;
  renderBayesResults();
  drawProfile(els.bayesChart, fit.data, fit.predictions, `Bayesian MAP fit: ${bayesianModelLabel(model)}`, subjectRows.filter((point) => point.evid === 1));
  updateReport();
  setStatus(options.auto ? "Bayesian MAP fit updated from edited data" : "Bayesian MAP fit complete");
}

function redrawBayesianChart() {
  const fit = state.bayes;
  if (!fit || !els.bayesChart) return;
  if (fit.batch) {
    drawBayesianBatchChart(fit.subjects || [], fit.model);
    return;
  }
  const subjectRows = getCleanData().filter((point) => point.subject === fit.subject);
  drawProfile(
    els.bayesChart,
    fit.data || subjectRows.filter(isObservation),
    fit.predictions,
    `Bayesian MAP fit: ${bayesianModelLabel(fit.model)}`,
    subjectRows.filter((point) => point.evid === 1)
  );
}

function readBayesianPriors() {
  return {
    cl: readNumber("prior-cl", 5),
    clCv: readNumber("prior-cl-cv", 30) / 100,
    clRange: readNumber("range-cl", 80) / 100,
    v: readNumber("prior-v", 50),
    vCv: readNumber("prior-v-cv", 30) / 100,
    vRange: readNumber("range-v", 80) / 100,
    q: readNumber("prior-q", 3),
    qCv: readNumber("prior-q-cv", 45) / 100,
    qRange: readNumber("range-q", 90) / 100,
    vp: readNumber("prior-vp", 35),
    vpCv: readNumber("prior-vp-cv", 45) / 100,
    vpRange: readNumber("range-vp", 100) / 100,
    ka: readNumber("prior-ka", 1.2),
    kaCv: readNumber("prior-ka-cv", 50) / 100,
    residualCv: readNumber("residual-cv", 20) / 100,
  };
}

function fitBayesianSubject(subjectRows, subject, model, priors) {
  const data = subjectRows
    .filter((point) => isObservation(point) && point.concentration > 0);
  if (data.length < 2) return null;
  const dose = findDose(subjectRows);
  if (dose <= 0) return null;

  const subjectPriors = subjectSpecificBayesianPriors(subject, priors);
  const regimen = buildBayesianRegimen(subjectRows, dose);
  const fit = mapGridSearch(data, dose, model, subjectPriors, regimen);
  fit.subject = subject;
  fit.data = data;
  fit.doseEvents = subjectRows.filter((point) => point.evid === 1);
  fit.fitQuality = assessBayesianFit(data, fit.predictions, subjectPriors.residualCv);
  fit.populationTemplate = state.activePopulationTemplate;
  fit.priors = subjectPriors;
  return fit;
}

function subjectSpecificBayesianPriors(subject, fallbackPriors) {
  const active = state.activePopulationTemplate;
  if (!active || active.custom) return fallbackPriors;
  const template = specialPopulationTemplates.find((item) => item.id === active.id);
  if (!template) return fallbackPriors;
  const covariates = readPopulationTemplateCovariatesForSubject(subject);
  const derived = template.derive(covariates);
  return {
    ...fallbackPriors,
    cl: derived.cl ?? fallbackPriors.cl,
    clCv: cvToFraction(derived.clCv, fallbackPriors.clCv),
    clRange: derived.clRange ?? fallbackPriors.clRange,
    v: derived.v ?? fallbackPriors.v,
    vCv: cvToFraction(derived.vCv, fallbackPriors.vCv),
    vRange: derived.vRange ?? fallbackPriors.vRange,
    q: derived.q ?? fallbackPriors.q,
    qCv: cvToFraction(derived.qCv, fallbackPriors.qCv),
    qRange: derived.qRange ?? fallbackPriors.qRange,
    vp: derived.vp ?? fallbackPriors.vp,
    vpCv: cvToFraction(derived.vpCv, fallbackPriors.vpCv),
    vpRange: derived.vpRange ?? fallbackPriors.vpRange,
    ka: derived.ka ?? fallbackPriors.ka,
    kaCv: cvToFraction(derived.kaCv, fallbackPriors.kaCv),
    residualCv: cvToFraction(derived.residualCv, fallbackPriors.residualCv),
  };
}

function cvToFraction(value, fallbackFraction) {
  if (!Number.isFinite(value)) return fallbackFraction;
  return value > 1 ? value / 100 : value;
}

function summarizeBayesianBatch(fits, model) {
  const good = fits.filter((fit) => fit.fitQuality?.grade === "Good").length;
  const intermediate = fits.filter((fit) => fit.fitQuality?.grade === "Intermediate").length;
  const poor = fits.filter((fit) => fit.fitQuality?.grade === "Poor").length;
  return {
    batch: true,
    subject: "all",
    model,
    subjects: fits,
    populationTemplate: state.activePopulationTemplate,
    cl: safeAverage(fits.map((fit) => fit.cl)),
    v: safeAverage(fits.map((fit) => fit.v)),
    q: safeAverage(fits.map((fit) => fit.q)),
    vp: safeAverage(fits.map((fit) => fit.vp)),
    k: safeAverage(fits.map((fit) => fit.k)),
    halfLife: safeAverage(fits.map((fit) => fit.halfLife)),
    score: safeAverage(fits.map((fit) => fit.score)),
    fitSummary: { good, intermediate, poor },
    fitQuality: {
      grade: poor ? "Review" : intermediate ? "Mixed" : "Good",
      level: poor ? "error" : intermediate ? "warn" : "ok",
      message: `${good} good, ${intermediate} intermediate, ${poor} poor individual fits.`,
    },
    posterior: {
      clMean: safeAverage(fits.map((fit) => fit.posterior?.clMean).filter(Number.isFinite)),
      clSd: sampleSd(fits.map((fit) => fit.cl).filter(Number.isFinite)),
      vMean: safeAverage(fits.map((fit) => fit.posterior?.vMean).filter(Number.isFinite)),
      vSd: sampleSd(fits.map((fit) => fit.v).filter(Number.isFinite)),
      qMean: safeAverage(fits.map((fit) => fit.posterior?.qMean).filter(Number.isFinite)),
      qSd: sampleSd(fits.map((fit) => fit.q).filter(Number.isFinite)),
      vpMean: safeAverage(fits.map((fit) => fit.posterior?.vpMean).filter(Number.isFinite)),
      vpSd: sampleSd(fits.map((fit) => fit.vp).filter(Number.isFinite)),
      targetAttainmentProbability: safeAverage(fits.map((fit) => fit.posterior?.targetAttainmentProbability).filter(Number.isFinite)),
    },
  };
}

function safeAverage(values) {
  const finite = values.filter(Number.isFinite);
  return finite.length ? average(finite) : NaN;
}

function drawBayesianBatchChart(fits, model) {
  clearCanvas(els.bayesChart);
  if (!window.Plotly) {
    els.bayesChart.innerHTML = `<div class="note-box">Plotly did not load. Batch Bayesian results are still shown above.</div>`;
    return;
  }
  const observed = fits.flatMap((fit) => fit.data.map((point) => ({ ...point, subject: fit.subject })));
  const predicted = fits.flatMap((fit) => fit.predictions.map((point) => ({ ...point, subject: fit.subject })));
  const observedMean = buildAverageProfile(observed, false, NaN);
  const predictedMean = buildAverageProfile(predicted, false, NaN);
  const doseEvents = summarizeDoseEvents(fits.flatMap((fit) => fit.doseEvents || []));
  const maxY = Math.max(1, ...observed.map((point) => point.concentration), ...predicted.map((point) => point.concentration));
  const traces = [
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Mean observed",
      x: observedMean.map((point) => point.elapsed),
      y: observedMean.map((point) => point.mean),
      error_y: {
        type: "data",
        array: observedMean.map((point) => point.sd),
        arrayminus: observedMean.map((point) => Math.min(point.sd, Math.max(point.mean * 0.95, 0))),
        visible: true,
        color: "#000080",
      },
      customdata: observedMean.map((point) => [point.n, point.sd]),
      line: { color: "#000080", width: 3 },
      marker: { color: "#14c8b7", size: 8, line: { color: "#000000", width: 1 } },
      hovertemplate: `Elapsed %{x:.3g} ${valueOf("time-units")}<br>Mean observed %{y:.4g} ${valueOf("conc-units")}<br>N %{customdata[0]}<br>SD %{customdata[1]:.4g}<extra></extra>`,
    },
    {
      type: "scatter",
      mode: "lines+markers",
      name: "Mean individual MAP prediction",
      x: predictedMean.map((point) => point.elapsed),
      y: predictedMean.map((point) => point.mean),
      line: { color: "#c00000", width: 3, dash: "dot" },
      marker: { color: "#c00000", size: 6 },
      hovertemplate: `Elapsed %{x:.3g} ${valueOf("time-units")}<br>Mean MAP prediction %{y:.4g} ${valueOf("conc-units")}<extra></extra>`,
    },
    {
      type: "scatter",
      mode: "markers",
      name: "Dose window",
      x: doseEvents.map((point) => point.time),
      y: doseEvents.map(() => maxY * 1.06),
      customdata: doseEvents.map((point) => [point.dose, point.infusion, point.count]),
      marker: { symbol: "triangle-down", size: 12, color: "#ffcc00", line: { color: "#000000", width: 1 } },
      hovertemplate: `Dose window<br>Elapsed %{x:.3g} ${valueOf("time-units")}<br>Mean dose %{customdata[0]:.4g} ${valueOf("dose-units")}<br>Mean infusion %{customdata[1]:.4g} ${valueOf("time-units")}<br>Events %{customdata[2]}<extra></extra>`,
    },
  ];
  Plotly.react(els.bayesChart, traces, retroPlotLayout(
    `Batch Bayesian MAP fit: ${bayesianModelLabel(model)}`,
    `Elapsed time (${valueOf("time-units")})`,
    `Concentration (${valueOf("conc-units")})`,
    { yaxis: { range: [0, maxY * 1.15] } }
  ), plotlyConfig("kineticrx_bayesian_batch_fit"));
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
  } else if (model === "custom-2comp-infusion") {
    setValue("prior-q", Math.max(readNumber("prior-q", 3), 0.1));
    setValue("prior-vp", Math.max(readNumber("prior-vp", 35), 0.1));
    setStatus("Two-compartment priors enabled; Q and Vp will be fitted with CL and V");
  } else if (model === "custom-iv-infusion") {
    setStatus("Custom one-compartment infusion model selected; verify infusion durations in dose rows");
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
  if (model === "custom-2comp-infusion") {
    return mapGridSearchTwoCompartment(data, dose, priors, regimen);
  }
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

function mapGridSearchTwoCompartment(data, dose, priors, regimen = null) {
  const coarse = [];
  const pushCandidate = (cl, v, q, vp) => {
    const params = { cl, v, q, vp };
    const predictions = data.map((point) => ({
      time: point.time,
      concentration: predictTwoCompartmentInfusion(point.time, params, regimen?.doses || []),
    }));
    const score = mapObjective(data, predictions, params, priors, "custom-2comp-infusion");
    coarse.push({ ...params, score, predictions });
  };

  makeGrid(priors.cl, priors.clRange, 9).forEach((cl) => {
    makeGrid(priors.v, priors.vRange, 9).forEach((v) => {
      makeGrid(priors.q, priors.qRange, 7).forEach((q) => {
        makeGrid(priors.vp, priors.vpRange, 7).forEach((vp) => pushCandidate(cl, v, q, vp));
      });
    });
  });

  let best = coarse.filter((candidate) => Number.isFinite(candidate.score)).sort((a, b) => a.score - b.score)[0];
  const candidates = [...coarse];
  if (!best) {
    best = { cl: priors.cl, v: priors.v, q: priors.q, vp: priors.vp, score: Infinity, predictions: [] };
  }

  makeGrid(best.cl, 0.22, 9).forEach((cl) => {
    makeGrid(best.v, 0.22, 9).forEach((v) => {
      makeGrid(best.q, 0.28, 7).forEach((q) => {
        makeGrid(best.vp, 0.28, 7).forEach((vp) => {
          const params = { cl, v, q, vp };
          const predictions = data.map((point) => ({
            time: point.time,
            concentration: predictTwoCompartmentInfusion(point.time, params, regimen?.doses || []),
          }));
          const score = mapObjective(data, predictions, params, priors, "custom-2comp-infusion");
          const candidate = { ...params, score, predictions };
          candidates.push(candidate);
          if (score < best.score) best = candidate;
        });
      });
    });
  });

  const k10 = best.cl / best.v;
  const k12 = best.q / best.v;
  const k21 = best.q / best.vp;
  const terminalRate = ((k10 + k12 + k21) - Math.sqrt(Math.max((k10 + k12 + k21) ** 2 - 4 * k10 * k21, 0))) / 2;
  const posterior = summarizePosterior(candidates, best, data, dose, "custom-2comp-infusion", regimen);
  return {
    ...best,
    k: terminalRate,
    halfLife: Math.log(2) / terminalRate,
    model: "custom-2comp-infusion",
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
  const qMean = weightedMean(sorted.map((candidate) => candidate.q ?? NaN).filter(Number.isFinite), normalizedForPresent(sorted, normalized, "q"));
  const vpMean = weightedMean(sorted.map((candidate) => candidate.vp ?? NaN).filter(Number.isFinite), normalizedForPresent(sorted, normalized, "vp"));
  const clSd = weightedSd(sorted.map((candidate) => candidate.cl), normalized, clMean);
  const vSd = weightedSd(sorted.map((candidate) => candidate.v), normalized, vMean);
  const kaSd = weightedSd(sorted.map((candidate) => candidate.ka), normalized, kaMean);
  const qSd = weightedSd(sorted.map((candidate) => candidate.q ?? NaN).filter(Number.isFinite), normalizedForPresent(sorted, normalized, "q"), qMean);
  const vpSd = weightedSd(sorted.map((candidate) => candidate.vp ?? NaN).filter(Number.isFinite), normalizedForPresent(sorted, normalized, "vp"), vpMean);
  const predictionIntervals = data.map((point) => {
    const values = sorted.map((candidate) => predictCandidateConcentration(point.time, candidate, dose, model, regimen));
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
    qMean,
    qSd,
    vpMean,
    vpSd,
    predictionIntervals,
    targetAttainmentProbability: estimatePosteriorTargetAttainment(sorted, normalized),
  };
}

function normalizedForPresent(candidates, weights, field) {
  const present = candidates
    .map((candidate, index) => ({ value: candidate[field], weight: weights[index] }))
    .filter((item) => Number.isFinite(item.value));
  const total = present.reduce((sum, item) => sum + item.weight, 0);
  return present.map((item) => item.weight / (total || 1));
}

function estimatePosteriorTargetAttainment(candidates, weights) {
  if (candidates.some((candidate) => Number.isFinite(candidate.q) || Number.isFinite(candidate.vp))) return NaN;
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
  if (model === "custom-2comp-infusion") {
    score += priorPenalty(params.q, priors.q, priors.qCv);
    score += priorPenalty(params.vp, priors.vp, priors.vpCv);
  }
  return score;
}

function priorPenalty(value, mean, cv) {
  if (![value, mean, cv].every(Number.isFinite) || value <= 0 || mean <= 0) return 0;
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
  if (model === "custom-iv-infusion") {
    return concentrationFromDoseEvents(time, { cl, v, doses: regimen?.doses || [{ time: 0, dose, infusion: readNumber("anti-infusion", 1) }] });
  }
  return (dose / v) * Math.exp(-k * time);
}

function predictCandidateConcentration(time, candidate, dose, model, regimen = null) {
  if (model === "custom-2comp-infusion") {
    return predictTwoCompartmentInfusion(time, candidate, regimen?.doses || [{ time: 0, dose, infusion: readNumber("anti-infusion", 1) }]);
  }
  return predictConcentration(time, dose, candidate.cl, candidate.v, candidate.ka, model, regimen);
}

function predictTwoCompartmentInfusion(time, params, doses) {
  if (!Number.isFinite(time) || time < 0) return NaN;
  const cl = Number(params.cl);
  const v = Number(params.v);
  const q = Number(params.q);
  const vp = Number(params.vp);
  if ([cl, v, q, vp].some((value) => !Number.isFinite(value) || value <= 0)) return NaN;
  const sortedDoses = (doses || [])
    .filter((event) => Number.isFinite(event.time) && Number.isFinite(event.dose) && event.dose > 0)
    .sort((a, b) => a.time - b.time);
  const endTime = Math.max(0, time);
  if (!sortedDoses.length || endTime === 0) return 0;

  const breakpoints = new Set([0, endTime]);
  sortedDoses.forEach((event) => {
    if (event.time >= 0 && event.time <= endTime) breakpoints.add(event.time);
    const infusionEnd = event.time + Math.max(Number(event.infusion) || 1, 0.001);
    if (infusionEnd >= 0 && infusionEnd <= endTime) breakpoints.add(infusionEnd);
  });
  const points = [...breakpoints].sort((a, b) => a - b);
  let central = 0;
  let peripheral = 0;
  let current = 0;

  for (const next of points.slice(1)) {
    const span = next - current;
    const steps = Math.max(1, Math.ceil(span / 0.05));
    const h = span / steps;
    for (let i = 0; i < steps; i += 1) {
      const t = current + i * h;
      const input = infusionRateAt(t + h / 2, sortedDoses);
      const k1 = twoCompartmentDerivative(central, peripheral, input, { cl, v, q, vp });
      const k2 = twoCompartmentDerivative(central + k1.central * h / 2, peripheral + k1.peripheral * h / 2, input, { cl, v, q, vp });
      const k3 = twoCompartmentDerivative(central + k2.central * h / 2, peripheral + k2.peripheral * h / 2, input, { cl, v, q, vp });
      const k4 = twoCompartmentDerivative(central + k3.central * h, peripheral + k3.peripheral * h, input, { cl, v, q, vp });
      central += (h / 6) * (k1.central + 2 * k2.central + 2 * k3.central + k4.central);
      peripheral += (h / 6) * (k1.peripheral + 2 * k2.peripheral + 2 * k3.peripheral + k4.peripheral);
      central = Math.max(central, 0);
      peripheral = Math.max(peripheral, 0);
    }
    current = next;
  }
  return central / v;
}

function twoCompartmentDerivative(central, peripheral, input, params) {
  const centralConc = central / params.v;
  const peripheralConc = peripheral / params.vp;
  const distribution = params.q * (centralConc - peripheralConc);
  return {
    central: input - params.cl * centralConc - distribution,
    peripheral: distribution,
  };
}

function infusionRateAt(time, doses) {
  return doses.reduce((sum, event) => {
    const infusion = Math.max(Number(event.infusion) || 1, 0.001);
    return time >= event.time && time <= event.time + infusion
      ? sum + event.dose / infusion
      : sum;
  }, 0);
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
    time: point.time,
    timestampMs: point.timestampMs,
    observed: point.concentration,
    predicted: predictions[index]?.concentration,
  })).filter((pair) => pair.observed > 0 && pair.predicted > 0 && Number.isFinite(pair.predicted));
  if (pairs.length < 2) {
    return { grade: "Insufficient", level: "warn", rmse: NaN, mape: NaN, bias: NaN, r2: NaN, message: "Need at least two predicted concentrations." };
  }
  const residuals = pairs.map((pair) => pair.predicted - pair.observed);
  const percentErrors = pairs.map((pair) => ((pair.predicted - pair.observed) / pair.observed) * 100);
  const normalizedResiduals = pairs.map((pair) => (Math.log(pair.observed) - Math.log(pair.predicted)) / Math.max(residualCv, 0.01));
  const residualRows = pairs.map((pair, index) => ({
    ...pair,
    residual: residuals[index],
    percentError: percentErrors[index],
    normalizedResidual: normalizedResiduals[index],
  }));
  const rmse = Math.sqrt(average(residuals.map((value) => value * value)));
  const mape = average(percentErrors.map(Math.abs));
  const bias = average(percentErrors);
  const maxAbsWeightedResidual = Math.max(...normalizedResiduals.map(Math.abs));
  const outlierCount = normalizedResiduals.filter((value) => Math.abs(value) > 2).length;
  const observedMean = average(pairs.map((pair) => pair.observed));
  const ssTot = pairs.reduce((sum, pair) => sum + (pair.observed - observedMean) ** 2, 0);
  const ssErr = pairs.reduce((sum, pair) => sum + (pair.observed - pair.predicted) ** 2, 0);
  const r2 = ssTot > 0 ? 1 - ssErr / ssTot : NaN;
  const expectedError = Math.max(residualCv * 100, 5);
  if (mape <= Math.max(15, expectedError * 1.2) && Math.abs(bias) <= 10 && r2 >= 0.85) {
    return { grade: "Good", level: "ok", rmse, mape, bias, r2, maxAbsWeightedResidual, outlierCount, residualRows, message: "Observed levels are close to model predictions with low bias." };
  }
  if (mape <= Math.max(30, expectedError * 2) && Math.abs(bias) <= 25 && r2 >= 0.55) {
    return { grade: "Intermediate", level: "warn", rmse, mape, bias, r2, maxAbsWeightedResidual, outlierCount, residualRows, message: "Model is directionally useful, but residual error or bias needs review." };
  }
  return { grade: "Poor", level: "error", rmse, mape, bias, r2, maxAbsWeightedResidual, outlierCount, residualRows, message: "Model predictions do not adequately describe the observed concentrations." };
}

function bayesianModelLabel(model) {
  if (model === "oral") return "Oral 1-comp";
  if (model === "vancomycin-infusion") return "Vancomycin IV infusion TDM";
  if (model === "custom-iv-infusion") return "Custom IV infusion 1-comp";
  if (model === "custom-2comp-infusion") return "Custom IV infusion 2-comp";
  return "IV bolus 1-comp";
}

function renderBayesResults() {
  const fit = state.bayes;
  renderClinicalWorkflowPanel();
  renderBayesianDiagnostics(fit);
  if (!fit) {
    els.bayesResults.innerHTML = resultCard(["Bayesian fit", "Not yet fitted", "warn"]);
    return;
  }
  const timeUnits = valueOf("time-units");
  const doseUnits = valueOf("dose-units");
  const concUnits = valueOf("conc-units");
  let cards;
  if (fit.batch) {
    const summary = fit.fitSummary || { good: 0, intermediate: 0, poor: 0 };
    cards = [
      ["Model", bayesianModelLabel(fit.model)],
      ["Template", fit.populationTemplate?.name || "None"],
      ["Subject", "All analyzed subjects"],
      ["Fit scope", "Batch individual fits", "ok"],
      ["Subjects fit", fmtInteger(fit.subjects?.length || 0)],
      ["Fit quality", fit.fitQuality ? `${fit.fitQuality.grade}: ${fit.fitQuality.message}` : "N/A", fit.fitQuality?.level],
      ["Fit breakdown", `${summary.good} good / ${summary.intermediate} intermediate / ${summary.poor} poor`, fit.fitQuality?.level],
      ["Mean CL", `${fmt(fit.cl)} ${doseUnits}/(${concUnits}*${timeUnits})`],
      ["CL between-subject SD", fmt(fit.posterior?.clSd)],
      ["Mean V", `${fmt(fit.v)} ${doseUnits}/${concUnits}`],
      ["V between-subject SD", fmt(fit.posterior?.vSd)],
      ["Mean Q", Number.isFinite(fit.q) ? `${fmt(fit.q)} ${doseUnits}/(${concUnits}*${timeUnits})` : "not used"],
      ["Mean Vp", Number.isFinite(fit.vp) ? `${fmt(fit.vp)} ${doseUnits}/${concUnits}` : "not used"],
      ["Mean k", `${fmt(fit.k)} 1/${timeUnits}`],
      ["Mean half-life", `${fmt(fit.halfLife)} ${timeUnits}`],
      ["Mean PTA", `${fmt(fit.posterior?.targetAttainmentProbability)}%`],
    ];
  } else {
    cards = [
      ["Model", bayesianModelLabel(fit.model)],
      ["Template", fit.populationTemplate?.name || "None"],
      ["Subject", fit.subject],
      ["Fit scope", "Individual subject fit", "ok"],
      ["Fit quality", fit.fitQuality ? `${fit.fitQuality.grade}: ${fit.fitQuality.message}` : "N/A", fit.fitQuality?.level],
      ["MAPE / bias", fit.fitQuality ? `${fmt(fit.fitQuality.mape)}% / ${fmt(fit.fitQuality.bias)}%` : "N/A"],
      ["R2 / RMSE", fit.fitQuality ? `${fmt(fit.fitQuality.r2)} / ${fmt(fit.fitQuality.rmse)} ${concUnits}` : "N/A"],
      ["CL", `${fmt(fit.cl)} ${doseUnits}/(${concUnits}*${timeUnits})`],
      ["CL uncertainty", `${fmt(fit.posterior?.clMean)} +/- ${fmt(fit.posterior?.clSd)}`],
      ["V", `${fmt(fit.v)} ${doseUnits}/${concUnits}`],
      ["V uncertainty", `${fmt(fit.posterior?.vMean)} +/- ${fmt(fit.posterior?.vSd)}`],
      ["Q", Number.isFinite(fit.q) ? `${fmt(fit.q)} ${doseUnits}/(${concUnits}*${timeUnits})` : "not used"],
      ["Vp", Number.isFinite(fit.vp) ? `${fmt(fit.vp)} ${doseUnits}/${concUnits}` : "not used"],
      ["k", `${fmt(fit.k)} 1/${timeUnits}`],
      ["Half-life", `${fmt(fit.halfLife)} ${timeUnits}`],
      ["PTA", `${fmt(fit.posterior?.targetAttainmentProbability)}%`],
    ];
    if (fit.model === "oral") cards.splice(3, 0, ["Ka", `${fmt(fit.ka)} 1/${timeUnits}`]);
  }
  cards.push(["Objective", fmt(fit.score)]);
  els.bayesResults.innerHTML = cards.map(resultCard).join("");
  renderClinicalWorkflowPanel();
  renderBayesianDiagnostics(fit);
}

function renderBayesianDiagnostics(fit) {
  if (!els.bayesDiagnostics) return;
  if (!fit) {
    els.bayesDiagnostics.innerHTML = `
      <div class="workflow-subtitle">Fit Diagnostics</div>
      <div class="note-box">Fit a Bayesian model to view residuals, posterior uncertainty, prediction interval coverage, and model-readiness warnings.</div>
    `;
    return;
  }
  if (fit.batch) {
    const rows = (fit.subjects || []).map((subjectFit) => `
      <tr class="${subjectFit.fitQuality?.level === "ok" ? "strategy-ok" : subjectFit.fitQuality?.level === "error" ? "strategy-error" : "strategy-warn"}">
        <td>${escapeHtml(subjectFit.subject)}</td>
        <td>${escapeHtml(subjectFit.fitQuality?.grade || "N/A")}</td>
        <td>${fmt(subjectFit.fitQuality?.mape)}%</td>
        <td>${fmt(subjectFit.fitQuality?.bias)}%</td>
        <td>${fmt(subjectFit.fitQuality?.maxAbsWeightedResidual)}</td>
      </tr>
    `).join("");
    els.bayesDiagnostics.innerHTML = `
      <div class="workflow-subtitle">Batch Fit Diagnostics</div>
      <div class="helper-box">Batch Bayesian mode fits each subject separately, then summarizes the cohort. Poor subjects should be reviewed for dose timing, sample timing, units, assay, covariates, and model mismatch before interpreting the cohort mean.</div>
      <div class="table-wrap compact-wrap">
        <table class="data-table">
          <thead><tr><th>Subject</th><th>Fit</th><th>MAPE</th><th>Bias</th><th>Max |weighted residual|</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
    return;
  }
  const coverage = posteriorIntervalCoverage(fit);
  const riskItems = bayesianRiskItems(fit);
  const residualRows = (fit.fitQuality?.residualRows || []).map((row) => `
    <tr class="${Math.abs(row.normalizedResidual) > 2 ? "strategy-warn" : ""}">
      <td>${escapeHtml(formatResultTime(row.time, row.timestampMs))}</td>
      <td>${fmt(row.observed)}</td>
      <td>${fmt(row.predicted)}</td>
      <td>${fmt(row.percentError)}%</td>
      <td>${fmt(row.normalizedResidual)}</td>
    </tr>
  `).join("");
  els.bayesDiagnostics.innerHTML = `
    <div class="workflow-subtitle">Fit Diagnostics</div>
    <div class="bayes-diagnostic-grid">
      ${resultCard(["Prediction interval coverage", Number.isFinite(coverage) ? `${fmt(coverage)}%` : "N/A", Number.isFinite(coverage) && coverage >= 80 ? "ok" : "warn"])}
      ${resultCard(["Max weighted residual", fmt(fit.fitQuality?.maxAbsWeightedResidual), fit.fitQuality?.maxAbsWeightedResidual <= 2 ? "ok" : "warn"])}
      ${resultCard(["Residual outliers", fit.fitQuality?.outlierCount ?? "N/A", fit.fitQuality?.outlierCount ? "warn" : "ok"])}
      ${resultCard(["Posterior PTA", `${fmt(fit.posterior?.targetAttainmentProbability)}%`])}
    </div>
    <div class="diagnostics-list compact-diagnostics">
      ${riskItems.map((item) => `<div class="diagnostic-item ${item.level}">${escapeHtml(item.text)}</div>`).join("")}
    </div>
    <div class="table-wrap compact-wrap">
      <table class="data-table">
        <thead><tr><th>Time</th><th>Observed</th><th>Predicted</th><th>Error</th><th>Weighted residual</th></tr></thead>
        <tbody>${residualRows}</tbody>
      </table>
    </div>
  `;
}

function posteriorIntervalCoverage(fit) {
  const intervals = fit.posterior?.predictionIntervals || [];
  const observations = fit.data || [];
  if (!intervals.length || !observations.length) return NaN;
  let covered = 0;
  observations.forEach((point, index) => {
    const interval = intervals[index];
    if (interval && point.concentration >= interval.lower && point.concentration <= interval.upper) covered += 1;
  });
  return (covered / observations.length) * 100;
}

function bayesianRiskItems(fit) {
  const items = [];
  const model = modelLibrary.find((item) => item.bayesTemplate === state.activePopulationTemplate?.id || item.id === state.activePopulationTemplate?.id);
  const status = model?.validationStatus || fit.populationTemplate?.note || "Model validation status not linked to a governed card.";
  items.push({ level: /validated/i.test(status) && !/not|pending|required|prototype|template/i.test(status) ? "ok" : "warn", text: `Model status: ${status}` });
  if ((fit.data || []).length < 3) items.push({ level: "warn", text: "Sparse fit: fewer than three concentrations limits structural model discrimination and posterior precision." });
  if (fit.fitQuality?.grade === "Poor") items.push({ level: "error", text: "Poor fit: do not use this model for dose advice until data and model assumptions are reviewed." });
  if (fit.fitQuality?.outlierCount) items.push({ level: "warn", text: "One or more weighted residuals exceed 2; verify exact dose/sample times, units, and assay flags." });
  if (!Number.isFinite(fit.posterior?.targetAttainmentProbability)) items.push({ level: "warn", text: "Target-attainment probability is unavailable for this model/target combination." });
  return items;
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
  const plotMode = document.getElementById("plot-subject-mode")?.value || "average";
  drawProfile(
    els.pkChart,
    observed,
    null,
    selected === "all" ? "Combined observed profile" : `Subject ${selected} observed profile`,
    doseEvents,
    { aggregate: selected === "all" && plotMode !== "individual" }
  );
}

function drawProfile(target, observed, predicted, title, doseEvents = [], options = {}) {
  clearCanvas(target);
  if (observed.length === 0) return;

  if (!window.Plotly) {
    target.innerHTML = `<div class="note-box">Plotly did not load. Run analysis again after dependencies are available.</div>`;
    return;
  }

  const scale = document.getElementById("plot-scale")?.value || "linear";
  const useDateAxis = observed.some((point) => Number.isFinite(point.timestampMs)) && !options.aggregate;
  const originMs = inferTimestampOrigin(observed);
  const colors = ["#000080", "#008000", "#800000", "#800080", "#008080", "#804000", "#1084d0", "#ff6ad5"];
  const traces = [];

  if (options.aggregate) {
    const averageProfile = buildAverageProfile(observed, useDateAxis, originMs);
    if (averageProfile.length) {
      traces.push({
        type: "scatter",
        mode: "lines+markers",
        name: "Mean observed profile",
        x: averageProfile.map((point) => point.x),
        y: averageProfile.map((point) => point.mean),
        error_y: {
          type: "data",
          array: averageProfile.map((point) => point.sd),
          arrayminus: averageProfile.map((point) => Math.min(point.sd, Math.max(point.mean * 0.95, 0))),
          visible: true,
          color: "#000080",
          thickness: 1.5,
          width: 5,
        },
        customdata: averageProfile.map((point) => [point.elapsed, point.n, point.min, point.max, point.sd]),
        line: { color: "#000080", width: 3 },
        marker: { symbol: "square", size: 9, color: "#14c8b7", line: { color: "#000000", width: 1 } },
        hovertemplate: averageProfileHoverTemplate(useDateAxis),
      });
    }
  } else {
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
  }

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

  const cleanDoseEvents = sortByTime((options.aggregate ? summarizeDoseEvents(doseEvents) : doseEvents).filter((point) => Number.isFinite(point.time)));
  const rawConcentrationRange = options.therapeuticRange || therapeuticConcentrationRange(target === els.bayesChart ? "bayesian" : "general");
  const concentrationRange = scale === "log" && rawConcentrationRange?.low <= 0 ? null : rawConcentrationRange;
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
      customdata: cleanDoseEvents.map((point) => [point.time, point.dose, point.infusion, point.count || 1]),
      marker: {
        symbol: "triangle-down",
        size: 12,
        color: "#ffcc00",
        line: { color: "#000000", width: 1 },
      },
      hovertemplate: useDateAxis
        ? `Dose event<br>Time %{x|%Y-%m-%d %H:%M}<br>Elapsed %{customdata[0]:.3g} h<br>Dose %{customdata[1]:.4g} ${valueOf("dose-units")}<br>Infusion %{customdata[2]:.4g} ${valueOf("time-units")}<extra></extra>`
        : `${options.aggregate ? "Dose window" : "Dose event"}<br>Elapsed %{x:.3g} ${valueOf("time-units")}<br>Dose %{customdata[1]:.4g} ${valueOf("dose-units")}<br>Infusion %{customdata[2]:.4g} ${valueOf("time-units")}<br>Events %{customdata[3]}<extra></extra>`,
    });
  }

  const traceYValues = traces
    .flatMap((trace) => Array.isArray(trace.y) ? trace.y : [])
    .filter((value) => Number.isFinite(value) && value >= 0);
  const yAxisConfig = { type: scale === "log" ? "log" : "linear" };
  if (scale !== "log" && concentrationRange) {
    yAxisConfig.range = [0, Math.max(1, concentrationRange.high, ...traceYValues) * 1.14];
  }

  Plotly.react(target, traces, retroPlotLayout(
    title,
    useDateAxis ? "Collection date/time" : `Elapsed time (${valueOf("time-units")})`,
    `${scale === "log" ? "Log " : ""}Concentration (${valueOf("conc-units")})`,
    {
      margin: { b: 142 },
      legend: { y: -0.36 },
      xaxis: { type: useDateAxis ? "date" : "linear" },
      yaxis: yAxisConfig,
      shapes: concentrationRangeShapes(concentrationRange).concat(doseShapes),
      annotations: concentrationRangeAnnotations(concentrationRange),
    }
  ), plotlyConfig("kineticrx_pk_profile"));
}

function summarizeDoseEvents(doseEvents) {
  const bins = new Map();
  doseEvents.filter((point) => Number.isFinite(point.time)).forEach((point) => {
    const key = fmtProfileTimeBin(point.time);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(point);
  });
  return [...bins.values()].map((points) => ({
    time: average(points.map((point) => point.time)),
    dose: average(points.map((point) => Number.isFinite(point.dose) ? point.dose : 0)),
    infusion: average(points.map((point) => Number.isFinite(point.infusion) ? point.infusion : 0)),
    count: points.length,
  })).sort((a, b) => a.time - b.time);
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

function buildAverageProfile(observed, useDateAxis, originMs) {
  const bins = new Map();
  filterForScale(observed, document.getElementById("plot-scale")?.value || "linear").forEach((point) => {
    if (!Number.isFinite(point.time) || !Number.isFinite(point.concentration)) return;
    const key = fmtProfileTimeBin(point.time);
    if (!bins.has(key)) bins.set(key, []);
    bins.get(key).push(point);
  });
  return [...bins.entries()]
    .map(([key, points]) => {
      const concentrations = points.map((point) => point.concentration);
      const elapsed = average(points.map((point) => point.time));
      const mean = average(concentrations);
      const sd = concentrations.length >= 2 ? sampleSd(concentrations) : 0;
      return {
        key,
        elapsed,
        mean,
        sd,
        n: concentrations.length,
        min: Math.min(...concentrations),
        max: Math.max(...concentrations),
        x: useDateAxis && Number.isFinite(originMs) ? new Date(originMs + elapsed * MS_PER_HOUR) : elapsed,
      };
    })
    .filter((point) => point.n > 0)
    .sort((a, b) => a.elapsed - b.elapsed);
}

function fmtProfileTimeBin(time) {
  return String(Math.round(time * 4) / 4);
}

function averageProfileHoverTemplate(useDateAxis) {
  const common = `Elapsed %{customdata[0]:.3g} ${valueOf("time-units")}<br>Mean %{y:.4g} ${valueOf("conc-units")}<br>SD %{customdata[4]:.4g}<br>N %{customdata[1]}<br>Min/Max %{customdata[2]:.4g} / %{customdata[3]:.4g}`;
  if (useDateAxis) return `Mean profile<br>Collection window %{x|%Y-%m-%d %H:%M}<br>${common}<extra></extra>`;
  return `Mean profile<br>${common}<extra></extra>`;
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
    margin: { l: 72, r: 28, t: 58, b: 116 },
    hovermode: "closest",
    dragmode: "pan",
    legend: {
      orientation: "h",
      yanchor: "top",
      y: -0.3,
      xanchor: "center",
      x: 0.5,
      bgcolor: "rgba(255,255,255,0.86)",
      bordercolor: "#808080",
      borderwidth: 1,
    },
    xaxis: {
      title: plotAxisTitle(xTitle),
      gridcolor: "#d0d0d0",
      zerolinecolor: "#808080",
      linecolor: "#000000",
      mirror: true,
      ticks: "outside",
      automargin: true,
    },
    yaxis: {
      title: plotAxisTitle(yTitle),
      gridcolor: "#d0d0d0",
      zerolinecolor: "#808080",
      linecolor: "#000000",
      mirror: true,
      ticks: "outside",
      rangemode: "tozero",
      automargin: true,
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
  [els.pkChart, els.bayesChart, els.antiChart, els.aminoChart, els.statsHistogram, els.statsWaterfall, els.statsScatter, els.statsHeatmap, els.covariate3d].forEach((target) => {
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
    mode: showLabels ? "markers+text" : "markers",
    name: "Subjects",
    x,
    y,
    z: x.map(() => 0),
    text: plotRows.map((row) => row.subject),
    textposition: showLabels ? "top center" : undefined,
    marker: { size: 4, color: "#000080", line: { color: "#ffffff", width: 1 } },
    hovertemplate: `Subject %{text}<br>${axisTitleForStatField(xField)}: %{x:.4g}<br>${axisTitleForStatField(yField)}: %{y:.4g}<br>${zTitle}: %{z:.4g}<extra></extra>`,
  }], {
    margin: { l: 0, r: 24, b: 0, t: 46 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    scene: {
      xaxis: { title: { text: axisTitleForStatField(xField), font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      yaxis: { title: { text: axisTitleForStatField(yField), font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      zaxis: { title: { text: zTitle, font: { size: 12 } }, gridcolor: "#d0d0d0", backgroundcolor: "#ffffff" },
      camera: { eye: { x: 1.55, y: 1.45, z: 1.1 } },
    },
    title: {
      text: `Joint Density Surface: ${yField} vs ${xField}`,
      font: { family: "Tahoma, Arial, sans-serif", size: 14, color: "#000080" },
      x: 0.02,
      xanchor: "left",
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
    lines.push(...bayesianReportLines(state.bayes));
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
    ["Analysis workflow", analysisIntentLabel(effectiveAnalysisIntent())],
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
  return drawPdfKeyValueTable(ctx, bayesianReportRows(state.bayes), y);
}

function bayesianReportLines(fit) {
  const rows = bayesianReportRows(fit);
  return [
    "",
    "Bayesian MAP Fit",
    "----------------",
    ...rows.map(([label, value]) => `${label}: ${value}`),
  ];
}

function bayesianReportRows(fit) {
  if (fit.batch) {
    const summary = fit.fitSummary || { good: 0, intermediate: 0, poor: 0 };
    return [
      ["Model", bayesianModelLabel(fit.model)],
      ["Template", fit.populationTemplate?.name || "None"],
      ["Subject", "All analyzed subjects"],
      ["Fit scope", "Batch individual fits"],
      ["Subjects fit", fmtInteger(fit.subjects?.length || 0)],
      ["Fit quality", fit.fitQuality ? `${fit.fitQuality.grade}: ${fit.fitQuality.message}` : "not assessed"],
      ["Fit breakdown", `${summary.good} good / ${summary.intermediate} intermediate / ${summary.poor} poor`],
      ["Mean CL", fmt(fit.cl)],
      ["Between-subject CL SD", fmt(fit.posterior?.clSd)],
      ["Mean V", fmt(fit.v)],
      ["Between-subject V SD", fmt(fit.posterior?.vSd)],
      ["Mean Q", Number.isFinite(fit.q) ? fmt(fit.q) : "not used"],
      ["Mean Vp", Number.isFinite(fit.vp) ? fmt(fit.vp) : "not used"],
      ["Mean half-life", fmt(fit.halfLife)],
      ["Mean target attainment probability", `${fmt(fit.posterior?.targetAttainmentProbability)}%`],
    ];
  }
  return [
    ["Model", bayesianModelLabel(fit.model)],
    ["Template", fit.populationTemplate?.name || "None"],
    ["Subject", fit.subject],
    ["Fit scope", "Individual subject fit"],
    ["Fit quality", fit.fitQuality ? `${fit.fitQuality.grade}: ${fit.fitQuality.message}` : "not assessed"],
    ["MAPE / bias", fit.fitQuality ? `${fmt(fit.fitQuality.mape)}% / ${fmt(fit.fitQuality.bias)}%` : "N/A"],
    ["R2 / RMSE", fit.fitQuality ? `${fmt(fit.fitQuality.r2)} / ${fmt(fit.fitQuality.rmse)}` : "N/A"],
    ["CL", fmt(fit.cl)],
    ["V", fmt(fit.v)],
    ["Q", Number.isFinite(fit.q) ? fmt(fit.q) : "not used"],
    ["Vp", Number.isFinite(fit.vp) ? fmt(fit.vp) : "not used"],
    ["Ka", fit.model === "oral" ? fmt(fit.ka) : "not used"],
    ["Half-life", fmt(fit.halfLife)],
    ["Posterior CL mean / SD", `${fmt(fit.posterior?.clMean)} / ${fmt(fit.posterior?.clSd)}`],
    ["Posterior V mean / SD", `${fmt(fit.posterior?.vMean)} / ${fmt(fit.posterior?.vSd)}`],
    ["Target attainment probability", `${fmt(fit.posterior?.targetAttainmentProbability)}%`],
  ];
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
    "Subject,Drug,Route,Dose,DoseUnits,EVID,NominalTime,ActualTime,InfusionDuration,Concentration,ConcUnits,Weight,Age,Height,CrCl,SCr,PMA,PNA,Hematocrit,Albumin,BSA,CYP3A5,Assay,Matrix,LLOQ,BLQMethod,MIC,MICSource",
    "001,vancomycin,IV infusion,1000,mg,1,2026-07-18T08:00,2026-07-18T08:00,1,,mg/L,70,55,170,80,0.9,,,,3.4,1.8,,LC-MS/MS,serum,1,missing,1,Broth microdilution",
    "001,vancomycin,,0,mg,0,2026-07-18T20:00,2026-07-18T20:12,,14.5,mg/L,70,55,170,80,0.9,,,,3.4,1.8,,LC-MS/MS,serum,1,missing,1,Broth microdilution",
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

function roundTo(value, increment = 1) {
  if (!Number.isFinite(value) || !Number.isFinite(increment) || increment <= 0) return value;
  return Math.round(value / increment) * increment;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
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
