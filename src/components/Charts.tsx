import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const CHART = { ocean: '#1769c9', ember: '#d4560a', ok: '#15803d', grid: '#d6e6f7', axis: '#4b5f82' };

interface Pt { label: string; value: number | null; [k: string]: string | number | null }

export function LineTrend({ data, unit, color = CHART.ocean, target, height = 180, dp = 1 }: { data: Pt[]; unit?: string; color?: string; target?: number; height?: number; dp?: number }) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label="Line chart">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
          <Tooltip formatter={(v) => [`${Number(v).toFixed(dp)}${unit ? ' ' + unit : ''}`, '']} labelStyle={{ fontWeight: 700 }} />
          {target !== undefined && <ReferenceLine y={target} stroke={CHART.ember} strokeDasharray="4 4" />}
          <Line type="monotone" dataKey="value" stroke={color} strokeWidth={3} dot={{ r: 3 }} connectNulls isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarSeries({ data, unit, color = CHART.ocean, target, height = 180, dp = 0 }: { data: Pt[]; unit?: string; color?: string; target?: number; height?: number; dp?: number }) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label="Bar chart">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="label" tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 11, fill: CHART.axis }} tickLine={false} axisLine={false} />
          <Tooltip formatter={(v) => [`${Number(v).toFixed(dp)}${unit ? ' ' + unit : ''}`, '']} labelStyle={{ fontWeight: 700 }} cursor={{ fill: 'rgba(23,105,201,.08)' }} />
          {target !== undefined && <ReferenceLine y={target} stroke={CHART.ember} strokeDasharray="4 4" />}
          <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
