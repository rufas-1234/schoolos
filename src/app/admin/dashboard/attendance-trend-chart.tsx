"use client";

import { Activity } from "lucide-react";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  CartesianGrid,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts";
import { cn } from "@/lib/utils";

export type AttendanceTrendPoint = {
  day: string;
  present: number;
  absent: number;
  late: number;
  excused: number;
};

const chartConfig = {
  present: { label: "Present", color: "#7752d8" },
  absent: { label: "Absent", color: "#df6475" },
  late: { label: "Late", color: "#dd9a36" },
  excused: { label: "Excused", color: "#3d9b7a" },
} satisfies ChartConfig;

export function AttendanceTrendChart({
  data,
  className,
}: {
  data: AttendanceTrendPoint[];
  className?: string;
}) {
  const hasAttendance = data.some(
    (day) => day.present + day.absent + day.late + day.excused > 0,
  );

  if (!hasAttendance) {
    return (
      <div className={cn("flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-5 text-center", className)}>
        <span className="mb-3 flex size-10 items-center justify-center rounded-xl bg-white text-violet-600 shadow-sm">
          <Activity size={18} aria-hidden="true" />
        </span>
        <p className="text-sm font-semibold text-slate-700">No recent attendance records</p>
        <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">
          Attendance trends will appear here after registers are recorded.
        </p>
      </div>
    );
  }

  return (
    <ChartContainer
      config={chartConfig}
      className={cn("h-64 w-full aspect-auto", className)}
      role="img"
      aria-label="Student attendance counts by status over the last seven days"
    >
      <LineChart data={data} margin={{ left: 0, right: 12, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={20}
        />
        <YAxis
          allowDecimals={false}
          width={32}
          tickLine={false}
          axisLine={false}
        />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <ChartLegend content={<ChartLegendContent />} />
        <Line
          type="monotone"
          dataKey="present"
          stroke="var(--color-present)"
          strokeWidth={2.5}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="absent"
          stroke="var(--color-absent)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="late"
          stroke="var(--color-late)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
        <Line
          type="monotone"
          dataKey="excused"
          stroke="var(--color-excused)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4 }}
        />
      </LineChart>
    </ChartContainer>
  );
}
