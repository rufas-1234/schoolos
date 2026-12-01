"use client";

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { Cell, Pie, PieChart } from "recharts";

const statusColors: Record<string, string> = {
  active: "#10b981",
  admitted: "#8b5cf6",
  pending: "#f59e0b",
  rejected: "#f43f5e",
  inactive: "#64748b",
  disabled: "#94a3b8",
};

function formatStatus(status: string) {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function StudentStatusChart({
  data,
  total,
}: {
  data: Array<{ status: string; total: number }>;
  total: number;
}) {
  const chartData = data
    .filter((item) => item.total > 0)
    .map((item) => ({
      ...item,
      fill: statusColors[item.status] ?? "#94a3b8",
    }));
  const chartConfig: ChartConfig = Object.fromEntries(
    chartData.map((item) => [
      item.status,
      {
        label: formatStatus(item.status),
        color: item.fill,
      },
    ]),
  );

  return (
    <section
      aria-label="Student distribution by status"
      className="liquid-surface rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Student distribution</h2>
          <p className="mt-1 text-sm text-slate-500">Records by current student status.</p>
        </div>
        <p className="text-sm font-semibold text-slate-700">
          {new Intl.NumberFormat("en").format(total)} students
        </p>
      </div>
      {chartData.length > 0 ? (
        <ChartContainer
          config={chartConfig}
          className="mx-auto mt-3 h-72 w-full max-w-2xl aspect-auto"
          aria-label="Pie chart showing the number of students in each status"
        >
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent nameKey="status" />} />
            <Pie
              data={chartData}
              dataKey="total"
              nameKey="status"
              innerRadius={62}
              outerRadius={98}
              paddingAngle={2}
              strokeWidth={2}
            >
              {chartData.map((item) => (
                <Cell key={item.status} fill={item.fill} />
              ))}
            </Pie>
            <ChartLegend
              content={<ChartLegendContent nameKey="status" />}
              verticalAlign="bottom"
            />
          </PieChart>
        </ChartContainer>
      ) : (
        <p className="py-12 text-center text-sm text-slate-500">
          Student records will appear here once they are added.
        </p>
      )}
    </section>
  );
}
