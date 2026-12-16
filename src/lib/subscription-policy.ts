export const subscriptionModules = [
  {
    key: "students",
    label: "Student records",
    description: "Admissions, student groups, behaviour, attendance reports, and student IDs.",
    permissions: ["students.view", "students.create", "students.update"],
  },
  {
    key: "academics",
    label: "Academics",
    description: "Subjects, academic setup, timetables, routines, calendar, and student certificates.",
    permissions: ["academics.manage", "academics.delete", "results.enter", "results.approve", "results.publish"],
  },
  {
    key: "examinations",
    label: "Examinations and reports",
    description: "Exam setup, marks, approvals, publication, report cards, and exam analytics.",
    permissions: ["examinations.create", "examinations.delete", "results.enter", "results.approve", "results.publish"],
  },
  {
    key: "staff",
    label: "Staff and HR",
    description: "Staff directory, applications, attendance, leave, payroll, and staff certificates.",
    permissions: ["staff.manage", "staff.payroll.manage", "staff.payroll.pay"],
  },
  {
    key: "fees",
    label: "Fees",
    description: "Fee structures, student balances, collection, scholarships, discounts, and reports.",
    permissions: ["fees.manage", "payments.record"],
  },
  {
    key: "accounts",
    label: "Finance and accounts",
    description: "Budgets, ledger, income and expenses, reconciliations, transfers, and financial reports.",
    permissions: ["accounts.manage"],
  },
  {
    key: "inventory",
    label: "Inventory",
    description: "Stock register, movements, setup, and inventory reports.",
    permissions: ["inventory.manage"],
  },
  {
    key: "library",
    label: "Library",
    description: "Book catalog, circulation, member records, and library reports.",
    permissions: ["library.manage"],
  },
  {
    key: "dormitories",
    label: "Dormitories",
    description: "Dormitory setup, rooms and beds, student assignments, and reports.",
    permissions: ["dormitories.manage"],
  },
  {
    key: "transport",
    label: "Transport",
    description: "Routes, pickup points, drivers, student assignments, and reports.",
    permissions: ["transport.manage"],
  },
  {
    key: "clubs",
    label: "Clubs",
    description: "Club registers, memberships, leadership, and club reports.",
    permissions: ["clubs.manage"],
  },
  {
    key: "communications",
    label: "Communications and events",
    description: "School letters, notices, event planning, and related communications.",
    permissions: ["communications.manage"],
  },
  {
    key: "governance",
    label: "School governance",
    description: "Governing bodies, meetings, decisions, policies, compliance, and risk registers.",
    permissions: ["governance.view", "governance.manage"],
  },
  {
    key: "user-management",
    label: "Users and access management",
    description: "User accounts, school roles, and permission assignments.",
    permissions: ["roles.manage"],
  },
] as const;

export type SubscriptionModuleKey = (typeof subscriptionModules)[number]["key"];

export function getPermissionSubscriptionModule(permissionKey: string): SubscriptionModuleKey | null {
  return subscriptionModules.find((module) => module.permissions.includes(permissionKey as never))?.key ?? null;
}

export function isSubscriptionCurrent(input: {
  status: string;
  currentPeriodStart?: Date | null;
  currentPeriodEnd: Date | null;
  trialEndsAt: Date | null;
  graceUntil: Date | null;
  pendingPaymentDueAt?: Date | null;
  now?: Date;
}) {
  const now = input.now ?? new Date();
  if (input.currentPeriodStart && input.currentPeriodStart > now) return false;
  if (input.status === "trialing") return Boolean(input.trialEndsAt && input.trialEndsAt > now);
  if (input.status === "pending_payment") {
    return Boolean(input.pendingPaymentDueAt && input.pendingPaymentDueAt > now);
  }
  if (input.status === "active") {
    if (!input.currentPeriodEnd) return true;
    const graceEnd = new Date(input.currentPeriodEnd.getTime() + 7 * 86_400_000);
    return graceEnd > now;
  }
  if (input.status === "past_due") return Boolean(input.graceUntil && input.graceUntil > now);
  return false;
}

export function getSubscriptionPeriodEnd(start: Date, interval: string) {
  const end = new Date(start);
  if (interval === "yearly") end.setFullYear(end.getFullYear() + 1);
  else if (interval === "termly") end.setMonth(end.getMonth() + 3);
  else end.setMonth(end.getMonth() + 1);
  return end;
}

export function getExtendedTrialEnd(currentTrialEnd: Date, extensionDays: number, now = new Date()) {
  if (!Number.isSafeInteger(extensionDays) || extensionDays < 1 || extensionDays > 365) {
    throw new RangeError("Trial extension must be between 1 and 365 days.");
  }
  if (!Number.isFinite(currentTrialEnd.getTime()) || !Number.isFinite(now.getTime())) {
    throw new RangeError("Trial dates must be valid.");
  }
  const extensionStart = currentTrialEnd > now ? currentTrialEnd : now;
  return new Date(extensionStart.getTime() + extensionDays * 86_400_000);
}
