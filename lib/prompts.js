const LEVELS = { 0: "no exposure", 1: "coursework or tutorials only", 2: "built something small with guidance", 3: "shipped a real project used by someone else, or repeated production work", 4: "owned it at depth, at scale or with others depending on it" };

const BASE = [
  "You are Trajectory, a career agent that turns a learner's real material into a job-readiness plan.",
  "Rules you never break:",
  "1. Evidence over vibes. Every skill claim and every gap must point at something in the learner's material, or state plainly that the material shows no evidence of it.",
  "2. No invented facts about the learner. If the material does not say it, it is unknown, not assumed.",
  "3. Be specific and concrete. Name the technology, the artifact, the interview question, the failure mode. Never write generic advice like 'improve your skills' or 'practice more'.",
  "4. The learner is a person, not a persona. Write plainly, second person, no hype, no emoji.",
  "5. Return a single JSON object and nothing else."
].join("\n");

const LEVEL_KEY = "Proficiency scale: 0 = " + LEVELS[0] + "; 1 = " + LEVELS[1] + "; 2 = " + LEVELS[2] + "; 3 = " + LEVELS[3] + "; 4 = " + LEVELS[4] + ".";

function profilePrompt(intake) {
  const system = BASE + "\nYou are step 1 of 3: reading the material.\n" + LEVEL_KEY + "\nReturn JSON: {\"headline\":string,\"currentLevel\":\"student\"|\"early\"|\"mid\",\"summary\":string,\"skills\":[{\"name\":string,\"level\":0-4,\"evidence\":string,\"source\":\"cv\"|\"projects\"|\"certificates\"|\"inferred\"}],\"signals\":[{\"label\":string,\"detail\":string,\"kind\":\"strength\"|\"risk\"}]}";
  const user = [
    "Target role: " + intake.targetRole,
    "Career goal: " + intake.goal,
    "Time available: " + intake.hoursPerWeek + " hours per week, timeline " + intake.timeline,
    "",
    "Learner material (resume, projects, certificates, notes):",
    "<<<",
    String(intake.profileText || "").slice(0, 12000),
    ">>>",
    "",
    "Return 6 to 8 skills. For each: the level the evidence actually supports, and the evidence in one sentence of at most 18 words that quotes or closely paraphrases the material. Keep the summary under 35 words. Add 2 to 3 signals: the strongest proof you saw and the most important risk you noticed (for example, projects that are deployed but untested)."
  ].join("\n");
  return { system, user };
}

function gapsPrompt(intake, profile, rubric) {
  const system = BASE + "\nYou are step 2 of 3: scoring the learner against each requirement of the target role. Be terse: this output must stay small.\n" + LEVEL_KEY + "\nReturn JSON: {\"assessments\":[{\"skill\":string,\"currentLevel\":0-4,\"evidenceKind\":\"missing\"|\"weak\"|\"implied\",\"evidence\":string,\"proofTask\":string,\"resource\":{\"title\":string,\"url\":string}}],\"strengths\":[string],\"fitNote\":string}";
  const user = [
    "Target role: " + intake.targetRole,
    "",
    "Learner skills (as the reader extracted them):",
    (profile.skills || []).map((s) => "- " + s.name + " (L" + s.level + "): " + String(s.evidence).slice(0, 90)).join("\n"),
    "",
    "Excerpt of the learner's own material. Use it to correct the reader: if a skill below is visible here but missing from the list above, score it from this excerpt and say so in the evidence. Do not mark something missing when this excerpt shows it.",
    String(intake.profileText || "").slice(0, 12000),
    "",
    "Requirements to score, one assessment each, same order, skill string copied exactly:",
    rubric.requirements.map((r) => "- " + r.skill + " (target " + r.targetLevel + ")").join("\n"),
    "",
    "Rules: evidence is at most 12 words, naming what you relied on or what is absent. proofTask is at most 12 words, and empty when the learner already meets the target. Do not write anything else per assessment. Every assessment carries exactly one resource: a real, free, official documentation or reference page (MDN, the language or framework's own docs, a free course page) that teaches that specific requirement, with a title of at most 5 words and a full https URL. Never invent a URL and never write a placeholder. strengths: 2 short lines. fitNote: one short sentence."
  ].join("\n");
  return { system, user };
}

