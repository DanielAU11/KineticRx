# KineticRx

KineticRx is an Electron pharmacokinetic desktop workbench written in JavaScript. It combines a retro Windows 98-inspired interface with an optional calmer clinical mode for institutional demos, education, research workflows, and early model-informed precision dosing prototyping.

The project is inspired by `DanielAU11/PKAnalyzer` for PK workflows, multi-subject analysis, dose tools, population/statistical views, and translational study support.

## Run As An Electron Desktop App

Install dependencies once:

```powershell
npm install
```

Start the desktop app:

```powershell
npm start
```

The start script launches Electron through a small Node wrapper that clears `ELECTRON_RUN_AS_NODE`, which helps when running from VS Code terminals or environments that accidentally inherit Electron's Node-mode flag.

Check JavaScript syntax:

```powershell
npm run check
```

## Run As A Static Web Page

Open `index.html` in a web browser.

CSV/TSV uploads and manual entry work in a plain browser. Excel upload is intended for the Electron desktop app, where `read-excel-file` is bundled as an offline dependency.

## Workflow Design

KineticRx now separates two practical workflows:

- **Patient TDM / Precision Dosing**
  - One subject at a time
  - Exact dose history and collection date/time
  - Bayesian MAP fitting
  - residual and prediction-interval diagnostics
  - antimicrobial target attainment
  - dose-advice documentation

- **Cohort / Drug Study Analysis**
  - multi-subject NCA
  - PK parameter summaries and variability
  - covariate screening and correlation plots
  - 3D covariate viewer
  - preclinical and translational demos
  - validation/report appendices

The dashboard includes a workflow command center to help users choose the correct lane before interpreting results.

## Visual Modes

- **Classic mode** preserves the Windows 98-style interface.
- **Clinical mode** uses a calmer, modern institutional color system for demos, reports, and buyer-facing presentations.

The selected visual mode is stored locally.

## Current Features

- Manual concentration vs time entry
- XLSX, CSV, and TSV import in Electron
- Data columns for dose-event and assay metadata:
  - subject, dose, EVID, nominal/actual time, concentration
  - weight, age, height, CrCl, SCr, PMA, PNA, hematocrit, albumin, BSA, CYP3A5
  - route, infusion duration, assay, matrix, MIC source
- Sticky data table headers and expandable/compressible column presets
- Local subject profiles with demographics, covariates, notes, and reloadable subject rows
- Calendar/date-time handling for clinical dose and collection events
- Study dashboard with readiness indicators and workflow lanes
- Unit/dimensional plausibility checks with configurable warning/strict policy
- BLQ/LLOQ handling options
- Interactive Plotly graphs with clearer legends, units, axis titles, hover data, and cohort-friendly labeling
- Larger primary Bayesian and antimicrobial graphs with therapeutic concentration bands, dose markers, and timeline-aware annotations

## NCA And Core PK

- Cmax and Tmax
- AUClast by linear trapezoidal or linear-up/log-down trapezoidal rule
- terminal lambda z by selected last points, terminal-start filter, or best adjusted R2 search
- half-life
- AUC infinity
- percent extrapolated AUC
- apparent clearance and apparent volume when dose is supplied
- Ka estimate from Tmax and Ke for oral profiles when feasible
- multi-subject PK parameter table
- local peak/trough detection
- semi-log and linear concentration-time plotting
- average profile with whiskers for multi-subject views

## Bayesian PK

The Bayesian module remains an educational and research scaffold, but it now includes more realistic fit interpretation:

- one-compartment IV bolus model
- one-compartment oral first-order absorption model
- vancomycin IV infusion TDM scaffold
- custom one-compartment IV infusion model
- custom two-compartment IV infusion model
- user-defined custom model builder
- log-normal population priors and proportional residual error
- weighted grid posterior approximation
- CL/V/Ka/Q/Vp uncertainty summaries where applicable
- observed-time prediction intervals
- MAP plots moved to the top of the Bayesian output panel with dose markers, posterior interval bands, and optional therapeutic concentration shading
- target-attainment probability scaffold
- individual-subject and all-subject batch fitting
- clinical readiness checklist
- observed vs predicted table
- MAPE, bias, RMSE, R2, weighted residuals, and residual-outlier flags
- fit quality classification: Good, Intermediate, Poor

