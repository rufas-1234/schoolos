"use client";

import Link from "next/link";
import { SchoolOSLogo } from "@/components/schoolos-logo";
import { marketingFooterLinks } from "@/components/marketing-footer-links";

const systemFooterLinks = [
  ...marketingFooterLinks,
  { href: "/legal#privacy-policy", label: "Privacy policy" },
  { href: "/legal#security-and-threats", label: "Security & threats" },
  { href: "/contact?topic=report", label: "Report an issue" },
  { href: "/legal#terms-of-use", label: "Terms of use" },
];

export function SystemFooter() {
  return (
    <footer className="print:hidden mt-auto hidden border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950 lg:block">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-4 sm:px-6 lg:px-8">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-slate-800 dark:text-slate-100">
            <SchoolOSLogo className="h-8 w-8 rounded-lg" />
            SchoolOS
          </Link>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            A thoughtful workspace for the work of school.
          </p>
        </div>
        <nav
          aria-label="System footer navigation"
          className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold text-slate-600 dark:text-slate-300"
        >
          {systemFooterLinks.map(({ href, label }) => (
            <Link
              key={label}
              href={href}
              className="transition hover:text-violet-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700"
            >
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
