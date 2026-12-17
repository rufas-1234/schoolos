import { eq } from "drizzle-orm";
import { db } from "@/db";
import { schoolSmtpSettings } from "@/db/schema";
import { SchoolSmtpSettingsForm } from "../school-smtp-settings-form";
import { getSchoolSettingsData } from "../school-settings-data";

export default async function EmailDeliverySettingsPage() {
  const { context, school } = await getSchoolSettingsData();
  const [smtpSettings] = await db.select({
    host: schoolSmtpSettings.host,
    port: schoolSmtpSettings.port,
    username: schoolSmtpSettings.username,
    fromName: schoolSmtpSettings.fromName,
    fromEmail: schoolSmtpSettings.fromEmail,
  }).from(schoolSmtpSettings)
    .where(eq(schoolSmtpSettings.schoolId, context.schoolId))
    .limit(1);

  return (
    <section className="min-w-0 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
      <SchoolSmtpSettingsForm schoolName={school.name} settings={smtpSettings ?? null} />
    </section>
  );
}
