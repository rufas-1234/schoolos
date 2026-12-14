import { z } from "zod";

export const sidebarColorSchema = z.enum([
  "none",
  "blue",
  "teal",
  "violet",
  "green",
  "rose",
  "amber",
]);

export type SidebarColor = z.infer<typeof sidebarColorSchema>;

export const sidebarColorOptions: Array<{
  value: SidebarColor;
  label: string;
  swatch: string;
  description: string;
}> = [
  { value: "none", label: "No color", swatch: "#ffffff", description: "Plain white" },
  { value: "blue", label: "Blue", swatch: "#e9f2ff", description: "Windows-inspired blue" },
  { value: "teal", label: "Teal", swatch: "#e8f7f5", description: "Soft teal" },
  { value: "violet", label: "Violet", swatch: "#f4efff", description: "Soft violet" },
  { value: "green", label: "Green", swatch: "#eef8ee", description: "Soft green" },
  { value: "rose", label: "Rose", swatch: "#fff0f2", description: "Soft rose" },
  { value: "amber", label: "Amber", swatch: "#fff7e8", description: "Soft amber" },
];

type SidebarColorClasses = {
  sidebar: string;
  rightSidebar: string;
  moduleIdle: string;
  moduleActive: string;
  iconIdle: string;
  iconActive: string;
  pageActive: string;
  marker: string;
};

export const sidebarColorClasses: Record<SidebarColor, SidebarColorClasses> = {
  none: {
    sidebar: "border-slate-200 bg-white",
    rightSidebar: "border-slate-200 bg-white",
    moduleIdle: "border-transparent text-slate-700 hover:border-slate-200 hover:bg-slate-50",
    moduleActive: "border-slate-200 bg-slate-50 text-slate-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100",
    iconIdle: "bg-slate-100/70 text-slate-600 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-slate-200 group-hover:text-slate-800",
    iconActive: "bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
    pageActive: "bg-slate-100 font-semibold text-slate-900 dark:bg-slate-800 dark:text-slate-100",
    marker: "bg-slate-500",
  },
  blue: {
    sidebar: "border-[#d3e2f5] bg-[#e9f2ff]",
    rightSidebar: "border-[#d3e2f5] bg-[#f2f7ff]",
    moduleIdle: "border-transparent text-slate-700 hover:border-blue-100 hover:bg-white",
    moduleActive: "border-blue-100 bg-white text-blue-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-blue-200",
    iconIdle: "bg-[#dceaff] text-blue-700 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-blue-50 group-hover:text-blue-700",
    iconActive: "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300",
    pageActive: "bg-blue-50 font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-200",
    marker: "bg-blue-600 dark:bg-blue-300",
  },
  teal: {
    sidebar: "border-[#cfe8e5] bg-[#e8f7f5]",
    rightSidebar: "border-[#cfe8e5] bg-[#f2fbf9]",
    moduleIdle: "border-transparent text-slate-700 hover:border-teal-100 hover:bg-white",
    moduleActive: "border-teal-100 bg-white text-teal-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-teal-200",
    iconIdle: "bg-[#d4efeb] text-teal-700 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-teal-50 group-hover:text-teal-700",
    iconActive: "bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300",
    pageActive: "bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200",
    marker: "bg-teal-600 dark:bg-teal-300",
  },
  violet: {
    sidebar: "border-[#e2d7f4] bg-[#f4efff]",
    rightSidebar: "border-[#e2d7f4] bg-[#faf7ff]",
    moduleIdle: "border-transparent text-slate-700 hover:border-violet-100 hover:bg-white",
    moduleActive: "border-violet-100 bg-white text-violet-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-violet-200",
    iconIdle: "bg-[#e8ddfb] text-violet-700 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-violet-50 group-hover:text-violet-700",
    iconActive: "bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300",
    pageActive: "bg-violet-50 font-semibold text-violet-800 dark:bg-violet-950/60 dark:text-violet-200",
    marker: "bg-violet-600 dark:bg-violet-300",
  },
  green: {
    sidebar: "border-[#d6ead6] bg-[#eef8ee]",
    rightSidebar: "border-[#d6ead6] bg-[#f7fcf7]",
    moduleIdle: "border-transparent text-slate-700 hover:border-green-100 hover:bg-white",
    moduleActive: "border-green-100 bg-white text-green-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-green-200",
    iconIdle: "bg-[#dcefdc] text-green-700 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-green-50 group-hover:text-green-700",
    iconActive: "bg-green-50 text-green-700 dark:bg-green-950/60 dark:text-green-300",
    pageActive: "bg-green-50 font-semibold text-green-800 dark:bg-green-950/60 dark:text-green-200",
    marker: "bg-green-600 dark:bg-green-300",
  },
  rose: {
    sidebar: "border-[#f0d7dc] bg-[#fff0f2]",
    rightSidebar: "border-[#f0d7dc] bg-[#fff8f9]",
    moduleIdle: "border-transparent text-slate-700 hover:border-rose-100 hover:bg-white",
    moduleActive: "border-rose-100 bg-white text-rose-800 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-rose-200",
    iconIdle: "bg-[#f9dfe4] text-rose-700 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-rose-50 group-hover:text-rose-700",
    iconActive: "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300",
    pageActive: "bg-rose-50 font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-200",
    marker: "bg-rose-600 dark:bg-rose-300",
  },
  amber: {
    sidebar: "border-[#f1e0c3] bg-[#fff7e8]",
    rightSidebar: "border-[#f7eddc] bg-[#fffbf3]",
    moduleIdle: "border-transparent text-slate-700 hover:border-amber-100 hover:bg-white",
    moduleActive: "border-amber-100 bg-white text-amber-900 shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-amber-200",
    iconIdle: "bg-[#f8e9c9] text-amber-800 dark:bg-slate-700/70 dark:text-slate-300 group-hover:bg-amber-50 group-hover:text-amber-800",
    iconActive: "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
    pageActive: "bg-amber-50 font-semibold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
    marker: "bg-amber-600 dark:bg-amber-300",
  },
};
