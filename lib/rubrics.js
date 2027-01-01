const r = (skill, importance, targetLevel, why) => ({ skill, importance, targetLevel, why });

const RUBRICS = {
  frontend: {
    label: "Frontend Engineer",
    note: "Ships interfaces people trust: typed React, real state, tests, performance and accessibility.",
    requirements: [
      r("React component architecture", "core", 3, "Screens are judged on component boundaries, state ownership and re-render behaviour."),
      r("TypeScript in production", "core", 3, "Teams expect typed props, API contracts and no any in shared code."),
      r("Testing (unit and integration)", "core", 2, "Untested UI is a common reason juniors fail probation; screens ask for a real test file."),
      r("CSS layout and design systems", "important", 3, "Responsive layout, spacing systems and accessible contrast separate junior from hireable."),
      r("Accessibility and semantics", "important", 2, "Keyboard paths, labels and focus states are a review checklist item."),
      r("Performance profiling", "important", 2, "Bundle size, Core Web Vitals and lazy loading come up in screens."),
      r("API integration and data fetching", "core", 3, "Caching, loading and error states are what make a demo a product."),
      r("Git workflow and code review", "important", 2, "Branching, PR descriptions and review replies are part of week one."),
      r("Deployment and CI", "nice", 2, "A live URL plus a green pipeline is the fastest credibility signal for a fresher.")
    ]
  },
  backend: {
    label: "Backend Engineer",
    note: "Designs data models and APIs that hold up under load and failure.",
    requirements: [
      r("API design and HTTP semantics", "core", 3, "Resource shapes, status codes and pagination are the daily work."),
      r("Relational data modelling and SQL", "core", 3, "Joins, indexes and migrations decide whether a feature survives 10x data."),
      r("Authentication and authorisation", "core", 3, "Sessions, tokens, role checks and secrets handling appear in every screen."),
      r("Error handling and observability", "important", 3, "Production work is debugging; structured logs and traces are the tool."),
      r("Testing services", "important", 2, "Contract and integration tests protect endpoints other teams depend on."),
      r("Caching and background jobs", "important", 2, "Queues and cache invalidation arrive as soon as traffic grows."),
      r("Containers and deployment", "important", 2, "Docker plus a deployed service proves the code runs somewhere real."),
      r("Depth in one language (Node, Python, Java or Go)", "core", 3, "Idiomatic code, concurrency basics and standard library fluency.")
    ]
  },
  cloud: {
    label: "Cloud / DevOps Engineer",
    note: "Automates infrastructure and keeps deployments boring.",
    requirements: [
      r("Linux and networking fundamentals", "core", 3, "DNS, subnets, ports and permissions explain most incidents."),
      r("One cloud provider in depth (AWS)", "core", 3, "IAM, VPC, compute and storage questions dominate fresher screens."),
      r("Infrastructure as code (Terraform)", "core", 3, "Rebuilding an environment from a repo is the core proof of skill."),
      r("CI/CD pipelines", "core", 3, "Build, test, scan, deploy: the pipeline is the deliverable."),
      r("Containers and orchestration", "important", 3, "Docker fluency plus a working ECS or Kubernetes deployment."),
      r("Monitoring and cost control", "important", 2, "Alarms, dashboards and a billing guardrail show operational maturity."),
      r("Scripting (Python or Bash)", "important", 2, "Automating the boring parts is the job."),
      r("Security basics", "important", 2, "Least-privilege IAM, secret handling, patching and no keys in git.")
    ]
  },
  fullstack: {
    label: "Full-stack Developer",
    note: "Owns a feature end to end, from schema to shipped screen.",
    requirements: [
      r("End-to-end feature ownership", "core", 3, "The hire signal is one feature you designed, built, deployed and monitored."),
      r("React and TypeScript", "core", 3, "The client side of every feature."),
      r("API and data modelling", "core", 3, "Schema, endpoints and validation on the server side."),
      r("Auth and multi-user data", "important", 3, "Sessions, roles and per-user data isolation."),
      r("Testing across the stack", "important", 2, "At least one test layer that would catch a real regression."),
      r("Deployment, environments and migrations", "important", 2, "Shipping safely, including schema changes."),
      r("Performance and error states", "nice", 2, "What separates a demo from a product users keep.")
    ]
  },
  data: {
    label: "Data Analyst",
    note: "Turns messy data into decisions someone acts on.",
    requirements: [
      r("SQL (joins, window functions, CTEs)", "core", 3, "The interview is usually a live SQL question."),
      r("Data cleaning and spreadsheets", "core", 2, "Most real datasets arrive dirty."),
      r("Python for analysis (pandas)", "important", 3, "Repeatable analysis beats one-off manual work."),
      r("Statistics and experiment basics", "important", 2, "Averages hide segments; significance and sample size come up."),
      r("Dashboarding and visual design", "important", 2, "A dashboard nobody reads has no value."),
      r("Business framing and storytelling", "core", 3, "Decisions, not charts: the top differentiator for freshers."),
      r("Version control and reproducibility", "nice", 2, "A notebook that reruns is worth more than a screenshot.")
    ]
  },
  ai: {
    label: "AI / ML Engineer",
    note: "Ships model-backed features with evaluation, not just notebooks.",
    requirements: [
      r("Python engineering", "core", 3, "Typed, tested, modular code rather than a single notebook."),
      r("LLM application patterns", "core", 3, "Retrieval, structured output, tool use and guardrails."),
      r("Evaluation of AI features", "core", 3, "Without an eval set, quality is opinion."),
      r("Classical ML fundamentals", "important", 2, "Features, leakage, metrics and baselines."),
      r("Data pipelines and embeddings", "important", 3, "Ingest, chunk, embed, index, retrieve."),
      r("Cost, latency and reliability", "important", 2, "Token budgets, caching, fallbacks and retries."),
      r("Deploying models or endpoints", "important", 2, "A live endpoint with monitoring.")
    ]
  },
  mobile: {
    label: "Mobile Developer",
    note: "Ships an app people keep installed.",
    requirements: [
      r("App architecture and navigation", "core", 3, "Navigation, state and lifecycle."),
      r("Offline and network resilience", "important", 3, "Mobile networks fail; the app must cope."),
      r("UI polish and platform conventions", "core", 3, "Touch targets, gestures and platform patterns."),
      r("Testing on real devices", "important", 2, "A device test pass is expected before release."),
      r("Store release process", "important", 2, "Signing, builds and store review."),
      r("Performance and battery", "nice", 2, "List virtualisation and image handling.")
    ]
  }
};

const ROLE_OPTIONS = Object.keys(RUBRICS).map((key) => ({ key, label: RUBRICS[key].label, note: RUBRICS[key].note }));

function rubricFor(targetRole) {
  const raw = String(targetRole || "").trim();
  const key = raw.toLowerCase();
  if (RUBRICS[key]) return { key, ...RUBRICS[key] };
  const byLabel = Object.keys(RUBRICS).find((k) => RUBRICS[k].label.toLowerCase() === key);
  if (byLabel) return { key: byLabel, ...RUBRICS[byLabel] };
  return { key: "custom", label: raw || "Target role", note: "No rubric exists for this title, so it is scored against a full-stack baseline.", requirements: [] };
}

module.exports = { RUBRICS, ROLE_OPTIONS, rubricFor };
