import Link from "next/link";

type ExamSectionPickerProps = {
  baseHref: string;
  sections: Array<{ id: number; name: string }>;
  selectedSectionId: number;
};

export function ExamSectionPicker({
  baseHref,
  sections,
  selectedSectionId,
}: ExamSectionPickerProps) {
  if (sections.length < 2) return null;

  return (
    <nav aria-label="Choose class section" className="mt-4 flex flex-wrap gap-2">
      {sections.map((section) => (
        <Link
          key={section.id}
          href={`${baseHref}?sectionId=${section.id}`}
          aria-current={section.id === selectedSectionId ? "page" : undefined}
          className={`inline-flex min-h-10 items-center rounded-lg border px-4 py-2 text-sm font-semibold ${
            section.id === selectedSectionId
              ? "border-violet-700 bg-violet-700 text-white"
              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          }`}
        >
          Section {section.name}
        </Link>
      ))}
    </nav>
  );
}
