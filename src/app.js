import { normalizeStints, attachStints, selectedRows, renderTimeline } from './stints.mjs';
const OPENF1 = "https://api.openf1.org/v1";
const JOLPICA = "https://api.jolpi.ca/ergast/f1";

const state = {
  season: new Date().getFullYear(),
  raceIndex: 0,
  sessionName: "Race",
  chartMode: "sector",
  apiMode: "unavailable",
  calendarMode: "unavailable",
  standingsMode: "unavailable",
  standingsMeta: {},
  fetchedAt: null,
  drawerOpen: false,
  activeDriverCode: null,
  meetings: [],
  sessions: [],
  drivers: [],
  laps: [],
  driverStandings: [],
  constructorStandings: [],
  fastf1: null,
  stints: [],
  selectedDrivers: null,
  requestId: 0,
  snapshotId: 0,
  stintStatus: '',
};



const els = {
  loader: byId("loader"),
  seasonSelect: byId("seasonSelect"),
  sessionSelect: byId("sessionSelect"),
  refreshButton: byId("refreshButton"),
  sourceBadge: byId("sourceBadge"),
  sessionMeta: byId("sessionMeta"),
  raceCount: byId("raceCount"),
  raceCarousel: byId("raceCarousel"),
  snapshotTitle: byId("snapshotTitle"),
  snapshotSummary: byId("snapshotSummary"),
  driversLeader: byId("driversLeader"),
  constructorsLeader: byId("constructorsLeader"),
  selectedRace: byId("selectedRace"),
  driverStandingsMeta: byId("driverStandingsMeta"),
  constructorStandingsMeta: byId("constructorStandingsMeta"),
  driverStandings: byId("driverStandings"),
  constructorStandings: byId("constructorStandings"),
  openRaceIntel: byId("openRaceIntel"),
  intelDrawer: byId("intelDrawer"),
  drawerTitle: byId("drawerTitle"),
  closeDrawer: byId("closeDrawer"),
  trackTemp: byId("trackTemp"),
  leaderName: byId("leaderName"),
  leaderDelta: byId("leaderDelta"),
  paceCanvas: byId("paceCanvas"),
  detailCanvas: byId("detailCanvas"),
  signalList: byId("signalList"),
  fastestLap: byId("fastestLap"),
  fastestLapDriver: byId("fastestLapDriver"),
  sectorBias: byId("sectorBias"),
  degradation: byId("degradation"),
  coverage: byId("coverage"),
  driverTable: byId("driverTable"),
  driverSearch: byId("driverSearch"),
};

init();

async function init() {
  const started = Date.now();
  populateSeasons();
  bindEvents();
  await refreshSnapshot();
  window.setTimeout(() => hideLoader(), Math.max(0, 2800 - (Date.now() - started)));
}

function bindEvents() {
  document.addEventListener('error', event => {
    if (event.target.matches?.('.driver-portrait')) event.target.hidden = true;
  }, true);
  byId('previousRaces').addEventListener('click', () => els.raceCarousel.scrollBy({left:-440, behavior:'smooth'}));
  byId('nextRaces').addEventListener('click', () => els.raceCarousel.scrollBy({left:440, behavior:'smooth'}));
  byId('driverFilters').addEventListener('change', event => {
    if (!event.target.matches('input[type=checkbox]')) return;
    els.driverSearch.value = '';
    if (state.selectedDrivers === null) state.selectedDrivers = new Set(state.drivers.map(d => d.code));
    if (event.target.checked) state.selectedDrivers.add(event.target.value);
    else state.selectedDrivers.delete(event.target.value);
    renderCharts(); renderDriverIntelTable();
  });
  byId('selectAllDrivers').addEventListener('click', () => {
    els.driverSearch.value = '';
    state.selectedDrivers = null; renderFilters(); renderCharts(); renderDriverIntelTable();
  });
  byId('clearDrivers').addEventListener('click', () => {
    state.selectedDrivers = new Set(); renderFilters(); renderCharts(); renderDriverIntelTable();
  });
  els.seasonSelect.addEventListener("change", async () => {
    state.season = Number(els.seasonSelect.value);
    state.raceIndex = 0;
    state.meetings = [];
    showLoadingState("Loading season snapshot...");
    await refreshSnapshot();
  });

  els.sessionSelect.addEventListener("change", async () => {
    state.sessionName = els.sessionSelect.value;
    if (await loadDashboard()) render();
  });

  els.refreshButton.addEventListener("click", async () => {
    showLoadingState("Refreshing open data...");
    await refreshSnapshot();
  });

  els.openRaceIntel.addEventListener("click", () => openIntel("race"));
  els.closeDrawer.addEventListener("click", closeIntel);
  els.driverSearch.addEventListener("input", () => { renderDriverIntelTable(); renderCharts(); });

  document.querySelectorAll("[data-chart]").forEach((button) => {
    button.addEventListener("click", () => {
      state.chartMode = button.dataset.chart;
      document.querySelectorAll("[data-chart]").forEach((item) => item.classList.toggle("active", item === button));
      renderCharts();
    });
  });

  document.querySelectorAll("[data-open-intel]").forEach((button) => {
    button.addEventListener("click", () => openIntel(button.dataset.openIntel));
  });

  window.addEventListener("resize", () => { renderCharts(); centerSelectedRace(); });
  window.addEventListener('apex-theme-change', () => { renderFilters(); renderCharts(); });
}

