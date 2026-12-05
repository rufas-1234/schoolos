import Link from "next/link";
import { GraduationCap } from "lucide-react";

const footerLinks = [
  { href: "/#platform", label: "Platform" },
  { href: "/#features", label: "Features" },
  { href: "/demo", label: "Try a live demo" },
  { href: "/pricing", label: "Pricing" },
  { href: "/guide", label: "User guide" },
  { href: "/contact", label: "Contact" },
  { href: "/login", label: "Sign in" },
];

export function MarketingFooter() {
  return (
    <footer className="mt-auto border-t border-slate-200/80 bg-white">
      <div className="mx-auto grid max-w-[1240px] gap-6 px-5 py-7 sm:px-8 lg:grid-cols-[1fr_auto] lg:items-center lg:px-10">
        <div>
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-slate-800">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f38020] text-white">
              <GraduationCap size={18} aria-hidden="true" />
            </span>
            SchoolOS
          </Link>
          <p className="mt-2 text-xs text-slate-500">A thoughtful workspace for the work of school.</p>
        </div>
        <nav aria-label="Footer navigation" className="flex flex-wrap gap-x-5 gap-y-3 text-xs font-semibold text-slate-600">
          {footerLinks.map(({ href, label }) => (
            <Link key={label} href={href} className="transition hover:text-violet-800">
              {label}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
