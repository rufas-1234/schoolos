import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { schools } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";

export async function getSchoolSettingsData() {
  const context = await requireSchoolPermission("school.settings.manage");
  const [school] = await db.select().from(schools)
    .where(eq(schools.id, context.schoolId))
    .limit(1);
  if (!school) notFound();

  return { context, school };
}