async function refreshSnapshot() {
  const id = ++state.snapshotId;
  ++state.requestId;
  state.drivers = []; state.laps = []; state.stints = [];
  state.apiMode = 'unavailable';
  state.fetchedAt = null;
  await Promise.all([loadMeetings(id), loadStandings(id)]);
  if (id !== state.snapshotId) return;
  await loadDashboard();
  if (id === state.snapshotId) render();
}

function populateSeasons() {
  const current = new Date().getFullYear();
  const seasons = Array.from({ length: Math.max(1, current - 2022) }, (_, index) => current - index);
  els.seasonSelect.innerHTML = seasons.map((season) => `<option value="${season}">${season}</option>`).join("");
  els.seasonSelect.value = String(state.season);
}

function renderFilters() {
  const container = byId('driverFilters');
  container.replaceChildren();
  for (const driver of state.drivers) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox'; input.value = driver.code;
    input.checked = state.selectedDrivers === null || state.selectedDrivers.has(driver.code);
    const style = driverLineStyle(driver);
    label.title = `${driver.name} · ${driver.team} · ${style.name} line`;
    label.style.setProperty('--team-color', `#${driver.color}`);
    const swatch = document.createElement('span');
    swatch.className = 'driver-line-swatch';
    swatch.style.borderTopColor = style.color;
    swatch.style.borderTopStyle = style.name;
    swatch.setAttribute('aria-hidden', 'true');
    label.append(input, swatch, document.createTextNode(driver.code));
    container.append(label);
  }
}

function driverLineStyle(driver) {
  // Use the full session roster so filtering never changes a driver's identity.
  const teammates = state.drivers.filter(d => d.team === driver.team)
    .sort((a, b) => Number(a.driver_number) - Number(b.driver_number));
  const index = Math.max(0, teammates.findIndex(d => d.driver_number === driver.driver_number));
  const base = /^[0-9a-f]{6}$/i.test(driver.color) ? driver.color : '888888';
  const dark = document.documentElement?.dataset.theme === 'dark';
  const mix = index === 0 ? 0 : Math.min(0.65, 0.38 + (index - 1) * 0.12);
  const target = dark ? 255 : 0;
  const color = '#' + [0, 2, 4].map(offset => {
    const channel = parseInt(base.slice(offset, offset + 2), 16);
    return Math.round(channel + (target - channel) * mix).toString(16).padStart(2, '0');
  }).join('');
  const patterns = [{name:'solid',dash:[]},{name:'dashed',dash:[9,5]},{name:'dotted',dash:[2,5]}];
  return {color, ...patterns[index % patterns.length]};
}

async function loadMeetings(snapshotId = state.snapshotId) {
  const season = state.season;
  const previous = state.meetings[state.raceIndex]?.meeting_key;
  try {
    const meetings = await getJson(`${OPENF1}/meetings?year=${season}`);
    if (state.season !== season || snapshotId !== state.snapshotId) return;
    if (!Array.isArray(meetings)) throw new Error('Invalid calendar');
    state.meetings = meetings
      .filter((meeting) => meeting.meeting_name && !/testing/i.test(meeting.meeting_name) && !meeting.is_cancelled && Number(meeting.year) === season)
      .sort((a, b) => new Date(a.date_start || 0) - new Date(b.date_start || 0));
    state.calendarMode = "live";
  } catch {
    if (state.season !== season || snapshotId !== state.snapshotId) return;
    state.meetings = [];
    state.calendarMode = "unavailable";
  }

  if (!state.meetings.length) {
    state.calendarMode = "unavailable";
  }

  const retained = state.meetings.findIndex(m => m.meeting_key === previous);
  const latest = state.meetings.findLastIndex(m => new Date(m.date_start) <= new Date());
  state.raceIndex = retained >= 0 ? retained : Math.max(0, latest);
}

