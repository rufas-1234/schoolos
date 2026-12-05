import Link from "next/link";
import type { ReactNode } from "react";
import { GraduationCap } from "lucide-react";
import { MarketingFooter } from "@/components/marketing-footer";

export type PublicPlatformLink = {
  href: string;
  label: string;
};

export function PublicPlatformShell({
  children,
  title,
  schoolName,
  navigation,
  activeHref,
}: {
  children: ReactNode;
  title: string;
  schoolName?: string;
  navigation: PublicPlatformLink[];
  activeHref?: string;
}) {
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-slate-200 bg-white px-4 py-5 text-slate-800 lg:flex">
        <Link href="/guide" className="mb-8 flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f38020] text-white shadow-sm" aria-hidden="true">
            <GraduationCap size={24} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-slate-900">SchoolOS</span>
            <span className="mt-0.5 block text-xs text-slate-500">School platform</span>
          </span>
        </Link>
        {schoolName && (
          <div className="mb-5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">School workspace</p>
            <p className="mt-1 truncate text-sm font-semibold text-slate-900" title={schoolName}>{schoolName}</p>
          </div>
        )}
        <nav aria-label="SchoolOS navigation" className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
          {navigation.map((item) => {
            const active = item.href === activeHref;
            return (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition ${
                  active
                    ? "bg-violet-50 font-medium text-violet-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
              >
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-violet-600" : "bg-slate-300"}`} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-4 border-t border-slate-200 pt-4">
          <Link href="/login" className="flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            Sign in
          </Link>
        </div>
      </aside>

      <div className="flex min-h-dvh flex-col lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 text-slate-900 shadow-sm sm:px-6 md:min-h-[76px] md:px-8">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold sm:text-base">{title}</p>
            <p className="hidden truncate text-xs text-slate-500 sm:block">{schoolName ?? "SchoolOS school management"}</p>
          </div>
          <Link href="/login" className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:px-4">
            Sign in
          </Link>
        </header>
        <nav aria-label="SchoolOS navigation" className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-white px-3 py-2 lg:hidden">
          {navigation.map((item) => (
            <Link
              key={`${item.href}-${item.label}`}
              href={item.href}
              aria-current={item.href === activeHref ? "page" : undefined}
              className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold ${
                item.href === activeHref
                  ? "bg-violet-50 text-violet-800"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="flex-1">{children}</div>
        <MarketingFooter />
      </div>
    </div>
  );
}
