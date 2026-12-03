# Uqdah (عُقدة) prototype: feature reference

Uqdah helps an event-cancellation underwriter see when a new application depends on the same supplier or venue, on the same days, as events already insured. It works in five steps: **detect** the shared dependency, **calculate** the exposure, **recommend** mitigations from fixed rules, **simulate** their effect, and **support** the underwriter's decision. Uqdah never prices, accepts, declines, changes or issues cover.

- Source: `index.html` and `sw.js` in the private repo `Idris-rl/uqdah`. Tests are in `tests/`.
- Live site: https://uqdah.vercel.app
- All data is synthetic. Every number in this document was produced by running the page (headless Chromium), including live runs of the AI model. Dates: 3 December 2026.

---

## Contents

1. What changed in this version
2. How the app is built
3. Screens
4. The workflow on one application
5. Reading the application (AI and rules)
6. Review panel and validation
7. Matching names to companies
8. The exposure calculation
9. Statuses and messages
10. Mitigation simulator
11. Timeline, threshold and scenario controls
12. Portfolio data: synthetic or imported CSV
13. Portfolio overview, report and decision history
14. Test data in full
15. Results for the four samples
16. Guided demo
17. Offline use and the AI model
18. Tests and measured results
19. Hosting, build and deployment
20. Known limitations

---

## 1. What changed in this version

**Added**
- Estimated covered loss per policy and per application, and the exposure formula in section 8.
- Full cancellation or partial loss (share set by the user).
- Configurable **Exposure threshold** (default SAR 10M, labelled hypothetical), kept apart from policy limits.
- Before / after / after-mitigation bars, added SAR, % increase, share of threshold used, amount over the threshold, and the possible extra from open items.
- **Risk Mitigation Simulator** with rule-based suggestions, a user-set reduction %, and hypothetical vs confirmed (evidence) marking.
- Timeline (Gantt) of the new event, linked events, set-up days, event days and the failure window, mirrored in Arabic.
- Custom outage length (1 to 60 days) next to whole period, 3 days and 1 day.
- Editable review panel for every field, with flags, method (rule, AI, user) and source text.
- Five distinct statuses (section 9).
- CSV portfolio import with a downloadable template, validation report and a switch back to the synthetic portfolio. In memory only.
- Portfolio overview (concentration by supplier and venue, peak dates, events near or over the threshold).
- Assessment report (download as HTML or print to PDF), EN or AR.
- Optional local decision history, off by default, with a clear button.
- Offline mode with a service worker, readiness indicators and a reset.
- Guided demo, 8 steps, all values computed live.
- Test suite: 40 labelled EN/AR cases, an independent calculation check and browser checks.

**Fixed (FEATURES v1, section 21)**

| Old problem | Now |
|---|---|
| "3.2 million" read as 3 and 2,000,000 | Decimals and multipliers read correctly (million, mn, M, k, thousand, مليون, ألف, Arabic decimal ٫). |
| Limit and deductible in one sentence mixed up | Keyword order is kept ("limit and deductible: X and Y"; "limit X, deductible Y"); "5% of the limit" is derived. |
| Arabic-Indic digits and separators | Converted (٠-٩, ٬, ٫) before reading. |
| Title taken as venue | Venue needs a venue cue (venue, hall, centre, at, قاعة, مركز, في...) and is never the title itself. |
| Unrelated dates used as event dates | Dates are classified by the nearest cue: event, set-up, or other (submitted, quote, valid until, policy period...). Other dates are listed as ignored. Invalid dates (30 February) and reversed ranges are flagged and not used. Dates without a year are not guessed. |
| Values kept from a previous application | Each reading starts from a blank draft. |
| Missing value treated as 0 | Missing limit, deductible or estimated loss gives "Insufficient information", never a number. A button can set "estimated loss = limit" as a visible assumption. |
| Supplier failure assumed covered | Cover is read from the text: covered, excluded, unclear or not stated. Only "covered" is counted in confirmed exposure. |
| Event assumed to be a conference | Type is read from a label or guessed from the name and flagged as a guess. |
| Hardcoded "2027" | Years come from the dates. |
| Green shown when data is missing | Missing data never gives a positive status. |
| Fixed SAR 10M limit | Configurable threshold, clearly named "Exposure threshold". |
| "SAR 0M", Arabic plural for 2 | "SAR 0"; Arabic dual handled. |

**Design changes that move sample numbers.** A backup already confirmed in the portfolio used to remove an event from the count. It now reduces that event's loss by the "confirmed backup" % in Settings (default 50%), because a backup rarely removes all loss. This changes the Home and Garden Expo power result (section 15).

---

## 2. How the app is built

- One HTML file (`index.html`, about 250 KB) with inline CSS and two inline scripts. No framework, no backend, no API keys, no login.
  - `window.UqdahAI`: rules and the in-browser model (multilingual-e5-small, int8 ONNX, transformers.js 3.5.2).
  - The app: text in EN and AR, synthetic data, matching, calculation, rendering, events.
