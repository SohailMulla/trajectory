// Local-only fixtures used when TRAJECTORY_MOCK=1 (never on the deployed app).
const PROFILE = {
  headline: "Final-year computer engineering student with shipped React work but no test or cloud-ops evidence",
  currentLevel: "student",
  summary: "Builds and deploys React/Next.js products for real users, including a shop dashboard in daily use. Depth is thin where hiring teams probe: no automated tests, no CI, no team code review, AWS used at console level only.",
  skills: [
    { name: "React and Next.js", level: 3, evidence: "FoneZone dashboard and portfolio are React/Next.js and deployed on Vercel; FoneZone is used by a shop.", source: "projects" },
    { name: "TypeScript", level: 2, evidence: "Portfolio is written in TypeScript; no other project states it.", source: "cv" },
    { name: "API integration and data fetching", level: 2, evidence: "Supabase-backed screens in FoneZone and QRGrow with MongoDB.", source: "projects" },
    { name: "Testing (unit and integration)", level: 0, evidence: "Material states explicitly that no project has a test suite.", source: "cv" },
    { name: "CSS layout and design systems", level: 2, evidence: "Custom UI for FoneZone and the parlour counter app, responsive screens.", source: "projects" },
    { name: "Git workflow and code review", level: 1, evidence: "Pushes and PRs to own repositories only; no review experience stated.", source: "cv" },
    { name: "Deployment and CI", level: 1, evidence: "Manual Vercel deploys and GitHub Pages; no CI pipeline in any project.", source: "projects" },
    { name: "AWS fundamentals", level: 1, evidence: "Console, EC2 instances and a VPS on a student account; no IaC, CI/CD or monitoring.", source: "cv" },
    { name: "Accessibility and semantics", level: 0, evidence: "No mention of keyboard paths, labels or contrast checks.", source: "inferred" }
  ],
  signals: [
    { label: "Products in real use", detail: "FoneZone runs a shop's inventory and billing, which is stronger evidence than a tutorial clone.", kind: "strength" },
    { label: "No test evidence anywhere", detail: "Every project is verified by clicking through it, not by an automated suite.", kind: "risk" },
    { label: "Console-level cloud only", detail: "AWS work stops at EC2 and a VPS, with no infrastructure as code.", kind: "risk" }
  ]
};

const GAPS = {
  requirements: [
    { skill: "React component architecture", importance: "core", targetLevel: 3, why: "Screens are judged on component boundaries, state ownership and re-render behaviour." },
    { skill: "TypeScript in production", importance: "core", targetLevel: 3, why: "Teams expect typed props, API contracts and no any in shared code." },
    { skill: "Testing (unit and integration)", importance: "core", targetLevel: 2, why: "Untested UI is a common reason juniors fail probation." },
    { skill: "API integration and data fetching", importance: "core", targetLevel: 3, why: "Caching, loading and error states are what make a demo a product." },
    { skill: "CSS layout and design systems", importance: "important", targetLevel: 3, why: "Responsive layout and spacing systems separate junior from hireable." },
    { skill: "Git workflow and code review", importance: "important", targetLevel: 2, why: "Branching, PR descriptions and review replies are part of week one." },
    { skill: "Accessibility and semantics", importance: "important", targetLevel: 2, why: "Keyboard paths, labels and focus states are a review checklist item." },
    { skill: "Deployment and CI", importance: "nice", targetLevel: 2, why: "A live URL plus a green pipeline is the fastest credibility signal." }
  ],
  gaps: [
    { skill: "Testing (unit and integration)", currentLevel: 0, targetLevel: 2, severity: "critical", evidenceKind: "missing", evidence: "The material says no project has a test suite, and no test file is named anywhere.", why: "You cannot show that your code survives change, which is the first thing a reviewer checks in a junior PR.", proofTask: "A pull request that adds Vitest tests to FoneZone's billing logic, with a failing-then-passing commit." },
    { skill: "TypeScript in production", currentLevel: 2, targetLevel: 3, severity: "major", evidenceKind: "weak", evidence: "Only the portfolio is described as TypeScript; FoneZone and QRGrow do not say.", why: "Shared code without types is where most review comments land.", proofTask: "Migrate FoneZone's data layer to typed Supabase queries with generated database types." },
    { skill: "Git workflow and code review", currentLevel: 1, targetLevel: 2, severity: "major", evidenceKind: "weak", evidence: "PRs exist only in your own repositories, with no review thread.", why: "Review is a daily ritual; never having received one reads as untested collaboration.", proofTask: "Three PRs to an open-source repo with review replies, plus a written PR description on your own work." },
    { skill: "Deployment and CI", currentLevel: 1, targetLevel: 2, severity: "major", evidenceKind: "weak", evidence: "Deploys are manual Vercel pushes; no workflow file appears in any project.", why: "A green pipeline next to the repo link answers 'does this person ship safely?' before the interview.", proofTask: "A GitHub Actions workflow running typecheck and tests on every PR to FoneZone." },
    { skill: "Accessibility and semantics", currentLevel: 0, targetLevel: 2, severity: "major", evidenceKind: "missing", evidence: "No mention of keyboard paths, labels, focus states or contrast.", why: "Reviewers check the tab order of a live demo within a minute.", proofTask: "An accessibility pass on FoneZone with keyboard navigation and a recorded Lighthouse audit." },
    { skill: "React component architecture", currentLevel: 3, targetLevel: 3, severity: "minor", evidenceKind: "implied", evidence: "FoneZone and QRGrow are described as React apps in use, but no structure or state decisions are described.", why: "The evidence is there but undocumented, so it does not help you in a screen.", proofTask: "A short written breakdown of FoneZone's state model, linked from the README." }
  ],
  strengths: [
    "A dashboard in daily use by a real shop, which is stronger than a tutorial project.",
    "Deployed work across three stacks, so the deploy step is not new to you.",
    "Clear written material: the gaps are visible rather than hidden."
  ],
  fitNote: "You are one proof artifact away from being a credible frontend candidate: the build ability is there, the verification story is not."
};