async function loadStandings(snapshotId = state.snapshotId) {
  const season = state.season;
  state.driverStandings = []; state.constructorStandings = [];
  state.standingsMeta = {};
  state.standingsMode = 'unavailable';
  try {
    const [driverPayload, constructorPayload] = await Promise.all([
      getJson(`${JOLPICA}/${state.season}/driverStandings.json`),
      getJson(`${JOLPICA}/${state.season}/constructorStandings.json`),
    ]);
    if (state.season !== season || snapshotId !== state.snapshotId) return;
    const d = driverPayload?.MRData?.StandingsTable?.StandingsLists?.[0];
    const c = constructorPayload?.MRData?.StandingsTable?.StandingsLists?.[0];
    if (Number(d?.season) !== season || Number(c?.season) !== season || d?.round !== c?.round) throw new Error('Standings identity mismatch');
    state.driverStandings = parseDriverStandings(driverPayload);
    state.constructorStandings = parseConstructorStandings(constructorPayload);
    if (!state.driverStandings.length || !state.constructorStandings.length || [...state.driverStandings, ...state.constructorStandings].some(r => !Number.isFinite(r.points) || r.points < 0)) throw new Error('Incomplete standings');
    state.standingsMeta = { round: d.round, fetchedAt: new Date().toISOString() };
    state.standingsMode = "live";
  } catch {
    if (state.season !== season || snapshotId !== state.snapshotId) return;
    state.driverStandings = [];
    state.constructorStandings = [];
    state.standingsMode = "unavailable";
  }
}

async function loadDashboard() {
  const requestId = ++state.requestId;
  const meeting = currentMeeting();
  state.drivers = []; state.laps = []; state.stints = [];
  state.fetchedAt = null;
  state.selectedDrivers = null;
  state.activeDriverCode = null;
  els.driverSearch.value = '';
  state.stintStatus = 'Loading session data…';
  state.apiMode = 'unavailable';
  renderDriverIntelTable();
  renderFilters(); renderCharts();
  showLoadingState(`Loading ${meeting.meeting_name} ${state.sessionName.toLowerCase()} intelligence...`);

  const live = await fetchLiveSession(meeting);
  if (requestId !== state.requestId) return false;
  state.sessions = live.sessions;
  state.drivers = live.drivers;
  state.laps = attachStints(live.laps, live.stints);
  state.stints = live.stints;
  state.stintStatus = live.status;
  state.apiMode = live.laps.length ? 'live' : 'unavailable';
  state.fetchedAt = new Date().toISOString();
  state.fastf1 = null;
  renderFilters();
  return true;
}

