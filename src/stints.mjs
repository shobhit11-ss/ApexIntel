export const compounds = { SOFT: '#fa606e', MEDIUM: '#f4ce54', HARD: '#e2e7ed', INTERMEDIATE: '#55cc8b', WET: '#65b7fa', UNKNOWN: '#969ba5' };

export function normalizeStints(records, sessionKey) {
  return records.filter(s => Number(s.session_key) === Number(sessionKey) && Number.isInteger(s.lap_start) && s.lap_start > 0 && Number.isInteger(s.lap_end) && s.lap_end >= s.lap_start)
    .map(s => ({ ...s, compound: Object.hasOwn(compounds, s.compound) ? s.compound : 'UNKNOWN' }))
    .sort((a, b) => a.driver_number - b.driver_number || a.stint_number - b.stint_number);
}

export function attachStints(laps, stints) {
  return laps.map(lap => {
    const stint = stints.find(s => s.driver_number === lap.driver_number && lap.lap_number >= s.lap_start && lap.lap_number <= s.lap_end);
    return { ...lap, compound: stint?.compound ?? null, stint_number: stint?.stint_number ?? null };
  });
}

export function selectedRows(rows, selection) {
  return selection === null ? rows : rows.filter(row => selection.has(row.code));
}

export function renderTimeline(container, drivers, stints, selection, status) {
  container.replaceChildren();
  const rows = selectedRows(drivers, selection);
  const note = document.createElement('p');
  note.className = 'chart-note';
  note.textContent = status || 'OpenF1 stint records · inclusive lap ranges';
  container.append(note);
  if (!rows.length || !stints.length) {
    const empty = document.createElement('p');
    empty.className = 'chart-empty';
    empty.textContent = !rows.length ? 'No drivers selected or available.' : 'No stint records available for this session.';
    container.append(empty);
    return;
  }
  const legend = document.createElement('div');
  legend.className = 'tyre-legend';
  for (const [name, color] of Object.entries(compounds)) {
    const item = document.createElement('span');
    const swatch = document.createElement('i');
    swatch.style.background = color;
    item.append(swatch, document.createTextNode(name));
    legend.append(item);
  }
  container.append(legend);
  const scroll = document.createElement('div');
  scroll.className = 'stint-scroll';
  const chart = document.createElement('div');
  chart.className = 'stint-timeline';
  const max = Math.max(...stints.map(s => s.lap_end));
  const axis = document.createElement('div');
  axis.className = 'stint-axis';
  axis.append(document.createTextNode('LAP'));
  const ticks = document.createElement('div');
  for (let lap = 1; lap <= max; lap += Math.max(1, Math.ceil(max / 8))) {
    const tick = document.createElement('span');
    tick.style.left = `${(lap - 1) / max * 100}%`;
    tick.textContent = lap;
    ticks.append(tick);
  }
  axis.append(ticks);
  chart.append(axis);
  for (const driver of rows) {
    const row = document.createElement('div');
    row.className = 'stint-row';
    const label = document.createElement('strong');
    label.textContent = driver.code;
    label.title = `${driver.name} · ${driver.team}`;
    const track = document.createElement('div');
    track.className = 'stint-track';
    const records = stints.filter(s => s.driver_number === driver.driver_number);
    if (!records.length) track.textContent = 'Stints unavailable';
    for (const stint of records) {
      const bar = document.createElement('button');
      bar.className = 'stint-bar';
      bar.style.left = `${(stint.lap_start - 1) / max * 100}%`;
      bar.style.width = `${(stint.lap_end - stint.lap_start + 1) / max * 100}%`;
      bar.style.background = compounds[stint.compound];
      bar.textContent = stint.compound[0];
      const detail = `${driver.name} · Stint ${stint.stint_number} · ${stint.compound} · L${stint.lap_start}–${stint.lap_end} · ${stint.lap_end - stint.lap_start + 1} laps · Tyre age at start: ${stint.tyre_age_at_start ?? 'unknown'}`;
      bar.title = detail;
      bar.setAttribute('aria-label', detail);
      bar.addEventListener('click', () => { note.textContent = detail; });
      bar.addEventListener('focus', () => { note.textContent = detail; });
      track.append(bar);
    }
    row.append(label, track);
    chart.append(row);
  }
  scroll.append(chart);
  container.append(scroll);
}
