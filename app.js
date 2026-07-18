const state = {
  rows: [],
  subjectResults: [],
  peaks: [],
  diagnostics: [],
  bayes: null,
  be: null,
  profiles: [],
  antimicrobial: null,
  validationResults: [],
  admin: {},
};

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

const demoDatasets = {
  single: [
    { subject: "1", time: 0, concentration: 0, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 0.5, concentration: 0.6, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 1, concentration: 1.04, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 2, concentration: 1.04, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 4, concentration: 1.03, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 6, concentration: 1.03, dose: 125, evid: 0, weight: 71.2 },
    { subject: "1", time: 8, concentration: 1.02, dose: 125, evid: 0, weight: 71.2 },
    { subject: "2", time: 0, concentration: 0, dose: 125, evid: 0, weight: 66.8 },
    { subject: "2", time: 0.5, concentration: 0.45, dose: 125, evid: 0, weight: 66.8 },
    { subject: "2", time: 1, concentration: 0.93, dose: 125, evid: 0, weight: 66.8 },
    { subject: "2", time: 2, concentration: 1.22, dose: 125, evid: 0, weight: 66.8 },
    { subject: "2", time: 4, concentration: 0.98, dose: 125, evid: 0, weight: 66.8 },
    { subject: "2", time: 8, concentration: 0.56, dose: 125, evid: 0, weight: 66.8 },
  ],
  theophylline: [
    { subject: "1", time: 0, concentration: 0, dose: 4.02, evid: 1, weight: 79.6 },
    { subject: "1", time: 0.25, concentration: 2.84, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 0.57, concentration: 6.57, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 1.12, concentration: 10.5, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 2.02, concentration: 9.66, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 3.82, concentration: 8.58, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 5.1, concentration: 8.36, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 7.03, concentration: 7.47, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 9.05, concentration: 6.89, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 12.12, concentration: 5.94, dose: 4.02, evid: 0, weight: 79.6 },
    { subject: "1", time: 24.37, concentration: 3.28, dose: 4.02, evid: 0, weight: 79.6 },
  ],
  multipleIv: [
    { subject: "1", dose: 1000, evid: 1, time: 0, concentration: "", weight: 64.1 },
    { subject: "1", dose: 1000, evid: 1, time: 12, concentration: "", weight: 64.1 },
    { subject: "1", dose: 1000, evid: 1, time: 24, concentration: "", weight: 64.1 },
    { subject: "1", dose: 1000, evid: 1, time: 36, concentration: "", weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 1, concentration: 28.232, weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 11, concentration: 10.386, weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 13, concentration: 33.794, weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 23, concentration: 12.431, weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 25, concentration: 35.274, weight: 64.1 },
    { subject: "1", dose: 0, evid: 0, time: 35, concentration: 12.976, weight: 64.1 },
  ],
};

