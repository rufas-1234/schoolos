"use client";

import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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

const trendConfig: ChartConfig = {
  feeCollections: { label: "Fee collections", color: "#7c3aed" },
  income: { label: "Income", color: "#7c3aed" },
  expenses: { label: "Expenses", color: "#f43f5e" },
};

const mixConfig: ChartConfig = {
  feeCollections: { label: "Fee collections", color: "#7c3aed" },
  otherIncome: { label: "Other income", color: "#0ea5e9" },
  expenses: { label: "Expenses", color: "#f43f5e" },
};

type TrendData = {
  month: string;
  feeCollections: number;
  income: number;
  expenses: number;
};

type FinanceMixKey = keyof typeof mixConfig;

const mixColors: Record<FinanceMixKey, string> = {
  feeCollections: "#7c3aed",
  otherIncome: "#0ea5e9",
  expenses: "#f43f5e",
};

function currencyFormatter(currency: string, compact = false) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    notation: compact ? "compact" : "standard",
    maximumFractionDigits: compact ? 1 : 2,
  });
}

function formatMonth(month: string) {
  return new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" })
    .format(new Date(`${month}-01T00:00:00.000Z`));
}

export function FinanceTrendChart({
  currency,
  points,
  feesOnly = false,
  plain = false,
}: {
  currency: string;
  points: TrendData[];
  feesOnly?: boolean;
  plain?: boolean;
}) {
  const formatMoney = currencyFormatter(currency);
  const formatAxisMoney = currencyFormatter(currency, true);

  return (
    <section
      className={`min-w-0 bg-white p-4 sm:p-5 ${plain ? "rounded-2xl" : "rounded-[24px] border border-slate-100"}`}
      aria-label={`${currency} six-month trend`}
    >
      <div>
        <h4 className="font-semibold text-slate-900">
          {feesOnly ? "Six-month fee collection trend" : "Six-month income and expense trend"}
        </h4>
        <p className="mt-1 text-xs text-slate-500">Amounts shown in {currency}.</p>
      </div>
      <ChartContainer
        config={trendConfig}
        className="mt-3 h-64 w-full aspect-auto"
        aria-label={`${currency} monthly finance trend graph`}
      >
        <LineChart data={points} margin={{ left: 8, right: 12, top: 8 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="month"
            tickFormatter={formatMonth}
            tickLine={false}
            axisLine={false}
            minTickGap={12}
          />
          <YAxis
            tickFormatter={(value: number) => formatAxisMoney.format(value)}
            tickLine={false}
            axisLine={false}
            width={72}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(value) => formatMonth(String(value))}
                formatter={(value, name) => (
                  <div className="flex flex-1 justify-between gap-4">
                    <span>{trendConfig[String(name)]?.label ?? name}</span>
                    <span className="font-mono font-medium tabular-nums">
                      {formatMoney.format(Number(value))}
                    </span>
                  </div>
                )}
              />
            }
          />
          {feesOnly ? (
            <Line
              type="monotone"
              dataKey="feeCollections"
              stroke="var(--color-feeCollections)"
              strokeWidth={3}
              dot={{ r: 3 }}
              activeDot={{ r: 5 }}
            />
          ) : (
            <>
              <Line
                type="monotone"
                dataKey="income"
                stroke="var(--color-income)"
                strokeWidth={3}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
              <Line
                type="monotone"
                dataKey="expenses"
                stroke="var(--color-expenses)"
                strokeWidth={3}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            </>
          )}
        </LineChart>
      </ChartContainer>
      <div className="mt-2 flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />
          {feesOnly ? "Fee collections" : "Income"}
        </span>
        {!feesOnly && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            Expenses
          </span>
        )}
      </div>
    </section>
  );
}

export function FinanceMixChart({
  currency,
  values,
  plain = false,
}: {
  currency: string;
  values: Array<{ key: FinanceMixKey; amount: number }>;
  plain?: boolean;
}) {
  const data = values
    .filter((item) => item.amount > 0)
    .map((item) => ({
      ...item,
      fill: mixColors[item.key],
    }));
  const formatMoney = currencyFormatter(currency);

  return (
    <section
      className={`min-w-0 bg-white p-4 sm:p-5 ${plain ? "rounded-2xl" : "rounded-[24px] border border-slate-100"}`}
      aria-label={`${currency} monthly finance composition`}
    >
      <div>
        <h4 className="font-semibold text-slate-900">Monthly finance mix</h4>
        <p className="mt-1 text-xs text-slate-500">Positive income and approved expenses to date.</p>
      </div>
      {data.length > 0 ? (
        <ChartContainer
          config={mixConfig}
          className="mx-auto mt-3 h-64 w-full max-w-sm aspect-auto"
          aria-label={`${currency} pie chart of fee collections, other income, and expenses`}
        >
          <PieChart>
            <ChartTooltip
              content={
                <ChartTooltipContent
                  nameKey="key"
                  formatter={(value, name) => (
                    <div className="flex flex-1 justify-between gap-4">
                      <span>{mixConfig[String(name)]?.label ?? name}</span>
                      <span className="font-mono font-medium tabular-nums">
                        {formatMoney.format(Number(value))}
                      </span>
                    </div>
                  )}
                />
              }
            />
            <Pie
              data={data}
              dataKey="amount"
              nameKey="key"
              innerRadius={54}
              outerRadius={88}
              paddingAngle={2}
              strokeWidth={2}
            >
              {data.map((item) => <Cell key={item.key} fill={item.fill} />)}
            </Pie>
            <ChartLegend
              content={<ChartLegendContent nameKey="key" />}
              verticalAlign="bottom"
            />
          </PieChart>
        </ChartContainer>
      ) : (
        <p className="py-12 text-center text-sm text-slate-500">
          No positive finance activity has been recorded this month.
        </p>
      )}
    </section>
  );
}
