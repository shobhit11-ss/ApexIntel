const OPENF1 = "https://api.openf1.org/v1";
const JOLPICA = "https://api.jolpi.ca/ergast/f1";

const state = {
  season: new Date().getFullYear(),
  raceIndex: 0,
  sessionName: "Race",
  chartMode: "sector",
  apiMode: "sample",
  calendarMode: "sample",
  standingsMode: "sample",
  drawerOpen: false,
  activeDriverCode: null,
  meetings: [],
  sessions: [],
  drivers: [],
  laps: [],
  driverStandings: [],
  constructorStandings: [],
  fastf1: null,
};

const sample = {
  meetings: [
    { meeting_key: 1234, meeting_name: "British Grand Prix", country_name: "Great Britain", circuit_short_name: "Silverstone", date_start: "2024-07-07T14:00:00Z" },
    { meeting_key: 1235, meeting_name: "Italian Grand Prix", country_name: "Italy", circuit_short_name: "Monza", date_start: "2024-09-01T13:00:00Z" },
    { meeting_key: 1236, meeting_name: "Singapore Grand Prix", country_name: "Singapore", circuit_short_name: "Marina Bay", date_start: "2024-09-22T12:00:00Z" },
    { meeting_key: 1237, meeting_name: "United States Grand Prix", country_name: "United States", circuit_short_name: "Austin", date_start: "2024-10-20T19:00:00Z" },
  ],
  sessions: [{ session_key: 9001, session_name: "Race", date_start: "2024-07-07T14:00:00Z" }],
  drivers: [
    driver(1, "VER", "Max Verstappen", "Red Bull Racing", "3671c6"),
    driver(4, "NOR", "Lando Norris", "McLaren", "ff8000"),
    driver(16, "LEC", "Charles Leclerc", "Ferrari", "e80020"),
    driver(44, "HAM", "Lewis Hamilton", "Mercedes", "27f4d2"),
    driver(81, "PIA", "Oscar Piastri", "McLaren", "ff8000"),
    driver(55, "SAI", "Carlos Sainz", "Ferrari", "e80020"),
    driver(63, "RUS", "George Russell", "Mercedes", "27f4d2"),
    driver(14, "ALO", "Fernando Alonso", "Aston Martin", "229971"),
  ],
  driverStandings: [
    { position: 1, code: "VER", name: "Max Verstappen", constructor: "Red Bull Racing", points: 437, wins: 9 },
    { position: 2, code: "NOR", name: "Lando Norris", constructor: "McLaren", points: 374, wins: 4 },
    { position: 3, code: "LEC", name: "Charles Leclerc", constructor: "Ferrari", points: 356, wins: 3 },
    { position: 4, code: "PIA", name: "Oscar Piastri", constructor: "McLaren", points: 292, wins: 2 },
    { position: 5, code: "SAI", name: "Carlos Sainz", constructor: "Ferrari", points: 290, wins: 2 },
    { position: 6, code: "RUS", name: "George Russell", constructor: "Mercedes", points: 245, wins: 2 },
    { position: 7, code: "HAM", name: "Lewis Hamilton", constructor: "Mercedes", points: 223, wins: 2 },
    { position: 8, code: "PER", name: "Sergio Perez", constructor: "Red Bull Racing", points: 152, wins: 0 },
  ],
  constructorStandings: [
    { position: 1, name: "McLaren", points: 666, wins: 6 },
    { position: 2, name: "Ferrari", points: 652, wins: 5 },
    { position: 3, name: "Red Bull Racing", points: 589, wins: 9 },
    { position: 4, name: "Mercedes", points: 468, wins: 4 },
    { position: 5, name: "Aston Martin", points: 94, wins: 0 },
    { position: 6, name: "Alpine F1 Team", points: 65, wins: 0 },
    { position: 7, name: "Haas F1 Team", points: 58, wins: 0 },
    { position: 8, name: "RB F1 Team", points: 46, wins: 0 },
  ],
};

sample.laps = buildSampleLaps(sample.drivers);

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
  await Promise.all([loadMeetings(), loadStandings()]);
  await loadDashboard();
  render();
  window.setTimeout(() => hideLoader(), Math.max(0, 2800 - (Date.now() - started)));
}