const PLAN = {
  objective: "Close the verification gap: make FoneZone a typed, tested, CI-checked product and publish the evidence.",
  weeks: [
    { week: 1, theme: "Make one project verifiable", focusGaps: ["Testing (unit and integration)", "Deployment and CI"], tasks: [
      { id: "w1-t1", title: "Write your first three tests against FoneZone billing logic", type: "build", hours: 3, gap: "Testing (unit and integration)", detail: "Set up Vitest, extract the dues calculation into a pure function, and test the three cases that would actually break: partial payment, discount, and a missing customer record.", resource: { title: "Vitest getting started", url: "https://vitest.dev/guide/", why: "Fastest setup for a Vite/Next project." } },
      { id: "w1-t2", title: "Add a CI workflow that runs typecheck and tests", type: "build", hours: 2, gap: "Deployment and CI", detail: "One GitHub Actions file on pull_request: npm ci, tsc --noEmit, vitest run. Break it on purpose once to see it go red.", resource: { title: "GitHub Actions quickstart", url: "https://docs.github.com/en/actions/quickstart", why: "Node workflow template you can trim." } },
      { id: "w1-t3", title: "Write the PR that ships it, with a real description", type: "prove", hours: 1, gap: "Git workflow and code review", detail: "Branch, two commits (tests fail, then pass), a description that says what changed and why. Link it from the README." }
    ] },
    { week: 2, theme: "Type the data layer", focusGaps: ["TypeScript in production"], tasks: [
      { id: "w2-t1", title: "Generate Supabase types and migrate the queries", type: "build", hours: 4, gap: "TypeScript in production", detail: "Run the Supabase type generator, replace the untyped client calls in FoneZone's inventory and sales screens, and delete the any casts.", resource: { title: "Generating types for Supabase", url: "https://supabase.com/docs/guides/api/rest/generating-types", why: "Official generator and CLI usage." } },
      { id: "w2-t2", title: "Make one API contract explicit", type: "learn", hours: 2, gap: "TypeScript in production", detail: "Read the TypeScript handbook sections on generics and narrowing, then type the sales-entry payload so a wrong shape fails at build time.", resource: { title: "TypeScript handbook", url: "https://www.typescriptlang.org/docs/handbook/2/narrowing.html", why: "Narrowing is what makes runtime data safe." } },
      { id: "w2-t3", title: "Record a two-minute walkthrough of the typed flow", type: "prove", hours: 1, gap: "TypeScript in production", detail: "Screen recording: introduce a type error, show the build fail, fix it. This is the clip you send with an application." }
    ] },
    { week: 3, theme: "Make it usable without a mouse", focusGaps: ["Accessibility and semantics"], tasks: [
      { id: "w3-t1", title: "Keyboard and label pass on FoneZone", type: "build", hours: 3, gap: "Accessibility and semantics", detail: "Tab through every screen, fix focus order and visible focus, label the inputs, and replace div-buttons. Keep a before/after list.", resource: { title: "MDN accessibility guide", url: "https://developer.mozilla.org/en-US/docs/Web/Accessibility", why: "The checklist you can work down screen by screen." } },
      { id: "w3-t2", title: "Lighthouse and axe audit, before and after", type: "prove", hours: 2, gap: "Accessibility and semantics", detail: "Run Lighthouse accessibility and axe on the same screen before and after. Screenshot both scores into the README.", resource: { title: "axe DevTools", url: "https://www.deque.com/axe/devtools/", why: "Catches the issues Lighthouse misses." } },
      { id: "w3-t3", title: "Write FoneZone's architecture note", type: "prove", hours: 2, gap: "React component architecture", detail: "Half a page: screen map, where state lives, what is server data vs local, and the one decision you would change. Link it from the README." }
    ] },
    { week: 4, theme: "Turn the work into an application", focusGaps: ["Git workflow and code review", "Deployment and CI"], tasks: [
      { id: "w4-t1", title: "Send three small PRs to an open-source React repo", type: "prove", hours: 4, gap: "Git workflow and code review", detail: "Pick issues labelled good first issue in a library you actually use (TanStack, shadcn, or a docs typo). Follow each repo's contributing guide, reply to review comments.", resource: { title: "GitHub good first issues", url: "https://github.com/topics/good-first-issue", why: "Filtered list of entry points." } },
      { id: "w4-t2", title: "Rewrite the CV project entries as evidence", type: "prove", hours: 2, gap: "Git workflow and code review", detail: "Each project line becomes: what it does, who uses it, what you verified. Link the test suite, CI badge and demo." },
      { id: "w4-t3", title: "Ship the profile refresh", type: "prove", hours: 1, gap: "Deployment and CI", detail: "Pin FoneZone, add the CI badge, and put the walkthrough video at the top of the README." }
    ] }
  ],
  projects: [
    { title: "FoneZone, hardened", level: "intermediate", brief: "Take the dashboard a real shop already uses and give it the things a reviewer looks for: tests, CI, typed data, accessible screens. Small surface, deep proof.", gapsClosed: ["Testing (unit and integration)", "Deployment and CI", "TypeScript in production", "Accessibility and semantics"], deliverable: "A repo with a green pipeline, a test file a reviewer can read, and a before/after audit." },
    { title: "Review-ready open-source contribution", level: "advanced", brief: "Three merged or reviewed PRs in a library you use, each with a description that explains the change and the trade-off.", gapsClosed: ["Git workflow and code review"], deliverable: "Three PR links plus one review thread you replied to." }
  ],
  rationale: "Verification comes first because every other gap is cheaper to close once a test suite and a pipeline exist: they make the typing work checkable and the accessibility work measurable. Open-source review sits last so you bring evidence of your own standards to it."
};

