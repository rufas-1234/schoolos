"use server";

import { count, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { requireSchoolPermission } from "@/lib/access-control";
import { isSystemSuperAdmin } from "@/lib/platform-admin-policy";

export type ClearAuditLogsState = { error?: string; success?: string };

export async function clearSchoolAuditLogs(
  _previousState: ClearAuditLogsState,
  formData: FormData,
): Promise<ClearAuditLogsState> {
  const context = await requireSchoolPermission("school.settings.manage");
  if (!isSystemSuperAdmin(context.user.email, context.roleNames)) {
    return { error: "Only a system superadmin can clear system logs." };
  }
  if (formData.get("confirm") !== "clear") {
    return { error: "Confirm the clear action to continue." };
  }

  const clearedCount = await db.transaction(async (tx) => {
    const [total] = await tx.select({ total: count() }).from(auditLogs)
      .where(eq(auditLogs.schoolId, context.schoolId));
    const countToClear = Number(total?.total ?? 0);
    if (countToClear === 0) return 0;

    await tx.delete(auditLogs).where(eq(auditLogs.schoolId, context.schoolId));
    await tx.insert(auditLogs).values({
      schoolId: context.schoolId,
      actorUserId: context.user.id,
      action: "system.audit_logs_cleared",
      resourceType: "audit_logs",
      resourcePublicId: context.schoolPublicId,
      changedFields: [`${countToClear} log entries cleared`],
      metadata: { clearedCount: String(countToClear) },
    });
    return countToClear;
  });

  revalidatePath("/admin/system/user-logs");
  revalidatePath("/admin/dashboard");
  return clearedCount === 0
    ? { success: "There were no system logs to clear." }
    : { success: `Cleared ${clearedCount} log entries. A record of this clear action was retained.` };
}
