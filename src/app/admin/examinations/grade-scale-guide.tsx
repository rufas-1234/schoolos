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
        {bands.map((band) => {
          const isTestBand = [band.grade, band.description, band.performanceRemark]
            .some((value) => /\btest band\b/i.test(value));

          return (
            <article key={`${band.grade}-${band.minPercent}`} className={isTestBand ? "print:hidden" : undefined}>
              <div className="academic-progress-grade-guide__heading">
                <strong>{formatGradeLabel(band.grade)}</strong>
                <span>{band.minPercent}–{band.maxPercent}%</span>
              </div>
              <small>{band.description}</small>
              {band.performanceRemark && <small className="academic-progress-grade-guide__remark">{band.performanceRemark}</small>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