- `sw.js`: service worker for offline use (section 17).
- The only network requests are Google Fonts and the AI files from the same site. Application text and portfolio data never leave the browser.
- Debug handle: `window.UQDAH` (data, `analyse`, `draft`, `resolve`, `expo`, `templateCSV`, `resetAll`...).

## 3. Screens

| Screen | URL | Purpose |
|---|---|---|
| Check (default) | `/` | Paste or type an application, press Check, see the answer. "Details" opens the full analysis. |
| Full tool | `#check` | Four synthetic samples plus "Enter your own", with every section open on one page. |
| How it works | `#how` | The method, assumptions and measured test results. |
| Guided demo | `#demo` | 8-step tour, about 90 seconds. Linked from the header ("Guided demo"). |
| Settings | dialog | Threshold, assumptions, portfolio data (synthetic or CSV), offline, AI model, decision history, reset. |

Header: Guided demo, Settings, language (English / العربية, full RTL) and theme (light / dark, follows the system until chosen). Language and theme are remembered in the browser.

Screens stay minimal: the main view shows the reading and one answer card. Everything else is behind "Details" or folded sections.

## 4. The workflow on one application

1. **Read**: the text is read by rules and, for supplier and venue names without a label, by the AI model (section 5).
2. **Review**: "What Uqdah read" lists every field with its method and any flag. "Edit" turns it into a form. "Show sources" shows the sentence each value came from.
3. **Detect**: each supplier and the venue are matched to the portfolio (section 7). Insured events that need the same company during the failure window are found.
4. **Calculate**: exposure today, if accepted, and the possible extra from open items (section 8). Each supplier is a separate scenario.
5. **Recommend and simulate**: suggestions from fixed rules; the underwriter picks measures and sees the revised exposure (section 10).
6. **Decide**: Accept / Accept with conditions / Refer to reinsurance / Ask for more information / Decline, with an optional reason. Download or print the assessment.

## 5. Reading the application

Two methods, always labelled in the review panel:

- **Rules** (deterministic): name, event type, dates and set-up date, limit, deductible, estimated covered loss, cover status, backup statement, and supplier or venue names written after an explicit label ("Venue:", "Power:", "Stage:", "الموقع:", "الطاقة:", "المسرح:"...).
- **AI semantic recognition**: each sentence is embedded with multilingual-e5-small and compared with example sentences for venue, temporary power, stage and sound, and "other". The best role must beat the runner-up by more than 0.01. The name is then cut out of the sentence by rules. The score shown is a **cosine similarity**, not a probability or an accuracy.

Guardrails: sentences about amounts or cover are not used as names; a backup clause is removed from the sentence before reading ("Power: X, backup generator confirmed" gives "X"); a venue needs a venue cue; the title is never a supplier or venue.

If the model cannot load, rules still run and the form opens for manual entry. For the two built-in examples, a saved result from an earlier run of the same model is used instead and is labelled "Saved example result". "Enter by hand" opens an empty form without any reading.

## 6. Review panel and validation

Fields: event name, type, first and last day, venue, each supplier (name as written, registration number, role, dependency period from/to, backup: none / stated by applicant / confirmed by underwriter), coverage limit, deductible, estimated covered loss, supplier failure cover.

Flags: **missing**, **uncertain** (a guess, for example type from the name), **conflict** (two different values found; alternatives are shown), **invalid**. A header line says how many fields need attention. The panel is never shown as "all clear" when something is missing.

Validation:

| Check | Effect |
|---|---|
| Missing first or last day, invalid date | Insufficient information |
| Last day before first day | Error, insufficient information |
| Missing, non-numeric or negative limit, deductible or loss | Insufficient information (never 0) |
| Deductible equal to or above the limit | Warning |
| Dependency period outside or reversed | Error on that supplier |
| Cover not stated or unclear | Exposure shown as potential, status at most "pending verification" |
| Supplier identity not confirmed (name match only) | Pending verification; "Same / Different / Undo" buttons |
| Backup stated by the applicant | Treated as hypothetical until the underwriter confirms it |

## 7. Matching names to companies

1. **Registration number (CR)**: an exact 10-digit match with the same role links automatically.
2. **Name**: normalised name (Arabic letter forms, diacritics, "&" and "and", punctuation) compared with every known spelling. Exact or similarity ≥ 0.6 gives a candidate that the underwriter must confirm ("Is X the same as Y?"). A CR that differs from the candidate's CR is shown as a conflict.
3. **AI suggestion**: if no name candidate is found, the model compares the name with known spellings; similarity ≥ 0.88 with a clear lead gives a suggestion, still to be confirmed.

Nothing found means "new to the portfolio". Removing a link to an insured event ("Remove link") excludes it from that scenario and is shown in the report.

## 8. The exposure calculation

For each policy and each scenario:

**Scenario exposure = min(limit, max(0, estimated covered loss × loss share × (1 − backup reduction) − deductible))**

- Loss share: 100% for full cancellation, or the partial-loss % chosen by the user.
- Backup reduction: 0, or the confirmed-backup % (Settings), or the simulator's % for the application.

