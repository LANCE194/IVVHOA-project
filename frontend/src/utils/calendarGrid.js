export function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

export function startOfWeekday(year, month) {
  return new Date(year, month, 1).getDay();
}

export function buildCalendarMatrix(year, month) {
  const totalDays = daysInMonth(year, month);
  const leading = startOfWeekday(year, month);
  const cells = [];

  for (let i = 0; i < leading; i += 1) {
    cells.push({ day: null, inMonth: false });
  }

  for (let day = 1; day <= totalDays; day += 1) {
    cells.push({ day, inMonth: true });
  }

  while (cells.length % 7 !== 0) {
    cells.push({ day: null, inMonth: false });
  }

  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }

  return weeks;
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function cellPosition(year, month, date) {
  const leading = startOfWeekday(year, month);
  const cellIndex = leading + date.getDate() - 1;
  return { weekIndex: Math.floor(cellIndex / 7), col: cellIndex % 7 };
}

export function buildSessionSpans(sessions, year, month) {
  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 0);
  const segments = [];

  sessions.forEach((session) => {
    const start = startOfDay(new Date(session.scheduled_start));
    const end = session.scheduled_end ? startOfDay(new Date(session.scheduled_end)) : start;
    const clampedStart = start < monthStart ? monthStart : start;
    const clampedEnd = end > monthEnd ? monthEnd : end;
    if (clampedStart > clampedEnd) return;

    let current = clampedStart;
    let currentWeek = null;
    let segmentStartCol = null;
    let prevCol = null;

    while (current <= clampedEnd) {
      const { weekIndex, col } = cellPosition(year, month, current);
      if (weekIndex !== currentWeek) {
        if (currentWeek !== null) {
          segments.push({ session, weekIndex: currentWeek, startCol: segmentStartCol, endCol: prevCol });
        }
        currentWeek = weekIndex;
        segmentStartCol = col;
      }
      prevCol = col;
      current = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1);
    }
    if (currentWeek !== null) {
      segments.push({ session, weekIndex: currentWeek, startCol: segmentStartCol, endCol: prevCol });
    }
  });

  const byWeek = {};
  segments.forEach((seg) => {
    if (!byWeek[seg.weekIndex]) byWeek[seg.weekIndex] = [];
    byWeek[seg.weekIndex].push(seg);
  });

  const result = [];
  Object.keys(byWeek).forEach((weekKey) => {
    const weekSegs = byWeek[weekKey].sort((a, b) => a.startCol - b.startCol);
    const colUsage = new Array(7).fill(0);
    weekSegs.forEach((seg) => {
      let max = 0;
      for (let c = seg.startCol; c <= seg.endCol; c += 1) {
        if (colUsage[c] > max) max = colUsage[c];
      }
      seg.stackIndex = max;
      for (let c = seg.startCol; c <= seg.endCol; c += 1) {
        colUsage[c] = max + 1;
      }
      result.push(seg);
    });
  });

  return result;
}