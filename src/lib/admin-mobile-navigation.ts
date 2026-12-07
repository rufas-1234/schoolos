type NavigationItem = {
  href: string;
};

const MOBILE_NAVIGATION_LIMIT = 4;

export function buildAdminMobileNavigation<T extends NavigationItem>(
  navigation: readonly T[],
  permissions: readonly string[],
): T[] {
  const granted = new Set(permissions);
  const hasFinanceAccess = ["accounts.manage", "fees.manage", "payments.record"]
    .some((permission) => granted.has(permission));

  if (!hasFinanceAccess) return navigation.slice(0, MOBILE_NAVIGATION_LIMIT);

  const preferredHrefs = [
    ...(granted.has("dashboard.view") ? ["/admin/dashboard"] : []),
    "/admin/finance",
    ...(granted.has("accounts.manage") ? ["/admin/accounts?section=profit"] : []),
    "/portal/staff/leave",
    ...(granted.has("fees.manage") || granted.has("payments.record")
      ? ["/admin/fees/overview"]
      : []),
  ];
  const preferred = preferredHrefs.flatMap((href) =>
    navigation.filter((item) => item.href === href),
  );
  const ordered = [...preferred, ...navigation].filter((item, index, items) =>
    items.findIndex((candidate) => candidate.href === item.href) === index,
  );

  return ordered.slice(0, MOBILE_NAVIGATION_LIMIT);
}