async function fetchLiveSession(meeting) {
  const output = { sessions: [], drivers: [], laps: [], stints: [], status: 'Session unavailable or not yet run.' };
  if (!meeting.meeting_key) return output;
  try {
    const sessions = await getJson(`${OPENF1}/sessions?meeting_key=${meeting.meeting_key}&session_name=${encodeURIComponent(state.sessionName)}`);
    output.sessions = sessions.filter(s => s.meeting_key === meeting.meeting_key && s.session_name === state.sessionName && !s.is_cancelled);
    const sessionKey = output.sessions[0]?.session_key;
    if (!sessionKey) return output;

    const [driverResult, lapResult, stintResult] = await Promise.allSettled([
      getJson(`${OPENF1}/drivers?session_key=${sessionKey}`),
      getJson(`${OPENF1}/laps?session_key=${sessionKey}`),
      getJson(`${OPENF1}/stints?session_key=${sessionKey}`),
    ]);
    const drivers = driverResult.status === 'fulfilled' ? driverResult.value : [];
    const laps = lapResult.status === 'fulfilled' ? lapResult.value : [];
    output.stints = normalizeStints(stintResult.status === 'fulfilled' ? stintResult.value : [], sessionKey);
    output.status = stintResult.status === 'rejected' ? 'Stint request failed. Refresh to retry.' : output.stints.length ? `OpenF1 · Session ${sessionKey} · Recorded stint boundaries` : 'No completed stint records available.';
    if (driverResult.status === 'rejected') output.status += ' Driver metadata request failed.';
    if (lapResult.status === 'rejected') output.status += ' Lap timing request failed.';

    output.drivers = drivers.map((item) => ({...driver(
      item.driver_number,
      item.name_acronym,
      properName(item.full_name),
      item.team_name,
      item.team_colour || "f23d3d",
    ), portrait: item.headshot_url}));
    output.laps = laps
      .filter((lap) => lap.session_key === sessionKey && Number.isFinite(lap.lap_duration) && lap.lap_duration > 0 && Number.isInteger(lap.lap_number) && lap.driver_number)
      .map((lap) => ({
        driver_number: lap.driver_number,
        lap_number: lap.lap_number,
        lap_duration: lap.lap_duration,
        duration_sector_1: lap.duration_sector_1,
        duration_sector_2: lap.duration_sector_2,
        duration_sector_3: lap.duration_sector_3,
        is_pit_out_lap: lap.is_pit_out_lap,
        compound: null,
      }));
  } catch {
    output.status = 'Session request failed. Refresh to retry.';
  }
  return output;
}


function render() {
  const intel = buildIntel();
  renderRaceCarousel();
  renderSnapshot(intel);
  renderStandings();
  renderSignals(intel);
  renderMeta(intel);
  renderDriverIntelTable();
  renderCharts();
}

function renderRaceCarousel() {
  els.raceCount.textContent = state.meetings.length ? `${state.meetings.length} events` : 'Calendar unavailable';
  els.raceCarousel.innerHTML = state.meetings.map((meeting, index) => {
    const date = meeting.date_start ? new Date(meeting.date_start).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "TBA";
    return `
      <button class="race-card ${index === state.raceIndex ? "active" : ""}" type="button" data-race-index="${index}">
        <span>${index === state.raceIndex ? 'Selected' : 'Weekend'} · ${date}</span>
        <strong>${meeting.meeting_name}</strong>
        <p>${meeting.circuit_short_name || meeting.country_name || "Grand Prix"}</p>
      </button>
    `;
  }).join("");
  centerSelectedRace();

  els.raceCarousel.querySelectorAll("[data-race-index]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.raceIndex = Number(button.dataset.raceIndex);
      if (!await loadDashboard()) return;
      render();
      openIntel("race");
    });
  });
}

function renderSnapshot(intel) {
  const meeting = currentMeeting();
  const driverLeader = state.driverStandings[0];
  const constructorLeader = state.constructorStandings[0];
  els.driversLeader.textContent = driverLeader ? driverLeader.code || driverLeader.name : "--";
  els.constructorsLeader.textContent = constructorLeader?.name || "--";
  els.selectedRace.textContent = meeting.circuit_short_name || meeting.country_name || "--";
  els.snapshotTitle.textContent = `${state.season} Championship`;
  els.snapshotSummary.textContent = `${meeting.meeting_name} / ${state.sessionName} / ${intel.rows.length} timed drivers`;
}

function centerSelectedRace() {
  const active = els.raceCarousel.querySelector('.active');
  if (active) els.raceCarousel.scrollLeft = Math.max(0, active.offsetLeft - (els.raceCarousel.clientWidth - active.offsetWidth) / 2);
}

function renderStandings() {
  const label = state.standingsMode === 'live' ? `${state.season} · R${state.standingsMeta.round}` : 'Unavailable';
  els.driverStandingsMeta.textContent = label;
  els.constructorStandingsMeta.textContent = label;
  els.driverStandings.innerHTML = state.driverStandings.map((row) => `
    <tr class="clickable-row" data-driver-code="${row.code}">
      <td><span class="pos-badge">${row.position}</span></td>
      <td><div class="driver-cell"><span class="driver-color" style="background:#${colorForCode(row.code)}"></span>${portraitForCode(row.code)}<div><strong>${row.code}</strong><span class="driver-name">${row.name}</span></div></div></td>
      <td>${row.constructor}</td>
      <td class="points-cell"><strong class="points">${row.points}</strong></td>
    </tr>
  `).join("");

  els.constructorStandings.innerHTML = state.constructorStandings.map((row) => `
    <tr>
      <td><span class="pos-badge">${row.position}</span></td>
      <td><div class="constructor-name">${row.name}</div><div class="points-track" style="--constructor-color:#${colorForConstructor(row.name)}"><i style="width:${state.constructorStandings[0]?.points ? row.points / state.constructorStandings[0].points * 100 : 0}%"></i></div></td>
      <td>${row.wins}</td>
      <td class="points-cell"><strong class="points">${row.points}</strong></td>
    </tr>
  `).join("");

  els.driverStandings.querySelectorAll("[data-driver-code]").forEach((row) => {
    row.tabIndex = 0;
    row.setAttribute('role', 'button');
    row.setAttribute('aria-label', `Analyze ${row.dataset.driverCode}`);
    row.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openIntel('driver', row.dataset.driverCode); } });
    row.addEventListener("click", () => openIntel("driver", row.dataset.driverCode));
  });
}