A policy counts in a scenario only if:
1. it depends on the same company (same entity after matching),
2. its dependency period overlaps the failure window, and
3. its cover applies. "Covered" goes into **confirmed exposure**; "unclear" goes into **possible extra**; "excluded" adds nothing.

Rules:
- One policy is counted once per scenario, even if it lists the same supplier twice (periods are merged).
- Scenarios are never added together. Each supplier or venue failure is assessed alone; the headline uses the worst one.
- Failure window: the whole period the application needs the supplier, or the D-day window (1, 3 or custom) with the highest existing covered exposure inside that period. If D is longer than the need period, D-day windows containing it are used.
- Dependency period: given dates, or the default set-up days before the first day to the last day.
- **Existing exposure** = sum over counted covered policies. **If accepted** = existing + the application's exposure, only if the application's cover is "covered". **Possible extra** = unclear policies plus the application's exposure when its cover is unclear.
- Zero existing exposure is handled: the increase shows "Not applicable: no existing exposure", never a percentage or infinity.

Disclaimer shown under every result: *Simplified conditional exposure before reinsurance. It is not an actuarially validated expected loss, a predicted loss or a guaranteed payout, and it says nothing about how likely a failure is.*

## 9. Statuses and messages

| Status | When |
|---|---|
| **Exposure threshold exceeded** | A confirmed scenario is above the threshold if accepted. |
| **Insufficient information** | A required field is missing or invalid. |
| **Pending verification** | The result depends on an unconfirmed identity, unclear cover or a stated backup, or the possible extra would cross the threshold. |
| **Shared exposure within threshold** | Shared dependency confirmed, below the threshold. |
| **No shared dependency detected** | No insured event needs the same supplier or venue in the window. The text says "in the available data" and "This does not mean the event is free of risk." |

Priority when several scenarios differ: exceeded, then insufficient, then pending, then within, then none.

## 10. Mitigation simulator

Suggestions come from fixed, visible rules for the scenario in focus:

| Rule | Suggestion |
|---|---|
| Shared temporary power | Require an independent backup generator or alternative power supplier |
| Shared stage and sound | Require backup equipment or an alternative supplier |
| Shared venue | Require an alternative venue or a contingency plan |
| Exposure if accepted ≥ 80% of the threshold, or possible extra above it | Reduce the proposed coverage limit; refer for reinsurance review |
| Unconfirmed identity, unclear cover, stated backup, missing data | Request additional information (lists what) |

- Backup measures use a reduction % set by the user (slider, default 50%). The text says a backup rarely removes all loss; 100% is allowed but must be chosen.
- Reduce limit: suggests the largest limit that keeps the scenario within the threshold, editable.
- Results show existing, if accepted, after mitigation, reduction in SAR and %, and whether the scenario is now within the threshold. Other scenarios still above the threshold are named.
- Each measure is **Hypothetical** until "Evidence received" is ticked; then it is **Confirmed**. Referral and information requests are notes for the decision and do not change the numbers.
- The simulator never changes the application or the policy.

## 11. Timeline, threshold and scenario controls

- **Scenario picker**: one button per shared supplier or venue.
- **Outage length**: whole need period, 3 days, 1 day, custom (1 to 60 days).
- **Loss scenario**: full cancellation or partial loss (%).
- **Exposure threshold (SAR)**: input on the analysis and in Settings. Hint: "Hypothetical demonstration value. Your internal accumulation limit for one supplier or venue failure, not a policy coverage limit." Changing it updates bars, statuses, percentages, suggestions and the report.
- **Timeline**: one row for the new event and one per linked event: set-up days (light), event days (solid), failure window (shaded band), unclear cover in amber, nearby events outside the window dashed. Date axis mirrors in Arabic.

## 12. Portfolio data: synthetic or imported CSV

Settings, "Portfolio data": switch between the synthetic portfolio (36 events) and an imported CSV.

- Template: "Download template (CSV)" gives the synthetic portfolio in the import format, UTF-8 with BOM for Excel.
- Columns: `policy_id, event_name, event_name_ar, event_type, event_start, event_end, venue, role, supplier_name, supplier_cr, dependency_from, dependency_to, coverage_status, coverage_limit, deductible, estimated_covered_loss, backup_confirmed`. One row per dependency; several rows per policy.
- Required: policy_id, event_name, event_start, event_end, role, supplier_name, coverage_limit, deductible.
- Validation report: rows skipped with reasons (missing fields, invalid dates, end before start, unknown role, non-numeric or negative amounts, duplicates), and warnings (conflicting event details for the same policy, missing estimated loss set to the limit, missing cover treated as unclear, same name with different CRs kept separate).
- Suppliers are grouped by CR first, then by normalised name and role.
- **Local only**: the file is read in the browser, nothing is uploaded or stored, and imported data is cleared on reload. The settings text says so.

## 13. Portfolio overview, report and decision history

