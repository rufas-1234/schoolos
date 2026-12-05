"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export type PlatformFilterSelect = { name: string; label: string; value: string; options: Array<{ value: string; label: string }> };

export function PlatformAutoFilters({
  action,
  search,
  searchPlaceholder,
  selects,
  suggestions = [],
}: {
  action: string;
  search: string;
  searchPlaceholder: string;
  selects: PlatformFilterSelect[];
  suggestions?: string[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [searchText, setSearchText] = useState(search);
  const [searchFocused, setSearchFocused] = useState(false);
  const matches = searchText.trim().length >= 1
    ? suggestions.filter((suggestion) => suggestion.toLocaleLowerCase().includes(searchText.trim().toLocaleLowerCase())).slice(0, 8)
    : [];

  useEffect(() => setSearchText(search), [search]);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  function applyFilters() {
    const form = formRef.current;
    if (!form) return;
    const query = new URLSearchParams(new FormData(form) as unknown as URLSearchParams);
    query.delete("page");
    query.delete("pageSize");
    const [path, hash = ""] = action.split("#", 2);
    router.replace(`${path}?${query.toString()}${hash ? `#${hash}` : ""}`, { scroll: false });
  }

  function submitSoon() {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(applyFilters, 600);
  }

  return <form ref={formRef} action={action} method="get" className="grid w-full min-w-0 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm [&>*]:min-w-0 sm:grid-cols-[minmax(0,1fr)_repeat(auto-fit,minmax(160px,190px))] sm:items-end">
    <label className="block min-w-0 space-y-2 text-sm font-semibold text-slate-700 sm:col-span-full"><span>Search</span><span className="relative block"><Search size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-500"/><input name="search" type="search" autoComplete="off" maxLength={100} value={searchText} onFocus={() => setSearchFocused(true)} onBlur={() => window.setTimeout(() => setSearchFocused(false), 150)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); if (timerRef.current) clearTimeout(timerRef.current); if (matches[0] && searchFocused) { setSearchText(matches[0]); const field = formRef.current?.elements.namedItem("search"); if (field instanceof HTMLInputElement) field.value = matches[0]; } applyFilters(); } }} onChange={(event) => { setSearchText(event.currentTarget.value); submitSoon(); }} placeholder={searchPlaceholder} className="h-14 w-full rounded-xl border-2 border-slate-300 bg-white pl-12 pr-4 text-base font-medium text-slate-950 caret-violet-700 outline-none placeholder:text-slate-500 focus:border-violet-600 focus:ring-4 focus:ring-violet-100"/>{searchFocused && matches.length > 0 && <ul role="listbox" aria-label="Search suggestions" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-xl border border-slate-200 bg-white py-1 text-sm shadow-xl">{matches.map((suggestion) => <li key={suggestion}><button type="button" role="option" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSearchText(suggestion); setSearchFocused(false); if (timerRef.current) clearTimeout(timerRef.current); const field = formRef.current?.elements.namedItem("search"); if (field instanceof HTMLInputElement) field.value = suggestion; applyFilters(); }} className="w-full truncate px-4 py-3 text-left font-medium text-slate-800 hover:bg-sky-50 hover:text-sky-700">{suggestion}</button></li>)}</ul>}</span></label>
    {selects.map((select) => <label key={select.name} className="block min-w-0 space-y-1.5 text-xs font-semibold text-slate-600">{select.label}<select name={select.name} defaultValue={select.value} onChange={() => applyFilters()} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">{select.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>)}
    <p className="text-xs text-slate-400 sm:col-span-full">Filters update automatically.</p>
  </form>;
}
