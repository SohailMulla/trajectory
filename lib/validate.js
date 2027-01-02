function fail(message) { throw new Error(message); }
function str(v, name, max) {
  if (typeof v !== "string" || !v.trim()) fail(name + " must be a non-empty string");
  return max ? v.trim().slice(0, max) : v.trim();
}
function level(v, name) {
  const n = Number(v);
  if (!isFinite(n)) fail(name + " must be a number");
  return Math.max(0, Math.min(4, Math.round(n)));
}
function oneOf(v, list, name) {
  if (list.indexOf(v) < 0) fail(name + " must be one of " + list.join(", "));
  return v;
}
function arr(v, name, min, max) {
  if (!Array.isArray(v) || v.length < min) fail(name + " must be an array of at least " + min + " items");
  return max ? v.slice(0, max) : v;
}

function validateProfile(raw) {
  if (!raw || typeof raw !== "object") fail("profile must be an object");
  return {
    headline: str(raw.headline, "headline", 140),
    currentLevel: ["student", "early", "mid"].indexOf(raw.currentLevel) >= 0 ? raw.currentLevel : "student",
    summary: str(raw.summary, "summary", 500),
    skills: arr(raw.skills, "skills", 3, 16).map((s, i) => ({
      name: str(s && s.name, "skills[" + i + "].name", 80),
      level: level(s && s.level, "skills[" + i + "].level"),
      evidence: str(s && s.evidence, "skills[" + i + "].evidence", 400),
      source: ["cv", "projects", "certificates", "inferred"].indexOf(s && s.source) >= 0 ? s.source : "inferred"
    })),
    signals: arr(raw.signals || [], "signals", 0, 6).map((s, i) => ({
      label: str(s && s.label, "signals[" + i + "].label", 80),
      detail: str(s && s.detail, "signals[" + i + "].detail", 300),
      kind: s && s.kind === "risk" ? "risk" : "strength"
    }))
  };
}

function validateGaps(raw) {
  if (!raw || typeof raw !== "object") fail("analysis must be an object");
  const requirements = arr(raw.requirements, "requirements", 4, 14).map((r, i) => ({
    skill: str(r && r.skill, "requirements[" + i + "].skill", 90),
    importance: ["core", "important", "nice"].indexOf(r && r.importance) >= 0 ? r.importance : "important",
    targetLevel: level(r && r.targetLevel, "requirements[" + i + "].targetLevel"),
    why: str(r && r.why, "requirements[" + i + "].why", 300)
  }));
  const gaps = arr(raw.gaps || [], "gaps", 0, 14).map((g, i) => ({
    skill: str(g && g.skill, "gaps[" + i + "].skill", 90),
    currentLevel: level(g && g.currentLevel, "gaps[" + i + "].currentLevel"),
    targetLevel: level(g && g.targetLevel, "gaps[" + i + "].targetLevel"),
    severity: ["critical", "major", "minor"].indexOf(g && g.severity) >= 0 ? g.severity : "major",
    evidenceKind: ["missing", "weak", "implied"].indexOf(g && g.evidenceKind) >= 0 ? g.evidenceKind : "weak",
    evidence: str(g && g.evidence, "gaps[" + i + "].evidence", 400),
    why: str(g && g.why, "gaps[" + i + "].why", 400),
    proofTask: str(g && g.proofTask, "gaps[" + i + "].proofTask", 300),
    resource: g && g.resource && typeof g.resource === "object" && g.resource.url
      ? { title: String(g.resource.title || "Reference").slice(0, 120), url: String(g.resource.url).slice(0, 300) }
      : null
  }));
  return {
    requirements,
    gaps,
    strengths: arr(raw.strengths || [], "strengths", 0, 6).map((s, i) => str(s, "strengths[" + i + "]", 240)),
    fitNote: typeof raw.fitNote === "string" ? raw.fitNote.slice(0, 300) : ""
  };
}

