const SAMPLE_PROFILE = `Sohail Siraj Mulla - Thane, Maharashtra, India
BE Computer Engineering (IoT and Computer Science), final year, graduating June 2027. Current marks: 63.60% aggregate, 7.0 SGPA in semester 7.
Diploma in Computer Engineering, 2023 (76%). 10th, 70%.

Work
- Ihaan Technologies, software intern, Jun 2023 - Jul 2023: built and maintained web pages for a small services business.
- IDFC First Bank, mobile loan sales officer (FOS), 2024: field sales, customer onboarding and documentation. Left the role.
- Freelance: built a phone-shop inventory and billing dashboard (FoneZone) and a counter app for a local parlour, used by the shop owners on their own machines.

Projects
- FoneZone: React + Supabase dashboard for a phone shop. Inventory, sales entry, dues tracking, simple reports. Deployed on Vercel, used by one shop. No automated tests.
- ProofFit: Next.js app that reads a CV in the browser, runs a few analysis steps and returns job-fit evidence. Built for a hackathon. Deployed.
- QRGrow: QR-code product page generator, Next.js + MongoDB. Deployed.
- Personal portfolio: Next.js + TypeScript with a Three.js hero, deployed on Vercel, links the CV and live GitHub stats.
- Raise Your Issue: complaint tracking app, React + Next.js + MongoDB + Supabase, college project.
- Small browser games built with React, deployed on GitHub Pages.

Skills I would claim
- React, Next.js, TypeScript, JavaScript, HTML/CSS. Comfortable building screens and wiring APIs.
- Node.js basics, MongoDB, Supabase (auth, tables, row policies at a basic level).
- Git and GitHub: pushing, branches, PRs to my own repos. No team review experience.
- AWS: console, EC2 instances, a VPS, student account credits. No IaC, no CI/CD, no monitoring.
- Python: used for small scripts and a college project. Not for data work.
- Japanese: beginner, simple phrases, studying towards N5.

What I am doing now
- Learning cloud and open source, applying for developer roles in India and Japan.
- No internship at a product company yet, no paid code review experience, no test suite in any project.`;

const SAMPLE_INTAKE = {
  targetRole: "frontend",
  goal: "Land a frontend developer job in Mumbai or a Japan-based company after graduating in June 2027",
  hoursPerWeek: 12,
  timeline: "4 weeks",
  profileText: SAMPLE_PROFILE
};

module.exports = { SAMPLE_PROFILE, SAMPLE_INTAKE };