- **Portfolio overview** (folded, secondary): for each supplier and venue, the highest one-day exposure if it fails, the peak date, events on that date, total events; flagged when approaching (≥ 80%) or over the threshold. Each row opens its evidence. The full policy list is in a further fold.
- **Assessment report**: "Download assessment" (HTML file) or "Print assessment" (browser print, save as PDF). In the current language and direction. Contains the application as read, flags, each scenario with numbers and window, linked events, selected mitigations and their status, the decision and reason if chosen, settings used and the disclaimer.
- **Decision history**: "Save decision" keeps it for this session. Only if "Also keep it in the decision history on this device" is ticked is it stored in this browser (localStorage). Settings shows the counts and "Clear history kept on this device". Imported portfolio data is never stored.
- **Reset all** (Settings) clears decisions, edits, mitigations, imported data, the threshold and assumptions. Language and the kept history stay.


## 14. Test data in full

All synthetic data is in `index.html` (and exportable with "Download template (CSV)"). Since v2 every policy also has an estimated covered loss equal to its limit (full cancellation), and dependencies may carry their own dates, cover and backup.

### 14.1 Companies and venues (15)

| ID | Role | English name | Arabic name | Registration no. | Extra spellings | Used by (policies) |
|---|---|---|---|---|---|---|
| pw1 | power | Diyaa Temporary Power | ضياء للطاقة المؤقتة | 7000000141 | Diyaa Temp Power Co.; Diyaa Power Rental; شركة ضياء للطاقة | 6: P-101, P-104, P-107, P-111, P-118, P-124 |
| pw2 | power | Sahm Generators | سهم للمولدات | 7000000388 | - | 9: P-102, P-103, P-109, P-114, P-119, P-121, P-128, P-130, P-131 |
| pw3 | power | Watan Power Solutions | وطن لحلول الطاقة | 7000000502 | - | 11: P-113, P-115, P-117, P-122, P-126, P-127, P-129, P-132, P-134, P-135, P-136 |
| st1 | stage | Arc Stage & Sound | آرك للمسارح والصوتيات | 7000000233 | ARC Stage and Sound Est.; مؤسسة آرك للصوتيات | 10: P-101, P-102, P-103, P-105, P-106, P-108, P-118, P-119, P-126, P-128 |
| st2 | stage | Layan Event Production | ليان لإنتاج الفعاليات | 7000000417 | - | 11: P-110, P-111, P-112, P-114, P-117, P-121, P-123, P-127, P-132, P-133, P-135 |
| st3 | stage | Sadaa Audio Visual | صدى للصوتيات والمرئيات | 7000000655 | - | 10: P-113, P-115, P-116, P-120, P-124, P-125, P-129, P-131, P-134, P-136 |
| vn1 | venue | Northfield Exhibition Centre | مركز الشمال للمعارض | - | - | 5: P-107, P-109, P-110, P-121, P-127 |
| vn2 | venue | Eastgate Convention Hall | قاعة البوابة الشرقية | - | - | 6: P-101, P-105, P-112, P-118, P-125, P-133 |
| vn3 | venue | City Arena | صالة المدينة | - | - | 5: P-102, P-106, P-111, P-123, P-126 |
| vn4 | venue | Al Wadi Open Grounds | ساحة الوادي المفتوحة | - | - | 4: P-103, P-131, P-134, P-135 |
| vn5 | venue | Riverside Park | منتزه الضفة | - | - | 3: P-104, P-116, P-120 |
| vn6 | venue | Old Town Square | ساحة البلدة القديمة | - | - | 3: P-108, P-114, P-128 |
| vn7 | venue | Lakeside Pavilion | جناح البحيرة | - | - | 3: P-115, P-124, P-132 |
| vn8 | venue | University Conference Centre | مركز مؤتمرات الجامعة | - | - | 5: P-113, P-117, P-122, P-129, P-136 |
| vn9 | venue | Desert Camp Grounds | ساحة مخيم الصحراء | - | - | 2: P-119, P-130 |

### 14.2 Insured events (36 policies, P-101 to P-136)

Rules built into the data: every deductible is 5% of the limit; every supplier is needed from one day before the event; line 1 of every schedule is the venue.

