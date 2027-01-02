(function () {
  "use strict";

  var KEY = "trajectory.v2";
  var S = {
    intake: { targetRole: "frontend", goal: "", hoursPerWeek: 10, timeline: "4 weeks", profileText: "" },
    profile: null,
    analysis: null,
    plan: null,
    completed: [],
    changes: [],
    report: null,
    view: "intake",
    busy: false
  };

  var ROLE_LABELS = {
    frontend: "Frontend Engineer",
    backend: "Backend Engineer",
    cloud: "Cloud / DevOps Engineer",
    fullstack: "Full-stack Developer",
    data: "Data Analyst",
    ai: "AI / ML Engineer",
    mobile: "Mobile Developer"
  };

  function esc(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function save() {
    try {
      localStorage.setItem(
        KEY,
        JSON.stringify({
          intake: S.intake,
          profile: S.profile,
          analysis: S.analysis,
          plan: S.plan,
          completed: S.completed,
          doneLog: S.doneLog || [],
          planVersion: S.planVersion || 1,
          changes: S.changes,
          report: S.report,
          view: S.view
        })
      );
    } catch (e) {}
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return;
      var data = JSON.parse(raw);
      Object.keys(data).forEach(function (k) {
        if (data[k] != null) S[k] = data[k];
      });
      if (!Array.isArray(S.doneLog)) S.doneLog = [];
      S.doneLog = S.doneLog.map(function (entry) {
        if (typeof entry === "string") return { title: entry, gap: "", hours: 0 };
        if (entry && typeof entry === "object" && entry.title) return entry;
        return null;
      }).filter(Boolean);
      if (!Array.isArray(S.completed)) S.completed = [];
    } catch (e) {}
  }

  function post(path, body) {
    return fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
        return data;
      });
    });
  }

  function levelBar(level, target) {
    var out = '<span class="level-bar" aria-hidden="true">';
    for (var i = 1; i <= 4; i++) out += '<i class="' + (i <= level ? "on" : "") + '"></i>';
    out += "</span>";
    return out;
  }

  function sevClass(sev) {
    return sev === "critical" ? "crit" : sev === "major" ? "major" : "minor";
  }

  function navItems() {
    var ready = Boolean(S.analysis);
    var items = [
      { id: "intake", label: S.analysis ? "Profile" : "Add your material" },
      { id: "overview", label: "Overview", need: true },
      { id: "gaps", label: "Gaps", need: true, count: S.analysis ? S.analysis.gaps.length : 0 },
      { id: "plan", label: "Plan", need: true, count: S.plan ? S.plan.weeks.reduce(function (n, w) { return n + w.tasks.length; }, 0) : 0 },
      { id: "practice", label: "Practice", need: true },
      { id: "coach", label: "Coach", need: true },
      { id: "report", label: "Progress report", need: true }
    ];
    return items.map(function (item) {
      var disabled = item.need && !ready;
      return (
        '<button class="nav-item ' + (S.view === item.id ? "active" : "") + '" data-action="nav" data-view="' + item.id + '"' + (disabled ? " disabled" : "") + ">" +
        "<span>" + item.label + "</span>" +
        (item.count ? '<span class="count">' + item.count + "</span>" : "") +
        "</button>"
      );
    }).join("");
  }

  function sidebarStatus() {
    var el = document.getElementById("sidebar-status");
    if (!el) return;
    if (!S.analysis) {
      el.textContent = "No analysis yet. Add your material to start.";
      return;
    }
    var tasks = allTasks();
    var done = tasks.filter(function (t) { return S.completed.indexOf(t.id) >= 0; }).length;
    var total = tasks.length;
    el.innerHTML =
      "<strong style=\"color:var(--text);font-weight:600\">" + esc(S.analysis.targetRole) + "</strong><br />" +
      "Readiness " + readinessNow() + "/100 · " + done + " of " + total + " tasks done";
  }

  function viewIntake() {
    var known = Object.keys(ROLE_LABELS);
    var custom = known.indexOf(S.intake.targetRole) < 0;
    var roleOptions = known
      .map(function (key) {
        return '<option value="' + key + '"' + (!custom && S.intake.targetRole === key ? " selected" : "") + ">" + esc(ROLE_LABELS[key]) + "</option>";
      })
      .join("") + '<option value="other"' + (custom ? " selected" : "") + ">Other role...</option>";
    return (
      '<div class="topbar"><div><h1>Add your material</h1>' +
      '<p class="sub">Paste your resume, project list and certificates. The agent reads what is actually there, then measures the distance to the role you want.</p></div>' +
      '<div class="topbar-actions"><button class="btn btn-sm" data-action="sample">Load example profile (fictional)</button></div></div>' +
      '<div class="intake-grid">' +
      '<div class="card card-pad">' +
      '<div class="field"><label for="profileText">Resume, projects, certificates</label>' +
      '<textarea id="profileText" placeholder="Paste your resume text, then add a line per project: what it does, who uses it, and what you verified.">' + esc(S.intake.profileText) + "</textarea>" +
      '<span class="hint">Text or a PDF. Nothing leaves this app except the request to the model.</span></div>' +
      '<div class="field"><label for="profileFile">Or upload your resume file</label>' +
      '<input id="profileFile" type="file" accept=".pdf,.txt,.md,.markdown,.json,.csv,.rtf,text/plain,application/pdf" />' +
      '<span class="hint">PDF, plain text, Markdown, JSON or CSV. PDF text is extracted in your browser, nothing is uploaded. Scanned PDFs are images and will not extract. Word documents are not read yet, so paste those as text.</span></div>' +
      '<div class="row-2">' +
      '<div class="field"><label for="targetRole">Target role</label><select id="targetRole">' + roleOptions + "</select>" +
      '<input id="customRole" type="text" placeholder="e.g. Platform Engineer" value="' + esc(custom ? S.intake.targetRole : "") + '" style="margin-top:8px' + (custom ? "" : ";display:none") + '" />' + "</div>" +
      '<div class="field"><label for="hoursPerWeek">Hours per week</label><input id="hoursPerWeek" type="number" min="2" max="40" value="' + esc(S.intake.hoursPerWeek) + '" /></div>' +
      "</div>" +
      '<div class="field"><label for="goal">Career goal</label><input id="goal" type="text" placeholder="e.g. a frontend job in Mumbai or Japan after graduating in June 2027" value="' + esc(S.intake.goal) + '" /></div>' +
      '<div class="field"><label for="timeline">Timeline</label><input id="timeline" type="text" value="' + esc(S.intake.timeline) + '" /></div>' +
      '<button class="btn btn-primary" data-action="analyze">Analyse my profile</button>' +
      "</div>" +
      '<div class="card"><div class="card-head"><h2>What happens when you run it</h2></div><div class="card-body">' +
      '<div class="steps">' +
      '<div class="step"><span class="marker">1</span><div><h3>Read the evidence</h3><p>Each skill gets a level from 0 to 4 and a quote from your material.</p></div></div>' +
      '<div class="step"><span class="marker">2</span><div><h3>Compare to the role</h3><p>Weighted rubric for the target job, then a gap per requirement you do not meet.</p></div></div>' +
      '<div class="step"><span class="marker">3</span><div><h3>Plan the proof</h3><p>Four weeks of tasks at your level, each ending in an artifact a reviewer can open.</p></div></div>' +
      "</div></div></div>" +
      "</div>"
    );
  }

  function stepRow(index, title, copy, state, ms) {
    return (
      '<div class="step ' + state + '"><span class="marker">' + (state === "done" ? "✓" : index) + "</span>" +
      "<div><h3>" + esc(title) + "</h3><p>" + esc(copy) + "</p></div>" +
      '<span class="ms">' + (ms ? ms + " ms" : "") + "</span></div>"
    );
  }

  function viewRun() {
    return (
      '<div class="topbar"><div><h1>Working</h1><p class="sub">Three model passes: read, compare, plan. Each one is a separate call so you can see where time goes.</p></div></div>' +
      '<div class="card card-pad"><div class="steps" id="steps">' +
      stepRow(1, "Reading your material", "Extracting skills, levels and evidence.", "active") +
      stepRow(2, "Comparing to the role rubric", "Scoring each requirement against your evidence.", "") +
      stepRow(3, "Building the plan", "Turning gaps into weekly proof tasks.", "") +
      "</div></div>" +
      '<div id="run-error" class="hidden" style="margin-top:16px"></div>'
    );
  }

  function weightOf(importance) { return importance === "core" ? 3 : importance === "important" ? 2 : 1; }

  function hasPlan() { return !!(S.plan && S.plan.weeks && S.plan.weeks.length); }

  function allTasks() {
    return hasPlan() ? S.plan.weeks.reduce(function (a, w) { return a.concat(w.tasks || []); }, []) : [];
  }

  function readinessNow() {
    if (!S.analysis) return 0;
    var tasks = allTasks();
    var total = 0;
    var earned = 0;
    S.analysis.requirements.forEach(function (req) {
      var weight = weightOf(req.importance);
      total += weight * req.targetLevel;
      var gap = S.analysis.gaps.filter(function (g) { return g.skill === req.skill; })[0];
      var current = gap ? gap.currentLevel : req.targetLevel;
      if (gap) {
        var mine = tasks.filter(function (t) { return t.gap === req.skill; });
        var doneCount = mine.filter(function (t) { return S.completed.indexOf(t.id) >= 0; }).length;
        var ratio = mine.length ? doneCount / mine.length : 0;
        current = gap.currentLevel + (gap.targetLevel - gap.currentLevel) * ratio;
      }
      earned += weight * Math.min(Math.round(current), req.targetLevel);
    });
    return total ? Math.max(0, Math.min(100, Math.round((earned / total) * 100))) : 0;
  }

  function viewOverview() {
    var a = S.analysis;
    var plan = S.plan;
    var tasks = allTasks();
    var done = tasks.filter(function (t) { return S.completed.indexOf(t.id) >= 0; }).length;
    var total = tasks.length;
    var critical = a.gaps.filter(function (g) { return g.severity === "critical"; }).length;
    var nextTasks = allTasks()
      .map(function (t) { return { t: t, w: { week: (t.id || "").replace(/^v[0-9]+-/, "").replace(/^w([0-9]+)-.*$/, "$1") } }; })
      .filter(function (x) { return S.completed.indexOf(x.t.id) < 0; })
      .slice(0, 3);
    return (
      '<div class="topbar"><div><h1>' + esc(a.targetRole) + "</h1>" +
      '<p class="sub">' + esc(a.fitNote || a.profile.headline) + "</p>" +
      (a.rubricNote ? '<p class="dim" style="font-size:12.5px;margin-top:6px">' + esc(a.rubricNote) + "</p>" : "") + "</div>" +
      '<div class="topbar-actions"><button class="btn btn-sm" data-action="nav" data-view="plan">Open plan</button>' +
      '<button class="btn btn-sm" data-action="nav" data-view="report">Report</button></div></div>' +
      '<div class="card card-pad" style="margin-bottom:16px"><div class="score-card">' +
      '<div class="ring" style="--value:' + readinessNow() + '"><span class="value">' + readinessNow() + "<span>/100</span></span></div>" +
      "<div><p class=\"eyebrow\">Readiness for " + esc(a.targetRole) + "</p>" +
      '<p style="font-size:15px;margin-top:8px;color:var(--text)">' + esc(a.profile.summary) + "</p>" +
      '<div class="meta" style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">' +
      '<span class="chip crit">' + critical + " critical</span>" +
      '<span class="chip major">' + a.gaps.filter(function (g) { return g.severity === "major"; }).length + " major</span>" +
      '<span class="chip minor">' + a.gaps.filter(function (g) { return g.severity === "minor"; }).length + " minor</span>" +
      '<span class="chip">' + done + "/" + total + " tasks done</span>" +
      '<span class="chip ok">was ' + a.readiness + " at the start</span></div></div></div></div>" +
      '<div class="cols-2">' +
      '<div class="card"><div class="card-head"><h2>Strongest evidence</h2></div><div class="card-body"><ul class="list">' +
      (a.strengths || []).map(function (s) { return "<li><span>" + esc(s) + "</span></li>"; }).join("") +
      "</ul></div></div>" +
      '<div class="card"><div class="card-head"><h2>Next three tasks</h2></div><div class="card-body">' +
      (nextTasks.length
        ? nextTasks.map(function (x) {
            return '<div style="padding:10px 0;border-bottom:1px solid var(--line-soft)"><p style="font-size:13.5px">' + esc(x.t.title) + "</p>" +
              '<p class="dim" style="font-size:12px;margin-top:3px">week ' + x.w.week + " · " + esc(x.t.gap) + " · " + x.t.hours + "h</p></div>";
          }).join("")
        : '<p class="muted">Everything in the plan is done. Re-plan to close the remaining gaps.</p>') +
      "</div></div></div>" +
      '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Skills the agent read from your material</h2><span class="chip">' + a.profile.skills.length + "</span></div><div class='card-body'><div class='gap-list'>" +
      a.profile.skills
        .map(function (s) {
          return (
            '<div style="display:grid;grid-template-columns:1fr auto;gap:10px;padding:9px 0;border-bottom:1px solid var(--line-soft)">' +
            "<div><strong style=\"font-weight:500;font-size:13.5px\">" + esc(s.name) + "</strong>" +
            '<p class="muted" style="font-size:12.5px;margin-top:2px">' + esc(s.evidence) + "</p></div>" +
            '<div style="text-align:right">' + levelBar(s.level) + '<span class="mono dim" style="display:block;margin-top:4px">L' + s.level + " · " + esc(s.source) + "</span></div></div>"
          );
        })
        .join("") +
      "</div></div></div>"
    );
  }

  function viewGaps() {
    var a = S.analysis;
    var gaps = a.gaps.slice().sort(function (x, y) {
      var order = { critical: 0, major: 1, minor: 2 };
      return order[x.severity] - order[y.severity] || y.targetLevel - y.currentLevel - (x.targetLevel - x.currentLevel);
    });
    return (
      '<div class="topbar"><div><h1>Gaps</h1><p class="sub">One card per requirement you do not meet at the level the role expects. The evidence line is what the agent relied on.</p></div></div>' +
      (gaps.length
        ? '<div class="gap-list">' +
          gaps
            .map(function (g) {
              return (
                '<article class="gap is-' + esc(g.severity) + '"><div class="gap-top"><h2>' + esc(g.skill) + '</h2><div style="display:flex;gap:8px;align-items:center">' +
                '<span class="chip ' + sevClass(g.severity) + '">' + esc(g.severity) + "</span>" +
                '<span class="levels">' + levelBar(g.currentLevel) + " <span>L" + g.currentLevel + " → L" + g.targetLevel + "</span></span>" +
                "</div></div>" +
                '<dl class="kv"><dt>Why it matters</dt><dd>' + esc(g.why) + "</dd>" +
                "<dt>Evidence</dt><dd>" + esc(g.evidence) + "</dd>" +
                "<dt>Evidence type</dt><dd>" + esc(g.evidenceKind) + "</dd></dl>" +
                '<div class="proof"><span class="eyebrow">Proof</span><span>' + esc(g.proofTask) + "</span></div>" +
                (g.resource && g.resource.url
                  ? '<div class="res"><span class="eyebrow">Resource</span><a href="' + esc(g.resource.url) + '" target="_blank" rel="noopener noreferrer">' + esc(g.resource.title) + "</a></div>"
                  : "") + "</article>"
              );
            })
            .join("") +
          "</div>"
        : '<div class="empty"><h2>No gaps found</h2><p>The profile meets every requirement in this rubric.</p></div>') +
      '<div class="card" style="margin-top:16px"><div class="card-head"><h2>Role rubric</h2><span class="chip">' + esc(a.targetRole) + "</span></div><div class=\"card-body\"><div class=\"gap-list\">" +
      a.requirements
        .map(function (r) {
          return (
            '<div style="display:grid;grid-template-columns:1fr auto;gap:10px;padding:8px 0;border-bottom:1px solid var(--line-soft)">' +
            '<div><span style="font-size:13.5px">' + esc(r.skill) + "</span>" +
            '<p class="dim" style="font-size:12px;margin-top:2px">' + esc(r.why) + "</p></div>" +
            '<div style="text-align:right"><span class="chip ' + (r.importance === "core" ? "major" : "") + '">' + esc(r.importance) + "</span>" +
            '<span class="mono dim" style="display:block;margin-top:4px">target L' + r.targetLevel + "</span></div></div>"
          );
        })
        .join("") +
      "</div></div></div>"
    );
  }

  function viewPlan() {
    if (!hasPlan()) return emptyPlan();
    var plan = S.plan;
    var totalHours = plan.weeks.reduce(function (n, w) { return n + w.tasks.reduce(function (m, t) { return m + t.hours; }, 0); }, 0);
    return (
      '<div class="topbar"><div><h1>Plan</h1><p class="sub">' + esc(plan.objective) + "</p></div>" +
      '<div class="topbar-actions"><button class="btn btn-sm" data-action="nav" data-view="coach">Stuck? Ask the coach</button></div></div>' +
      '<div class="card card-pad" style="margin-bottom:16px;display:flex;gap:18px;flex-wrap:wrap;align-items:center">' +
      '<span class="chip">' + plan.weeks.length + " weeks</span>" +
      '<span class="chip">' + Math.round(totalHours) + " hours total</span>" +
      '<span class="chip">' + S.completed.length + " done</span>" +
      '<span class="muted" style="font-size:13px;flex:1;min-width:240px">' + esc(plan.rationale) + (plan.note ? " " + esc(plan.note) : "") + "</span></div>" +
      ((S.doneLog && S.doneLog.length)
        ? '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>Already done, kept across re-plans</h2></div><div class="card-body"><ul class="list">' +
          S.doneLog.map(function (d) { return "<li><span><strong style=\"color:var(--text);font-weight:500\">" + esc(d.title) + "</strong> " + esc(d.gap) + " · " + esc(d.hours) + "h</span></li>"; }).join("") +
          "</ul></div></div>"
        : "") +
      (S.changes && S.changes.length
        ? '<div class="card" style="margin-bottom:16px"><div class="card-head"><h2>What changed in the last re-plan</h2></div><div class="card-body"><ul class="list">' +
          S.changes.map(function (c) { return "<li><span><strong style=\"color:var(--text);font-weight:500\">" + esc(c.what) + "</strong> " + esc(c.why) + "</span></li>"; }).join("") +
          "</ul></div></div>"
        : "") +
      plan.weeks
        .map(function (w) {
          return (
            '<section class="week"><div class="week-head"><div><span class="wk">WEEK ' + w.week + "</span><h2>" + esc(w.theme) + "</h2></div>" +
            (w.fallback ? '<span class="chip major" title="The model did not return this week, so it was built locally from your gaps">built locally</span>' : "") +
            '<span class="chip">' + (Math.round(w.tasks.reduce(function (n, t) { return n + t.hours; }, 0) * 10) / 10) + "h</span></div>" +
            '<div class="tasks">' +
            w.tasks
              .map(function (t) {
                var done = S.completed.indexOf(t.id) >= 0;
                return (
                  '<div class="task ' + (done ? "done" : "") + '"><button class="box ' + (done ? "on" : "") + '" data-action="toggle" data-id="' + esc(t.id) + '" aria-label="Mark ' + esc(t.title) + ' done"></button>' +
                  "<div><h3>" + esc(t.title) + "</h3><p class=\"detail\">" + esc(t.detail) + "</p>" +
                  '<div class="meta"><span class="chip type">' + esc(t.type) + "</span>" +
                  '<span class="chip">' + esc(t.gap) + "</span>" +
                  (t.resource ? '<a class="chip" href="' + esc(t.resource.url) + '" target="_blank" rel="noopener">' + esc(t.resource.title) + "</a>" : "") +
                  "</div></div>" +
                  '<div class="task-side"><span class="hrs">' + t.hours + "h</span></div></div>"
                );
              })
              .join("") +
            "</div></section>"
          );
        })
        .join("") +
      '<div class="card" style="margin-top:8px"><div class="card-head"><h2>Re-plan around what actually happened</h2></div><div class="card-body">' +
      '<div class="field"><label for="adaptNote">What got in the way, or what went faster than expected?</label>' +
      '<textarea id="adaptNote" style="min-height:90px" placeholder="e.g. I finished the testing tasks but lost the weekend to exams, so I have 6 hours this week instead of 12."></textarea></div>' +
      '<div class="row-2"><div class="field"><label for="adaptHours">Hours per week from now</label><input id="adaptHours" type="number" min="2" max="40" value="' + esc(S.intake.hoursPerWeek) + '" /></div>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn btn-primary btn-block" data-action="replan">Re-plan</button></div></div>' +
      "</div></div>"
    );
  }

  function viewPractice() {
    if (!hasPlan()) return zeroGaps() || emptyPlan();
    var plan = S.plan;
    return (
      '<div class="topbar"><div><h1>Practice</h1><p class="sub">Projects at your level. Each one closes named gaps and ends in a deliverable you can link in an application.</p></div></div>' +
      (plan.projects && plan.projects.length
        ? '<div class="proj-grid">' +
          plan.projects
            .map(function (p) {
              return (
                '<article class="proj"><div style="display:flex;justify-content:space-between;gap:10px;align-items:center">' +
                "<h2>" + esc(p.title) + '</h2><span class="chip">' + esc(p.level) + "</span></div>" +
                "<p>" + esc(p.brief) + "</p>" +
                '<div style="display:flex;gap:6px;flex-wrap:wrap">' + p.gapsClosed.map(function (g) { return '<span class="chip">' + esc(g) + "</span>"; }).join("") + "</div>" +
                '<div class="deliverable"><span class="eyebrow">Deliverable</span><br />' + esc(p.deliverable) + "</div></article>"
              );
            })
            .join("") +
          "</div>"
        : '<div class="empty"><h2>No projects yet</h2><p>Re-run the analysis to generate practice work.</p></div>')
    );
  }

  function viewCoach() {
    if (!hasPlan()) return emptyPlan();
    var open = allTasks().filter(function (t) { return S.completed.indexOf(t.id) < 0; });
    return (
      '<div class="topbar"><div><h1>Coach</h1><p class="sub">Say where you are stuck. The coach diagnoses the blocker before prescribing anything.</p></div></div>' +
      '<div class="coach-grid">' +
      '<div class="card card-pad"><div class="field"><label for="coachTask">What are you working on?</label><select id="coachTask">' +
      open.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.title) + " (" + esc(t.gap) + ")</option>"; }).join("") +
      "</select></div>" +
      '<div class="field"><label for="coachMessage">What is getting in the way?</label>' +
      '<textarea id="coachMessage" style="min-height:110px" placeholder="e.g. I sat down to write the first test and I do not know where the logic ends and the database call begins."></textarea></div>' +
      '<button class="btn btn-primary" data-action="coach">Diagnose this</button></div>' +
      '<div id="coach-result">' + renderCoach() + "</div>" +
      "</div>"
    );
  }

  function renderCoach() {
    var c = S.coach;
    if (!c) return "";
    return (
      '<div class="coach-out"><div><span class="eyebrow">What the coach heard</span><p style="margin-top:6px">' + esc(c.read) + "</p></div>" +
      '<div><span class="chip major">' + esc(c.cause) + " blocker</span><p class=\"diag\" style=\"margin-top:10px\">" + esc(c.diagnosis) + "</p></div>" +
      '<div><span class="eyebrow">Next 60 minutes</span><ol class="unblock" style="margin:10px 0 0;padding:0">' +
      c.unblock
        .map(function (u, i) {
          return '<li><span class="n">' + (i + 1) + "</span><span>" + esc(u.step) + "</span><span class=\"mono dim\">" + u.minutes + "m</span></li>";
        })
        .join("") +
      "</ol></div>" +
      '<div class="next-action">' + esc(c.nextAction) + "</div>" +
      (c.resource ? '<a class="chip" href="' + esc(c.resource.url) + '" target="_blank" rel="noopener">' + esc(c.resource.title) + "</a>" : "") +
      "</div>"
    );
  }

  function zeroGaps() {
    if (!(S.analysis && S.analysis.gaps && S.analysis.gaps.length === 0)) return "";
    return '<div class="topbar"><div><h1>Nothing to schedule</h1><p class="sub">This profile already meets every requirement in the rubric, so there are no gaps, no plan and no report to write.</p></div></div>' +
      '<div class="card card-pad"><p class="muted">Keep it current: ship one new artifact a month and re-run the analysis when you change target role.</p>' +
      '<div style="margin-top:14px"><button class="btn btn-sm" data-action="nav" data-view="intake">Update my material</button></div></div>';
  }

  function emptyPlan() {
    return '<div class="topbar"><div><h1>Plan</h1><p class="sub">The plan pass has not completed yet.</p></div></div>' +
      '<div class="card card-pad"><p class="muted">' + (S.analysis && S.analysis.gaps && S.analysis.gaps.length === 0
        ? "No gaps were found against this rubric, so there is nothing to schedule. Keep shipping one new artifact a month to stay current."
        : "Your profile and gaps are saved. Run the plan pass again to get the week-by-week work.") + "</p>" +
      '<div style="margin-top:14px"><button class="btn btn-primary" data-action="resume">Build the plan</button></div></div>';
  }

  function viewReport() {
    if (!hasPlan()) return zeroGaps() || emptyPlan();
    var r = S.report;
    return (
      '<div class="topbar"><div><h1>Progress report</h1><p class="sub">Written from what you actually completed. This is the paragraph you can send a mentor, or paste into an application.</p></div>' +
      '<div class="topbar-actions"><button class="btn btn-sm" data-action="report">' + (r ? "Refresh report" : "Generate report") + "</button></div></div>" +
      (r
        ? '<div class="report"><div class="card card-pad"><h2>' + esc(r.report.headline) + "</h2>" +
          '<p class="muted" style="margin-top:10px">' + esc(r.report.note) + "</p>" +
          '<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap"><span class="chip">readiness at the start ' + r.readiness + "</span>" +
          '<span class="chip ok">readiness now ' + r.projected + "</span></div></div>" +
          '<div class="cols-2"><div class="card"><div class="card-head"><h2>Backed by finished work</h2></div><div class="card-body"><ul class="list">' +
          (r.report.closed.length ? r.report.closed.map(function (s) { return "<li><span>" + esc(s) + "</span></li>"; }).join("") : '<li><span></span><span class="muted">Nothing closed yet. Tick a task off in the plan.</span></li>') +
          "</ul></div></div>" +
          '<div class="card"><div class="card-head"><h2>Still open</h2></div><div class="card-body"><ul class="list">' +
          r.report.remaining
            .map(function (x) { return "<li><span><strong style=\"color:var(--text);font-weight:500\">" + esc(x.skill) + "</strong> — " + esc(x.nextStep) + "</span></li>"; })
            .join("") +
          "</ul></div></div></div>" +
          '<div class="card"><div class="card-head"><h2>Next week</h2></div><div class="card-body"><ul class="list">' +
          r.report.nextSteps.map(function (s) { return "<li><span>" + esc(s) + "</span></li>"; }).join("") +
          "</ul></div></div></div>"
        : '<div class="empty"><h2>No report yet</h2><p>Generate one once you have ticked off some plan tasks. It only counts work you actually finished.</p></div>')
    );
  }

  function render() {
    document.getElementById("nav").innerHTML = navItems();
    sidebarStatus();
    var main = document.getElementById("main");
    if (S.view === "run" && !S.busy) {
      S.view = hasPlan() ? "overview" : S.analysis ? "gaps" : "intake";
      S.interrupted = true;
    }
    if (S.view === "intake") main.innerHTML = viewIntake();
    else if (S.view === "run") main.innerHTML = viewRun();
    else if (S.view === "overview") main.innerHTML = viewOverview();
    else if (S.view === "gaps") main.innerHTML = viewGaps();
    else if (S.view === "plan") main.innerHTML = viewPlan();
    else if (S.view === "practice") main.innerHTML = viewPractice();
    else if (S.view === "coach") main.innerHTML = viewCoach();
    else if (S.view === "report") main.innerHTML = viewReport();
    if (S.interrupted) {
      var banner = document.createElement("div");
      banner.id = "interrupt-banner";
      banner.className = "error";
      banner.style.margin = "0 0 16px";
      banner.innerHTML = "<p>The last run was interrupted, so this is the result from before it. Your material is still here.</p>" +
        '<button class="btn btn-sm" data-action="analyze" style="margin-top:10px">Run it again</button>';
      main.prepend(banner);
    }
    save();
  }

  function toast(message) {
    var el = document.createElement("div");
    el.className = "toast";
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(function () { el.remove(); }, 2600);
  }

  function readIntakeForm() {
    var text = document.getElementById("profileText");
    if (text) S.intake.profileText = text.value;
    var role = document.getElementById("targetRole");
    if (role) S.intake.targetRole = role.value === "other" ? ((document.getElementById("customRole") || {}).value || "frontend") : role.value;
    var hours = document.getElementById("hoursPerWeek");
    if (hours) S.intake.hoursPerWeek = Number(hours.value) || 10;
    var goal = document.getElementById("goal");
    if (goal) S.intake.goal = goal.value;
    var timeline = document.getElementById("timeline");
    if (timeline) S.intake.timeline = timeline.value;
  }

  function setStep(index, state, ms) {
    var steps = document.querySelectorAll("#steps .step");
    if (!steps[index]) return;
    steps[index].className = "step " + state;
    if (state === "done") {
      steps[index].querySelector(".marker").textContent = "✓";
      if (ms) steps[index].querySelector(".ms").textContent = ms + " ms";
    }
  }

  function resumeRun() {
    if (!S.analysis) { runAnalysis(); return; }
    if (!hasPlan()) { runPlanStage(); return; }
    S.view = "overview";
    render();
  }

  function showRunError(message) {
    var box = document.getElementById("run-error");
    if (!box) return;
    box.className = "error";
    box.innerHTML = "<p>" + esc(message) + "</p>" +
      '<p class="dim" style="font-size:12.5px;margin-top:6px">The model stalled on that pass. Nothing was lost - your material is still here.</p>' +
      '<button class="btn btn-sm" data-action="resume" style="margin-top:10px">Try again</button>';
  }

  function runAnalysis() {
    readIntakeForm();
    if (!S.intake.profileText || S.intake.profileText.trim().length < 80) {
      toast("Add a resume or project notes first.");
      return;
    }
    S.view = "run";
    S.busy = true;
    S.interrupted = false;
    render();

    post("/api/analyze", { stage: "parse", intake: S.intake })
      .then(function (data) {
        S.profile = data.profile;
        setStep(0, "done", data.ms);
        setStep(1, "active");
        return post("/api/analyze", { stage: "gaps", intake: S.intake, profile: S.profile });
      })
      .then(function (data) {
        S.analysis = {
          profile: S.profile,
          requirements: data.requirements,
          gaps: data.gaps,
          strengths: data.strengths,
          fitNote: data.fitNote,
          readiness: data.readiness,
          rubricNote: data.rubric && data.rubric.note ? data.rubric.note : "",
          targetRole: ROLE_LABELS[S.intake.targetRole] || (data.rubric && data.rubric.label) || S.intake.targetRole
        };
        setStep(1, "done", data.ms);
        setStep(2, "active");
        return post("/api/analyze", { stage: "plan", intake: S.intake, profile: S.profile, analysis: { requirements: data.requirements, gaps: data.gaps } });
      })
      .then(function (data) {
        S.plan = data.plan;
        setStep(2, "done", data.ms);
        S.completed = [];
        S.doneLog = [];
        S.changes = [];
        S.report = null;
        S.view = "overview";
        S.busy = false;
        render();
        toast("Analysis ready: " + S.analysis.gaps.length + " gaps found.");
      })
      .catch(function (error) {
        S.busy = false;
        showRunError(error.message || "Something went wrong.");
        var active = document.querySelector("#steps .step.active");
        if (active) active.className = "step";
      });
  }

  function toggleTask(id) {
    var at = S.completed.indexOf(id);
    if (at >= 0) S.completed.splice(at, 1);
    else S.completed.push(id);
    render();
  }

  function runPlanStage() {
    S.view = "run";
    render();
    setStep(0, "done");
    setStep(1, "done");
    setStep(2, "active");
    post("/api/analyze", { stage: "plan", intake: S.intake, profile: S.profile, analysis: { requirements: S.analysis.requirements, gaps: S.analysis.gaps } })
      .then(function (data) {
        S.plan = data.plan;
        setStep(2, "done", data.ms);
        S.view = "overview";
        render();
        toast("Plan ready: " + data.plan.weeks.length + " weeks.");
      })
      .catch(function (error) {
        showRunError(error.message || "Something went wrong.");
      });
  }

  function replan() {
    var note = document.getElementById("adaptNote");
    var hours = document.getElementById("adaptHours");
    var button = document.querySelector('[data-action="replan"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> Re-planning';
    }
    S.doneLog = S.doneLog || [];
    allTasks().forEach(function (t) {
      if (S.completed.indexOf(t.id) >= 0 && !S.doneLog.some(function (d) { return d.title === t.title; })) {
        S.doneLog.push({ title: t.title, gap: t.gap, hours: t.hours });
      }
    });
    S.planVersion = (S.planVersion || 1) + 1;
    post("/api/adapt", {
      intake: S.intake,
      analysis: S.analysis,
      plan: S.plan,
      planVersion: S.planVersion,
      completed: S.completed,
      note: note ? note.value : "",
      hoursPerWeek: hours ? Number(hours.value) : S.intake.hoursPerWeek
    })
      .then(function (data) {
        if (data.noop) {
          S.changes = data.changes || [];
          render();
          toast("Nothing to re-plan: same hours, no new note.");
          return;
        }
        S.plan = data.plan;
        S.completed = [];
        // Carry finished work into the new plan as explicit, ticked tasks so the
        // counter, the ring and the report all count the same thing.
        var carried = 0;
        (S.doneLog || []).forEach(function (entry, index) {
          var gapExists = data.plan.weeks.some(function (w) {
            return w.tasks.some(function (task) { return task.gap === entry.gap; });
          });
          if (!gapExists) return;
          var week = data.plan.weeks.filter(function (w) {
            return w.tasks.some(function (task) { return task.gap === entry.gap; });
          })[0];
          if (!week) return;
          var id = "v" + (S.planVersion || 1) + "-done-" + index;
          week.tasks.push({
            id: id,
            title: entry.title,
            type: "prove",
            hours: entry.hours || 1,
            gap: entry.gap,
            detail: "Finished before this re-plan. Kept so the progress it earned is not lost.",
            carried: true
          });
          S.completed.push(id);
          carried += 1;
        });
        S.changes = data.changes || [];
        S.intake.hoursPerWeek = hours ? Number(hours.value) || S.intake.hoursPerWeek : S.intake.hoursPerWeek;
        render();
        toast("Plan updated.");
      })
      .catch(function (error) {
        toast(error.message || "Re-plan failed.");
        if (button) {
          button.disabled = false;
          button.textContent = "Re-plan";
        }
      });
  }

  function askCoach() {
    var message = document.getElementById("coachMessage");
    var taskId = document.getElementById("coachTask");
    if (!message || message.value.trim().length < 4) {
      toast("Describe what is getting in the way.");
      return;
    }
    var button = document.querySelector('[data-action="coach"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> Thinking';
    }
    var task = null;
    if (S.plan && taskId) {
      S.plan.weeks.forEach(function (w) {
        w.tasks.forEach(function (t) { if (t.id === taskId.value) task = t; });
      });
    }
    var progress = S.completed.length + " of " + (S.plan ? S.plan.weeks.reduce(function (n, w) { return n + w.tasks.length; }, 0) : 0) + " tasks complete";
    post("/api/coach", {
      message: message.value,
      context: { targetRole: S.analysis ? S.analysis.targetRole : "", task: task, gaps: S.analysis ? S.analysis.gaps : [], progress: progress }
    })
      .then(function (data) {
        S.coach = data;
        render();
      })
      .catch(function (error) {
        toast(error.message || "The coach could not answer.");
        if (button) {
          button.disabled = false;
          button.textContent = "Diagnose this";
        }
      });
  }

  function makeReport() {
    var button = document.querySelector('[data-action="report"]');
    if (button) {
      button.disabled = true;
      button.innerHTML = '<span class="spinner"></span> Writing';
    }
    post("/api/report", { intake: S.intake, analysis: S.analysis, plan: S.plan, completed: S.completed, doneLog: (S.doneLog || []).map(function (d) { return d.title; }) })
      .then(function (data) {
        S.report = data;
        render();
      })
      .catch(function (error) {
        toast(error.message || "Report failed.");
        if (button) {
          button.disabled = false;
          button.textContent = "Generate report";
        }
      });
  }

  function loadSample() {
    fetch("/api/sample")
      .then(function (res) { return res.json(); })
      .then(function (data) {
        S.intake = data;
        render();
        toast("Example profile loaded. Press Analyse my profile.");
      })
      .catch(function () { toast("Could not load the example."); });
  }

  var PDF_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/";
  var PDF_CDNJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";
  var PDF_CMAP_URL = PDF_BASE + "cmaps/";
  var PDF_FONT_URL = PDF_BASE + "standard_fonts/";

  function loadPdfJs(cb) {
    if (window.pdfjsLib) return cb(null, window.pdfjsLib);
    function attach(base, onFail) {
      var s = document.createElement("script");
      s.src = base + "build/pdf.min.js";
      s.onload = function () {
        if (!window.pdfjsLib) return onFail();
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = base + "build/pdf.worker.min.js";
        cb(null, window.pdfjsLib);
      };
      s.onerror = onFail;
      document.head.appendChild(s);
    }
    attach(PDF_BASE, function () {
      attach(PDF_CDNJS, function () { cb(new Error("load")); });
    });
  }

  function extractPdfText(file, cb) {
    loadPdfJs(function (err, lib) {
      if (err) return cb(err);
      var reader = new FileReader();
      reader.onload = function () {
        lib.getDocument({ data: new Uint8Array(reader.result), cMapUrl: PDF_CMAP_URL, cMapPacked: true, standardFontDataUrl: PDF_FONT_URL }).promise.then(function (pdf) {
          var pages = [];
          var chain = Promise.resolve();
          for (var p = 1; p <= pdf.numPages; p++) {
            (function (n) {
              chain = chain.then(function () {
                return pdf.getPage(n).then(function (page) {
                  return page.getTextContent().then(function (content) {
                    var line = "", lines = [];
                    content.items.forEach(function (item) {
                      line += item.str || "";
                      if (item.hasEOL) { lines.push(line.trim()); line = ""; }
                      else if (item.str) line += " ";
                    });
                    if (line.trim()) lines.push(line.trim());
                    pages.push(lines.join("\n"));
                  });
                });
              });
            })(p);
          }
          return chain.then(function () {
            var text = pages.join("\n\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
            cb(null, text, pdf.numPages);
          });
        }).catch(function () { cb(new Error("parse")); });
      };
      reader.onerror = function () { cb(new Error("read")); };
      reader.readAsArrayBuffer(file);
    });
  }

  document.addEventListener("change", function (event) {
    if (event.target && event.target.id === "profileFile") {
      var file = event.target.files && event.target.files[0];
      if (!file) return;
      var isPdf = /\.pdf$/i.test(file.name) || file.type === "application/pdf";
      if (isPdf) {
        if (file.size > 5 * 1024 * 1024) { toast("That PDF is over 5 MB. Paste the text instead."); event.target.value = ""; return; }
        toast("Reading " + file.name + "...");
        extractPdfText(file, function (err, text, pageCount) {
          event.target.value = "";
          if (err) { toast("That PDF could not be read. Paste the text instead."); return; }
          if (!text || text.replace(/\s/g, "").length < 80) { toast("That PDF has no selectable text, it is probably a scan. Paste the text instead."); return; }
          var box = document.getElementById("profileText");
          if (box) { box.value = text; S.intake.profileText = text; save(); }
          toast("Read " + file.name + " (" + pageCount + (pageCount === 1 ? " page" : " pages") + "): " + text.length.toLocaleString() + " characters.");
        });
        return;
      }
      if (file.size > 200 * 1024) { toast("That file is over 200 KB. Trim it or paste the text instead."); event.target.value = ""; return; }
      var reader = new FileReader();
      reader.onload = function () {
        var loaded = String(reader.result || "").replace(/\r\n/g, "\n").trim();
        if (!loaded) { toast("That file came back empty."); return; }
        var box = document.getElementById("profileText");
        if (box) { box.value = loaded; S.intake.profileText = loaded; save(); }
        toast("Read " + file.name + ": " + loaded.length.toLocaleString() + " characters.");
      };
      reader.onerror = function () { toast("That file could not be read. Try pasting the text."); };
      reader.readAsText(file);
      event.target.value = "";
      return;
    }
    if (event.target && event.target.id === "targetRole") {
      var input = document.getElementById("customRole");
      if (input) {
        var custom = event.target.value === "other";
        input.style.display = custom ? "" : "none";
        if (custom) input.focus();
      }
    }
  });

  document.addEventListener("click", function (event) {
    var el = event.target.closest("[data-action]");
    if (!el) return;
    var action = el.getAttribute("data-action");
    if (action === "nav") {
      var view = el.getAttribute("data-view");
      if (view === "coach") S.coach = S.coach || null;
      S.view = view;
      render();
    } else if (action === "sample") {
      loadSample();
    } else if (action === "resume") {
      resumeRun();
    } else if (action === "analyze") {
      runAnalysis();
    } else if (action === "toggle") {
      toggleTask(el.getAttribute("data-id"));
    } else if (action === "replan") {
      replan();
    } else if (action === "coach") {
      askCoach();
    } else if (action === "report") {
      makeReport();
    } else if (action === "reset") {
      if (confirm("Clear the analysis and start over?")) {
        localStorage.removeItem(KEY);
        location.href = "/app.html";
      }
    }
  });

  load();
  if (new URLSearchParams(location.search).get("sample") === "1" && !S.analysis) {
    loadSample();
  } else {
    render();
  }
})();
