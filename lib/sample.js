const SAMPLE_PROFILE = `Riya Kulkarni - Pune, Maharashtra (example profile, not a real person)
BE Information Technology, final year, graduating May 2027. Aggregate 71%, semester 6 SGPA 7.6.
Diploma in Computer Engineering, 2022 (78%). 10th, 82%.

Work
- Web development intern at a two-person design studio, Jun 2023 - Aug 2023: built marketing pages from Figma files, fixed layout bugs, set up hosting for three client sites.
- Campus tech-support assistant, 2024-2025: fixed laptops and projectors, set up the lab's shared drives.

Projects
- FlexBook: a class-booking app for a gym. React and Firebase. Members see class slots, book a spot, and the owner sees a daily roster. About 60 members use it. No automated tests, deployed manually to Firebase Hosting.
- FindIt: a campus lost-and-found board. Next.js with Supabase auth and tables. Students post items and mark them claimed. Still used by two hostels.
- Portfolio site: plain React with a few animations, deployed on Netlify. Links the CV and three projects.

Skills I would claim
- JavaScript and React: comfortable building screens, forms, lists and routing.
- HTML and CSS: can reproduce a design in code; no design system, no accessibility checks.
- Firebase and Supabase: auth, collections, tables. No custom backend.
- Git: commits and branches on my own repositories. No pull request review experience.
- Python: one data-cleaning assignment with pandas. Not used since.
- Testing: I have never written a test.

What I am doing now
- Applying for frontend internships in Pune and Bengaluru.
- Learning TypeScript on my own, slowly.`;

const SAMPLE_INTAKE = {
  targetRole: "frontend",
  goal: "Get a frontend internship in Pune or Bengaluru before graduating in May 2027",
  hoursPerWeek: 10,
  timeline: "4 weeks",
  profileText: SAMPLE_PROFILE
};

module.exports = { SAMPLE_PROFILE, SAMPLE_INTAKE };
