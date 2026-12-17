"use client";

import {
  BookOpenCheck,
  CalendarDays,
  CreditCard,
  GraduationCap,
  IdCard,
  LayoutDashboard,
  Megaphone,
  ReceiptText,
  UsersRound,
} from "lucide-react";
import { PortalShell } from "@/components/portal-shell";

const studentNavigation = [
  { href: "/portal/communications", label: "School notices", icon: Megaphone },
  { href: "/portal/student?section=overview", label: "Overview", icon: LayoutDashboard },
  { href: "/portal/student?section=learning", label: "My learning", icon: GraduationCap },
  { href: "/portal/student?section=timetable", label: "Class timetable", icon: CalendarDays },
  { href: "/portal/student?section=results", label: "Exam results", icon: BookOpenCheck },
  { href: "/portal/student?section=fees", label: "Invoices and fees", icon: CreditCard },
  { href: "/portal/student?section=receipts", label: "Payment receipts", icon: ReceiptText },
  { href: "/portal/student?section=profile", label: "My profile", icon: UsersRound },
  { href: "/portal/student/cards", label: "My cards", icon: IdCard },
  { href: "/portal/student?section=library", label: "Library", icon: BookOpenCheck },
  { href: "/portal/student?section=attendance", label: "Attendance", icon: CalendarDays },
];

const parentNavigation = [
  { href: "/portal/communications", label: "School notices", icon: Megaphone },
  { href: "/portal/parent", label: "Overview", icon: LayoutDashboard },
  { href: "#children", label: "My children", icon: UsersRound },
  { href: "#progress", label: "Academic progress", icon: BookOpenCheck },
  { href: "#fees", label: "Fee invoices", icon: CreditCard },
  { href: "#attendance", label: "Attendance", icon: CalendarDays },
];

export function FamilyPortalShell({
  children,
  schoolName,
  schoolMotto,
  schoolLogoUrl,
  schoolAddress,
  schoolPhone,
  schoolEmail,
  userName,
  portalType,
  schoolChoices,
  currentSchoolPublicId,
}: {
  children: React.ReactNode;
  schoolName: string;
  schoolMotto: string | null;
  schoolLogoUrl: string | null;
  schoolAddress: string | null;
  schoolPhone: string | null;
  schoolEmail: string | null;
  userName: string;
  portalType: "student" | "parent";
  schoolChoices: { schoolPublicId: string; schoolName: string; isPracticeWorkspace: boolean }[];
  currentSchoolPublicId: string;
}) {
  const isStudent = portalType === "student";

  return (
    <PortalShell
      schoolName={schoolName}
      schoolMotto={schoolMotto}
      schoolLogoUrl={schoolLogoUrl}
      schoolAddress={schoolAddress}
      schoolPhone={schoolPhone}
      schoolEmail={schoolEmail}
      userName={userName}
      portalLabel={isStudent ? "Student Portal" : "Parent Portal"}
      navigation={isStudent ? studentNavigation : parentNavigation}
      searchScope={isStudent ? "student" : undefined}
      schoolChoices={schoolChoices}
      currentSchoolPublicId={currentSchoolPublicId}
    >
      {children}
    </PortalShell>
  );
}