function validateAssessments(raw) {
  if (!raw || typeof raw !== "object") fail("assessments must be an object");
  const list = Array.isArray(raw.assessments) ? raw.assessments : Array.isArray(raw.scores) ? raw.scores : null;
  if (!list) fail("assessments must be an array");
  return {
    assessments: arr(list, "assessments", 2, 14).map((a, i) => ({
      skill: str(a && (a.skill || a.name), "assessments[" + i + "].skill", 90),
      currentLevel: level(a && (a.currentLevel !== undefined ? a.currentLevel : a.level), "assessments[" + i + "].currentLevel"),
      evidenceKind: ["missing", "weak", "implied"].indexOf(a && a.evidenceKind) >= 0 ? a.evidenceKind : "weak",
      evidence: typeof (a && a.evidence) === "string" ? a.evidence.slice(0, 300) : "No evidence described in the material.",
      why: typeof (a && a.why) === "string" ? a.why.slice(0, 300) : "",
      proofTask: typeof (a && a.proofTask) === "string" ? a.proofTask.slice(0, 300) : "",
      resource: a && a.resource && typeof a.resource === "object" && a.resource.url
        ? { title: String(a.resource.title || "Reference").slice(0, 120), url: String(a.resource.url).slice(0, 300) }
        : null
    })),
    strengths: (Array.isArray(raw.strengths) ? raw.strengths : []).slice(0, 5).map((x) => String(x).slice(0, 200)),
    fitNote: typeof raw.fitNote === "string" ? raw.fitNote.slice(0, 300) : ""
  };
}

function validatePlan(raw) {
  if (!raw || typeof raw !== "object") fail("plan must be an object");
  const weeks = arr(raw.weeks, "weeks", 1, 8).map((w, wi) => ({
    week: Number(w && w.week) || wi + 1,
    theme: str(w && w.theme, "weeks[" + wi + "].theme", 120),
    focusGaps: (Array.isArray(w && w.focusGaps) ? w.focusGaps : []).slice(0, 5).map((g) => String(g).slice(0, 90)),
    tasks: arr(w && w.tasks, "weeks[" + wi + "].tasks", 1, 8).map((t, ti) => {
      const task = {
        id: String((t && t.id) || "w" + (wi + 1) + "-t" + (ti + 1)).slice(0, 24),
        title: str(t && t.title, "tasks[" + wi + "][" + ti + "].title", 140),
        type: ["learn", "build", "prove"].indexOf(t && t.type) >= 0 ? t.type : "build",
        hours: Math.max(0.5, Math.min(24, Number(t && t.hours) || 2)),
        gap: str(t && t.gap, "tasks[" + wi + "][" + ti + "].gap", 90),
        detail: str(t && t.detail, "tasks[" + wi + "][" + ti + "].detail", 500)
      };
      if (t && t.resource && typeof t.resource === "object" && t.resource.url) {
        task.resource = {
          title: String(t.resource.title || "Reference").slice(0, 120),
          url: String(t.resource.url).slice(0, 300),
          why: String(t.resource.why || "").slice(0, 200)
        };
      }
      return task;
    })
  }));
  return {
    objective: str(raw.objective, "objective", 300),
    weeks,
    projects: arr(raw.projects || [], "projects", 0, 4).map((p, i) => ({
      title: str(p && p.title, "projects[" + i + "].title", 120),
      level: ["starter", "intermediate", "advanced"].indexOf(p && p.level) >= 0 ? p.level : "intermediate",
      brief: str(p && p.brief, "projects[" + i + "].brief", 600),
      gapsClosed: (Array.isArray(p && p.gapsClosed) ? p.gapsClosed : []).slice(0, 6).map((g) => String(g).slice(0, 90)),
      deliverable: str(p && p.deliverable, "projects[" + i + "].deliverable", 300)
    })),
    rationale: str(raw.rationale, "rationale", 600)
  };
}

