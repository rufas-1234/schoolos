"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  Cell,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";

type DistributionView = "status" | "class" | "gender";
type DistributionDatum = { key: string; label: string; total: number; fill: string };

const statusLabels: Record<string, string> = {
  active: "Active",
  admitted: "Admitted",
  pending: "Pending review",
  rejected: "Rejected",
  inactive: "Inactive",
  disabled: "Disabled",
};

const statusColors: Record<string, string> = {
  active: "#10b981",
  admitted: "#8b5cf6",
  pending: "#f59e0b",
  rejected: "#f43f5e",
  inactive: "#64748b",
  disabled: "#94a3b8",
};

const genderColors: Record<string, string> = {
  female: "#ec4899",
  male: "#3b82f6",
  other: "#8b5cf6",
  non_binary: "#f59e0b",
  prefer_not_to_say: "#64748b",
  unspecified: "#94a3b8",
};

const viewLabels: Record<DistributionView, string> = {
  status: "By status",
  class: "By class",
  gender: "By gender",
};

export function StudentDistributionChart({
  statusData,
  classData,
  genderData,
  academicYearName,
}: {
  statusData: Array<{ status: string; total: number }>;
  classData: Array<{ className: string; total: number }>;
  genderData: Array<{ gender: string; label: string; total: number }>;
  academicYearName: string | null;
}) {
  const [view, setView] = useState<DistributionView>("status");
  const chartData: Record<DistributionView, DistributionDatum[]> = {
    status: statusData.map((item) => ({
      key: item.status,
      label: statusLabels[item.status] ?? item.status,
      total: item.total,
      fill: statusColors[item.status] ?? "#94a3b8",
    })),
    class: classData.map((item) => ({
      key: item.className,
      label: item.className,
      total: item.total,
      fill: "#7c3aed",
    })),
    gender: genderData.map((item) => ({
      key: item.gender,
      label: item.label,
      total: item.total,
      fill: genderColors[item.gender] ?? "#94a3b8",
    })),
  };
  const selectedData = chartData[view];
  const chartHeight = Math.max(280, Math.min(560, selectedData.length * 40 + 48));
  const chartConfig: ChartConfig = {
    total: { label: "Students", color: "#7c3aed" },
  };
  const description = view === "class"
    ? `Currently enrolled students${academicYearName ? ` · ${academicYearName}` : ""}.`
    : view === "gender"
      ? "All student records grouped by recorded gender."
      : "Student records grouped by current status.";
  const emptyMessage = view === "class"
    ? academicYearName
      ? "No current enrollments are recorded for this academic year."
      : "Select an academic year to view class distribution."
    : "Student records will appear here once they are added.";

  return (
    <section aria-label="Student distribution" className="liquid-surface min-w-0 rounded-2xl p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Student distribution</h2>
          <p className="mt-1 text-sm text-slate-500">{description}</p>
        </div>
        <div role="group" aria-label="Student distribution breakdown" className="flex flex-wrap gap-2">
          {(Object.keys(viewLabels) as DistributionView[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                view === option
                  ? "border-violet-700 bg-violet-700 text-white"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {viewLabels[option]}
            </button>
          ))}
        </div>
      </div>

      {selectedData.length > 0 ? (
        <ChartContainer
          config={chartConfig}
          className="mt-4 w-full aspect-auto"
          style={{ height: chartHeight }}
          aria-label={`Bar chart showing student distribution ${view === "class" ? `by class${academicYearName ? ` for ${academicYearName}` : ""}` : view === "gender" ? "by gender" : "by status"}`}
        >
          <BarChart
            data={selectedData}
            layout="vertical"
            margin={{ left: 4, right: 16, top: 4, bottom: 4 }}
          >
            <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
            <YAxis
              type="category"
              dataKey="label"
              width={140}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12 }}
            />
            <ChartTooltip content={<ChartTooltipContent hideLabel />} />
            <Bar dataKey="total" fill="var(--color-total)" radius={[0, 5, 5, 0]} maxBarSize={24}>
              {selectedData.map((item) => <Cell key={item.key} fill={item.fill} />)}
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : (
        <p className="py-12 text-center text-sm text-slate-500">{emptyMessage}</p>
      )}
    </section>
  );
}