function bindEvents() {
  els.seasonSelect.addEventListener("change", async () => {
    state.season = Number(els.seasonSelect.value);
    state.raceIndex = 0;
    showLoadingState("Loading season snapshot...");
    await Promise.all([loadMeetings(), loadStandings()]);
    await loadDashboard();
    render();
  });

  els.sessionSelect.addEventListener("change", async () => {
    state.sessionName = els.sessionSelect.value;
    await loadDashboard();
    render();
  });

  els.refreshButton.addEventListener("click", async () => {
    showLoadingState("Refreshing open data...");
    await Promise.all([loadMeetings(), loadStandings()]);
    await loadDashboard();
    render();
  });

  els.openRaceIntel.addEventListener("click", () => openIntel("race"));
  els.closeDrawer.addEventListener("click", closeIntel);
  els.driverSearch.addEventListener("input", renderDriverIntelTable);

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

  window.addEventListener("resize", renderCharts);
}

function populateSeasons() {
  const current = new Date().getFullYear();
  const seasons = Array.from({ length: 7 }, (_, index) => current - index);
  els.seasonSelect.innerHTML = seasons.map((season) => `<option value="${season}">${season}</option>`).join("");
  els.seasonSelect.value = String(state.season);
}

async function loadMeetings() {
  try {
    const meetings = await getJson(`${OPENF1}/meetings?year=${state.season}`);
    state.meetings = meetings
      .filter((meeting) => meeting.meeting_name && !meeting.meeting_name.includes("Testing"))
      .sort((a, b) => new Date(a.date_start || 0) - new Date(b.date_start || 0));
    state.calendarMode = "live";
  } catch {
    state.meetings = sample.meetings;
    state.calendarMode = "sample";
  }

  if (!state.meetings.length) {
    state.meetings = sample.meetings;
    state.calendarMode = "sample";
  }

  state.raceIndex = Math.min(state.raceIndex, state.meetings.length - 1);
}

async function loadStandings() {
  try {
    const [driverPayload, constructorPayload] = await Promise.all([
      getJson(`${JOLPICA}/${state.season}/driverStandings.json`),
      getJson(`${JOLPICA}/${state.season}/constructorStandings.json`),
    ]);
    state.driverStandings = parseDriverStandings(driverPayload);
    state.constructorStandings = parseConstructorStandings(constructorPayload);
    state.standingsMode = "live";
  } catch {
    state.driverStandings = sample.driverStandings;
    state.constructorStandings = sample.constructorStandings;
    state.standingsMode = "sample";
  }

  if (!state.driverStandings.length) state.driverStandings = sample.driverStandings;
  if (!state.constructorStandings.length) state.constructorStandings = sample.constructorStandings;
}

async function loadDashboard() {
  const meeting = currentMeeting();
  showLoadingState(`Loading ${meeting.meeting_name} ${state.sessionName.toLowerCase()} intelligence...`);

  const live = await fetchLiveSession(meeting);
  const fastf1 = await fetchFastF1Cache();

  state.sessions = live.sessions.length ? live.sessions : sample.sessions;
  state.drivers = live.drivers.length ? live.drivers : sample.drivers;
  state.laps = live.laps.length ? live.laps : sample.laps;
  state.fastf1 = fastf1;

  if (fastf1?.drivers?.length) mergeFastF1(fastf1);
}

