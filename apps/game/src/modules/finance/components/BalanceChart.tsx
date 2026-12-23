import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { usePlan } from "@/modules/finance/PlanContext";
import { formatCompactEur, formatEur } from "@shared/finance/format";
import type { MonthRow } from "@shared/finance/types";
import { amountTone } from "@/components/shared/primitives";

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: MonthRow }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="surface p-3 text-xs shadow-sm">
      <p className="mb-2 font-medium">{row.label}</p>
      <dl className="space-y-1 font-mono">
        <div className="flex justify-between gap-6">
          <dt className="text-muted">Saldo</dt>
          <dd
            style={{
              color: row.balance < 0 ? "var(--negative)" : "var(--slate-900)",
            }}
          >
            {formatEur(row.balance)}
          </dd>
        </div>
        <div className="flex justify-between gap-6">
          <dt className="text-muted">Património</dt>
          <dd style={{ color: "var(--violet-600)" }}>
            {formatEur(row.netWorth)}
          </dd>
        </div>
        <div className="flex justify-between gap-6">
          <dt className="text-muted">No mês</dt>
          <dd style={{ color: amountTone(row.savings) }}>
            {formatEur(row.savings)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/** Saldo em conta (área) vs património total (linha) ao longo dos 66 meses. */
export default function BalanceChart({ height = 280 }: { height?: number }) {
  const { cashflow } = usePlan();

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart
        data={cashflow.months}
        margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
      >
        <defs>
          <linearGradient id="balanceFill" x1="0" y1="0" x2="0" y2="1">
            <stop
              offset="0%"
              stopColor="var(--violet-500)"
              stopOpacity={0.22}
            />
            <stop
              offset="100%"
              stopColor="var(--violet-500)"
              stopOpacity={0.02}
            />
          </linearGradient>
        </defs>
        <CartesianGrid stroke="var(--slate-200)" vertical={false} />
        <XAxis
          dataKey="label"
          stroke="var(--slate-300)"
          tick={{ fill: "var(--slate-500)", fontSize: 11 }}
          interval={5}
          tickMargin={8}
          minTickGap={16}
        />
        <YAxis
          stroke="var(--slate-300)"
          tick={{ fill: "var(--slate-500)", fontSize: 11 }}
          width={56}
          tickFormatter={(value: number) => formatCompactEur(value)}
        />
        <Tooltip
          content={<ChartTooltip />}
          cursor={{ stroke: "var(--slate-300)" }}
        />
        <ReferenceLine y={0} stroke="var(--negative)" strokeDasharray="4 4" />
        <ReferenceLine
          x={cashflow.lowestBalance.label}
          stroke="var(--slate-300)"
          label={{
            value: "mínimo",
            position: "insideTopRight",
            fill: "var(--slate-500)",
            fontSize: 10,
          }}
        />
        <Area
          type="monotone"
          dataKey="balance"
          name="Saldo"
          stroke="var(--violet-600)"
          strokeWidth={2}
          fill="url(#balanceFill)"
        />
        <Line
          type="monotone"
          dataKey="netWorth"
          name="Património"
          stroke="var(--violet-300)"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
