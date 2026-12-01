// Regression checks plus optional date-specific source snapshot comparisons.
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import * as stints from '../src/stints.mjs';

const elements = new Map();
const element = id => {
  if (!elements.has(id)) elements.set(id, {
    value: '', hidden: true, textContent: '', innerHTML: '',
    style: { setProperty() {} },
    setAttribute() {},
    querySelectorAll: () => [], replaceChildren() {}, append() {},
    addEventListener() {}, scrollIntoView() {},
    getBoundingClientRect: () => ({ width: 400, height: 320 }),
    getContext: () => new Proxy({}, { get: () => () => {} }),
  });
  return elements.get(id);
};
const context = vm.createContext({
  ...stints, console, AbortController,
  window: { setTimeout, clearTimeout },
  document: { getElementById: element, createElement: () => element(Symbol()),
    createTextNode: value => value, querySelectorAll: () => [] },
  fetch: async () => ({ ok: true, json: async () => ({}) }),
});
const source = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8')
  .replace(/^import .*\n/, '').replace(/^init\(\);$/m, '');
vm.runInContext(source, context);
const run = code => vm.runInContext(code, context);
function probe(name, fn) {
  try { fn(); console.log(`CONFIRMED: ${name}`); }
  catch (error) { console.error(`NOT REPRODUCED: ${name}: ${error.message}`); process.exitCode = 1; }
}

await run('loadStandings()');
probe('Empty successful response remains unavailable, without sample data', () => {
  assert.equal(run('state.standingsMode'), 'unavailable');
  assert.equal(run('state.driverStandings.length'), 0);
});
run(`state.drivers = [driver(1, 'AAA', 'Driver A', 'Team A', 'ffffff'), driver(2, 'BBB', 'Driver B', 'Team B', 'ff0000')];
state.laps = [90, 100, 110, 120].map((lap_duration, i) => ({driver_number: 1, lap_number: i + 1, lap_duration}));`);
probe('Avg includes all timed laps', () => assert.equal(run('buildIntel().rows[0].average'), 105));
probe('Pace retains all timed laps', () => assert.equal(run('buildIntel().rows[0].quickLaps.length'), 4));
probe('Lap formatting carries rounded minutes', () => assert.equal(run('formatLap(119.9996)'), '2:00.000'));
run(`state.laps.push({driver_number: 2, lap_number: 1, lap_duration: 91}); openIntel('driver', 'AAA'); state.selectedDrivers = null; renderDriverIntelTable();`);
probe('Driver drilldown does not leave a hidden search restriction', () => {
  assert.equal(element('driverSearch').value, '');
  assert.ok(element('driverTable').innerHTML.includes('Driver B'));
});
probe('Open-ended stint dropped rather than shown as incomplete', () => assert.equal(stints.normalizeStints([{ session_key: 1, lap_start: 1, lap_end: null }], 1).length, 0));
probe('Stint join preserves inclusive boundaries and unknown gaps', () => {
  const records = [{session_key: 1, driver_number: 1, stint_number: 1, lap_start: 2, lap_end: 3, compound: 'HARD'}];
  assert.deepEqual(stints.attachStints([1, 2, 3, 4].map(lap_number => ({ driver_number: 1, lap_number })), records).map(l => l.compound), [null, 'HARD', 'HARD', null]);
});
probe('Empty driver selection means no rows', () => assert.equal(stints.selectedRows([{code:'AAA'}], new Set()).length, 0));
probe('Individual lap records are rendered', () => assert.ok(element('lapTable').innerHTML.includes('1:30.000')));
run(`state.drivers = [driver(81,'PIA','Oscar','McLaren','ff8000'),driver(1,'NOR','Lando','McLaren','ff8000')];`);
probe('Teammates have distinct colors and line patterns', () => {
  assert.notEqual(run('driverLineStyle(state.drivers[0]).color'), run('driverLineStyle(state.drivers[1]).color'));
  assert.equal(run('driverLineStyle(state.drivers[0]).name'),'dashed');
  assert.equal(run('driverLineStyle(state.drivers[1]).name'),'solid');
});
probe('Filtering does not reassign teammate styles', () => {
  const before = run('JSON.stringify(driverLineStyle(state.drivers[0]))');
  run(`state.selectedDrivers = new Set(['PIA']); state.drivers.reverse();`);
  assert.equal(run('JSON.stringify(driverLineStyle(state.drivers.find(d => d.code === "PIA")))'),before);
});
probe('Constructor bars use team colors, not teammate chart shades', () => {
  assert.equal(run('colorForConstructor("McLaren")'),'ff8000');
  run(`state.drivers.push(driver(3,'VER','Max','Red Bull Racing','3671c6'),driver(30,'LAW','Liam','Racing Bulls','6692ff'));`);
  assert.equal(run('colorForConstructor("Red Bull")'),'3671c6');
  assert.equal(run('colorForConstructor("RB F1 Team")'),'6692ff');
  assert.equal(run('colorForConstructor("Unknown team")'),'82949d');
});