function renderSignals(intel) {
  const leader = state.driverStandings[0];
  const constructor = state.constructorStandings[0];
  const signals = [
    {
      title: leader ? `${leader.name} leads the drivers' table` : `${intel.rows[0]?.name ?? "Leader"} owns the timing sheet`,
      body: leader ? `${leader.points} points with ${leader.wins} wins. Click the name in the standings to open driver intelligence.` : `Best lap is ${formatLap(intel.rows[0]?.best)}.`,
      color: "var(--green)",
    },
    {
      title: constructor ? `${constructor.name} leads the constructors` : 'Standings unavailable',
      body: constructor ? `${constructor.points} points and ${constructor.wins} wins in the selected season data.` : 'No championship points available from the source.',
      color: "var(--amber)",
    },
    {
      title: `${currentMeeting().meeting_name} drilldown is ready`,
      body: "Click any race card to open pace, sector, stint, and driver intelligence for that event.",
      color: "var(--cyan)",
    },
    {
      title: 'Championship source check',
      body: state.standingsMeta.fetchedAt ? `Jolpica round ${state.standingsMeta.round}. Retrieved ${new Date(state.standingsMeta.fetchedAt).toLocaleString()}. Provider updates may lag results.` : 'Jolpica unavailable. No sample points substituted.',
      color: "var(--red)",
    },
  ];

  els.signalList.innerHTML = signals.map((signal) => `
    <div class="signal" style="border-left-color:${signal.color}">
      <strong>${signal.title}</strong>
      <p>${signal.body}</p>
    </div>
  `).join("");
}

function renderMeta(intel) {
  const meeting = currentMeeting();
  const source = state.fastf1
    ? "OpenF1 + FastF1 cache"
    : state.apiMode === "live"
      ? "Recorded API data"
      : state.calendarMode === "live" || state.standingsMode === "live"
        ? "Timing unavailable"
        : "Data unavailable";
  els.sourceBadge.textContent = source;
  els.sourceBadge.dataset.status = state.apiMode === 'live' ? 'ready' : 'unavailable';
  els.sessionMeta.textContent = `${meeting.meeting_name} · ${meeting.circuit_short_name || meeting.country_name} · ${state.sessionName}`;
  els.trackTemp.textContent = state.apiMode === "live" ? `OpenF1 · ${state.laps.length} timed laps` : "Timing unavailable";
  byId('dataHealth').textContent = `${state.stintStatus} ${state.fetchedAt ? `Checked ${new Date(state.fetchedAt).toLocaleString()}.` : ''}`;
  els.leaderName.textContent = intel.rows[0]?.code || "--";
  els.leaderDelta.textContent = intel.rows[1] ? `+${formatGap(intel.rows[1].best - intel.rows[0].best)}` : "--";
  els.fastestLap.textContent = formatLap(intel.fastest?.best);
  els.fastestLapDriver.textContent = intel.fastest ? `${intel.fastest.name} · ${intel.fastest.team}` : "--";
  els.sectorBias.textContent = String(state.laps.filter(l => [l.duration_sector_1, l.duration_sector_2, l.duration_sector_3].every(v => Number.isFinite(v) && v > 0)).length);
  els.degradation.textContent = '--';
  els.coverage.textContent = `${intel.rows.length}/${state.drivers.length} drivers`;
}

