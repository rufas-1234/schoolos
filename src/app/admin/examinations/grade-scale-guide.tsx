import { formatGradeLabel, type GradeBand } from "@/lib/examination-policy";

function withoutTestBandWording(value: string) {
  return value
    .replace(/\btest band\b\s*(?:[-–—:]\s*)?/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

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
          const description = withoutTestBandWording(band.description);
          const performanceRemark = withoutTestBandWording(band.performanceRemark);

          return (
            <article key={`${band.grade}-${band.minPercent}`}>
              <div className="academic-progress-grade-guide__heading">
                <strong>{withoutTestBandWording(formatGradeLabel(band.grade))}</strong>
                <span>{band.minPercent}–{band.maxPercent}%</span>
              </div>
              {description && <small>{description}</small>}
              {performanceRemark && (
                <small className="academic-progress-grade-guide__remark">{performanceRemark}</small>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
