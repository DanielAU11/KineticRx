# KineticRx

KineticRx is an Electron pharmacokinetic desktop workbench written in JavaScript with a retro Windows 98 interface.

The current prototype is inspired by `DanielAU11/PKAnalyzer` for the PK workflow, multi-subject data format, dose tools, peak/trough analysis, and future bioequivalence direction

## Run As An Electron Desktop App

Install dependencies once:

```powershell
npm install
```

Start the desktop app:

```powershell
npm start
```

Check JavaScript syntax:

```powershell
npm run check
```

## Run As A Static Web Page

Open `index.html` in a web browser.

CSV/TSV uploads and manual entry work in a plain browser. Excel upload is intended for the Electron desktop app, where `read-excel-file` is bundled as an offline dependency.

## Current Features

- Manual concentration vs time entry
- PKAnalyzer-style multi-subject data columns: `Subject`, `Dose`, `EVID`, `Time`, `Concentration`, `Weight`, `Age`, `Height`, `CrCl`
- XLSX, CSV, and TSV import in Electron
- Native desktop window and app menu
- Built-in demo datasets for single-dose, theophylline, and multiple IV bolus examples
- Local subject profiles with demographics, notes, and reloadable subject data
- Study dashboard with readiness indicators
- Dose-event metadata fields for route, infusion duration, actual sample time, assay, matrix, and MIC source
- Unit/dimensional plausibility checks with configurable warning/strict policy
- Governed model library cards for antimicrobials, transplant drugs, antiepileptics, oncology, and preclinical species workflows
- Simple noncompartmental PK calculations:
  - Cmax
  - Tmax
  - AUClast by linear trapezoidal or linear-up/log-down trapezoidal rule
  - terminal lambda z by selected last points, terminal-start filter, or best adjusted R2 search
  - half-life
  - AUC infinity
  - percent extrapolated AUC
  - apparent clearance and apparent volume when dose is supplied
  - Ka estimate from Tmax and Ke for oral profiles when feasible
- BLQ/LLOQ handling options
- Data and model diagnostics for common NCA quality issues
- Semi-log concentration-time plotting
- Multi-subject PK parameter table
- Local peak/trough detection
- Therapeutic dose recommendation using average Css or AUC over tau targets
- Animal-human and human-animal dose conversion using FDA Km factors
- Antimicrobial PK/PD workspace:
  - vancomycin-style AUC24/MIC target evaluation
  - aminoglycoside Cmax/MIC target evaluation
  - beta-lactam/time-dependent free %T>MIC evaluation
  - predicted Cmax/Cmin, AUC24, target-attainment status, and time-to-target estimate
- Population PK and statistics:
  - summary statistics and CV%
  - one-sample t-test against literature values
  - covariate correlation/regression
  - interactive 3D covariate viewer
- Bioequivalence analysis:
  - 2x2 crossover paired log-ratio analysis
  - parallel design Welch log-scale comparison
  - AUC and Cmax geometric mean ratio with confidence intervals
  - standard, NTI, and wide criteria presets
- Bayesian posterior approximation:
  - weighted grid candidates
  - CL/V/Ka uncertainty summaries
  - observed-time prediction intervals
  - target-attainment probability scaffold
- Institutional polish:
  - admin settings
  - validation appendix
  - EHR/LIMS CSV import templates
  - TXT, PDF, and XLSX report exports
- Profile plotting on canvas
- Text report copy/download
- Starter Bayesian MAP fit:
  - one-compartment IV bolus model
  - one-compartment oral first-order absorption model
  - log-normal population priors
  - proportional residual error

## Bayesian PK Notes

The Bayesian module is an educational first implementation, not a validated clinical dosing engine. To turn it into production pharmacokinetic software, the next decisions are:

- Which drugs and routes to support first
- Which population PK models and covariates to encode
- How to handle infusion duration, bioavailability, lag time, renal function, body size, age, and assay error
- Whether to use grid search, nonlinear optimization, or MCMC
- How to validate results against trusted tools and published case examples
- Port bioequivalence analysis from PKAnalyzer, including AUC/Cmax GMR and 90% CI
- Replace model-card scaffolds with fully validated drug-specific model engines.
- Add authenticated users, immutable audit trails, and electronic-signature enforcement.

## Safety

This project is for research, education, and prototyping only. It is being designed toward clinical and preclinical study workflows, but it is not validated clinical decision software. Clinical or regulated use requires locked models, verification against reference software, protocol-specific validation, audit trails, access control, versioned reports, and qualified clinical/scientific review.
