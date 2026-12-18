import { formatGradeLabel, type GradeBand } from "@/lib/examination-policy";

function printHiddenTestBandWording(value: string) {
  return value.split(/(test band)/gi).map((part, index) =>
    /^test band$/i.test(part)
      ? <span key={index} className="print:hidden">{part}</span>
      : part,
  );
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
        {bands.map((band) => (
          <article key={`${band.grade}-${band.minPercent}`}>
            <div className="academic-progress-grade-guide__heading">
              <strong>{printHiddenTestBandWording(formatGradeLabel(band.grade))}</strong>
              <span>{band.minPercent}–{band.maxPercent}%</span>
            </div>
            <small>{printHiddenTestBandWording(band.description)}</small>
            {band.performanceRemark && <small className="academic-progress-grade-guide__remark">{printHiddenTestBandWording(band.performanceRemark)}</small>}
          </article>
        ))}
      </div>
    </section>
  );
}