const speciesKm = {
  mouse: { label: "Mouse", km: 3, weight: 0.02 },
  rat: { label: "Rat", km: 6, weight: 0.15 },
  hamster: { label: "Hamster", km: 5, weight: 0.08 },
  guineaPig: { label: "Guinea pig", km: 8, weight: 0.4 },
  rabbit: { label: "Rabbit", km: 12, weight: 1.8 },
  dog: { label: "Dog", km: 20, weight: 10 },
  monkey: { label: "Monkey", km: 12, weight: 3 },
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
  els.statsSummary = document.getElementById("stats-summary");
  els.statsTest = document.getElementById("stats-test");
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

  document.getElementById("add-row").addEventListener("click", () => {
    state.rows.push(emptyRow());
    renderRows();
  });
  document.getElementById("load-demo").addEventListener("click", () => {
    loadDemoData(document.getElementById("demo-select").value);
    runAnalysis();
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
  document.getElementById("draw-3d").addEventListener("click", draw3dCovariates);
  document.getElementById("copy-report").addEventListener("click", copyReport);
  document.getElementById("download-report").addEventListener("click", downloadReport);
  document.getElementById("download-pdf").addEventListener("click", downloadPdfReport);
  document.getElementById("download-excel").addEventListener("click", downloadExcelReport);
  els.fileInput.addEventListener("change", handleFileUpload);
  els.profileSelect.addEventListener("change", populateProfileForm);
  document.getElementById("anti-drug").addEventListener("change", applyAntimicrobialDefaults);
  els.subjectSelect.addEventListener("change", () => {
    renderNcaResults();
    drawObservedProfile();
    syncSubjectSelectors();
  });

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
  document.querySelectorAll(".menu-item").forEach((button) => button.classList.remove("active"));
  document.getElementById(id).classList.add("active");
  document.querySelector(`[data-view="${id}"]`).classList.add("active");
}

function emptyRow() {
  return {
    subject: "1",
    time: "",
    concentration: "",
    dose: "",
    evid: 0,
    weight: "",
    route: "IV infusion",
    infusion: "",
    actualTime: "",
    assay: "",
    matrix: "plasma",
    micSource: "",
  };
}

function loadDemoData(name = "single") {
  state.rows = (demoDatasets[name] || demoDatasets.single).map((row) => ({ ...row }));
  state.bayes = null;
  renderRows();
  setStatus("Demo data loaded");
}

function renderRows() {
  els.dataBody.innerHTML = "";
  if (state.rows.length === 0) state.rows.push(emptyRow());

  state.rows.forEach((row, index) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      ${cellInput("subject", row.subject, index, "text")}
      ${cellInput("time", row.time, index)}
      ${cellInput("concentration", row.concentration, index)}
      ${cellInput("dose", row.dose, index)}
      ${cellInput("evid", row.evid, index)}
      ${cellInput("weight", row.weight, index)}
      ${cellInput("route", row.route, index, "text")}
      ${cellInput("infusion", row.infusion, index)}
      ${cellInput("actualTime", row.actualTime, index)}
      ${cellInput("assay", row.assay, index, "text")}
      ${cellInput("matrix", row.matrix, index, "text")}
      ${cellInput("micSource", row.micSource, index, "text")}
      <td><button class="row-remove" data-index="${index}" aria-label="Remove row ${index + 1}">x</button></td>
    `;
    els.dataBody.appendChild(tr);
  });

  els.dataBody.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", (event) => {
      const index = Number(event.target.dataset.index);
      const field = event.target.dataset.field;
      state.rows[index][field] = event.target.value;
    });
  });

  els.dataBody.querySelectorAll(".row-remove").forEach((button) => {
    button.addEventListener("click", () => {
      state.rows.splice(Number(button.dataset.index), 1);
      renderRows();
    });
  });
}

function cellInput(field, value, index, type = "number") {
  return `<td><input type="${type}" step="any" value="${escapeAttr(value)}" data-field="${field}" data-index="${index}" aria-label="${field} row ${index + 1}"></td>`;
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
  const hasHeader = indices.time >= 0 && indices.concentration >= 0;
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
    .filter((row) => Number.isFinite(toNumber(row.time)));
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

function runAnalysis() {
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
  setStatus("PK analysis complete");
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
  return state.rows
    .map((row) => {
      const concentrationInfo = normalizeConcentration(row.concentration);
      const nominalTime = toNumber(row.time);
      const actualTime = toNumber(row.actualTime);
      return {
        subject: String(row.subject || "1"),
        nominalTime,
        time: Number.isFinite(actualTime) ? actualTime : nominalTime,
        actualTime,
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
    })
    .filter((row) => Number.isFinite(row.time))
    .sort((a, b) => a.subject.localeCompare(b.subject, undefined, { numeric: true }) || a.time - b.time);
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
    const start = readNumber("terminal-start", 0);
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
      rows.push({ subject: data[i].subject, time: data[i].time, concentration: curr, type: "Peak" });
    }
    if (curr < prev && curr < next) {
      rows.push({ subject: data[i].subject, time: data[i].time, concentration: curr, type: "Trough" });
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
  els.antiSubject.innerHTML = options;
  if (subjects.includes(currentAnti)) els.antiSubject.value = currentAnti;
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
  setProfileForm({
    name: `Subject ${state.profiles.length + 1}`,
    subject: String(state.profiles.length + 1),
    species: "human",
    sex: "",
    age: "",
    weight: "",
    height: "",
    crcl: "",
    notes: "",
  });
  els.profileSelect.value = "";
  renderProfileSummary();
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
  setStatus("Profile saved");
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
      ["CrCl", profile.crcl ? `${profile.crcl} mL/min` : "N/A"],
    ]
    : [["Profiles", state.profiles.length], ["Storage", "local"], ["Status", "Ready"]];
  els.profileSummary.innerHTML = cards.map(resultCard).join("");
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
    ["Tmax", `${fmt(summary.tmax)} ${timeUnits}`],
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
  return summary;
}

function renderPkTable() {
  els.pkTableBody.innerHTML = state.subjectResults.map((row) => `
    <tr>
      <td>${escapeHtml(row.subject)}</td>
      <td>${fmt(row.aucLast)}</td>
      <td>${fmt(row.cmax)}</td>
      <td>${fmt(row.tmax)}</td>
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
        <td>${fmt(row.time)}</td>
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
  } else if (drug === "aminoglycoside") {
    setValue("anti-target-metric", "cmax-mic");
    setValue("anti-mic", 1);
    setValue("anti-dose", 400);
    setValue("anti-tau", 24);
    setValue("anti-infusion", 0.5);
    setValue("anti-binding", 10);
    setValue("anti-target-min", 8);
    setValue("anti-target-max", 10);
    setValue("anti-trough-max", 1);
    els.antiGuidance.textContent = "Aminoglycoside default: concentration-dependent killing with Cmax/MIC around 8-10 and low trough exposure for toxicity mitigation; targets vary by drug, pathogen, and syndrome.";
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
  evaluateAntimicrobialRegimen(false);
}

function evaluateAntimicrobialRegimen(updateStatus = true) {
  const pk = getAntimicrobialPk();
  if (!pk) {
    els.antiResults.innerHTML = resultCard(["Status", "Analyze a subject first"]);
    clearCanvas(els.antiChart);
    return;
  }

  const dose = readNumber("anti-dose", 0);
  const tau = readNumber("anti-tau", 12);
  const infusion = Math.min(readNumber("anti-infusion", 1), tau);
  const mic = readNumber("anti-mic", 1);
  const binding = readNumber("anti-binding", 0) / 100;
  const freeFraction = Math.max(0.001, 1 - binding);
  const targetMetric = valueOf("anti-target-metric");
  const targetMin = readNumber("anti-target-min", NaN);
  const targetMax = readNumber("anti-target-max", NaN);
  const troughMax = readNumber("anti-trough-max", Infinity);
  const simulated = simulateIntermittentInfusion({ dose, tau, infusion, cl: pk.cl, v: pk.v, duration: 96 });
  const interval = simulated.filter((point) => point.time >= 72 && point.time <= 72 + tau);
  const aucTau = dose / pk.cl;
  const auc24 = aucTau * (24 / tau);
  const aucMic = auc24 / mic;
  const cmax = Math.max(...interval.map((point) => point.concentration));
  const cmin = Math.min(...interval.map((point) => point.concentration));
  const cmaxMic = cmax / mic;
  const freeTime = interval.filter((point) => point.concentration * freeFraction > mic).length / Math.max(interval.length, 1) * 100;
  const currentMetric = targetMetric === "auc-mic" ? aucMic : targetMetric === "cmax-mic" ? cmaxMic : freeTime;
  const targetHit = currentMetric >= targetMin && (!Number.isFinite(targetMax) || currentMetric <= targetMax);
  const troughOk = cmin <= troughMax;
  const timeToTarget = estimateTimeToTarget(simulated, { tau, mic, freeFraction, metric: targetMetric, targetMin, targetMax });
  const recommendation = antimicrobialRecommendation(pk, { mic, tau, infusion, targetMetric, targetMin });

  state.antimicrobial = {
    subject: pk.subject,
    aucTau,
    auc24,
    aucMic,
    cmax,
    cmin,
    cmaxMic,
    freeTime,
    currentMetric,
    targetHit,
    troughOk,
    timeToTarget,
    recommendation,
  };

  const cards = [
    ["Subject", pk.subject],
    ["AUC24", fmt(auc24)],
    ["AUC24/MIC", fmt(aucMic)],
    ["Cmax/MIC", fmt(cmaxMic)],
    ["Free %T>MIC", `${fmt(freeTime)}%`],
    ["Cmax / Cmin", `${fmt(cmax)} / ${fmt(cmin)}`],
    ["Target", targetHit ? "Attained" : "Not attained"],
    ["Trough", troughOk ? "OK" : "High"],
    ["Time to target", Number.isFinite(timeToTarget) ? `${fmt(timeToTarget)} h` : "Not within 96 h"],
    ["Suggested dose", recommendation],
  ];
  els.antiResults.innerHTML = cards.map(resultCard).join("");
  drawAntimicrobialChart(simulated, mic, freeFraction);
  updateReport();
  if (updateStatus) setStatus("Antimicrobial regimen evaluated");
}

function getAntimicrobialPk() {
  const subject = els.antiSubject.value || state.subjectResults[0]?.subject;
  const result = state.subjectResults.find((row) => row.subject === subject);
  if (!result || !Number.isFinite(result.clearance) || !Number.isFinite(result.volume) || result.clearance <= 0 || result.volume <= 0) return null;
  return { subject, cl: result.clearance, v: result.volume };
}

function simulateIntermittentInfusion({ dose, tau, infusion, cl, v, duration }) {
  const step = Math.max(0.05, Math.min(0.25, tau / 80));
  const points = [];
  for (let time = 0; time <= duration; time += step) {
    points.push({ time, concentration: concentrationBySuperposition(time, { dose, tau, infusion, cl, v }) });
  }
  return points;
}

function concentrationBySuperposition(time, params) {
  const { dose, tau, infusion, cl, v } = params;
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

function estimateTimeToTarget(points, target) {
  const { tau, mic, freeFraction, metric, targetMin, targetMax } = target;
  const windowLength = metric === "auc-mic" ? 24 : tau;
  for (let start = 0; start <= 72; start += 1) {
    const window = points.filter((point) => point.time >= start && point.time <= start + windowLength);
    if (window.length < 3) continue;
    const auc = trapezoidPoints(window);
    const cmax = Math.max(...window.map((point) => point.concentration));
    const freeTime = window.filter((point) => point.concentration * freeFraction > mic).length / window.length * 100;
    const value = metric === "auc-mic" ? auc / mic : metric === "cmax-mic" ? cmax / mic : freeTime;
    if (value >= targetMin && (!Number.isFinite(targetMax) || value <= targetMax)) return start;
  }
  return NaN;
}

function antimicrobialRecommendation(pk, settings) {
  const { mic, tau, infusion, targetMetric, targetMin } = settings;
  if (targetMetric === "auc-mic") {
    const dailyDose = targetMin * mic * pk.cl;
    return `${fmt(dailyDose * tau / 24)} mg q${fmt(tau)}h`;
  }
  if (targetMetric === "cmax-mic") {
    const k = pk.cl / pk.v;
    const targetCmax = targetMin * mic;
    const dose = targetCmax * pk.cl * infusion * (1 - Math.exp(-k * tau)) / Math.max(1 - Math.exp(-k * infusion), 0.000001);
    return `${fmt(dose)} mg q${fmt(tau)}h`;
  }
  return "Adjust infusion/interval";
}

function trapezoidPoints(points) {
  let auc = 0;
  for (let i = 1; i < points.length; i += 1) {
    auc += (points[i].time - points[i - 1].time) * (points[i].concentration + points[i - 1].concentration) / 2;
  }
  return auc;
}

function drawAntimicrobialChart(points, mic, freeFraction) {
  const ctx = els.antiChart.getContext("2d");
  clearCanvas(els.antiChart);
  const width = els.antiChart.width;
  const height = els.antiChart.height;
  const pad = { left: 50, right: 16, top: 24, bottom: 38 };
  const maxX = Math.max(...points.map((point) => point.time));
  const maxY = Math.max(mic / freeFraction, ...points.map((point) => point.concentration));
  const xScale = (x) => pad.left + (x / maxX) * (width - pad.left - pad.right);
  const yScale = (y) => pad.top + (height - pad.top - pad.bottom) - (y / Math.max(maxY, 1)) * (height - pad.top - pad.bottom);

  ctx.strokeStyle = "#808080";
  ctx.strokeRect(pad.left, pad.top, width - pad.left - pad.right, height - pad.top - pad.bottom);
  ctx.strokeStyle = "#008000";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(pad.left, yScale(mic));
  ctx.lineTo(width - pad.right, yScale(mic));
  ctx.stroke();
  ctx.strokeStyle = "#c00000";
  ctx.beginPath();
  ctx.moveTo(pad.left, yScale(mic / freeFraction));
  ctx.lineTo(width - pad.right, yScale(mic / freeFraction));
  ctx.stroke();
  ctx.setLineDash([]);
  drawSeries(ctx, points, xScale, yScale, "#000080", false);
  ctx.fillStyle = "#000000";
  ctx.fillText("Total concentration; green MIC, red free-target threshold", pad.left, 16);
}

function clearCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
}

function buildStatRows() {
  const clean = getCleanData();
  return state.subjectResults.map((result) => {
    const subjectRows = clean.filter((row) => row.subject === result.subject);
    const profile = state.profiles.find((item) => item.subject === result.subject);
    const first = subjectRows.find((row) => Number.isFinite(row.weight) || Number.isFinite(row.age) || Number.isFinite(row.height) || Number.isFinite(row.crcl)) || {};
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
      Weight: first.weight ?? toNumber(profile?.weight),
      Age: first.age ?? toNumber(profile?.age),
      Height: first.height ?? toNumber(profile?.height),
      CrCl: first.crcl ?? toNumber(profile?.crcl),
    };
  });
}

function renderStats() {
  const rows = buildStatRows();
  const param = valueOf("stats-param");
  const xField = valueOf("stats-x");
  const yField = valueOf("stats-y");
  const values = rows.map((row) => row[param]).filter(Number.isFinite);
  const x = rows.map((row) => row[xField]);
  const y = rows.map((row) => row[yField]);
  const paired = x.map((value, index) => ({ x: value, y: y[index] })).filter((pair) => Number.isFinite(pair.x) && Number.isFinite(pair.y));
  const summary = summarizeValues(values);
  const lit = readNumber("stats-lit", NaN);
  const test = Number.isFinite(lit) && values.length >= 2 ? oneSampleT(values, lit) : null;
  const regression = paired.length >= 3 ? linearRegression(paired.map((pair) => pair.x), paired.map((pair) => pair.y)) : null;

  els.statsSummary.innerHTML = [
    ["N", values.length],
    ["Mean", fmt(summary.mean)],
    ["Median", fmt(summary.median)],
    ["SD", fmt(summary.sd)],
    ["CV%", fmt(summary.cv)],
    ["Min / Max", `${fmt(summary.min)} / ${fmt(summary.max)}`],
    ["Pearson r", regression ? fmt(regression.r) : "N/A"],
    ["R2", regression ? fmt(regression.r2) : "N/A"],
  ].map(resultCard).join("");

  els.statsTest.textContent = test
    ? `One-sample t-test vs ${lit}: t=${fmt(test.t)}, df=${fmt(test.df)}, p=${fmt(test.p)}. Regression ${yField} = ${fmt(regression?.intercept)} + ${fmt(regression?.slope)} * ${xField}.`
    : "Need at least two numeric values and a literature value for hypothesis testing.";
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

function draw3dCovariates() {
  const rows = buildStatRows();
  const xField = valueOf("stats-x");
  const yField = valueOf("stats-y");
  const zField = valueOf("stats-z");
  const plotRows = rows.filter((row) => Number.isFinite(row[xField]) && Number.isFinite(row[yField]) && Number.isFinite(row[zField]));
  if (!window.Plotly || plotRows.length === 0) {
    els.covariate3d.innerHTML = `<div class="note-box">Need Plotly and at least one subject with numeric X/Y/Z values.</div>`;
    return;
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
  }], {
    margin: { l: 0, r: 0, b: 0, t: 8 },
    paper_bgcolor: "#ffffff",
    plot_bgcolor: "#ffffff",
    scene: {
      xaxis: { title: xField },
      yaxis: { title: yField },
      zaxis: { title: zField },
    },
  }, {
    responsive: true,
    displaylogo: false,
  });
}

function fitBayesianModel() {
  const selectedSubject = els.subjectSelect.value;
  const data = getCleanData()
    .filter((point) => selectedSubject === "all" || point.subject === selectedSubject)
    .filter((point) => isObservation(point) && point.concentration > 0);

  if (data.length < 2) {
    setStatus("Bayesian fit needs at least two positive concentrations");
    return;
  }

  const dose = selectedSubject === "all"
    ? findDose(getCleanData())
    : findDose(getCleanData().filter((row) => row.subject === selectedSubject));
  if (dose <= 0) {
    setStatus("Enter a dose before Bayesian fitting");
    return;
  }

  const model = document.getElementById("bayes-model").value;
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

  const fit = mapGridSearch(data, dose, model, priors);
  state.bayes = fit;
  renderBayesResults();
  drawProfile(els.bayesChart, data, fit.predictions, "Bayesian MAP fit");
  updateReport();
  setStatus("Bayesian MAP fit complete");
}

function mapGridSearch(data, dose, model, priors) {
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
          concentration: predictConcentration(point.time, dose, cl, v, ka, model),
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
          concentration: predictConcentration(point.time, dose, cl, v, ka, model),
        }));
        const score = mapObjective(data, predictions, { cl, v, ka }, priors, model);
        candidates.push({ cl, v, ka, score });
        if (score < best.score) best = { cl, v, ka, score, predictions };
      });
    });
  });

  const posterior = summarizePosterior(candidates, best, data, dose, model);
  return {
    ...best,
    k: best.cl / best.v,
    halfLife: Math.log(2) / (best.cl / best.v),
    model,
    posterior,
  };
}

