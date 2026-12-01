"use client";

import {
  Bar,
  BarChart,
  Cell,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

const genderColors: Record<string, string> = {
  female: "#ec4899",
  male: "#3b82f6",
  other: "#8b5cf6",
  non_binary: "#f59e0b",
  prefer_not_to_say: "#64748b",
  unspecified: "#94a3b8",
};

export function StudentDemographicsCharts({
  classData,
  genderData,
  academicYearName,
}: {
  classData: Array<{ className: string; total: number }>;
  genderData: Array<{ gender: string; label: string; total: number }>;
  academicYearName: string | null;
}) {
  const genderChartData = genderData.map((item) => ({
    ...item,
    fill: genderColors[item.gender] ?? "#94a3b8",
  }));
  const genderChartConfig: ChartConfig = Object.fromEntries(
    genderChartData.map((item) => [
      item.gender,
      { label: item.label, color: item.fill },
    ]),
  );
  const classChartConfig: ChartConfig = {
    total: { label: "Students", color: "#7c3aed" },
  };
  const classChartHeight = Math.max(260, Math.min(520, classData.length * 38 + 32));

  return (
    <section aria-label="Student demographics" className="grid gap-4 xl:grid-cols-2">
      <article className="liquid-surface min-w-0 rounded-2xl p-4 sm:p-5">
        <h2 className="text-lg font-semibold text-slate-900">Students by class</h2>
        <p className="mt-1 text-sm text-slate-500">
          Current enrolled students{academicYearName ? ` · ${academicYearName}` : ""}.
        </p>
        {classData.length > 0 ? (
          <ChartContainer
            config={classChartConfig}
            className="mt-3 w-full aspect-auto"
            style={{ height: classChartHeight }}
            aria-label={`Bar chart showing enrolled students by class${academicYearName ? ` for ${academicYearName}` : ""}`}
          >
            <BarChart
              data={classData}
              layout="vertical"
              margin={{ left: 4, right: 16, top: 4, bottom: 4 }}
            >
              <XAxis
                type="number"
                allowDecimals={false}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                type="category"
                dataKey="className"
                width={100}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 12 }}
              />
              <ChartTooltip content={<ChartTooltipContent hideLabel />} />
              <Bar
                dataKey="total"
                fill="var(--color-total)"
                radius={[0, 5, 5, 0]}
                maxBarSize={24}
              />
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="py-12 text-center text-sm text-slate-500">
            {academicYearName
              ? "No current enrollments are recorded for this academic year."
              : "Select an academic year to view class distribution."}
          </p>
        )}
      </article>

      <article
        aria-label="Student distribution by gender"
        className="liquid-surface min-w-0 rounded-2xl p-4 sm:p-5"
      >
        <h2 className="text-lg font-semibold text-slate-900">Students by gender</h2>
        <p className="mt-1 text-sm text-slate-500">All student records, including unspecified values.</p>
        {genderChartData.length > 0 ? (
          <ChartContainer
            config={genderChartConfig}
            className="mx-auto mt-3 h-72 w-full max-w-2xl aspect-auto"
            aria-label="Pie chart showing the number of student records by gender"
          >
            <PieChart>
              <ChartTooltip content={<ChartTooltipContent nameKey="gender" />} />
              <Pie
                data={genderChartData}
                dataKey="total"
                nameKey="gender"
                innerRadius={62}
                outerRadius={98}
                paddingAngle={2}
                strokeWidth={2}
              >
                {genderChartData.map((item) => (
                  <Cell key={item.gender} fill={item.fill} />
                ))}
              </Pie>
              <ChartLegend
                content={<ChartLegendContent nameKey="gender" />}
                verticalAlign="bottom"
              />
            </PieChart>
          </ChartContainer>
        ) : (
          <p className="py-12 text-center text-sm text-slate-500">
            Student records will appear here once they are added.
          </p>
        )}
      </article>
    </section>
  );
}
