import type { GradeBand } from "./examination-policy";

export type GradingScalePreset = {
  id: string;
  label: string;
  name: string;
  note: string;
  bands: GradeBand[];
};

export const GRADING_SCALE_PRESETS: GradingScalePreset[] = [
  {
    id: "south-sudan",
    label: "South Sudan Secondary (CSE letter grades)",
    name: "South Sudan CSE (school scale)",
    note: "South Sudan's CSE reports letter grades, including plus/minus grades. These percentage bands are editable school-use approximations, not National Examinations Council cut-offs.",
    bands: [
      { minPercent: 0, maxPercent: 40, grade: "E", description: "Below standard", performanceRemark: "Needs additional support" },
      { minPercent: 40, maxPercent: 45, grade: "D-", description: "Beginning", performanceRemark: "Keep practicing" },
      { minPercent: 45, maxPercent: 50, grade: "D", description: "Basic", performanceRemark: "Making progress" },
      { minPercent: 50, maxPercent: 55, grade: "D+", description: "Developing", performanceRemark: "Keep working steadily" },
      { minPercent: 55, maxPercent: 60, grade: "C-", description: "Approaching standard", performanceRemark: "Continue building skills" },
      { minPercent: 60, maxPercent: 65, grade: "C", description: "Satisfactory", performanceRemark: "Good effort" },
      { minPercent: 65, maxPercent: 70, grade: "C+", description: "Satisfactory", performanceRemark: "Good progress" },
      { minPercent: 70, maxPercent: 75, grade: "B-", description: "Good", performanceRemark: "Good work" },
      { minPercent: 75, maxPercent: 80, grade: "B", description: "Very good", performanceRemark: "Very good work" },
      { minPercent: 80, maxPercent: 85, grade: "B+", description: "Very good", performanceRemark: "Very good work" },
      { minPercent: 85, maxPercent: 90, grade: "A-", description: "Excellent", performanceRemark: "Excellent work" },
      { minPercent: 90, maxPercent: 100, grade: "A", description: "Outstanding", performanceRemark: "Outstanding work" },
    ],
  },
  {
    id: "south-sudan-primary",
    label: "South Sudan Primary (A–F school scale)",
    name: "South Sudan Primary (school scale)",
    note: "The national curriculum does not define a universal primary percentage-to-letter conversion. These editable A–F bands are a school-use starting point.",
    bands: [
      { minPercent: 0, maxPercent: 40, grade: "F", description: "Below standard", performanceRemark: "Needs additional support" },
      { minPercent: 40, maxPercent: 50, grade: "E", description: "Basic", performanceRemark: "Keep practicing" },
      { minPercent: 50, maxPercent: 60, grade: "D", description: "Satisfactory", performanceRemark: "Making progress" },
      { minPercent: 60, maxPercent: 70, grade: "C", description: "Good", performanceRemark: "Good effort" },
      { minPercent: 70, maxPercent: 80, grade: "B", description: "Very good", performanceRemark: "Very good work" },
      { minPercent: 80, maxPercent: 100, grade: "A", description: "Excellent", performanceRemark: "Excellent work" },
    ],
  },
  {
    id: "kenya-primary-cbc",
    label: "Kenya Primary (CBC / KPSEA levels)",
    name: "Kenya Primary CBC (school scale)",
    note: "KPSEA is a separate primary assessment with its own KNEC school report. These four CBC levels and percentage ranges are editable school mappings, not KJSEA cut-offs or an official percentage conversion.",
    bands: [
      { minPercent: 0, maxPercent: 25, grade: "Level 1", description: "Below expectation", performanceRemark: "Needs additional support" },
      { minPercent: 25, maxPercent: 50, grade: "Level 2", description: "Approaching expectation", performanceRemark: "Keep practicing" },
      { minPercent: 50, maxPercent: 75, grade: "Level 3", description: "Meeting expectation", performanceRemark: "Good progress" },
      { minPercent: 75, maxPercent: 100, grade: "Level 4", description: "Exceeding expectation", performanceRemark: "Excellent work" },
    ],
  },
  {
    id: "kenya-secondary-cbc",
    label: "Kenya Junior Secondary (KJSEA)",
    name: "Kenya Junior Secondary KJSEA (KNEC bands)",
    note: "Uses the eight KJSEA achievement bands and points in KNEC's KJSEA Assessment Regulations. Integer cut-offs are represented as contiguous percentage boundaries.",
    bands: [
      { minPercent: 0, maxPercent: 11, grade: "BE2", description: "Below Expectation 2 · Level 1 · 1 point", performanceRemark: "Needs additional support" },
      { minPercent: 11, maxPercent: 21, grade: "BE1", description: "Below Expectation 1 · Level 1 · 2 points", performanceRemark: "Needs additional support" },
      { minPercent: 21, maxPercent: 31, grade: "AE2", description: "Approaching Expectation 2 · Level 2 · 3 points", performanceRemark: "Keep practicing" },
      { minPercent: 31, maxPercent: 41, grade: "AE1", description: "Approaching Expectation 1 · Level 2 · 4 points", performanceRemark: "Keep practicing" },
      { minPercent: 41, maxPercent: 58, grade: "ME2", description: "Meeting Expectation 2 · Level 3 · 5 points", performanceRemark: "Good progress" },
      { minPercent: 58, maxPercent: 75, grade: "ME1", description: "Meeting Expectation 1 · Level 3 · 6 points", performanceRemark: "Good progress" },
      { minPercent: 75, maxPercent: 90, grade: "EE2", description: "Exceeding Expectation 2 · Level 4 · 7 points", performanceRemark: "Very good work" },
      { minPercent: 90, maxPercent: 100, grade: "EE1", description: "Exceeding Expectation 1 · Level 4 · 8 points", performanceRemark: "Excellent work" },
    ],
  },
  {
    id: "kenya-844",
    label: "Kenya Secondary (legacy 8-4-4 / KCSE)",
    name: "Kenya 8-4-4 (legacy KCSE)",
    note: "Legacy 8-4-4 starter bands for school use. KCSE grade boundaries can vary by subject and exam year; adjust to your school policy.",
    bands: [
      { minPercent: 0, maxPercent: 30, grade: "E", description: "Below standard", performanceRemark: "Needs additional support" },
      { minPercent: 30, maxPercent: 35, grade: "D-", description: "Weak", performanceRemark: "Keep practicing" },
      { minPercent: 35, maxPercent: 40, grade: "D", description: "Below average", performanceRemark: "Making progress" },
      { minPercent: 40, maxPercent: 45, grade: "D+", description: "Average", performanceRemark: "Satisfactory effort" },
      { minPercent: 45, maxPercent: 50, grade: "C-", description: "Fair", performanceRemark: "Keep working steadily" },
      { minPercent: 50, maxPercent: 55, grade: "C", description: "Satisfactory", performanceRemark: "Good effort" },
      { minPercent: 55, maxPercent: 60, grade: "C+", description: "Above average", performanceRemark: "Good progress" },
      { minPercent: 60, maxPercent: 65, grade: "B-", description: "Good", performanceRemark: "Good work" },
      { minPercent: 65, maxPercent: 70, grade: "B", description: "Very good", performanceRemark: "Very good work" },
      { minPercent: 70, maxPercent: 75, grade: "B+", description: "Excellent", performanceRemark: "Excellent effort" },
      { minPercent: 75, maxPercent: 80, grade: "A-", description: "Excellent", performanceRemark: "Excellent work" },
      { minPercent: 80, maxPercent: 100, grade: "A", description: "Outstanding", performanceRemark: "Outstanding work" },
    ],
  },
  {
    id: "uganda-primary-ple",
    label: "Uganda Primary (PLE subject grades 1–9)",
    name: "Uganda PLE subject grades (school scale)",
    note: "PLE-style subject grades are shown from 9 (lowest) to 1 (highest). These editable percentage bands are not UNEB cut-offs, and this scale does not calculate the four-subject PLE aggregate or division.",
    bands: [
      { minPercent: 0, maxPercent: 11.11, grade: "9", description: "Lowest achievement", performanceRemark: "Needs intensive support" },
      { minPercent: 11.11, maxPercent: 22.22, grade: "8", description: "Very limited achievement", performanceRemark: "Needs additional support" },
      { minPercent: 22.22, maxPercent: 33.33, grade: "7", description: "Limited achievement", performanceRemark: "Keep practicing" },
      { minPercent: 33.33, maxPercent: 44.44, grade: "6", description: "Basic achievement", performanceRemark: "Continue building skills" },
      { minPercent: 44.44, maxPercent: 55.56, grade: "5", description: "Developing achievement", performanceRemark: "Making progress" },
      { minPercent: 55.56, maxPercent: 66.67, grade: "4", description: "Satisfactory achievement", performanceRemark: "Good effort" },
      { minPercent: 66.67, maxPercent: 77.78, grade: "3", description: "Good achievement", performanceRemark: "Good work" },
      { minPercent: 77.78, maxPercent: 88.89, grade: "2", description: "Very good achievement", performanceRemark: "Very good work" },
      { minPercent: 88.89, maxPercent: 100, grade: "1", description: "Highest achievement", performanceRemark: "Excellent work" },
    ],
  },
  {
    id: "uganda-secondary-uce",
    label: "Uganda Secondary (revised UCE A–E)",
    name: "Uganda UCE A-E (school scale)",
    note: "Uses the revised UCE A–E grade labels. Percentage mappings below are editable school-use approximations, not UNEB grade thresholds or certificate rules.",
    bands: [
      { minPercent: 0, maxPercent: 50, grade: "E", description: "Emerging achievement", performanceRemark: "Continue building foundational skills" },
      { minPercent: 50, maxPercent: 60, grade: "D", description: "Developing achievement", performanceRemark: "Keep practicing" },
      { minPercent: 60, maxPercent: 70, grade: "C", description: "Competent achievement", performanceRemark: "Good progress" },
      { minPercent: 70, maxPercent: 80, grade: "B", description: "Strong achievement", performanceRemark: "Very good work" },
      { minPercent: 80, maxPercent: 100, grade: "A", description: "Excellent achievement", performanceRemark: "Excellent work" },
    ],
  },
  {
    id: "cambridge-igcse",
    label: "Cambridge IGCSE-style A*–G",
    name: "Cambridge IGCSE-style",
    note: "Illustrative editable bands only. Cambridge grade thresholds vary by syllabus, qualification and exam series; confirm the official thresholds for your course before use.",
    bands: [
      { minPercent: 0, maxPercent: 20, grade: "U", description: "Ungraded", performanceRemark: "Review learning goals and seek support" },
      { minPercent: 20, maxPercent: 30, grade: "G", description: "Basic achievement", performanceRemark: "Keep practicing" },
      { minPercent: 30, maxPercent: 40, grade: "F", description: "Developing", performanceRemark: "Keep building core skills" },
      { minPercent: 40, maxPercent: 50, grade: "E", description: "Satisfactory", performanceRemark: "Making progress" },
      { minPercent: 50, maxPercent: 60, grade: "D", description: "Good", performanceRemark: "Good effort" },
      { minPercent: 60, maxPercent: 70, grade: "C", description: "Strong", performanceRemark: "Good work" },
      { minPercent: 70, maxPercent: 80, grade: "B", description: "Very strong", performanceRemark: "Very good work" },
      { minPercent: 80, maxPercent: 90, grade: "A", description: "Excellent", performanceRemark: "Excellent work" },
      { minPercent: 90, maxPercent: 100, grade: "A*", description: "Outstanding", performanceRemark: "Outstanding work" },
    ],
  },
];