async function fetchLiveSession(meeting) {
  const output = { sessions: [], drivers: [], laps: [] };
  try {
    const sessions = await getJson(`${OPENF1}/sessions?meeting_key=${meeting.meeting_key}&session_name=${encodeURIComponent(state.sessionName)}`);
    output.sessions = sessions;
    const sessionKey = sessions[0]?.session_key;
    if (!sessionKey) return output;

    const [drivers, laps] = await Promise.all([
      getJson(`${OPENF1}/drivers?session_key=${sessionKey}`),
      getJson(`${OPENF1}/laps?session_key=${sessionKey}`),
    ]);

    output.drivers = drivers.map((item) => driver(
      item.driver_number,
      item.name_acronym,
      properName(item.full_name),
      item.team_name,
      item.team_colour || "f23d3d",
    ));
    output.laps = laps
      .filter((lap) => lap.lap_duration && lap.driver_number)
      .map((lap) => ({
        driver_number: lap.driver_number,
        lap_number: lap.lap_number,
        lap_duration: lap.lap_duration,
        duration_sector_1: lap.duration_sector_1,
        duration_sector_2: lap.duration_sector_2,
        duration_sector_3: lap.duration_sector_3,
        compound: lap.compound || inferCompound(lap.lap_number),
      }));
    state.apiMode = "live";
  } catch {
    state.apiMode = "sample";
  }
  return output;
}

async function fetchFastF1Cache() {
  try {
    return await getJson("./public/data/session_intel.json", 1200);
  } catch {
    return null;
  }
}

