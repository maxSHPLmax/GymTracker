# Working rules for this repository

Gym tracker: an Android app plus a web version to track gym visits and exercises, with workout and rest timers. The process is the owner's DMCockpit process, adapted.

## Process
1. Discuss and decide in `docs/inception/`. Each decision gets an ID (D1, D2, ...) in the decision log in `docs/inception/lifecycle.md`. Unconfirmed recommendations are marked **Provisional** until the owner confirms them. Gaps are marked **[TBD]**; never invent decisions, dates or numbers.
2. Show every screen as a mock (a small self-contained HTML artifact, synthetic data) first. Approved mocks are copied to `docs/inception/mocks/` and listed in its README with their decision ID.
3. Build only after the owner says "please implement". A mock approval ("Looks good") is not that.
4. Build in small units. Each unit has a brief in `docs/inception/units/<unit>.md`. Each unit ends with tests, updated docs and a short report.
5. **Delegation (D18, owner, 3 Dec 2026).** The owner's part is to align with Claude on the inception: design, mocks, decisions and unit briefs. Claude does every other action:
   - After the owner's "Looks good" on a mock, Claude commits the mock to `docs/inception/mocks/` and lists it in the README. It may commit and push inception documents (decision log, briefs, handovers) as they are written.
   - After the owner's "please implement <unit>", Claude sets the brief to `Status: approved for build`, builds the unit on `unit/<name>`, runs the tests, merges to `main` and pushes. It reports what changed, what was tested and what was not verified.
   - Still the owner's: deploy to the Pi, anything outside GitHub and this project, deleting data, spending money, and any change to the hard rules.

## Two roles
- **Design session** (Claude, see `docs/inception/design-session.md`): discusses, proposes, draws mocks, records decisions, writes unit briefs. Writes only under `docs/inception/` and `docs/handover/`. Reserves decision IDs. Does not edit code.
- **Builder** (the same Claude on `unit/<name>`): builds an approved unit from its brief. Owns code, tests and `README.md`; adds the build record row (reserved ID) to the decision log and makes no other edit to `lifecycle.md`.
- A brief says **Status: approved for build** with the owner's "please implement" and its date before anything is built. It lists: decision IDs, mock files, rules as decided, acceptance criteria, files it may touch (docs and tests included), what is left out, reserved IDs, and an "Open questions" section. When a brief has a gap, the builder stops, writes the question under "Open questions" and does not decide it.

## Hard rules
- No tokens, secrets or personal data in the repository, chat or logs. Examples and fixtures are synthetic.
- The owner's workout data stays on the device unless the owner decides otherwise (D5, provisional). No analytics or third-party tracking without a decision.
- Plans, documents and code comments are in English.
- Update existing items; do not duplicate them.

## Working style
- Short reports: what changed, what was tested, what was not verified, what to check.
- Give recommendations with reasons and trade-offs; say when you disagree. Ask at most one question before starting work; number them if more are needed.
- Copy-paste commands go in code blocks: PowerShell for the owner's PC (separate lines or semicolons, never commas between commands).
- Git commit messages end with the attribution lines the session provides.

## Chat handover
At the end of a chat, or on "new chat", write `docs/handover/handover-YYYY-MM-DD.md` (state, decisions, open items, next step, a prompt to paste) and give the owner the prompt. Say when a chat gets long.

## Code conventions (provisional, with D4)
- TypeScript, Expo (React Native) with Expo Router; before writing code that touches an Expo API, read the docs for the installed SDK version.
- Every module has tests; the test command is kept in `README.md` once code exists.
- Android and web must both work; check both before a unit is reported done.
