# A5.14 visual restoration R2 — candidate, not accepted

Base: `5520be5ad3a4d24fdbfade2ba591d1e0c2ba8b7f` (Issue #7). No changes to main, V0.9 or the existing business stores.

## Evidence and scope
The product owner provided the local R1 validation report: typecheck/build/dev passed, 434/436 assertions passed. R1 had two failures: the outdated 196px sidebar expectation and the inaccessible mobile load-more control. It also reported login width 213 vs reference 460, settings content 529 vs 915, vertically wrapped reader tabs, tall notebook cards, busy learning side panel, and other visual gaps. These are reported measurements, not R2 test results.

## R2 changes
- Adopt the approved 186px desktop sidebar as the D1 assertion; retain collapse, persistence and all other checks.
- Put the load-more control in the visible list footer, preserving automatic scroll loading and the end state. Apply to personal library and notebook detail.
- Reset inherited auth grid to one centered track; stretch settings content to the 1100px reference layout (170px navigation, 15px gap, 915px content at full width).
- Keep reader tabs on one horizontal line; compact notebook cards; make mobile setting categories fully accessible; fold secondary learning preferences into a native expandable group without removing controls; remove task backdrop and improve dark text colors.
- Preserve the R1 source-level background, typography, table, sidebar and inline detail work. No rewrite of stores/services/routes or fake screenshots.

## Required before merge
Run full Vue typecheck/build and D1–D6, UX and V0.9 checks, compare all reference states with actual Vue screenshots at matched viewport/theme/fixture. Confirm 186px sidebar, 460px auth card, settings stretch, reader tab text, load-more keyboard/viewport access, 46px rows, notebook cards, dark readability. Import/export workflow and full-screen visual parity remain open; per-meaning POS is still a product/data integration gap. R2 is a source candidate, not a visual acceptance or release. Do not merge, close #7, or enter M3 before verification and product approval.
