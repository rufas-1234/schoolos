import { formatGradeLabel, type GradeBand } from "@/lib/examination-policy";

export function GradeScaleGuide({
  bands,
  title = "Grade guide",
}: {
  bands: readonly GradeBand[];
  title?: string;
}) {
  if (bands.length === 0) return null;

  return (
    <section className="academic-progress-grade-guide">
      <h3>{title}</h3>
      <div>
        {bands.map((band) => (
          <article key={`${band.grade}-${band.minPercent}`}>
            <strong>{formatGradeLabel(band.grade)}</strong>
            <span>{band.minPercent}–{band.maxPercent}%</span>
            <small>{band.description}</small>
            {band.performanceRemark && <small>({band.performanceRemark})</small>}
          </article>
        ))}
      </div>
    </section>
  );
}