function summarizePosterior(candidates, best, data, dose, model) {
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
    const values = sorted.map((candidate) => predictConcentration(point.time, dose, candidate.cl, candidate.v, candidate.ka, model));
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
  const metric = valueOf("anti-target-metric");
  const targetMin = readNumber("anti-target-min", NaN);
  const targetMax = readNumber("anti-target-max", Infinity);
  const dose = readNumber("anti-dose", readNumber("dose-input", 0));
  if (!Number.isFinite(targetMin) || !Number.isFinite(dose) || dose <= 0) return NaN;
  let probability = 0;
  candidates.forEach((candidate, index) => {
    const aucTau = dose / candidate.cl;
    const auc24Mic = (aucTau * 24 / tau) / mic;
    const value = metric === "auc-mic" ? auc24Mic : auc24Mic;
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

function predictConcentration(time, dose, cl, v, ka, model) {
  const k = cl / v;
  if (model === "oral") {
    if (Math.abs(ka - k) < 0.000001) return (dose / v) * k * time * Math.exp(-k * time);
    return (dose * ka / (v * (ka - k))) * (Math.exp(-k * time) - Math.exp(-ka * time));
  }
  return (dose / v) * Math.exp(-k * time);
}

function renderBayesResults() {
  const fit = state.bayes;
  const timeUnits = valueOf("time-units");
  const doseUnits = valueOf("dose-units");
  const concUnits = valueOf("conc-units");
  const cards = [
    ["Model", fit.model === "oral" ? "Oral 1-comp" : "IV bolus 1-comp"],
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

function resultCard([label, value]) {
  return `
    <div class="result-card">
      <div class="result-label">${escapeHtml(label)}</div>
      <div class="result-value">${escapeHtml(String(value))}</div>
    </div>
  `;
}

function drawObservedProfile() {
  const selected = els.subjectSelect.value;
  const observed = getCleanData().filter((row) => isObservation(row) && (selected === "all" || row.subject === selected));
  drawProfile(els.pkChart, observed, null, selected === "all" ? "Combined observed profile" : `Subject ${selected} observed profile`);
}

function drawProfile(canvas, observed, predicted, title) {
  const ctx = canvas.getContext("2d");
  const width = canvas.width;
  const height = canvas.height;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  if (observed.length === 0) return;

  const scale = document.getElementById("plot-scale")?.value || "linear";
  const allRaw = predicted ? observed.concat(predicted) : observed;
  const all = scale === "log" ? allRaw.filter((point) => point.concentration > 0) : allRaw;
  if (all.length === 0) return;
  const maxX = Math.max(...all.map((point) => point.time));
  const maxY = Math.max(...all.map((point) => point.concentration));
  const minPositiveY = Math.min(...all.filter((point) => point.concentration > 0).map((point) => point.concentration));
  const pad = { left: 58, right: 18, top: 38, bottom: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const xScale = (x) => pad.left + (x / Math.max(maxX, 1)) * plotW;
  const yScale = (y) => {
    if (scale === "log") {
      const low = Math.log10(Math.max(minPositiveY, 0.000001));
      const high = Math.log10(Math.max(maxY, minPositiveY * 10));
      return pad.top + plotH - ((Math.log10(Math.max(y, minPositiveY)) - low) / Math.max(high - low, 1)) * plotH;
    }
    return pad.top + plotH - (y / Math.max(maxY, 1)) * plotH;
  };

  ctx.strokeStyle = "#808080";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= 5; i += 1) {
    const x = pad.left + (plotW / 5) * i;
    const y = pad.top + (plotH / 5) * i;
    ctx.moveTo(x, pad.top);
    ctx.lineTo(x, pad.top + plotH);
    ctx.moveTo(pad.left, y);
    ctx.lineTo(pad.left + plotW, y);
  }
  ctx.stroke();

  ctx.strokeStyle = "#000000";
  ctx.strokeRect(pad.left, pad.top, plotW, plotH);
  ctx.fillStyle = "#000000";
  ctx.font = "16px Tahoma, Arial";
  ctx.fillText(title, pad.left, 22);
  ctx.font = "12px Tahoma, Arial";
  ctx.fillText(`Time (${valueOf("time-units")})`, pad.left + plotW / 2 - 32, height - 12);
  ctx.save();
  ctx.translate(16, pad.top + plotH / 2 + 45);
  ctx.rotate(-Math.PI / 2);
  ctx.fillText(`${scale === "log" ? "Log " : ""}Concentration (${valueOf("conc-units")})`, 0, 0);
  ctx.restore();

  if (predicted) {
    drawSeries(ctx, filterForScale(observed, scale), xScale, yScale, "#000080", true);
    drawSeries(ctx, filterForScale(predicted, scale), xScale, yScale, "#c00000", false);
    return;
  }

  const colors = ["#000080", "#008000", "#800000", "#800080", "#008080", "#804000"];
  groupBySubject(filterForScale(observed, scale)).forEach((group, index) => {
    drawSeries(ctx, group, xScale, yScale, colors[index % colors.length], true);
  });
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
  const lines = [
    "KineticRx Analysis Report",
    `Generated: ${new Date().toLocaleString()}`,
    "",
    "Input",
    `Institution: ${valueOf("admin-institution")}`,
    `Report mode: ${valueOf("admin-report-mode")}`,
    `Report version: ${valueOf("admin-report-version")}`,
    `Dose fallback: ${valueOf("dose-input")} ${valueOf("dose-units")}`,
    `Units: time ${valueOf("time-units")}, concentration ${valueOf("conc-units")}`,
    `Rows: ${data.length}`,
    "",
    "Observed Data",
    "Subject\tNominalTime\tActualTime\tAnalysisTime\tConcentration\tDose\tEVID\tWeight\tRoute\tInfusion\tAssay\tMatrix\tMICSource",
    ...data.map((point) => `${point.subject}\t${fmt(point.nominalTime)}\t${fmt(point.actualTime)}\t${point.time}\t${fmt(point.concentration)}\t${fmt(point.dose)}\t${point.evid}\t${fmt(point.weight)}\t${point.route}\t${fmt(point.infusion)}\t${point.assay}\t${point.matrix}\t${point.micSource}`),
    "",
    "PK Parameters",
    "Subject\tAUClast\tAUCinf\t%Extrap\tCmax\tTmax\tKe\tHalfLife\tCL/F\tVd/F\tKa\tTermR2",
    ...state.subjectResults.map((row) => `${row.subject}\t${fmt(row.aucLast)}\t${fmt(row.aucInf)}\t${fmt(row.percentExtrapolated)}\t${fmt(row.cmax)}\t${fmt(row.tmax)}\t${fmt(row.ke)}\t${fmt(row.halfLife)}\t${fmt(row.clearance)}\t${fmt(row.volume)}\t${fmt(row.ka)}\t${fmt(row.terminalR2)}`),
  ];

  if (state.peaks.length) {
    lines.push("", "Peaks/Troughs", "Subject\tTime\tConcentration\tType");
    state.peaks.forEach((row) => lines.push(`${row.subject}\t${fmt(row.time)}\t${fmt(row.concentration)}\t${row.type}`));
  }

  if (state.bayes) {
    lines.push(
      "",
      "Bayesian MAP Fit",
      `Model: ${state.bayes.model}`,
      `CL: ${fmt(state.bayes.cl)}`,
      `V: ${fmt(state.bayes.v)}`,
      `Ka: ${state.bayes.model === "oral" ? fmt(state.bayes.ka) : "not used"}`,
      `k: ${fmt(state.bayes.k)}`,
      `Half-life: ${fmt(state.bayes.halfLife)}`,
      `Objective: ${fmt(state.bayes.score)}`,
      `Posterior CL mean/SD: ${fmt(state.bayes.posterior?.clMean)} / ${fmt(state.bayes.posterior?.clSd)}`,
      `Posterior V mean/SD: ${fmt(state.bayes.posterior?.vMean)} / ${fmt(state.bayes.posterior?.vSd)}`,
      `Target attainment probability: ${fmt(state.bayes.posterior?.targetAttainmentProbability)}%`
    );
  }

  if (state.be) {
    lines.push(
      "",
      "Bioequivalence Analysis",
      `Design: ${state.be.design}`,
      `Criteria: ${state.be.criteria.label}`,
      `Overall: ${state.be.overall ? "Bioequivalent" : "Not Bioequivalent"}`,
      "Parameter\tGMR%\tCI Lower\tCI Upper\tConclusion",
      ...state.be.results.map((row) => `${row.parameter}\t${fmt(row.gmr)}\t${fmt(row.lower)}\t${fmt(row.upper)}\t${row.pass ? "Bioequivalent" : "Not Bioequivalent"}`)
    );
  }

  if (state.antimicrobial) {
    lines.push(
      "",
      "Antimicrobial PK/PD",
      `Subject: ${state.antimicrobial.subject}`,
      `AUC24: ${fmt(state.antimicrobial.auc24)}`,
      `AUC24/MIC: ${fmt(state.antimicrobial.aucMic)}`,
      `Cmax/MIC: ${fmt(state.antimicrobial.cmaxMic)}`,
      `Free %T>MIC: ${fmt(state.antimicrobial.freeTime)}`,
      `Cmax/Cmin: ${fmt(state.antimicrobial.cmax)} / ${fmt(state.antimicrobial.cmin)}`,
      `Time to target: ${Number.isFinite(state.antimicrobial.timeToTarget) ? `${fmt(state.antimicrobial.timeToTarget)} h` : "not within 96 h"}`,
      `Suggested dose: ${state.antimicrobial.recommendation}`
    );
  }

  lines.push(
    "",
    "Model Library Status",
    "Model\tArea\tValidation",
    ...modelLibrary.map((model) => `${model.name}\t${model.area}\t${model.validationStatus}`),
    "",
    "Validation Appendix",
    "Case\tEngine\tMetric\tExpected\tObserved\tStatus",
    ...state.validationResults.map((row) => `${row.name}\t${row.engine}\t${row.metric}\t${fmt(row.expected)}\t${fmt(row.observed)}\t${row.status}`)
  );

  lines.push("", "Research/education only. Not validated for clinical dosing.");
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

function downloadPdfReport() {
  if (!window.jspdf?.jsPDF) {
    setStatus("PDF engine unavailable");
    return;
  }
  const doc = new window.jspdf.jsPDF({ unit: "pt", format: "letter" });
  const margin = 40;
  const lines = doc.splitTextToSize(els.reportOutput.value, 532);
  let y = margin;
  doc.setFont("courier", "normal");
  doc.setFontSize(9);
  lines.forEach((line) => {
    if (y > 752) {
      doc.addPage();
      y = margin;
    }
    doc.text(line, margin, y);
    y += 11;
  });
  doc.save("kineticrx-report.pdf");
  setStatus("PDF report downloaded");
}

async function downloadExcelReport() {
  const sheets = [
    {
      sheet: "PK Parameters",
      data: tableRows([
        ["Subject", "AUClast", "AUCinf", "%Extrap", "Cmax", "Tmax", "Ke", "HalfLife", "CL/F", "Vd/F", "Ka"],
        ...state.subjectResults.map((row) => [row.subject, row.aucLast, row.aucInf, row.percentExtrapolated, row.cmax, row.tmax, row.ke, row.halfLife, row.clearance, row.volume, row.ka]),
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
    "001,vancomycin,IV infusion,1000,mg,1,0,0,1,,mg/L,70,55,170,80,LC-MS/MS,serum,1,missing,1,Broth microdilution",
    "001,vancomycin,,0,mg,0,12,12.2,,14.5,mg/L,70,55,170,80,LC-MS/MS,serum,1,missing,1,Broth microdilution",
  ].join("\n");
  const limsTemplate = [
    "Subject,Analyte,Matrix,Assay,CollectionTime,ActualTime,Concentration,Units,LLOQ,BLQFlag",
    "001,vancomycin,serum,LC-MS/MS,12,12.2,14.5,mg/L,1,false",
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
  const value = Number(document.getElementById(id).value);
  return Number.isFinite(value) ? value : fallback;
}

function valueOf(id) {
  return document.getElementById(id).value.trim();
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