function renderDriverIntelTable() {
  const intel = buildIntel();
  const query = els.driverSearch.value.trim().toLowerCase();
  const rows = selectedRows(intel.rows, state.selectedDrivers).filter((row) => `${row.name} ${row.team} ${row.code}`.toLowerCase().includes(query));
  els.driverTable.innerHTML = rows.map((row) => `
    <tr class="clickable-row" data-driver-code="${row.code}">
      <td><div class="driver-cell"><span class="driver-color" style="background:#${row.color}"></span><div>${row.code}<br><span class="muted">${row.name}</span></div></div></td>
      <td>${row.team}</td>
      <td>${formatLap(row.best)}</td>
      <td>${formatLap(row.average)}</td>
      <td>${row.gap === 0 ? "Leader" : `+${formatGap(row.gap)}`}</td>
      <td>${row.compounds.join(" · ") || "Unknown"}</td>
    </tr>
  `).join("");
  if (!rows.length) els.driverTable.innerHTML = '<tr><td colspan="6">No timing matches this selection.</td></tr>';
  byId('lapTable').innerHTML = rows.flatMap(row => row.laps.map(lap => ({...lap, code: row.code})))
    .sort((a,b) => a.lap_number - b.lap_number || a.code.localeCompare(b.code))
    .map(lap => `<tr><td>${lap.code}</td><td>${lap.lap_number}</td><td>${formatLap(lap.lap_duration)}</td><td>${formatLap(lap.duration_sector_1)}</td><td>${formatLap(lap.duration_sector_2)}</td><td>${formatLap(lap.duration_sector_3)}</td><td>${lap.compound || '--'}</td><td>${lap.stint_number ?? '--'}</td></tr>`).join('') || '<tr><td colspan="8">No recorded laps for this selection.</td></tr>';

  els.driverTable.querySelectorAll("[data-driver-code]").forEach((row) => {
    row.addEventListener("click", () => openIntel("driver", row.dataset.driverCode));
  });
}