function validateWeek(raw) {
  if (!raw || typeof raw !== "object") fail("week must be an object");
  const tasks = arr(raw.tasks, "tasks", 1, 5).map((t, i) => {
    const task = {
      title: str(t && t.title, "tasks[" + i + "].title", 140),
      type: ["learn", "build", "prove"].indexOf(t && t.type) >= 0 ? t.type : "build",
      hours: Math.max(0.5, Math.min(24, Number(t && t.hours) || 2)),
      gap: str(t && t.gap, "tasks[" + i + "].gap", 90),
      detail: str(t && t.detail, "tasks[" + i + "].detail", 400)
    };
    if (t && t.resource && typeof t.resource === "object" && t.resource.url) {
      task.resource = { title: String(t.resource.title || "Reference").slice(0, 120), url: String(t.resource.url).slice(0, 300), why: String(t.resource.why || "").slice(0, 200) };
    }
    return task;
  });
  return { theme: str(raw.theme, "theme", 120), tasks };
}

function validateProjects(raw) {
  if (!raw || typeof raw !== "object") fail("projects must be an object");
  return arr(raw.projects, "projects", 1, 4).map((p, i) => ({
    title: str(p && p.title, "projects[" + i + "].title", 120),
    level: ["starter", "intermediate", "advanced"].indexOf(p && p.level) >= 0 ? p.level : "intermediate",
    brief: str(p && p.brief, "projects[" + i + "].brief", 500),
    gapsClosed: (Array.isArray(p && p.gapsClosed) ? p.gapsClosed : []).slice(0, 6).map((g) => String(g).slice(0, 90)),
    deliverable: str(p && p.deliverable, "projects[" + i + "].deliverable", 300)
  }));
}

function validateAdapt(raw) {
  const plan = validatePlan(raw);
  const changes = arr(raw.changes || [], "changes", 0, 5).map((c, i) => ({
    what: str(c && c.what, "changes[" + i + "].what", 200),
    why: str(c && c.why, "changes[" + i + "].why", 300)
  }));
  return { plan, changes };
}

function validateCoach(raw) {
  if (!raw || typeof raw !== "object") fail("coach result must be an object");
  return {
    read: str(raw.read, "read", 300),
    cause: ["knowledge", "practice", "scope", "motivation", "environment"].indexOf(raw.cause) >= 0 ? raw.cause : "knowledge",
    diagnosis: str(raw.diagnosis, "diagnosis", 700),
    unblock: arr(raw.unblock, "unblock", 1, 5).map((u, i) => ({
      step: str(u && u.step, "unblock[" + i + "].step", 300),
      minutes: Math.max(5, Math.min(120, Number(u && u.minutes) || 20))
    })),
    nextAction: str(raw.nextAction, "nextAction", 300),
    resource: raw.resource && raw.resource.url ? { title: String(raw.resource.title || "Reference").slice(0, 120), url: String(raw.resource.url).slice(0, 300) } : null
  };
}

function validateReport(raw) {
  if (!raw || typeof raw !== "object") fail("report must be an object");
  return {
    headline: str(raw.headline, "headline", 300),
    closed: (Array.isArray(raw.closed) ? raw.closed : []).slice(0, 8).map((s) => String(s).slice(0, 160)),
    remaining: arr(raw.remaining || [], "remaining", 0, 12).map((r, i) => ({
      skill: str(r && r.skill, "remaining[" + i + "].skill", 120),
      severity: String((r && r.severity) || "major").slice(0, 20),
      nextStep: str(r && r.nextStep, "remaining[" + i + "].nextStep", 240)
    })),
    nextSteps: (Array.isArray(raw.nextSteps) ? raw.nextSteps : []).slice(0, 6).map((s) => String(s).slice(0, 240)),
    note: typeof raw.note === "string" ? raw.note.slice(0, 400) : ""
  };
}

module.exports = { validateProfile, validateGaps, validateAssessments, validatePlan, validateWeek, validateProjects, validateAdapt, validateCoach, validateReport };