## Antimicrobial PK/PD

- Vancomycin-style AUC24/MIC target evaluation
- Aminoglycoside Cmax/MIC and trough safety checks
- Beta-lactam/time-dependent free %T>MIC evaluation
- predicted total and free concentration curves
- timeline-aware antimicrobial plots that distinguish observed levels, previous-regimen prediction, proposed future regimen, and the current date/time marker
- optional graph concentration range shading with dotted high/low limits, kept separate from PK/PD targets such as AUC/MIC or Cmax/MIC
- AUC24, AUC24/MIC, Cmax/Cmin, trough check, target status, and time-to-target estimate
- reference dose strategies table for what-if regimen comparisons
- aminoglycoside support for gentamicin, tobramycin, and amikacin
- Hartford-style gentamicin/tobramycin nomogram and amikacin nomogram teaching support
- patient notes for antimicrobial decision documentation

## Population PK, Statistics, And Study Tools

- summary statistics and CV%
- one-sample t-test against literature/reference values
- covariate correlation and regression plots
- correlation heatmap
- subject variability waterfall plots
- outlier/data-quality review
- covariate screening signals
- interactive 3D covariate viewer
- joint density surface exploration
- bioequivalence analysis:
  - 2x2 crossover paired log-ratio analysis
  - parallel design Welch log-scale comparison
  - AUC and Cmax geometric mean ratio with confidence intervals
  - standard, NTI, and wide criteria presets
- animal-human and human-animal dose conversion using FDA Km factors

## Model Library And Governance

KineticRx includes governed model cards for antimicrobials, transplant drugs, antiepileptics, oncology agents, and preclinical species workflows.

Each card summarizes:

- population
- structure
- covariates
- assay/matrix assumptions
- residual error
- target metrics
- citations
- validation status
- commercial-readiness label
- registry gaps that must be closed before promotion

The model library uses staged promotion language:

- **Teaching**: transparent equations/templates, not validated for decisions
- **Research**: suitable for exploratory analysis after local example checks
- **Internal**: locked version, reference outputs, analyst review, site-specific assay/data-flow validation
- **Clinical**: external validation, institution approval, monitoring plan, audit trail, and change control

## Reports And Institutional Polish

- Admin settings for institution label, report mode, signature policy, unit policy, and report version
- Validation appendix
- EHR/LIMS CSV import templates
- TXT, PDF, and XLSX report exports
- Real-time report section selection before generating PDF
- Report disclaimers for research, preclinical, and clinical-prototype use

## Demo Data

KineticRx includes single-subject and large multi-subject teaching datasets for:

- theophylline
- indomethacin
- vancomycin adult TDM
- obese/super-obese vancomycin
- neonatal vancomycin
- gentamicin neonate/infant
- amikacin ICU
- beta-lactam critical care
- tacrolimus CYP3A5 transplant
- cyclosporine transplant
- antiepileptic TDM
- pediatric busulfan
- preclinical allometry across species

Demo date/times are anchored relative to the current clock so observed concentrations appear historical and antimicrobial proposed regimens start prospectively after the last observed level. These datasets are for testing and education, not clinical validation.

## Safety And Validation Status

KineticRx is for research, education, and prototyping only. It is not validated clinical decision software.

Clinical, preclinical, or regulated use requires:

- locked drug-specific models
- validation against trusted reference software such as Phoenix WinNonlin, NONMEM, Pumas, or mrgsolve
- protocol-specific validation datasets
- assay and matrix validation
- EHR/LIMS data-flow validation
- audit trails
- access control
- electronic-signature enforcement
- versioned reports
- qualified clinical, scientific, and pharmacometric review
