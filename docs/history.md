# How it was built

The first version was built in December 2026, in six milestones (M1 to M6) and a round of extra tests. All of them are done. After that came the features that [Decisions and status](./HANDOFF.md#what-is-built-and-choices-worth-knowing) lists, with the choices behind them.

You need this page for one thing: the browser tests still use these names. `scripts/e2e.sh --grep @m2` runs the tests of milestone 2, and `f25-standard-topics.spec.ts` tests feature 25.

| Milestone                 | What it added                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| M1: Foundation            | Database, login with ESN Accounts, permissions, configurations, e-mail templates, switching parts off, files, live updates |
| M2: Voting                | Secret and public votes, show of hands, roll call with QR codes, weights, proxies, guests, exact majorities                |
| M3: Live wall             | Live questions and appreciations, signed or anonymous, with a projector screen                                             |
| M4: Topics, opportunities | Written questions and answers with search and export; opportunities with applications and private files                    |
| M5: Dashboard and profile | Announcements, deadlines, links, profile, badges and statistics                                                            |
| M6: Packaging             | Container image, files for a server, automatic checks, load test with 1,000 voters                                         |
| Final tests               | Every browser test passing, and extra tests for security, many people at once and limits                                   |

## Numbers of the features

- **M1**: `#1` CAS 2/3 Auth, `#2` Dev Login + Fake CAS, `#3` Bootstrap Admin & Login Restrictions, `#4` Session Management & Live Permissions, `#5` ESN Accounts Role Mapping, `#6` Public App Configuration, `#7` Admin Config & Global Roles, `#8` Editable MJML Email Templates (8 keys), `#9` Module Registry & Feature Toggles, `#10` Media & Attachments (`local` + inline `sharp`), `#11` Categories & Events CRUD, `#12` Realtime SSE Hub & `pg-boss` Infrastructure.
- **M2**: `#13` Voting Session Lifecycle & Types, `#14` Ballots & Options Management, `#15` Voter Roll / Weights / Proxies / ExcelJS, `#16` Start / Scrutineer SSE / Extend / Stop / Early End / Open Email, `#17` Live Ticket Reassignment & Audit Trail, `#18` Guest One-Time 128-bit Code / QR, `#19` Atomic Secret Idempotent Ballot Submission, `#20` Exact-Fraction Results / Publication / ExcelJS Exports, `#21` `IMMEDIATE` Voting, `#22` `ROLL_CALL` & 30s Rotating-QR Check-In.
- **M3**: `#23` Live Topics & Real-Time Messages (SSE `< 1s`), `#24` Live Wall Projector Mode & QR.
- **M4**: `#25` Standard Q&A Topics / FTS / Lifecycle / Export, `#26` Questions / Answers / Upvotes / Claps / Drafts, `#27` Opportunities CRUD & Lifecycle, `#28` Applications / Private Files / Review / Promote to Topic.
- **M5**: `#29` Dashboard (Comms, Deadlines, Links, Pending Votes), `#30` Profile & Badges (Built-In + Custom), `#31` Pseudonymised Engagement Statistics & Retention Cleanup.
- **M6**: `#32` Packaging, Self-Host Deploy, CI/CD, Docs & `k6` Load Test.

Features from 33 on came after the milestones. Some of those numbers are used for more than one feature.