const ADAPT = {
  changes: [
    { what: "Moved the open-source PRs from week 4 to week 3", why: "You finished the testing and CI work early, and review feedback takes days to arrive, so it needs a longer runway." },
    { what: "Cut the walkthrough recording from this plan", why: "The typed-flow recording already exists from last week, so re-recording it would not close a new gap." }
  ],
  plan: PLAN,
  rationale: "You are ahead of schedule on verification, so the plan brings the slowest feedback loop forward and drops work that no longer closes a gap."
};

const COACH = {
  read: "You are stuck at the point where the tests have to touch real data, not a made-up object.",
  cause: "scope",
  diagnosis: "The billing logic in FoneZone is tangled with the Supabase call, so there is nothing pure to test yet. That is a code-structure problem, not a testing problem, and it is why the first test feels enormous.",
  unblock: [
    { step: "Copy the dues calculation into a new file, dues.ts, taking plain numbers as arguments and returning a number.", minutes: 20 },
    { step: "Replace the call site with the imported function and run the app once to confirm nothing changed.", minutes: 15 },
    { step: "Write one test for the partial-payment case only. Run it, watch it pass.", minutes: 15 }
  ],
  nextAction: "Extract the dues function into dues.ts and get one passing test on it before you touch anything else.",
  resource: { title: "Vitest: getting started", url: "https://vitest.dev/guide/" }
};

const REPORT = {
  headline: "FoneZone now has tests, a green CI pipeline and typed data: three of six gaps have a checkable artifact behind them.",
  closed: ["Testing (unit and integration)", "Deployment and CI", "TypeScript in production"],
  remaining: [
    { skill: "Accessibility and semantics", severity: "major", nextStep: "Run the keyboard and label pass on the inventory screen." },
    { skill: "Git workflow and code review", severity: "major", nextStep: "Open the first good-first-issue PR this week." },
    { skill: "React component architecture", severity: "minor", nextStep: "Publish the architecture note in the FoneZone README." }
  ],
  nextSteps: ["Finish the accessibility audit and commit the before/after scores.", "Send one open-source PR with a description that explains the trade-off.", "Update the CV project lines to point at the test suite and the pipeline."],
  note: "The evidence is real but it is all in one project; a reviewer will want to see the same standards in a second repo."
};

function mockFor(action) {
  if (action === "parse") return PROFILE;
  if (action === "gaps") return GAPS;
  if (action === "plan") return PLAN;
  if (action === "adapt") return ADAPT;
  if (action === "coach") return COACH;
  if (action === "report") return REPORT;
  if (action === "probe") return { ok: true, note: "reachable" };
  throw new Error("no mock for " + action);
}

module.exports = { mockFor };