| Policy | Event (EN) | Event (AR) | Type | Event dates | Supplier needed from | Limit (SAR) | Deductible (SAR) | Supplier failure | Wording | Venue | Other dependencies (name as written, registration no., backup) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P-101 | Annual Logistics Conference | المؤتمر السنوي للخدمات اللوجستية | conference | 2027-02-10 to 2027-02-12 | 2027-02-09 | 3,000,000 | 150,000 | covered | covered | Eastgate Convention Hall | Diyaa Temporary Power as "Diyaa Temp Power Co.", CR 7000000141; Arc Stage & Sound |
| P-102 | Winter Evening Concert | حفل أمسية الشتاء | concert | 2027-02-11 to 2027-02-11 | 2027-02-10 | 2,200,000 | 110,000 | covered | covered | City Arena | Arc Stage & Sound as "ARC Stage and Sound Est.", CR 7000000233; Sahm Generators, backup confirmed |
| P-103 | Heritage Food Festival | مهرجان الأطعمة التراثية | festival | 2027-02-08 to 2027-02-13 | 2027-02-07 | 1,800,000 | 90,000 | unknown | unknownA | Al Wadi Open Grounds | Arc Stage & Sound as "مؤسسة آرك للصوتيات"; Sahm Generators as "سهم للمولدات" |
| P-104 | Family Lights Festival | مهرجان أضواء العائلة | festival | 2027-02-09 to 2027-02-14 | 2027-02-08 | 4,000,000 | 200,000 | covered | covered | Riverside Park | Diyaa Temporary Power as "شركة ضياء للطاقة", CR 7000000141 |
| P-105 | Healthcare Quality Forum | ملتقى جودة الرعاية الصحية | conference | 2027-02-13 to 2027-02-14 | 2027-02-12 | 1,500,000 | 75,000 | covered | covered | Eastgate Convention Hall | Arc Stage & Sound |
| P-106 | Indoor Padel Open | بطولة البادل الداخلية | sports | 2027-02-13 to 2027-02-14 | 2027-02-12 | 1,200,000 | 60,000 | excluded | excluded | City Arena | Arc Stage & Sound |
| P-107 | Interior Design Exhibition | معرض التصميم الداخلي | exhibition | 2027-02-11 to 2027-02-13 | 2027-02-10 | 2,500,000 | 125,000 | unknown | unknownB | Northfield Exhibition Centre | Diyaa Temporary Power as "Diyaa Power Rental" |
| P-108 | Orchestra Night | ليلة الأوركسترا | concert | 2027-02-12 to 2027-02-12 | 2027-02-11 | 2,000,000 | 100,000 | covered | covered | Old Town Square | Arc Stage & Sound as "ARC Stage and Sound Est.", CR 7000000233 |
| P-109 | Automotive Aftermarket Expo | معرض قطع غيار السيارات | exhibition | 2027-02-15 to 2027-02-17 | 2027-02-14 | 2,800,000 | 140,000 | covered | covered | Northfield Exhibition Centre | Sahm Generators, CR 7000000388, backup confirmed |
| P-110 | Education Supplies Expo | معرض المستلزمات التعليمية | exhibition | 2027-02-19 to 2027-02-21 | 2027-02-18 | 1,900,000 | 95,000 | covered | covered | Northfield Exhibition Centre as "مركز الشمال للمعارض" | Layan Event Production |
| P-111 | Spring Gala | حفل الربيع | concert | 2027-03-20 to 2027-03-20 | 2027-03-19 | 2,400,000 | 120,000 | covered | covered | City Arena | Diyaa Temporary Power; Layan Event Production as "ليان لإنتاج الفعاليات" |
| P-112 | Fintech Meetup | لقاء التقنية المالية | conference | 2027-02-23 to 2027-02-24 | 2027-02-22 | 1,600,000 | 80,000 | covered | covered | Eastgate Convention Hall | Layan Event Production |
| P-113 | Retail Leaders Forum | منتدى قادة التجزئة | conference | 2027-02-02 to 2027-02-03 | 2027-02-01 | 1,400,000 | 70,000 | covered | covered | University Conference Centre | Watan Power Solutions; Sadaa Audio Visual |
| P-114 | Classical Strings Evening | أمسية الوتريات الكلاسيكية | concert | 2027-02-04 to 2027-02-04 | 2027-02-03 | 1,100,000 | 55,000 | covered | covered | Old Town Square | Layan Event Production; Sahm Generators, CR 7000000388 |
| P-115 | Coffee Culture Festival | مهرجان ثقافة القهوة | festival | 2027-02-18 to 2027-02-20 | 2027-02-17 | 1,600,000 | 80,000 | covered | covered | Lakeside Pavilion | Watan Power Solutions; Sadaa Audio Visual as "صدى للصوتيات والمرئيات" |
| P-116 | City Half Marathon | نصف ماراثون المدينة | sports | 2027-02-26 to 2027-02-26 | 2027-02-25 | 900,000 | 45,000 | excluded | excluded | Riverside Park | Sadaa Audio Visual |
| P-117 | Agritech Exhibition | معرض التقنيات الزراعية | exhibition | 2027-03-01 to 2027-03-03 | 2027-02-28 | 2,100,000 | 105,000 | covered | covered | University Conference Centre | Watan Power Solutions, CR 7000000502; Layan Event Production |
| P-118 | Cybersecurity Summit | قمة الأمن السيبراني | conference | 2027-03-08 to 2027-03-09 | 2027-03-07 | 2,600,000 | 130,000 | covered | covered | Eastgate Convention Hall | Diyaa Temporary Power, CR 7000000141; Arc Stage & Sound |
| P-119 | Desert Nights Concert | حفل ليالي الصحراء | concert | 2027-03-11 to 2027-03-11 | 2027-03-10 | 2,300,000 | 115,000 | unknown | unknownA | Desert Camp Grounds | Sahm Generators; Arc Stage & Sound as "ARC Stage and Sound Est." |
| P-120 | Kite Festival | مهرجان الطائرات الورقية | festival | 2027-03-13 to 2027-03-14 | 2027-03-12 | 800,000 | 40,000 | covered | covered | Riverside Park | Sadaa Audio Visual |
| P-121 | Jewellery and Watches Show | معرض المجوهرات والساعات | exhibition | 2027-03-16 to 2027-03-18 | 2027-03-15 | 3,200,000 | 160,000 | covered | covered | Northfield Exhibition Centre | Sahm Generators, backup confirmed; Layan Event Production |
| P-122 | Water Technology Conference | مؤتمر تقنيات المياه | conference | 2027-03-22 to 2027-03-23 | 2027-03-21 | 1,500,000 | 75,000 | covered | covered | University Conference Centre | Watan Power Solutions |
| P-123 | Youth Basketball Cup | كأس السلة للشباب | sports | 2027-03-25 to 2027-03-27 | 2027-03-24 | 1,000,000 | 50,000 | covered | covered | City Arena | Layan Event Production |
| P-124 | Spring Flower Festival | مهرجان زهور الربيع | festival | 2027-03-28 to 2027-04-02 | 2027-03-27 | 2,000,000 | 100,000 | covered | covered | Lakeside Pavilion | Diyaa Temporary Power as "ضياء للطاقة المؤقتة"; Sadaa Audio Visual |
| P-125 | Logistics Tech Day | يوم تقنيات الخدمات اللوجستية | conference | 2027-04-05 to 2027-04-05 | 2027-04-04 | 700,000 | 35,000 | covered | covered | Eastgate Convention Hall | Sadaa Audio Visual |
| P-126 | Film Music Night | ليلة موسيقى الأفلام | concert | 2027-04-08 to 2027-04-08 | 2027-04-07 | 1,900,000 | 95,000 | covered | covered | City Arena | Arc Stage & Sound, CR 7000000233; Watan Power Solutions |
| P-127 | Real Estate Expo | معرض العقار | exhibition | 2027-04-11 to 2027-04-14 | 2027-04-10 | 3,500,000 | 175,000 | covered | covered | Northfield Exhibition Centre | Watan Power Solutions; Layan Event Production |
| P-128 | Children's Theatre Week | أسبوع مسرح الطفل | festival | 2027-04-15 to 2027-04-21 | 2027-04-14 | 1,300,000 | 65,000 | unknown | unknownB | Old Town Square | Arc Stage & Sound; Sahm Generators |
| P-129 | Medical Devices Forum | ملتقى الأجهزة الطبية | conference | 2027-04-19 to 2027-04-20 | 2027-04-18 | 1,800,000 | 90,000 | covered | covered | University Conference Centre | Watan Power Solutions; Sadaa Audio Visual |
| P-130 | Cycling Tour Stage | مرحلة طواف الدراجات | sports | 2027-04-23 to 2027-04-23 | 2027-04-22 | 1,200,000 | 60,000 | excluded | excluded | Desert Camp Grounds | Sahm Generators |
| P-131 | Handmade Crafts Market | سوق الحرف اليدوية | exhibition | 2027-04-24 to 2027-04-27 | 2027-04-23 | 900,000 | 45,000 | covered | covered | Al Wadi Open Grounds | Sahm Generators; Sadaa Audio Visual |
| P-132 | Jazz on the Lake | جاز على البحيرة | concert | 2027-04-29 to 2027-04-29 | 2027-04-28 | 1,400,000 | 70,000 | covered | covered | Lakeside Pavilion | Layan Event Production; Watan Power Solutions |
| P-133 | HR Leaders Meetup | لقاء قادة الموارد البشرية | conference | 2027-02-16 to 2027-02-17 | 2027-02-15 | 1,000,000 | 50,000 | covered | covered | Eastgate Convention Hall | Layan Event Production |
| P-134 | Pet Care Expo | معرض رعاية الحيوانات الأليفة | exhibition | 2027-02-24 to 2027-02-26 | 2027-02-23 | 1,100,000 | 55,000 | covered | covered | Al Wadi Open Grounds | Watan Power Solutions; Sadaa Audio Visual |
| P-135 | Street Food Weekend | عطلة أكل الشوارع | festival | 2027-03-19 to 2027-03-20 | 2027-03-18 | 1,200,000 | 60,000 | covered | covered | Al Wadi Open Grounds | Watan Power Solutions; Layan Event Production |
| P-136 | Energy Transition Dialogue | حوار تحول الطاقة | conference | 2027-04-26 to 2027-04-27 | 2027-04-25 | 2,200,000 | 110,000 | covered | covered | University Conference Centre | Watan Power Solutions; Sadaa Audio Visual |