function openIntel(mode, driverCode = null) {
  state.drawerOpen = true;
  const hasTiming = driverCode ? buildIntel().rows.some((row) => row.code === driverCode) : false;
  state.activeDriverCode = hasTiming ? driverCode : null;
  state.selectedDrivers = driverCode ? new Set([driverCode]) : null;
  renderFilters();
  if (mode === "sector") state.chartMode = "sector";
  if (mode === "stints") state.chartMode = "stints";
  document.querySelectorAll("[data-chart]").forEach((item) => item.classList.toggle("active", item.dataset.chart === state.chartMode));
  els.intelDrawer.hidden = false;
  document.querySelectorAll('[data-open-intel]').forEach(button => {
    const selected = button.dataset.openIntel === mode;
    button.classList.toggle('active', selected);
    button.setAttribute('aria-expanded', String(selected));
  });
  const subject = driverCode ? `${driverCode} Driver Intelligence` : `${currentMeeting().meeting_name} Intelligence`;
  els.drawerTitle.textContent = mode === "drivers" ? "Driver Intelligence" : subject;
  els.driverSearch.value = '';
  renderDriverIntelTable();
  renderCharts();
  els.intelDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeIntel() {
  state.drawerOpen = false;
  state.activeDriverCode = null;
  els.intelDrawer.hidden = true;
  document.querySelectorAll('[data-open-intel]').forEach(button => {
    button.classList.remove('active');
    button.setAttribute('aria-expanded', 'false');
  });
}

function renderCharts() {
  if (!els.paceCanvas || els.intelDrawer.hidden) return;
  const intel = buildIntel();
  const query = els.driverSearch.value.trim().toLowerCase();
  const matches = row => `${row.name} ${row.team} ${row.code}`.toLowerCase().includes(query);
  intel.rows = selectedRows(intel.rows, state.selectedDrivers).filter(matches);
  byId('stintTimeline').hidden = state.chartMode !== 'stints';
  els.detailCanvas.hidden = true;
  byId('sectorTable').hidden = state.chartMode !== 'sector';
  byId('chartEmpty').textContent = intel.rows.length ? '' : 'No lap timing for the selected drivers in this session.';
  drawPaceChart(els.paceCanvas, intel);
  if (state.chartMode === "sector") {
    const best = [0,1,2].map(i => Math.min(...intel.rows.map(r => r.sectors[i]).filter(Number.isFinite)));
    byId('sectorTable').innerHTML = '<table><thead><tr><th>Driver</th><th>S1 mean</th><th>S2 mean</th><th>S3 mean</th></tr></thead><tbody>' + intel.rows.map(row => `<tr><td>${row.code}</td>${row.sectors.map((s,i) => `<td class="${s === best[i] ? 'sector-best' : ''}">${Number.isFinite(s) ? `${s.toFixed(3)}s` : '--'}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
  } else renderTimeline(byId('stintTimeline'), state.drivers.filter(matches), state.stints, state.selectedDrivers, state.stintStatus);
}

function buildIntel() {
  const driverMap = new Map(state.drivers.map((item) => [Number(item.driver_number), item]));
  const grouped = groupBy(state.laps, (lap) => Number(lap.driver_number));
  const rows = Array.from(grouped.entries()).map(([number, laps]) => {
    const valid = laps.filter((lap) => Number.isFinite(lap.lap_duration) && lap.lap_duration > 0);
    const info = driverMap.get(number) ?? driver(number, String(number), `Driver ${number}`, "Unknown", "f23d3d");
    const sorted = valid.map((lap) => lap.lap_duration).sort((a, b) => a - b);
    const best = Math.min(...sorted);
    const quick = valid.filter(lap => [lap.duration_sector_1, lap.duration_sector_2, lap.duration_sector_3].every(v => Number.isFinite(v) && v > 0));
    return {
      ...info,
      laps: valid,
      quickLaps: valid,
      best,
      average: mean(sorted),
      compounds: Array.from(new Set(valid.map((lap) => lap.compound).filter(Boolean))),
      sectors: [
        mean(quick.map((lap) => lap.duration_sector_1).filter(Boolean)),
        mean(quick.map((lap) => lap.duration_sector_2).filter(Boolean)),
        mean(quick.map((lap) => lap.duration_sector_3).filter(Boolean)),
      ],
    };
  }).filter((row) => Number.isFinite(row.best));

  rows.sort((a, b) => a.best - b.best);
  const leaderBest = rows[0]?.best ?? 0;
  rows.forEach((row) => row.gap = row.best - leaderBest);
  const fastest = rows[0] ?? null;
  return { rows, fastest };
}

function drawPaceChart(canvas, intel) {
  const ctx = setupCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  clear(ctx, width, height);
  let rows = intel.rows;
  if (state.activeDriverCode) {
    const active = intel.rows.find((row) => row.code === state.activeDriverCode);
    if (active) rows = [active, ...rows.filter((row) => row.code !== active.code)];
  }
  const laps = rows.flatMap((row) => row.quickLaps);
  if (!laps.length) return;
  const maxLap = Math.max(...laps.map((lap) => lap.lap_number));
  const values = laps.map((lap) => lap.lap_duration);
  const min = Math.min(...values);
  const max = Math.max(...values);
  drawGrid(ctx, width, height);
  const dark = document.documentElement?.dataset.theme === 'dark';
  ctx.fillStyle = dark ? '#a4b5bf' : '#69717c';
  ctx.fillText(`${max.toFixed(1)}s`, 2, 18);
  ctx.fillText(`${min.toFixed(1)}s`, 2, height - 28);
  ctx.fillText('Lap 1', 34, height - 10);
  ctx.fillText(`Lap ${maxLap}`, width - 65, height - 10);
  rows.forEach((row) => {
    const quickLaps = [...row.quickLaps].sort((a, b) => a.lap_number - b.lap_number);
    ctx.beginPath();
    quickLaps.forEach((lap, index) => {
      const x = scale(lap.lap_number, 1, maxLap, 58, width - 18);
      const y = scale(lap.lap_duration, min, max, height - 28, 18);
      if (index === 0 || lap.lap_number !== quickLaps[index - 1].lap_number + 1) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    const style = driverLineStyle(row);
    ctx.strokeStyle = style.color;
    ctx.setLineDash(style.dash);
    ctx.shadowBlur = dark ? 5 : 0;
    ctx.shadowColor = ctx.strokeStyle;
    ctx.lineWidth = row.code === state.activeDriverCode ? 4 : 2.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
  });
}



function parseDriverStandings(payload) {
  const list = payload?.MRData?.StandingsTable?.StandingsLists?.[0]?.DriverStandings || [];
  return list.map((item) => ({
    position: Number(item.position),
    code: item.Driver.code || item.Driver.familyName?.slice(0, 3).toUpperCase(),
    name: `${item.Driver.givenName} ${item.Driver.familyName}`,
    constructor: item.Constructors?.[0]?.name || "Unknown",
    points: Number(item.points),
    wins: Number(item.wins),
  }));
}

function parseConstructorStandings(payload) {
  const list = payload?.MRData?.StandingsTable?.StandingsLists?.[0]?.ConstructorStandings || [];
  return list.map((item) => ({
    position: Number(item.position),
    name: item.Constructor.name,
    points: Number(item.points),
    wins: Number(item.wins),
  }));
}

async function getJson(url, timeoutMs = 12000) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
    let retryDelay = 1000;
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        const error = new Error(`HTTP ${response.status}`);
        error.retryable = response.status === 429 || response.status >= 500;
        const retryAfter = Number(response.headers.get('Retry-After'));
        if (Number.isFinite(retryAfter)) retryDelay = Math.min(10000, Math.max(1000, retryAfter * 1000));
        throw error;
      }
      return await response.json();
    } catch (error) {
      if (attempt || error.retryable === false || error instanceof SyntaxError) throw error;
    } finally {
      window.clearTimeout(timeout);
    }
    await new Promise(resolve => window.setTimeout(resolve, retryDelay));
  }
}