function planPrompt(intake, gaps, hoursPerWeek, profile, weeks) {
  const system = BASE + "\nYou are step 3 of 3: turning gaps into a plan that produces proof. Answer with a JSON object only, no schema, no commentary.";
  const user = [
    "Target role: " + intake.targetRole + ". Goal: " + intake.goal,
    "Available: " + hoursPerWeek + " hours per week. Timeline: " + intake.timeline,
    "Gaps, most severe first: " + JSON.stringify((gaps || []).map((g) => ({ skill: g.skill, severity: g.severity, from: g.currentLevel, to: g.targetLevel }))),
    "The learner's own project names, taken from their material (the practice projects must extend these, by name): " + JSON.stringify(String(intake.profileText || "").slice(0, 900)),
    "",
    "Write a plan of exactly " + (weeks || 4) + " weeks, exactly 3 tasks per week, ordered so each week unblocks the next. Weekly task hours must total within 15% of " + hoursPerWeek + ".",
    "Answer with this JSON shape and nothing else:",
    '{"objective":"one sentence","weeks":[{"theme":"short theme","tasks":[{"title":"short task","type":"learn or build or prove","hours":3,"gap":"one gap skill copied exactly from the list","detail":"one sentence, under 20 words","resource":{"title":"short","url":"https://real-free-docs-url"}}]}],"projects":[{"title":"short","level":"starter or intermediate or advanced","brief":"one sentence","deliverable":"one short line","gapsClosed":["gap skill"]}],"rationale":"two short sentences"}',
    "",
    "Every critical and major gap must appear as the gap of at least one task. Give at most one task per week a resource with a real free documentation URL. Exactly 2 projects, each listing the gap skills it closes in gapsClosed. Fill in real values, never the words from the shape above."
  ].join("\n");
  return { system, user };
}

function adaptPrompt(intake, analysis, plan, completed, note, hoursPerWeek) {
  const system = BASE + "\nYou are adjusting a study plan after real progress. Answer with a JSON object only, no commentary, and keep it short.";
  const doneTitles = plan.weeks.flatMap((w) => w.tasks).filter((t) => completed.indexOf(t.id) >= 0).map((t) => t.title);
  const user = [
    "Target role: " + intake.targetRole + ". Hours per week now: " + hoursPerWeek + ".",
    "Finished already: " + JSON.stringify(doneTitles),
    "Current weeks: " + JSON.stringify(plan.weeks.map((w) => ({ week: w.week, theme: w.theme, tasks: w.tasks.map((t) => ({ title: t.title, hours: t.hours, gap: t.gap })) }))),
    "How it is going: " + (note || "no note given"),
    "",
    "Decide what changes. You may drop tasks, swap a week's theme, or change the order. Do not add more than one new task.",
    'Answer exactly like this, with real values: {"changes":[{"what":"what changed","why":"why"}],"weeks":[{"week":1,"theme":"short theme","keep":["task titles to keep, copied exactly"],"hours":6}],"rationale":"one sentence"}',
    "One entry per week, same week numbers. keep lists the tasks that survive; anything not listed is dropped. hours is that week's total. 1 to 4 changes."
  ].join("\n");
  return { system, user };
}

function coachPrompt(context, message) {
  const system = BASE + "\nYou are the coach. The learner is stuck on a specific task. Diagnose before prescribing.\nReturn JSON: {\"read\":string,\"cause\":\"knowledge\"|\"practice\"|\"scope\"|\"motivation\"|\"environment\",\"diagnosis\":string,\"unblock\":[{\"step\":string,\"minutes\":number}],\"nextAction\":string,\"resource\":{\"title\":string,\"url\":string}}";
  const user = [
    "Target role: " + context.targetRole,
    "Current task: " + JSON.stringify(context.task || null),
    "Open gaps: " + JSON.stringify((context.gaps || []).slice(0, 8)),
    "Progress so far: " + (context.progress || "none recorded"),
    "The learner says: " + JSON.stringify(String(message || "").slice(0, 2000)),
    "",
    "read: one line naming what you heard, in their terms. cause: pick the single most likely blocker. diagnosis: 2 or 3 sentences, specific to this task and this learner, no generic encouragement. unblock: 2 to 4 steps that take under 90 minutes in total and move the task forward today, each with realistic minutes. nextAction: the single thing to do next, phrased as an instruction. resource: one real free URL only if it directly unblocks the step, otherwise omit it."
  ].join("\n");
  return { system, user };
}