Totals: 36 policies, 93 supplier schedule lines. Cover: 29 covered, 3 excluded (P-106, P-116, P-130), 4 unclear (P-103, P-107, P-119, P-128). Confirmed backups: P-102 (Sahm), P-109 (Sahm), P-121 (Sahm).

The three bottlenecks hidden in the data:
- **Diyaa Temporary Power** is needed by P-101, P-104 and P-107 in the same week of February.
- **Arc Stage & Sound** serves 6 events between 7 and 14 February (P-101, P-102, P-103, P-105, P-106, P-108).
- **Northfield Exhibition Centre** hosts exhibitions back to back (P-107 11 to 13 Feb, P-109 15 to 17 Feb, P-110 19 to 21 Feb).

### 14.3 Supplier failure wording (policy clauses)

| Code | English text | Used by |
|---|---|---|
| covered | Clause 2.1: Cover extends to cancellation caused by the failure of a supplier or venue named in the supplier schedule. | all covered policies |
| excluded | Exclusion 5(c): This policy does not cover cancellation caused by the failure of any contractor or supplier. | P-106, P-116, P-130 |
| unknownA | Clause 2.1 refers to Endorsement E-1 for named suppliers. Endorsement E-1 is referenced but was not attached to the file. | P-103, P-119 |
| unknownB | The schedule lists supplier failure as covered, but Endorsement E-3 limits it to “approved suppliers” without listing them. | P-107, P-128 |

