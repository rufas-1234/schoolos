export type StudentCertificateCategory = {
  value: string;
  description: string;
  design: string;
  accent: string;
  soft: string;
  wash: string;
  descriptor: string;
  icon: "academic" | "subject" | "growth" | "attendance" | "leadership" | "sports" | "arts" | "service" | "participation" | "reading" | "science" | "citizenship" | "completion" | "kindness";
};

export const STUDENT_CERTIFICATE_CATEGORIES: StudentCertificateCategory[] = [
  { value: "Academic Excellence", description: "Outstanding academic results and scholarship", design: "academic", accent: "#554078", soft: "#c1b2d5", wash: "#f6f3fa", descriptor: "Distinction in scholarship", icon: "academic" },
  { value: "Subject Mastery", description: "Exceptional achievement in a subject", design: "subject", accent: "#285d83", soft: "#aac5d8", wash: "#f0f6fa", descriptor: "Excellence in learning", icon: "subject" },
  { value: "Most Improved", description: "Meaningful progress, effort, and perseverance", design: "growth", accent: "#38715c", soft: "#b3d0bf", wash: "#f1f8f3", descriptor: "A record of remarkable growth", icon: "growth" },
  { value: "Perfect Attendance", description: "Consistent attendance and punctuality", design: "attendance", accent: "#326781", soft: "#abcbd6", wash: "#f0f7f9", descriptor: "Commitment and consistency", icon: "attendance" },
  { value: "Leadership & Prefect", description: "Responsible leadership and service to peers", design: "leadership", accent: "#57426e", soft: "#c1b2cf", wash: "#f6f2f8", descriptor: "Leadership with integrity", icon: "leadership" },
  { value: "Sports Achievement", description: "Athletic performance, teamwork, or sportsmanship", design: "sports", accent: "#a44932", soft: "#d8ad9f", wash: "#fbf3f0", descriptor: "Athletic distinction", icon: "sports" },
  { value: "Arts & Creativity", description: "Creative work, performance, or artistic skill", design: "arts", accent: "#8a4d78", soft: "#d6b4cb", wash: "#faf3f8", descriptor: "Imagination made visible", icon: "arts" },
  { value: "Community Service", description: "Volunteering and positive community contribution", design: "service", accent: "#286b63", soft: "#a8cdc5", wash: "#eff8f5", descriptor: "Service to the community", icon: "service" },
  { value: "Participation", description: "Active contribution to a school activity or event", design: "participation", accent: "#426c9a", soft: "#b4c7df", wash: "#f2f6fb", descriptor: "A valued part of the school community", icon: "participation" },
  { value: "Reading Achievement", description: "Reading progress, fluency, or love of books", design: "reading", accent: "#84602f", soft: "#d6c39e", wash: "#faf7ef", descriptor: "A journey through words", icon: "reading" },
  { value: "Science & Innovation", description: "Scientific inquiry, invention, or problem solving", design: "science", accent: "#34726e", soft: "#acd0cb", wash: "#f0f8f7", descriptor: "Curiosity, discovery, and innovation", icon: "science" },
  { value: "Good Conduct & Citizenship", description: "Integrity, responsibility, and positive citizenship", design: "citizenship", accent: "#465a74", soft: "#b7c5d4", wash: "#f3f6f9", descriptor: "Character and good citizenship", icon: "citizenship" },
  { value: "Programme Completion", description: "Successful completion of a course or programme", design: "completion", accent: "#805e31", soft: "#d3bd96", wash: "#faf7f0", descriptor: "A milestone achieved", icon: "completion" },
  { value: "Kindness & Helping Others", description: "Kindness, empathy, and support for others", design: "kindness", accent: "#a05267", soft: "#dfb9c3", wash: "#fbf3f5", descriptor: "Kindness that makes a difference", icon: "kindness" },
];

const aliases: Record<string, string> = {
  leadership: "Leadership & Prefect",
  prefect: "Leadership & Prefect",
  service: "Community Service",
  sports: "Sports Achievement",
  attendance: "Perfect Attendance",
  completion: "Programme Completion",
};

export function resolveStudentCertificateDesign(category: string): StudentCertificateCategory {
  const normalized = category.trim().toLocaleLowerCase();
  const exact = STUDENT_CERTIFICATE_CATEGORIES.find((item) => item.value.toLocaleLowerCase() === normalized);
  if (exact) return exact;

  const alias = aliases[normalized];
  if (alias) return STUDENT_CERTIFICATE_CATEGORIES.find((item) => item.value === alias)!;

  if (/sport|athlet|game|team/.test(normalized)) return resolveStudentCertificateDesign("Sports Achievement");
  if (/leader|prefect|captain/.test(normalized)) return resolveStudentCertificateDesign("Leadership & Prefect");
  if (/service|community|volunteer/.test(normalized)) return resolveStudentCertificateDesign("Community Service");
  if (/attend|participat/.test(normalized)) return resolveStudentCertificateDesign("Participation");
  if (/read|literacy|book/.test(normalized)) return resolveStudentCertificateDesign("Reading Achievement");
  if (/science|innovation|stem/.test(normalized)) return resolveStudentCertificateDesign("Science & Innovation");
  return resolveStudentCertificateDesign("Academic Excellence");
}