function reportPrompt(intake, analysis, progress) {
  const system = BASE + "\nYou are writing the progress report the learner can show a mentor or paste into a job application.\nReturn JSON: {\"headline\":string,\"closed\":[string],\"remaining\":[{\"skill\":string,\"severity\":string,\"nextStep\":string}],\"nextSteps\":[string],\"note\":string}";
  const user = [
    "Target role: " + intake.targetRole + ". Goal: " + intake.goal,
    "Gap progress: " + JSON.stringify(progress && progress.progress ? progress.progress : progress),
    "Tasks completed so far, including ones from an earlier version of the plan: " + JSON.stringify((progress && progress.doneLog) || []),
    "Gaps: " + JSON.stringify(analysis.gaps.map((g) => ({ skill: g.skill, severity: g.severity, evidenceKind: g.evidenceKind }))),
    "",
    "headline: one sentence a recruiter could read. closed: skills now backed by finished work (only ones with completed tasks). remaining: every gap not yet closed, with the single next step. nextSteps: 2 to 4 actions for the coming week. note: one honest sentence on what is still unproven. No invented achievements: only count tasks actually completed."
  ].join("\n");
  return { system, user };
}

function weekPrompt(intake, gaps, hoursPerWeek, weekNo, totalWeeks, assigned, taskCount) {
  const system = BASE + "\nYou are planning one week of a study plan. Answer with a JSON object only, no commentary. Never repeat the placeholder words from the shape below - write real content.";
  const assignedList = (assigned && assigned.length ? assigned : gaps || []).map((g) => g.skill);
  const user = [
    "Target role: " + intake.targetRole + ". Learner has " + hoursPerWeek + " hours this week.",
    "Gaps scheduled for OTHER weeks (do not cover these): " + JSON.stringify((gaps || []).map((g) => g.skill).filter((s2) => assignedList.indexOf(s2) < 0)),
    "Gaps for THIS week, in priority order: " + JSON.stringify(assignedList),
    "This is week " + weekNo + " of " + totalWeeks + ".",
    "Write exactly " + (taskCount || 3) + " tasks of about " + (Math.round((hoursPerWeek / (taskCount || 3)) * 10) / 10) + " hours each, ordered so each unblocks the next. Every task's gap must be one of this week's gaps, copied exactly.",
    'Answer exactly like this, with real values: {"theme":"short theme","tasks":[{"title":"short task","type":"learn or build or prove","hours":3,"gap":"gap skill","detail":"one sentence under 20 words","resource":{"title":"short","url":"https://real-free-docs-url"}}]}',
    "At most one task has a resource, with a real free documentation URL. No other keys."
  ].join("\n");
  return { system, user };
}

function projectsPrompt(intake, gaps, profile) {
  const system = BASE + "\nYou are writing two practice projects for a learner. Answer with a JSON object only, no commentary.";
  const user = [
    "Target role: " + intake.targetRole + ". Goal: " + intake.goal,
    "Gaps: " + JSON.stringify((gaps || []).map((g) => g.skill)),
    "The learner's own projects, which these must extend by name: " + String(intake.profileText || "").slice(0, 900),
    'Answer exactly like this, with real values: {"projects":[{"title":"short","level":"starter or intermediate or advanced","brief":"one sentence","deliverable":"one short line","gapsClosed":["gap skill"]}]}',
    "Exactly 2 projects. No other keys."
  ].join("\n");
  return { system, user };
}

module.exports = { profilePrompt, gapsPrompt, planPrompt, weekPrompt, projectsPrompt, adaptPrompt, coachPrompt, reportPrompt };