function mergeFastF1(payload) {
  const byNumber = new Map(state.drivers.map((item) => [String(item.driver_number), item]));
  payload.drivers.forEach((item) => {
    const existing = byNumber.get(String(item.driver_number));
    if (existing) Object.assign(existing, item);
  });
  if (payload.laps?.length) state.laps = payload.laps;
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
  els.raceCount.textContent = `${state.meetings.length} rounds`;
  els.raceCarousel.innerHTML = state.meetings.map((meeting, index) => {
    const date = meeting.date_start ? new Date(meeting.date_start).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "TBA";
    const progress = state.meetings.length > 1 ? Math.round((index / (state.meetings.length - 1)) * 100) : 0;
    return `
      <button class="race-card ${index === state.raceIndex ? "active" : ""}" type="button" data-race-index="${index}">
        <span>Round ${index + 1} · ${date}</span>
        <strong>${meeting.meeting_name}</strong>
        <p>${meeting.circuit_short_name || meeting.country_name || "Grand Prix"}</p>
        <i style="--race-progress:${progress}%"></i>
      </button>
    `;
  }).join("");

  els.raceCarousel.querySelectorAll("[data-race-index]").forEach((button) => {
    button.addEventListener("click", async () => {
      state.raceIndex = Number(button.dataset.raceIndex);
      await loadDashboard();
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
  els.snapshotTitle.textContent = `${state.season} Championship Pulse`;
  els.snapshotSummary.textContent = `${meeting.meeting_name} is selected. ${intel.rows.length} drivers have timing coverage for the ${state.sessionName.toLowerCase()} drilldown.`;
}

function renderStandings() {
  els.driverStandingsMeta.textContent = state.standingsMode === "live" ? `${state.season}` : "Fallback";
  els.constructorStandingsMeta.textContent = state.standingsMode === "live" ? `${state.season}` : "Fallback";
  els.driverStandings.innerHTML = state.driverStandings.slice(0, 12).map((row) => `
    <tr class="clickable-row" data-driver-code="${row.code}">
      <td><span class="pos-badge">${row.position}</span></td>
      <td><div class="driver-cell"><span class="driver-color" style="background:#${colorForCode(row.code)}"></span><div>${row.code}<br><span class="muted">${row.name}</span></div></div></td>
      <td>${row.constructor}</td>
      <td><strong class="points">${row.points}</strong></td>
    </tr>
  `).join("");

  els.constructorStandings.innerHTML = state.constructorStandings.slice(0, 12).map((row) => `
    <tr>
      <td><span class="pos-badge">${row.position}</span></td>
      <td>${row.name}</td>
      <td>${row.wins}</td>
      <td><strong class="points">${row.points}</strong></td>
    </tr>
  `).join("");

  els.driverStandings.querySelectorAll("[data-driver-code]").forEach((row) => {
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
      title: constructor ? `${constructor.name} controls the constructors' fight` : `${intel.tyreTrend.compound} stint looks strongest`,
      body: constructor ? `${constructor.points} points and ${constructor.wins} wins in the selected season data.` : `${intel.tyreTrend.count} representative laps suggest the lowest mean race pace.`,
      color: "var(--amber)",
    },
    {
      title: `${currentMeeting().meeting_name} drilldown is ready`,
      body: "Click any race card to open pace, sector, stint, and driver intelligence for that event.",
      color: "var(--cyan)",
    },
    {
      title: state.fastf1 ? "FastF1 cache detected" : "FastF1 adapter ready",
      body: state.fastf1 ? "Local telemetry export is blended into the dashboard." : "Run the adapter after installing FastF1 to add richer lap and telemetry features.",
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
      ? "Live open APIs"
      : state.calendarMode === "live" || state.standingsMode === "live"
        ? "Open data + demo timing"
        : "Sample fallback";
  els.sourceBadge.textContent = source;
  els.sessionMeta.textContent = `${meeting.meeting_name} · ${meeting.circuit_short_name || meeting.country_name} · ${state.sessionName}`;
  els.trackTemp.textContent = state.apiMode === "live" ? "OpenF1 live timing" : "Demo timing";
  els.leaderName.textContent = intel.rows[0]?.code || "--";
  els.leaderDelta.textContent = intel.rows[1] ? `+${formatGap(intel.rows[1].best - intel.rows[0].best)}` : "--";
  els.fastestLap.textContent = formatLap(intel.fastest?.best);
  els.fastestLapDriver.textContent = intel.fastest ? `${intel.fastest.name} · ${intel.fastest.team}` : "--";
  els.sectorBias.textContent = intel.sectorBias;
  els.degradation.textContent = `${intel.degradation.toFixed(2)}s`;
  els.coverage.textContent = `${state.drivers.length} drivers`;
}

function renderDriverIntelTable() {
  const intel = buildIntel();
  const query = els.driverSearch.value.trim().toLowerCase();
  const rows = intel.rows.filter((row) => `${row.name} ${row.team} ${row.code}`.toLowerCase().includes(query));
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

  els.driverTable.querySelectorAll("[data-driver-code]").forEach((row) => {
    row.addEventListener("click", () => openIntel("driver", row.dataset.driverCode));
  });
}

function openIntel(mode, driverCode = null) {
  state.drawerOpen = true;
  const hasTiming = driverCode ? buildIntel().rows.some((row) => row.code === driverCode) : false;
  state.activeDriverCode = hasTiming ? driverCode : null;
  if (mode === "sector") state.chartMode = "sector";
  if (mode === "stints") state.chartMode = "stints";
  document.querySelectorAll("[data-chart]").forEach((item) => item.classList.toggle("active", item.dataset.chart === state.chartMode));
  els.intelDrawer.hidden = false;
  const subject = driverCode ? `${driverCode} Driver Intelligence` : `${currentMeeting().meeting_name} Intelligence`;
  els.drawerTitle.textContent = mode === "drivers" ? "Driver Intelligence" : subject;
  if (driverCode && hasTiming) els.driverSearch.value = driverCode;
  if (driverCode && !hasTiming) els.driverSearch.value = "";
  if (!driverCode) els.driverSearch.value = "";
  renderDriverIntelTable();
  renderCharts();
  els.intelDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeIntel() {
  state.drawerOpen = false;
  state.activeDriverCode = null;
  els.intelDrawer.hidden = true;
}

function renderCharts() {
  if (!els.paceCanvas || els.intelDrawer.hidden) return;
  const intel = buildIntel();
  drawPaceChart(els.paceCanvas, intel);
  if (state.chartMode === "sector") drawSectorChart(els.detailCanvas, intel);
  else drawStintChart(els.detailCanvas, intel);
}

function buildIntel() {
  const driverMap = new Map(state.drivers.map((item) => [Number(item.driver_number), item]));
  const grouped = groupBy(state.laps, (lap) => Number(lap.driver_number));
  const rows = Array.from(grouped.entries()).map(([number, laps]) => {
    const valid = laps.filter((lap) => Number.isFinite(lap.lap_duration));
    const info = driverMap.get(number) ?? driver(number, String(number), `Driver ${number}`, "Unknown", "f23d3d");
    const sorted = valid.map((lap) => lap.lap_duration).sort((a, b) => a - b);
    const best = Math.min(...sorted);
    const quick = valid.filter((lap) => lap.lap_duration <= best + 7.5);
    const representative = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.65)));
    return {
      ...info,
      laps: valid,
      quickLaps: quick.length > 2 ? quick : valid,
      best,
      average: mean(representative),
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
  const tyreTrend = bestCompound(state.laps);
  const sectorBias = strongestSector(rows);
  const degradation = mean(rows.map((row) => stintDegradation(row.laps)).filter(Number.isFinite));
  return { rows, fastest, tyreTrend, sectorBias, degradation: Number.isFinite(degradation) ? degradation : 0 };
}

function drawPaceChart(canvas, intel) {
  const ctx = setupCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  clear(ctx, width, height);
  let rows = intel.rows.slice(0, 6);
  if (state.activeDriverCode) {
    const active = intel.rows.find((row) => row.code === state.activeDriverCode);
    if (active) rows = [active, ...rows.filter((row) => row.code !== active.code).slice(0, 4)];
  }
  const laps = rows.flatMap((row) => row.quickLaps);
  if (!laps.length) return;
  const maxLap = Math.max(...laps.map((lap) => lap.lap_number));
  const values = laps.map((lap) => lap.lap_duration);
  const min = Math.min(...values);
  const max = Math.max(...values);
  drawGrid(ctx, width, height);
  rows.forEach((row) => {
    const quickLaps = [...row.quickLaps].sort((a, b) => a.lap_number - b.lap_number);
    ctx.beginPath();
    quickLaps.forEach((lap, index) => {
      const x = scale(lap.lap_number, 1, maxLap, 34, width - 18);
      const y = scale(lap.lap_duration, min, max, height - 28, 18);
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.strokeStyle = `#${row.color}`;
    ctx.lineWidth = row.code === state.activeDriverCode ? 4 : 2.5;
    ctx.stroke();
    const finalLap = quickLaps.at(-1);
    ctx.fillStyle = `#${row.color}`;
    ctx.fillText(row.code, width - 44, scale(finalLap.lap_duration, min, max, height - 28, 18));
  });
}

function drawSectorChart(canvas, intel) {
  const ctx = setupCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  clear(ctx, width, height);
  drawGrid(ctx, width, height);
  let rows = intel.rows.slice(0, 8);
  if (state.activeDriverCode) rows = rows.filter((row) => row.code === state.activeDriverCode).concat(rows.filter((row) => row.code !== state.activeDriverCode).slice(0, 5));
  const values = rows.flatMap((row) => row.sectors).filter(Number.isFinite);
  if (!values.length) return;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const barWidth = Math.max(8, (width - 80) / (rows.length * 4));
  rows.forEach((row, rowIndex) => {
    row.sectors.forEach((sector, sectorIndex) => {
      const x = 54 + rowIndex * barWidth * 4 + sectorIndex * barWidth;
      const barHeight = scale(sector, min, max, height * 0.18, height * 0.72);
      ctx.fillStyle = ["#58d7ff", "#ffbd4a", `#${row.color}`][sectorIndex];
      ctx.fillRect(x, height - 34 - barHeight, barWidth - 2, barHeight);
    });
    ctx.fillStyle = "#a5adb8";
    ctx.fillText(row.code, 51 + rowIndex * barWidth * 4, height - 12);
  });
}

function drawStintChart(canvas, intel) {
  const ctx = setupCanvas(canvas);
  const { width, height } = canvas.getBoundingClientRect();
  clear(ctx, width, height);
  let rows = intel.rows.slice(0, 10);
  if (state.activeDriverCode) rows = rows.filter((row) => row.code === state.activeDriverCode).concat(rows.filter((row) => row.code !== state.activeDriverCode).slice(0, 7));
  const maxLap = Math.max(...state.laps.map((lap) => lap.lap_number));
  const rowHeight = (height - 44) / rows.length;
  const compoundColor = { SOFT: "#f23d3d", MEDIUM: "#ffbd4a", HARD: "#f4f1ea", INTERMEDIATE: "#2fd37b", WET: "#58d7ff" };
  rows.forEach((row, index) => {
    const y = 20 + index * rowHeight;
    ctx.fillStyle = "#a5adb8";
    ctx.fillText(row.code, 12, y + rowHeight * 0.62);
    row.laps.forEach((lap) => {
      const x = scale(lap.lap_number, 1, maxLap, 58, width - 20);
      ctx.fillStyle = compoundColor[lap.compound] || `#${row.color}`;
      ctx.fillRect(x, y + 6, Math.max(2, (width - 82) / maxLap - 1), rowHeight - 10);
    });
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

async function getJson(url, timeoutMs = 5200) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`Request failed: ${url}`);
    return await response.json();
  } finally {
    window.clearTimeout(timeout);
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
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 1;
  for (let index = 0; index < 5; index += 1) {
    const y = 18 + index * ((height - 46) / 4);
    ctx.beginPath();
    ctx.moveTo(32, y);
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
  return state.meetings[state.raceIndex] ?? sample.meetings[0];
}

function byId(id) {
  return document.getElementById(id);
}

function driver(driver_number, code, name, team, color) {
  return { driver_number, code, name, team, color: String(color).replace("#", "") };
}

function buildSampleLaps(drivers) {
  const compounds = ["MEDIUM", "MEDIUM", "HARD", "HARD", "SOFT"];
  return drivers.flatMap((item, driverIndex) => {
    const base = 84.4 + driverIndex * 0.38;
    return Array.from({ length: 34 }, (_, index) => {
      const lap = index + 1;
      const stint = lap < 13 ? 0 : lap < 26 ? 2 : 4;
      const noise = Math.sin(lap * (0.42 + driverIndex * 0.03)) * 0.45;
      const degradation = (lap % 13) * (0.035 + driverIndex * 0.002);
      const duration = base + noise + degradation + (driverIndex % 3) * 0.11;
      return {
        driver_number: item.driver_number,
        lap_number: lap,
        lap_duration: Number(duration.toFixed(3)),
        duration_sector_1: Number((duration * 0.315 + Math.sin(lap) * 0.08).toFixed(3)),
        duration_sector_2: Number((duration * 0.371 + Math.cos(lap * 0.7) * 0.12).toFixed(3)),
        duration_sector_3: Number((duration * 0.314 + Math.sin(lap * 0.4) * 0.07).toFixed(3)),
        compound: compounds[stint],
      };
    });
  });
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
  const minutes = Math.floor(seconds / 60);
  const rest = (seconds - minutes * 60).toFixed(3).padStart(6, "0");
  return `${minutes}:${rest}`;
}

function formatGap(seconds) {
  if (!Number.isFinite(seconds)) return "--";
  return seconds.toFixed(3);
}

function properName(value) {
  return String(value || "").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function inferCompound(lap) {
  if (lap < 14) return "MEDIUM";
  if (lap < 32) return "HARD";
  return "SOFT";
}

function bestCompound(laps) {
  const grouped = groupBy(laps.filter((lap) => lap.compound), (lap) => lap.compound);
  const ranked = Array.from(grouped.entries()).map(([compound, compoundLaps]) => ({
    compound,
    count: compoundLaps.length,
    average: mean(compoundLaps.map((lap) => lap.lap_duration)),
  })).sort((a, b) => a.average - b.average);
  return ranked[0] ?? { compound: "Unknown", count: 0 };
}

function strongestSector(rows) {
  const sectorMeans = [0, 1, 2].map((index) => mean(rows.map((row) => row.sectors[index]).filter(Number.isFinite)));
  const bestIndex = sectorMeans.indexOf(Math.min(...sectorMeans));
  return `S${bestIndex + 1}`;
}

function stintDegradation(laps) {
  const sorted = [...laps].sort((a, b) => a.lap_number - b.lap_number);
  const third = Math.max(3, Math.floor(sorted.length / 3));
  const early = mean(sorted.slice(0, third).map((lap) => lap.lap_duration));
  const late = mean(sorted.slice(-third).map((lap) => lap.lap_duration));
  return late - early;
}

function colorForCode(code) {
  return state.drivers.find((item) => item.code === code)?.color || "f23d3d";
}
