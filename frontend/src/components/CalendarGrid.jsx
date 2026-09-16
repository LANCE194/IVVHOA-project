import React, { useState } from 'react';
import { buildCalendarMatrix, buildSessionSpans } from '../utils/calendarGrid.js';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_LABELS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const COL_WIDTH = 100 / 7;
const BAR_HEIGHT = 22;
const BAR_GAP = 4;
const DAY_HEADER_HEIGHT = 28;
const MAX_EVENT_ROWS = 3;

function toDateKey(year, month, day) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}-${pad(month + 1)}-${pad(day)}`;
}

function todayKey() {
  const now = new Date();
  return toDateKey(now.getFullYear(), now.getMonth(), now.getDate());
}

export default function CalendarGrid({ sessions = [], onSessionClick }) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const weeks = buildCalendarMatrix(viewYear, viewMonth);
  const today = todayKey();
  const spans = buildSessionSpans(sessions, viewYear, viewMonth);

  const spansByWeek = {};
  spans.forEach((span) => {
    if (!spansByWeek[span.weekIndex]) spansByWeek[span.weekIndex] = [];
    spansByWeek[span.weekIndex].push(span);
  });

  function shiftMonth(delta) {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  }

  const rowHeight = DAY_HEADER_HEIGHT + MAX_EVENT_ROWS * (BAR_HEIGHT + BAR_GAP) + 8;

  return (
    <div className="card" style={{ padding: 0, overflow: 'visible' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '16px 20px', borderBottom: '1px solid var(--ivgva-border)'
      }}>
        <h3 style={{ margin: 0, fontSize: 18 }}>
          {MONTH_LABELS[viewMonth]} {viewYear}
        </h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-outline" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => shiftMonth(-1)}>‹ Prev</button>
          <button className="btn-outline" style={{ padding: '6px 12px', fontSize: 13 }} onClick={() => shiftMonth(1)}>Next ›</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', borderBottom: '1px solid var(--ivgva-border)' }}>
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} style={{
            padding: '8px 4px', textAlign: 'center', fontSize: 12, fontWeight: 700,
            color: 'var(--ivgva-gray)', textTransform: 'uppercase', letterSpacing: '0.5px'
          }}>
            {label}
          </div>
        ))}
      </div>

      {weeks.map((week, wi) => {
        const weekSpans = spansByWeek[wi] || [];

        return (
          <div key={wi} style={{ position: 'relative', display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)' }}>
            {week.map((cell, ci) => {
              const key = cell.inMonth ? toDateKey(viewYear, viewMonth, cell.day) : null;
              const isToday = key === today;

              return (
                <div
                  key={ci}
                  style={{
                    height: rowHeight, padding: 6, borderRight: ci < 6 ? '1px solid var(--ivgva-border)' : 'none',
                    borderBottom: wi < weeks.length - 1 ? '1px solid var(--ivgva-border)' : 'none',
                    background: cell.inMonth ? 'var(--ivgva-panel)' : 'var(--ivgva-panel-muted)'
                  }}
                >
                  <span style={{
                    fontSize: 12, fontWeight: isToday ? 800 : 600,
                    color: isToday ? 'var(--ivgva-purple)' : cell.inMonth ? 'var(--ivgva-navy)' : 'var(--ivgva-text-disabled)',
                    width: 22, height: 22, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    borderRadius: '50%', background: isToday ? 'var(--ivgva-purple-focus)' : 'transparent'
                  }}>
                    {cell.day}
                  </span>
                </div>
              );
            })}

            {weekSpans.map((span) => (
              <button
                key={`${span.session.id}-${span.weekIndex}-${span.startCol}`}
                onClick={(e) => { e.stopPropagation(); onSessionClick && onSessionClick(span.session); }}
                style={{
                  position: 'absolute',
                  left: `${span.startCol * COL_WIDTH}%`,
                  width: `${(span.endCol - span.startCol + 1) * COL_WIDTH}%`,
                  top: DAY_HEADER_HEIGHT + span.stackIndex * (BAR_HEIGHT + BAR_GAP),
                  height: BAR_HEIGHT,
                  textAlign: 'left', fontSize: 11, lineHeight: `${BAR_HEIGHT}px`, padding: '0 6px',
                  borderRadius: 'var(--ivgva-radius-sm)', border: 'none', cursor: 'pointer',
                  background: 'var(--ivgva-gradient-brand)', color: '#fff',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  zIndex: 2
                }}
                title={span.session.name}
              >
                {span.session.name}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}