Each has an Arabic version.

### 14.4 Sample applications (4)

| Key | Event | Type | Dates | Limit / deductible (SAR) | Cover | Dependencies as written |
|---|---|---|---|---|---|---|
| summit | Smart Cities Summit (قمة المدن الذكية) | conference | 11 to 12 Feb 2027 | 3,600,000 / 180,000 | covered | Venue "Crown Hotel Ballroom"; Power "Diyaa Temporary Power Company", CR 7000000141; Stage "Arc Stage and Sound" |
| gala | Business Awards Gala (حفل جوائز الأعمال) | concert | 12 Feb 2027 | 2,500,000 / 125,000 | covered | Venue "Palm Hotel Hall"; Stage "ARC Stage and Sound Est.", CR 7000000233; Power "Watan Power Solution" |
| expo | Home and Garden Expo (معرض المنزل والحديقة) | exhibition | 13 to 16 Feb 2027 | 2,400,000 / 120,000 | covered | Venue "Northfield Exhibition Center"; Power "Sahm Generators", CR 7000000388 |
| fair | Spring Book Fair (معرض كتاب الربيع) | exhibition | 4 to 6 Mar 2027 | 2,000,000 / 100,000 | covered | Venue "Central Library Hall"; Power "Sahm Generators", CR 7000000388 |

---

## 15. Results for the four samples

Default settings: threshold SAR 10M, set-up 1 day, confirmed backup 50%, full cancellation, whole need period. Each line is one scenario (never summed).

| Sample | Scenario | Match | Events in window | Existing | Application adds | If accepted | Possible extra | Scenario status | Overall |
|---|---|---|---|---|---|---|---|---|---|
| Smart Cities Summit | Diyaa Temporary Power | CR | 3 | 6,650,000 | 3,420,000 | **10,070,000** | 2,375,000 | exceeded | **Exposure threshold exceeded** |
| | Arc Stage & Sound | name, to confirm | 6 | 8,265,000 | 3,420,000 | 11,685,000 | 1,710,000 | pending | |
| Business Awards Gala | Arc Stage & Sound | CR | 6 | 8,265,000 | 2,375,000 | **10,640,000** | 1,710,000 | exceeded | **Exposure threshold exceeded** |
| | Watan Power Solutions | name, to confirm | 0 | 0 | 2,375,000 | 2,375,000 | 0 | none | |
| Home and Garden Expo | Northfield Exhibition Centre | name, to confirm | 2 | 2,660,000 | 2,280,000 | 4,940,000 | 2,375,000 | pending | **Pending verification** |
| | Sahm Generators | CR | 2 | 1,260,000 | 2,280,000 | 3,540,000 | 1,710,000 | within | |
| Spring Book Fair | Sahm Generators | CR | 0 | 0 | 1,900,000 | 1,900,000 | 0 | none | **No shared dependency detected** |

Application exposure example (Summit): min(3,600,000, 3,600,000 − 180,000) = 3,420,000.

Summit with the suggested backup generator at 50%: application adds min(3.6M, 1.8M − 0.18M) = 1,620,000, so exposure after mitigation is 8,270,000 (SAR 1.8M lower, 82.7% of the threshold), marked hypothetical until evidence is ticked. Suggestions shown for Summit: backup generator, reduce limit, refer to reinsurance, request information.

Compared with v1: Summit and Gala headline numbers are unchanged (6.65M to 10.07M; 8.265M to 10.64M). Expo power changes from 0 to 2.28M (v1) to 1.26M to 3.54M, because two events with a confirmed backup now count at 50% instead of being dropped; Expo's overall status is "pending verification" because its venue name still needs confirming. Book Fair stays "no shared dependency".

## 16. Guided demo

Start from "Guided demo" in the header. The tour runs on the real tool with a spotlight and a card (Back / Next, arrow keys, Escape to leave; mirrored in Arabic). Every number is computed live.

1. A new application arrives (Smart Cities Summit text).
2. The AI reads it (live model; saved result if the model cannot load, labelled).
3. Shared supplier and overlap: Diyaa Temporary Power, 3 insured events, the timeline.
4. Exposure before and after: SAR 6.65M to SAR 10.07M, +SAR 3.42M (+51.4%).
5. Threshold: 100.7% of the hypothetical SAR 10M, SAR 70K above it.
6. Recommended mitigation from the rules: backup generator or alternative supplier.
7. Simulation: 50% assumed reduction, revised exposure SAR 8.27M, within the threshold, hypothetical.
8. Evidence and decision: every number links to its source; the underwriter decides and can download the assessment.

