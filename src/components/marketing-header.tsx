import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { isMultiSchoolEnabled } from "@/lib/school-context-policy";
import { SchoolOSLogo } from "@/components/schoolos-logo";

type MarketingHeaderProps = {
  activePage?: "home" | "pricing" | "contact" | "demo" | "guide";
};

export function MarketingHeader({ activePage = "home" }: MarketingHeaderProps) {
  const canCreateSchool =
    Boolean(process.env.DATABASE_URL?.trim()) && isMultiSchoolEnabled();
  const links = [
    { href: activePage === "home" ? "#platform" : "/#platform", label: "Platform" },
    { href: activePage === "home" ? "#features" : "/#features", label: "Features" },
    { href: "/demo", label: "Book a demo" },
    { href: "/pricing", label: "Pricing" },
    { href: "/guide", label: "User guide" },
    { href: "/contact", label: "Contact" },
  ];

  return (
    <>
      <header className="mx-auto flex max-w-[1240px] items-center justify-between px-3 py-4 sm:px-8 sm:py-5 lg:px-10">
        <Link href="/" aria-label="Kamlytics SchoolOS home" className="flex items-center gap-2.5">
          <SchoolOSLogo className="rounded-[14px] shadow-[0_7px_18px_-8px_rgba(243,128,32,0.85)]" />
          <span className="text-[19px] font-extrabold tracking-[-0.06em] text-slate-950">Kamlytics SchoolOS</span>
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-6 lg:flex">
          {links.map(({ href, label }) => (
            <Link
              key={label}
              href={href}
              aria-current={
                (activePage === "pricing" && label === "Pricing") ||
                (activePage === "contact" && label === "Contact") ||
                (activePage === "demo" && label === "Book a demo") ||
                (activePage === "guide" && label === "User guide")
                  ? "page"
                  : undefined
              }
              className="text-sm font-medium text-slate-600 transition hover:text-violet-800"
            >
              {label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-0.5 sm:gap-3">
          <Link href="/login" className="inline-flex h-9 shrink-0 items-center justify-center whitespace-nowrap rounded-full border border-slate-200 bg-white px-1.5 text-[11px] font-semibold text-slate-700 transition hover:text-violet-800 sm:h-auto sm:rounded-none sm:border-0 sm:bg-transparent sm:px-3 sm:py-2 sm:text-sm">
            Sign in
          </Link>
          {canCreateSchool && (
            <Link
              href="/signup"
              className="hidden h-10 items-center rounded-full border border-violet-200 bg-white px-3 text-xs font-semibold text-violet-800 transition hover:border-violet-300 hover:bg-violet-50 lg:inline-flex sm:h-11 sm:px-4 sm:text-sm"
            >
              Create your school
            </Link>
          )}
          <Link
            href="/login"
            className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-slate-950 px-1.5 text-[11px] font-semibold text-white shadow-sm transition hover:bg-violet-800 sm:h-11 sm:gap-2 sm:px-5 sm:text-sm"
          >
            <span className="sm:hidden">Open your space</span>
            <span className="hidden sm:inline">Open your workspace</span>
            <ArrowUpRight className="hidden min-[360px]:inline" size={15} />
          </Link>
        </div>
      </header>

      <nav
        aria-label="Mobile main navigation"
        className="marketing-mobile-nav mx-auto flex max-w-[1240px] gap-6 overflow-x-auto px-5 pb-3 sm:px-8 lg:hidden"
      >
        {links.map(({ href, label }) => (
          <Link
            key={label}
            href={href}
            aria-current={
              (activePage === "pricing" && label === "Pricing") ||
              (activePage === "contact" && label === "Contact") ||
              (activePage === "demo" && label === "Book a demo") ||
              (activePage === "guide" && label === "User guide")
                ? "page"
                : undefined
            }
            className={`shrink-0 text-xs font-semibold transition ${
              (activePage === "pricing" && label === "Pricing") ||
              (activePage === "contact" && label === "Contact") ||
              (activePage === "demo" && label === "Book a demo") ||
              (activePage === "guide" && label === "User guide")
                ? "text-violet-800"
                : "text-slate-600 hover:text-violet-800"
            }`}
          >
            {label}
          </Link>
        ))}
        {canCreateSchool && (
          <Link
            href="/signup"
            className="shrink-0 rounded-full bg-violet-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-violet-800"
          >
            Create your school
          </Link>
        )}
      </nav>
    </>
  );
}
