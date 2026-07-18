# KineticRx Institutional Roadmap

KineticRx is moving toward a pharmacokinetic analysis platform for clinical and preclinical studies. To be appealing to companies, hospitals, academic medical centers, CROs, and pharma groups, it needs to become more than a calculator: it needs defensible models, transparent assumptions, repeatable outputs, validation artifacts, and reliable data governance.

## Highest-Value Product Changes

1. Validated drug/model library
   - Vancomycin, aminoglycosides, beta-lactams, immunosuppressants, antiepileptics, biologics, oncology agents, and preclinical species models.
   - Each model should include source citation, population, route, compartment structure, covariates, residual error, parameter uncertainty, and validation status.

2. Model-informed precision dosing workflow
   - Bayesian posterior fitting with drug-specific population priors.
   - Prediction intervals, posterior uncertainty, and visual observed-vs-predicted diagnostics.
   - Alternative regimen comparison with target-attainment probability.

3. Clinical and preclinical study support
   - Rich subject profiles for humans and animals.
   - Dose-event records, infusion records, sample records, BLQ handling, assay metadata, matrix, analyte, and nominal vs actual time.
   - Study arm, cohort, period, sequence, treatment, species, strain, sex, age, weight, renal function, and covariate capture.

4. NCA improvements
   - Explicit Lambda z point selection table.
   - Adjusted R2, AIC, span ratio, number of half-lives covered, percent extrapolated AUC, and exclusion rationale.
   - Linear, log, linear-up/log-down, partial AUC, AUCtau, accumulation ratio, fluctuation, Cav, Cmin, trough, and steady-state support.

5. Antimicrobial PK/PD
   - Vancomycin AUC24/MIC, aminoglycoside Cmax/MIC, beta-lactam free %T>MIC, and custom PK/PD endpoints.
   - MIC source and method tracking.
   - Loading dose, maintenance dose, interval, infusion duration, renal function, obesity, renal replacement therapy, and toxicity guardrails.

6. Bioequivalence and biostatistics
   - 2x2 crossover ANOVA with sequence, subject nested in sequence, period, and treatment effects.
   - Parallel design analysis, replicate designs, highly variable drug scaling, missing data handling, diagnostics, and export-ready tables.

7. Regulatory and enterprise readiness
   - Audit trails, role-based access control, electronic signatures, report locking, validation test packs, and versioned model/report artifacts.
   - Import/export provenance and immutable analysis snapshots.
   - Security review, encryption, backups, logging, and admin controls.

8. Better user experience
   - Polished study dashboard, color-coded warnings, model fit quality indicators, target-attainment cards, and guided workflows.
   - Separate modes for Research, Preclinical, Clinical TDM, Bioequivalence, and Population PK.
   - Export to PDF, CSV, Excel, JSON, and regulatory appendix formats.

## Accuracy Changes Needed Before Real-World Use

- Replace generic Bayesian grid search with validated drug-specific MAP Bayesian engines.
- Add compartmental model fitting with robust optimizers and confidence intervals.
- Add assay-aware BLQ handling rules such as M1-M7 style options where appropriate.
- Separate dose amount, dose time, route, infusion duration, and observation time rather than relying on simple table assumptions.
- Add unit conversion and dimensional checks for every calculation.
- Add test fixtures against Phoenix WinNonlin, Pumas, NONMEM-derived examples, mrgsolve/RxODE, or published validation datasets.
- Add uncertainty intervals for NCA, regression, Bayesian estimates, and target-attainment predictions.

## Commercial Buyers Will Expect

- Documented validation package.
- Clear regulatory positioning for research use, clinical decision support, or medical-device software.
- IT/security documentation.
- Data import templates and EHR/LIMS integration pathway.
- SOP-ready report exports and electronic review/signature workflow.
- Drug/model governance process.
- Support model, training materials, and implementation services.

## Current Status

The app is a research prototype. It now includes model cards, richer dose-event metadata, internal arithmetic validation checks, report exports, EHR/LIMS templates, admin settings, and posterior-uncertainty scaffolding. These are institutional-readiness scaffolds, not a completed validation package.

It is not validated clinical decision software and should not be used for patient care or regulated decision-making without formal verification, validation, quality-system controls, and qualified clinical/scientific review.