The summary screen lists the supplier, events, before/after, added SAR, threshold use, the mitigation, revised exposure, AI reading time and calculation time. Starting the demo resets the state; leaving it returns to a clean tool.

## 17. Offline use and the AI model

- Model: multilingual-e5-small (int8 ONNX, about 118 MB) plus tokenizer and runtime, about 157 MB in total, served from the same site in chunks.
- Indicators under the Check button: "Reading model: not loaded yet / loading n% / ready / could not load" and "Offline: not prepared / ready / not available here".
- Settings, "Offline use and AI model": **Prepare this device for offline use** downloads the page and all model files into the browser cache (progress shown); **Remove offline files** deletes them; **Load the reading model now** warms it up.
- `sw.js` serves cached files first, and the page network-first with the cached copy as fallback. It never caches anything until the user asks.
- A banner ("You are offline. Everything already on this device still works.") shows when the browser is offline.
- Tested: prepare, switch the network off, open a fresh page, load the example and run the live AI reading from cache (section 18).
- Running locally offline: `node build.js`, then serve `dist/` with any static server (for example `node tests/serve.js dist 8080`) and open http://localhost:8080. Opening `index.html` directly from disk cannot load the model (browser security); rules, the saved examples and manual entry still work.

## 18. Tests and measured results

Run after `node build.js`:

| Script | What it checks |
|---|---|
| `node tests/eval.js` | Extraction and matching on `tests/cases.json` (40 labelled EN/AR applications), in two modes: rules only, and rules + AI. Writes `tests/results/eval.json`. |
| `node tests/calc.js` | Re-implements the exposure rule independently from the raw synthetic data and compares every scenario of the 4 samples across 72 setting combinations (loss mode, backup %, set-up days, outage length), plus regressions and properties. Writes `tests/results/calc.json`. |
| `node tests/ui.js` | Browser checks: 4 views × EN/AR × desktop/phone width (no horizontal scroll, RTL), simulator, threshold, report download, CSV import (valid and invalid), guided demo, reset, offline. Writes `tests/results/ui.json`. |

The test cases were written by the developer, so these are regression checks, not an independent benchmark. 30 "dev" cases were used while fixing the rules; 10 "holdout" cases were written afterwards and first run before any further change.

Measured on 3 December 2026 (cloud container, headless Chromium):

| Measure | Result |
|---|---|
| Field accuracy, rules + AI, all 40 cases (8 fields each) | 318 / 320 (99.4%) |
| Field accuracy, holdout cases, first run before fixes | 92.5% (74 / 80). Fixed after: reversed date ranges were kept as a 1-day event; "SAR 850k with a 5% deductible" lost the deductible. Now 79 / 80. |
| Supplier and venue matching, rules + AI (72 expected links, 48 roles with none) | precision 98.6%, recall 100% (72 correct, 1 wrong candidate) |
| Matching, rules only | precision 100%, recall 81.9% (names without a label need the AI) |
| Names found by the AI rather than a label (correct links) | 13 of 72 |
| AI reading time per application (median, model loaded) | about 0.5 s |
| Model load time (files local) | about 2.9 s |
| Exposure calculation per application (median) | under 1 ms |
| Independent calculation check | 1,461 / 1,461 checks agree |
| Regressions on 4 samples | all pass (section 15) |
| Browser checks | 33 / 33 pass |
| Offline reading after a fresh page load with the network off | works, about 4.5 s including model start |

Remaining errors in the labelled set: "مغطى بموجب الملحق" (covered under the endorsement) is read as unclear, because an endorsement reference is treated as needing a check; "Fireworks Show" is guessed as an exhibition from the word "show" (flagged as a guess); "صدى برو للصوتيات" is offered as a possible match for "صدى للصوتيات والمرئيات" (it is a different company; the underwriter is asked to confirm, it is not linked automatically).

## 19. Hosting, build and deployment

- Vercel runs `node build.js` on every push to `main` and serves `dist/`.
- `build.js` downloads two pinned npm packages (the model package and @huggingface/transformers 3.5.2), rebuilds the chunked AI files, copies `index.html` and `sw.js`, and checks the SHA-1 of every file. Any change to `index.html` or `sw.js` needs its hash updated in `build.js`.

## 20. Known limitations

- Only three roles are read (venue, temporary power, stage and sound), one name per role. Catering, security and other suppliers are not modelled.
- The model recognises roles; it does not understand policy wording. Cover status comes from keyword rules and should always be checked against the wording.
- Dates must include a year; ranges across years and formats like "the second weekend of March" are not read.
- The exposure is a conditional scenario, before reinsurance, with no probabilities, pricing or correlation between suppliers.
- The portfolio overview uses the portfolio as it stands, without the new application.
- Imported CSV data is lost on reload by design.
- The first live reading downloads about 157 MB unless offline files were prepared.
- All companies, events and policies are synthetic.
