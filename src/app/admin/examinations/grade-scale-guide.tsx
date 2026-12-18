import { formatGradeLabel, type GradeBand } from "@/lib/examination-policy";

export function GradeScaleGuide({
  bands,
  title = "Grade guide",
}: {
  bands: readonly GradeBand[];
  title?: string;
}) {
  const visibleBands = bands.filter((band) =>
    ![band.grade, band.description, band.performanceRemark]
      .some((value) => /^test band\b/i.test(value.trim())),
  );

  if (visibleBands.length === 0) return null;

  return (
    <section className="academic-progress-grade-guide">
      <h3>{title}</h3>
      <div>
        {visibleBands.map((band) => (
          <article key={`${band.grade}-${band.minPercent}`}>
            <div className="academic-progress-grade-guide__heading">
              <strong>{formatGradeLabel(band.grade)}</strong>
              <span>{band.minPercent}–{band.maxPercent}%</span>
            </div>
            <small>{band.description}</small>
            {band.performanceRemark && <small className="academic-progress-grade-guide__remark">{band.performanceRemark}</small>}
          </article>
        ))}
      </div>
    </section>
  );
}