// Optional real API snapshots: node scripts/audit.mjs /tmp/apex
if (process.argv[2]) {
  const prefix = process.argv[2];
  const read = name => JSON.parse(fs.readFileSync(`${prefix}-${name}.json`, 'utf8'));
  const standings = read('standings').MRData.StandingsTable.StandingsLists[0];
  const constructors = read('constructors').MRData.StandingsTable.StandingsLists[0];
  // Official F1 standings snapshot, checked 2026-11-29, not permanent expected results.
  assert.deepEqual(standings.DriverStandings.map(d => Number(d.points)), [402,304,267,264,264,250,167,122,89,52,38,35,23,14,14,11,7,7,5,1,1,0,0,0,0]);
  assert.deepEqual(constructors.ConstructorStandings.map(c => Number(c.points)), [666,517,440,431,114,87,31,28,16,7,0]);
  console.log(`MATCH: official points by position, ${standings.DriverStandings.length} drivers and ${constructors.ConstructorStandings.length} constructors; API round ${standings.round}`);
  const meetings = read('meetings').filter(m => m.meeting_name && !/testing/i.test(m.meeting_name) && !m.is_cancelled);
  console.log(`CALENDAR: ${meetings.length} displayed rounds include ${meetings.filter(m => m.is_cancelled).length} cancelled events`);
  const laps = read('laps'), drivers = read('drivers'), raw = read('stints');
  assert.ok([laps, drivers, raw].every(Array.isArray), 'Expected API arrays');
  const session = laps[0]?.session_key;
  const records = stints.normalizeStints(raw, session);
  const timed = laps.filter(l => Number.isFinite(l.lap_duration) && l.lap_duration > 0);
  const joined = stints.attachStints(timed, records);
  const keys = laps.map(l => `${l.driver_number}:${l.lap_number}`);
  const fastest = [...timed].sort((a,b) => a.lap_duration - b.lap_duration)[0];
  if (session === 11420) {
    // Official F1 Las Vegas fastest-laps table, checked 2026-11-29.
    const official = [[30,95.591],[6,95.944],[10,96.057],[1,96.182],[43,96.207],[12,96.235],[63,96.331],[81,96.334],[3,96.450],[44,96.452],[16,96.601],[55,96.716],[27,97.038],[5,97.087],[87,97.312],[41,97.883],[51,97.900],[77,98.443],[14,98.560],[18,98.805],[11,99.296]];
    for (const [number, seconds] of official) {
      assert.equal(Math.min(...timed.filter(l => l.driver_number === number).map(l => l.lap_duration)), seconds);
    }
    console.log('MATCH: all 21 recorded driver best laps equal the official F1 table');
  }
  context.snapshotDrivers = drivers;
  context.snapshotLaps = joined;
  run(`state.drivers = snapshotDrivers.map(d => driver(d.driver_number, d.name_acronym, d.full_name, d.team_name, d.team_colour)); state.laps = snapshotLaps;`);
  console.log(JSON.stringify({ session, drivers: drivers.length, rawLaps: laps.length,
    timedLaps: timed.length, missingLapTimes: laps.length - timed.length,
    rawStints: raw.length, acceptedStints: records.length,
    unmatchedTimedLaps: joined.filter(l => !l.compound).length,
    duplicateLapKeys: keys.length - new Set(keys).size,
    unknownDrivers: laps.filter(l => !drivers.some(d => d.driver_number === l.driver_number)).length,
    overlappingStintLaps: laps.filter(l => records.filter(s => s.driver_number === l.driver_number && l.lap_number >= s.lap_start && l.lap_number <= s.lap_end).length > 1).length,
    maxLap: Math.max(...laps.map(l => l.lap_number)),
    fastest: { driver: fastest?.driver_number, lap: fastest?.lap_number, seconds: fastest?.lap_duration },
    tableRows: run('buildIntel().rows.length'),
    excludedPaceLaps: run('buildIntel().rows.reduce((n,r) => n + r.laps.length - r.quickLaps.length, 0)'),
  }, null, 2));
}
