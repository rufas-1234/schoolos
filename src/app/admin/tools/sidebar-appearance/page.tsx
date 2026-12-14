import Link from "next/link";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { sidebarColorSchema } from "@/lib/sidebar-appearance";
import { SidebarAppearanceForm } from "../sidebar-appearance-form";

export const dynamic = "force-dynamic";

export default async function SidebarAppearancePage() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [school] = await db.select({ sidebarColor: schools.sidebarColor })
    .from(schools)
    .where(eq(schools.id, context.schoolId))
    .limit(1);
  if (!school) throw new Error("School sidebar appearance could not be loaded.");

  return (
    <main className="space-y-6">
      <header>
        <Link href="/admin/tools" className="text-sm font-semibold text-violet-700">← Tools</Link>
        <p className="mt-4 text-sm font-medium text-violet-700">Tools · Appearance</p>
        <h1 className="mt-1 text-3xl font-bold text-slate-950">Sidebar Appearance</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">
          Set a shared color for the school workspace sidebar and module navigation.
        </p>
      </header>
      <SidebarAppearanceForm sidebarColor={sidebarColorSchema.parse(school.sidebarColor)} />
    </main>
  );
}
