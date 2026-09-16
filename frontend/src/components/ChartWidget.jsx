import React from 'react';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, Legend,
  XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid
} from 'recharts';

/* Resolves a CSS var to its literal hex so it can be used inside an SVG
   <linearGradient>, which recharts needs a real color for. */
function resolveColor(v, fallback) {
  if (typeof v !== 'string' || !v.startsWith('var(')) return v || fallback;
  if (typeof window === 'undefined') return fallback;
  const name = v.slice(4, -1).trim();
  const resolved = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return resolved || fallback;
}

const TOOLTIP_STYLE = {
  fontFamily: 'Inter, sans-serif',
  fontSize: 13,
  borderRadius: 8,
  background: 'var(--ivgva-panel)',
  border: '1px solid var(--ivgva-border)',
  boxShadow: 'var(--ivgva-shadow-card)',
  color: 'var(--ivgva-navy)'
};
const TOOLTIP_LABEL_STYLE = { color: 'var(--ivgva-navy)', fontWeight: 600, marginBottom: 4 };
const TOOLTIP_ITEM_STYLE = { color: 'var(--ivgva-gray)' };

/* Brighter than --ivgva-border so grid/axis lines actually read against
   the dark panel background instead of all but disappearing. */
const GRID_STROKE = 'var(--ivgva-border-strong)';
const AXIS_STROKE = 'var(--ivgva-gray)';

const DEFAULT_PIE_COLORS = ['#0A9D23', '#F5E711', '#CE261E', '#E37F1C', '#177FE1', '#82A8AC'];

function EmptyOverlay({ label = 'No data recorded yet' }) {
  return (
    <div style={{
      position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
      pointerEvents: 'none', fontSize: 13, color: 'var(--ivgva-gray)', fontFamily: 'Inter, sans-serif'
    }}>
      {label}
    </div>
  );
}

export default function ChartWidget({
  type = 'bar',
  data,
  xKey,
  yKey,
  nameKey,
  valueKey,
  colors,
  color = '#E37F1C',
  height = 260,
  isAnimationActive = true,
  animationDuration = 900,
  animationEasing = 'ease-out',
  animationBegin = 100
}) {
  const gradientId = `ivgva-chart-fill-${xKey}-${yKey}`;
  const solidColor = resolveColor(color, '#E37F1C');
  const hasData = Array.isArray(data) && data.length > 0;

  if (type === 'pie') {
    const vKey = valueKey || 'value';
    const nKey = nameKey || 'name';
    const total = hasData ? data.reduce((sum, d) => sum + (Number(d[vKey]) || 0), 0) : 0;

    return (
      <div className="card ivgva-chart-card" style={{ position: 'relative' }}>
        <ResponsiveContainer width="100%" height={height}>
          <PieChart>
            <Pie
              data={hasData ? data : []}
              dataKey={vKey}
              nameKey={nKey}
              cx="50%"
              cy="50%"
              innerRadius={height * 0.22}
              outerRadius={height * 0.36}
              paddingAngle={total > 0 ? 2 : 0}
              isAnimationActive={isAnimationActive}
              animationDuration={animationDuration}
              animationEasing={animationEasing}
              animationBegin={animationBegin}
            >
              {(hasData ? data : []).map((entry, i) => (
                <Cell
                  key={entry[nKey] || i}
                  fill={resolveColor(entry.color, (colors || DEFAULT_PIE_COLORS)[i % (colors || DEFAULT_PIE_COLORS).length])}
                  stroke="var(--ivgva-panel)"
                  strokeWidth={2}
                />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} labelStyle={TOOLTIP_LABEL_STYLE} itemStyle={TOOLTIP_ITEM_STYLE} />
            <Legend
              wrapperStyle={{ fontFamily: 'Inter, sans-serif', fontSize: 12, color: 'var(--ivgva-gray)' }}
              iconType="circle"
            />
          </PieChart>
        </ResponsiveContainer>
        {total === 0 && <EmptyOverlay />}
      </div>
    );
  }

  return (
    <div className="card ivgva-chart-card" style={{ position: 'relative' }}>
      <ResponsiveContainer width="100%" height={height}>
        {type === 'bar' ? (
          <BarChart data={hasData ? data : []}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={solidColor} stopOpacity={0.95} />
                <stop offset="100%" stopColor={solidColor} stopOpacity={0.55} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
            <XAxis dataKey={xKey} fontSize={12} stroke={AXIS_STROKE} fontFamily="Inter" tickLine={false} />
            <YAxis fontSize={12} stroke={AXIS_STROKE} fontFamily="Inter" allowDecimals={false} tickLine={false} />
            <Tooltip
              cursor={{ fill: 'var(--ivgva-panel-hover)' }}
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
            />
            <Bar
              dataKey={yKey}
              fill={`url(#${gradientId})`}
              radius={[4, 4, 0, 0]}
              minPointSize={3}
              isAnimationActive={isAnimationActive}
              animationDuration={animationDuration}
              animationEasing={animationEasing}
              animationBegin={animationBegin}
            />
          </BarChart>
        ) : (
          <LineChart data={hasData ? data : []}>
            <CartesianGrid strokeDasharray="3 3" stroke={GRID_STROKE} />
            <XAxis dataKey={xKey} fontSize={12} stroke={AXIS_STROKE} fontFamily="Inter" tickLine={false} />
            <YAxis fontSize={12} stroke={AXIS_STROKE} fontFamily="Inter" tickLine={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={TOOLTIP_LABEL_STYLE}
              itemStyle={TOOLTIP_ITEM_STYLE}
            />
            <Line
              type="monotone"
              dataKey={yKey}
              stroke={solidColor}
              strokeWidth={2.5}
              dot={{ r: 3, fill: solidColor, strokeWidth: 0 }}
              activeDot={{ r: 6, fill: solidColor, stroke: 'var(--ivgva-panel)', strokeWidth: 2 }}
              isAnimationActive={isAnimationActive}
              animationDuration={animationDuration}
              animationEasing={animationEasing}
              animationBegin={animationBegin}
            />
          </LineChart>
        )}
      </ResponsiveContainer>
      {!hasData && <EmptyOverlay />}
    </div>
  );
}