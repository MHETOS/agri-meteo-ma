"use strict";
/** Self-check: node test/self-check.js  (no dependencies) */
const assert = require("node:assert/strict");
const W = require("../lib/weather.js");

let passed = 0;
function check(name, fn) { fn(); passed++; console.log("  ok - " + name); }

// --- Fixture shaped exactly like a real Open-Meteo response -----------------
const fixture = {
  current: { time: "2026-12-23T12:00", temperature_2m: 21.5, relative_humidity_2m: 64, wind_speed_10m: 12.3, weather_code: 2 },
  daily: {
    time: ["2026-12-23", "2026-12-24", "2026-12-25"],
    weather_code: [2, 63, 0],
    temperature_2m_max: [24.1, 19.8, 27.0],
    temperature_2m_min: [13.2, 12.0, 15.5],
    precipitation_sum: [0.0, 12.6, 0.0],
    precipitation_probability_max: [10, 90, 0],
    wind_speed_10m_max: [18, 31, 15],
    et0_fao_evapotranspiration: [3.9, 2.1, 5.2],
  },
};

check("cities carry real Moroccan coordinates", () => {
  assert.ok(W.CITIES.length >= 6);
  const casa = W.CITIES.find((c) => c.id === "casablanca");
  assert.equal(casa.latitude, 33.5731);
  assert.equal(casa.longitude, -7.5898);
  for (const c of W.CITIES) {
    assert.ok(c.latitude > 27 && c.latitude < 36, c.name + " latitude in Morocco range");
    assert.ok(c.longitude > -17 && c.longitude < -1, c.name + " longitude in Morocco range");
  }
});

check("buildForecastUrl targets Open-Meteo with 7 days, no key", () => {
  const url = W.buildForecastUrl(W.CITIES[0]);
  assert.ok(url.startsWith("https://api.open-meteo.com/v1/forecast?"));
  assert.ok(url.includes("forecast_days=7"));
  assert.ok(url.includes("latitude=33.5731"));
  assert.ok(!/key|token/i.test(url));
  assert.throws(() => W.buildForecastUrl({}), TypeError);
});

check("parseForecast maps the fixture into tidy days", () => {
  const parsed = W.parseForecast(fixture);
  assert.equal(parsed.days.length, 3);
  assert.equal(parsed.days[1].label, "Rain");
  assert.equal(parsed.days[1].precipMm, 12.6);
  assert.equal(parsed.days[2].tempMax, 27.0);
  assert.equal(parsed.current.temp, 21.5);
  assert.equal(parsed.current.label, "Partly cloudy");
});

check("parseForecast rejects malformed payloads", () => {
  assert.throws(() => W.parseForecast(null), TypeError);
  assert.throws(() => W.parseForecast({ daily: { time: ["2026-01-01"] } }), TypeError);
  const bad = JSON.parse(JSON.stringify(fixture));
  bad.daily.precipitation_sum = [1]; // length mismatch
  assert.throws(() => W.parseForecast(bad), TypeError);
});

check("unknown weather code degrades gracefully", () => {
  assert.equal(W.describeCode(1234).label, "Unknown");
  assert.equal(W.describeCode(95).label, "Thunderstorm");
});

const day = (over) => Object.assign(
  { date: "2026-12-23", code: 1, tempMax: 26, tempMin: 15, precipMm: 0, precipProb: 0, windMax: 12, et0: 4.5 }, over);

check("irrigation: skip when heavy rain is coming within 48h", () => {
  assert.equal(W.irrigationAdvice(day({}), day({ precipMm: 12, precipProb: 90 })).action, "skip");
  assert.equal(W.irrigationAdvice(day({ precipMm: 6, precipProb: 80 }), null).action, "skip");
});

check("irrigation: light top-up when some rain is expected", () => {
  assert.equal(W.irrigationAdvice(day({ precipMm: 3.5, precipProb: 60 }), null).action, "light");
});

check("irrigation: deep watering under high ET0 / heat, dry forecast", () => {
  assert.equal(W.irrigationAdvice(day({ et0: 7.2 }), null).action, "deep");
  assert.equal(W.irrigationAdvice(day({ tempMax: 38, et0: 5 }), null).action, "deep");
});

check("irrigation: normal schedule otherwise", () => {
  assert.equal(W.irrigationAdvice(day({}), day({})).action, "normal");
});

check("fieldAdvice flags heat, frost, wind-spray and storms", () => {
  const titles = (d) => W.fieldAdvice(d, null).map((a) => a.title).join(" | ");
  assert.match(titles(day({ tempMax: 41 })), /Heat stress/);
  assert.match(titles(day({ tempMin: 0 })), /Frost/);
  assert.match(titles(day({ windMax: 42 })), /do not spray/);
  assert.match(titles(day({ code: 96 })), /Thunderstorm/);
  assert.match(titles(day({ precipMm: 25, precipProb: 95 })), /Heavy rain/);
  // A mild dry day produces exactly the irrigation line, nothing alarmist.
  const mild = W.fieldAdvice(day({}), day({}));
  assert.equal(mild.length, 1);
  assert.match(mild[0].title, /Irrigation: normal/);
});

check("summarizeWeek computes totals and extremes", () => {
  const s = W.summarizeWeek(W.parseForecast(fixture).days);
  assert.equal(s.totalPrecipMm, 12.6);
  assert.equal(s.rainyDays, 1);
  assert.equal(s.hottestDay.date, "2026-12-25");
  assert.equal(s.rainiestDay.date, "2026-12-24");
  assert.equal(s.waterBalanceMm, 1.4); // 12.6 - (3.9+2.1+5.2)
  assert.throws(() => W.summarizeWeek([]), TypeError);
});

check("demo fallback is parseable, 7 days, and date-rolling", () => {
  const demo = W.parseForecast(W.buildDemoForecast("2026-12-23"));
  assert.equal(demo.days.length, 7);
  assert.equal(demo.days[0].date, "2026-12-23");
  assert.equal(demo.days[6].date, "2026-12-29");
  assert.ok(demo.current.temp !== null);
  assert.throws(() => W.buildDemoForecast("not-a-date"), TypeError);
});

console.log("\nagri-meteo-ma self-check: " + passed + " checks passed ✔");