function setupCanvas(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.font = "700 12px Inter, sans-serif";
  ctx.textBaseline = "middle";
  return ctx;
}

function clear(ctx, width, height) {
  ctx.clearRect(0, 0, width, height);
}

function drawGrid(ctx, width, height) {
  ctx.strokeStyle = document.documentElement?.dataset.theme === 'dark' ? 'rgba(96,240,224,0.12)' : 'rgba(32,35,41,0.10)';
  ctx.lineWidth = 1;
  for (let index = 0; index < 5; index += 1) {
    const y = 18 + index * ((height - 46) / 4);
    ctx.beginPath();
    ctx.moveTo(58, y);
    ctx.lineTo(width - 12, y);
    ctx.stroke();
  }
}

function hideLoader() {
  els.loader.classList.add("is-hidden");
}

function showLoadingState(message) {
  els.sourceBadge.textContent = "Loading";
  els.sessionMeta.textContent = message;
}

function currentMeeting() {
  return state.meetings[state.raceIndex] ?? { meeting_name: 'No event available', circuit_short_name: '--' };
}

function byId(id) {
  return document.getElementById(id);
}

function driver(driver_number, code, name, team, color) {
  return { driver_number, code, name, team, color: String(color).replace("#", "") };
}


function groupBy(items, getter) {
  return items.reduce((map, item) => {
    const key = getter(item);
    map.set(key, [...(map.get(key) || []), item]);
    return map;
  }, new Map());
}

function mean(values) {
  const valid = values.filter(Number.isFinite);
  return valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : Number.NaN;
}

function scale(value, min, max, outMin, outMax) {
  if (max === min) return (outMin + outMax) / 2;
  return outMin + ((value - min) / (max - min)) * (outMax - outMin);
}

function formatLap(seconds) {
  if (!Number.isFinite(seconds)) return "--";
  const milliseconds = Math.round(seconds * 1000);
  const minutes = Math.floor(milliseconds / 60000);
  const rest = ((milliseconds % 60000) / 1000).toFixed(3).padStart(6, "0");
  return `${minutes}:${rest}`;
}

function formatGap(seconds) {
  if (!Number.isFinite(seconds)) return "--";
  return seconds.toFixed(3);
}

function properName(value) {
  return String(value || "").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}



function colorForCode(code) {
  return state.drivers.find((item) => item.code === code)?.color || "f23d3d";
}

function colorForConstructor(name) {
  const teamKey = value => {
    const key = String(value).toLowerCase().replace(/formula\s*1|f1|team|racing/g, '').replace(/[^a-z0-9]/g, '');
    return key === 'rb' || key === 'bulls' ? 'racingbulls' : key;
  };
  const match = state.drivers.find(driver => teamKey(driver.team) === teamKey(name));
  return match && /^[0-9a-f]{6}$/i.test(match.color) ? match.color : '82949d';
}

function portraitForCode(code) {
  const url = state.drivers.find(d => d.code === code)?.portrait;
  if (!url || !/^https:\/\/[a-z0-9./_%?=&-]+$/i.test(url)) return '';
  return `<img class="driver-portrait" src="${url}" alt="" loading="lazy" referrerpolicy="no-referrer">`;
}
