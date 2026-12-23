/**
 * agri-meteo-ma — pure weather / irrigation logic.
 * Works in the browser (window.AgriMeteo) and in Node (module.exports),
 * so the exact code the UI runs is the code the tests exercise.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.AgriMeteo = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /** Moroccan agricultural cities with real coordinates (WGS84). */
  const CITIES = [
    { id: "casablanca", name: "Casablanca", region: "Casablanca-Settat", latitude: 33.5731, longitude: -7.5898, crops: "Vegetables, cereals" },
    { id: "agadir", name: "Agadir", region: "Souss-Massa", latitude: 30.4278, longitude: -9.5981, crops: "Citrus, tomatoes, argan" },
    { id: "fes", name: "Fès", region: "Fès-Meknès", latitude: 34.0181, longitude: -5.0078, crops: "Olives, cereals, legumes" },
    { id: "marrakech", name: "Marrakech", region: "Marrakech-Safi", latitude: 31.6295, longitude: -7.9811, crops: "Olives, dates, vegetables" },
    { id: "meknes", name: "Meknès", region: "Fès-Meknès", latitude: 33.8935, longitude: -5.5473, crops: "Grapes, olives, cereals" },
    { id: "beni-mellal", name: "Béni Mellal", region: "Béni Mellal-Khénifra", latitude: 32.3373, longitude: -6.3498, crops: "Citrus, sugar beet, olives" },
    { id: "rabat", name: "Rabat", region: "Rabat-Salé-Kénitra", latitude: 34.0209, longitude: -6.8416, crops: "Vegetables, cereals" },
    { id: "oujda", name: "Oujda", region: "Oriental", latitude: 34.6814, longitude: -1.9086, crops: "Olives, almonds, cereals" },
  ];

  /** WMO weather codes used by Open-Meteo -> human label + icon. */
  const WEATHER_CODES = {
    0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"],
    3: ["Overcast", "☁️"], 45: ["Fog", "🌫️"], 48: ["Rime fog", "🌫️"],
    51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Dense drizzle", "🌦️"],
    56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"],
    61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
    66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"],
    71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"],
    77: ["Snow grains", "🌨️"], 80: ["Light showers", "🌦️"], 81: ["Showers", "🌧️"],
    82: ["Violent showers", "⛈️"], 85: ["Snow showers", "🌨️"], 86: ["Snow showers", "🌨️"],
    95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Thunderstorm, hail", "⛈️"],
  };

  function describeCode(code) {
    const hit = WEATHER_CODES[code];
    return hit ? { label: hit[0], icon: hit[1] } : { label: "Unknown", icon: "🌡️" };
  }

  /** Build the Open-Meteo forecast URL for a city. No API key required. */
  function buildForecastUrl(city) {
    if (!city || typeof city.latitude !== "number" || typeof city.longitude !== "number") {
      throw new TypeError("buildForecastUrl: city with numeric latitude/longitude required");
    }
    const params = new URLSearchParams({
      latitude: String(city.latitude),
      longitude: String(city.longitude),
      current: "temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,et0_fao_evapotranspiration",
      timezone: "Africa/Casablanca",
      forecast_days: "7",
    });
    return "https://api.open-meteo.com/v1/forecast?" + params.toString();
  }

  function num(value, fallback) {
    return typeof value === "number" && Number.isFinite(value) ? value : fallback;
  }

  /**
   * Parse + validate an Open-Meteo response into a tidy shape:
   * { current: {...}|null, days: [{date, code, label, icon, tempMax, tempMin,
   *   precipMm, precipProb, windMax, et0}] }
   * Throws on malformed payloads instead of rendering garbage.
   */
  function parseForecast(json) {
    if (!json || typeof json !== "object" || !json.daily || !Array.isArray(json.daily.time)) {
      throw new TypeError("parseForecast: response is missing daily.time[]");
    }
    const d = json.daily;
    const fields = ["weather_code", "temperature_2m_max", "temperature_2m_min",
      "precipitation_sum", "precipitation_probability_max", "wind_speed_10m_max",
      "et0_fao_evapotranspiration"];
    for (const f of fields) {
      if (!Array.isArray(d[f]) || d[f].length !== d.time.length) {
        throw new TypeError("parseForecast: daily." + f + " must be an array matching daily.time length");
      }
    }
    if (d.time.length === 0) throw new TypeError("parseForecast: empty forecast");

    const days = d.time.map(function (date, i) {
      const desc = describeCode(d.weather_code[i]);
      return {
        date: date,
        code: d.weather_code[i],
        label: desc.label,
        icon: desc.icon,
        tempMax: num(d.temperature_2m_max[i], null),
        tempMin: num(d.temperature_2m_min[i], null),
        precipMm: num(d.precipitation_sum[i], 0),
        precipProb: num(d.precipitation_probability_max[i], 0),
        windMax: num(d.wind_speed_10m_max[i], 0),
        et0: num(d.et0_fao_evapotranspiration[i], null),
      };
    });

    let current = null;
    if (json.current && typeof json.current === "object") {
      const desc = describeCode(json.current.weather_code);
      current = {
        time: json.current.time || null,
        temp: num(json.current.temperature_2m, null),
        humidity: num(json.current.relative_humidity_2m, null),
        wind: num(json.current.wind_speed_10m, null),
        code: json.current.weather_code,
        label: desc.label,
        icon: desc.icon,
      };
    }
    return { current: current, days: days };
  }

  /**
   * Irrigation recommendation for `day`, looking at `nextDay` too
   * (rain tomorrow means you can skip watering today).
   * Returns { action: "skip"|"light"|"normal"|"deep", reason }.
   */
  function irrigationAdvice(day, nextDay) {
    const rain48 = (day.precipMm || 0) + (nextDay ? nextDay.precipMm || 0 : 0);
    const prob48 = Math.max(day.precipProb || 0, nextDay ? nextDay.precipProb || 0 : 0);
    const et0 = day.et0;

    if (rain48 >= 10 || (rain48 >= 5 && prob48 >= 70)) {
      return { action: "skip", reason: "Expected rain in the next 48 h (" + round1(rain48) + " mm) should cover crop water needs — delay irrigation and re-check soil moisture after the rain." };
    }
    if (rain48 >= 3) {
      return { action: "light", reason: "Some rain is expected (" + round1(rain48) + " mm in 48 h). A light top-up is enough; avoid waterlogging." };
    }
    if ((et0 !== null && et0 !== undefined && et0 >= 6) || (day.tempMax !== null && day.tempMax >= 36)) {
      return { action: "deep", reason: "High evaporative demand" + (et0 != null ? " (ET₀ " + round1(et0) + " mm/day)" : "") + " and no useful rain forecast — irrigate deeply, early in the morning to limit evaporation losses." };
    }
    return { action: "normal", reason: "No significant rain forecast and moderate demand — keep your normal irrigation schedule, preferably in the early morning." };
  }

  /**
   * Rule-based field advice for one day. Returns an array of
   * { level: "danger"|"warn"|"info"|"good", title, detail }.
   */
  function fieldAdvice(day, nextDay) {
    const out = [];
    const irr = irrigationAdvice(day, nextDay);
    out.push({
      level: irr.action === "skip" ? "good" : irr.action === "deep" ? "warn" : "info",
      title: "Irrigation: " + irr.action,
      detail: irr.reason,
    });

    if (day.tempMax !== null && day.tempMax >= 38) {
      out.push({ level: "danger", title: "Heat stress risk", detail: "Maximum " + round1(day.tempMax) + " °C. Water before sunrise, shade young plants / nursery trays, and postpone transplanting." });
    } else if (day.tempMax !== null && day.tempMax >= 33) {
      out.push({ level: "warn", title: "Hot day", detail: "Maximum " + round1(day.tempMax) + " °C. Check soil moisture in the afternoon; mulch helps retain water." });
    }

    if (day.tempMin !== null && day.tempMin <= 2) {
      out.push({ level: "danger", title: "Frost risk", detail: "Minimum " + round1(day.tempMin) + " °C. Cover sensitive crops overnight and avoid early-morning irrigation with cold water." });
    }

    if (day.windMax >= 35) {
      out.push({ level: "warn", title: "Strong wind — do not spray", detail: "Wind up to " + round1(day.windMax) + " km/h. Postpone pesticide/fertiliser spraying to avoid drift, and check stakes and greenhouse plastic." });
    } else if (day.windMax >= 25) {
      out.push({ level: "info", title: "Breezy", detail: "Wind up to " + round1(day.windMax) + " km/h. Spray only in calm early-morning hours if you must." });
    }

    if (day.precipMm >= 20) {
      out.push({ level: "warn", title: "Heavy rain expected", detail: round1(day.precipMm) + " mm forecast. Clear drainage channels, protect stored fertiliser, and expect muddy access to fields." });
    } else if (day.precipMm >= 5) {
      out.push({ level: "good", title: "Useful rain", detail: round1(day.precipMm) + " mm forecast (" + Math.round(day.precipProb) + "% probability). Good for rain-fed cereals and olives." });
    }

    if ([95, 96, 99].indexOf(day.code) !== -1) {
      out.push({ level: "danger", title: "Thunderstorm / hail risk", detail: "Storms are forecast. Secure equipment, keep people away from isolated trees and metal structures during the storm." });
    }
    return out;
  }

  /** Week summary used by the header stats. */
  function summarizeWeek(days) {
    if (!Array.isArray(days) || days.length === 0) throw new TypeError("summarizeWeek: days[] required");
    const totalPrecip = days.reduce(function (s, d) { return s + (d.precipMm || 0); }, 0);
    const totalEt0 = days.reduce(function (s, d) { return s + (d.et0 || 0); }, 0);
    const hottest = days.reduce(function (a, d) { return (d.tempMax ?? -Infinity) > (a.tempMax ?? -Infinity) ? d : a; }, days[0]);
    const rainiest = days.reduce(function (a, d) { return d.precipMm > a.precipMm ? d : a; }, days[0]);
    return {
      totalPrecipMm: round1(totalPrecip),
      totalEt0Mm: round1(totalEt0),
      waterBalanceMm: round1(totalPrecip - totalEt0),
      hottestDay: hottest,
      rainiestDay: rainiest,
      rainyDays: days.filter(function (d) { return d.precipMm >= 1; }).length,
    };
  }

  function round1(n) { return Math.round(n * 10) / 10; }

  /**
   * Deterministic offline demo forecast (clearly labelled in the UI).
   * Dates roll from `startISO` (YYYY-MM-DD) so it always looks like "this week".
   * The numbers are invented for demonstration — never presented as live data.
   */
  function buildDemoForecast(startISO) {
    const base = startISO ? new Date(startISO + "T12:00:00Z") : new Date();
    if (isNaN(base.getTime())) throw new TypeError("buildDemoForecast: invalid start date");
    // [code, tempMax, tempMin, precipMm, precipProb, windMax, et0]
    const pattern = [
      [1, 27, 16, 0, 5, 18, 4.8],
      [2, 28, 17, 0.2, 20, 16, 5.0],
      [61, 24, 15, 6.4, 80, 22, 3.4],
      [63, 23, 14, 11.2, 90, 26, 2.9],
      [2, 26, 15, 0.4, 30, 15, 4.2],
      [0, 31, 18, 0, 0, 14, 5.9],
      [0, 34, 20, 0, 0, 20, 6.6],
    ];
    const daily = { time: [], weather_code: [], temperature_2m_max: [], temperature_2m_min: [],
      precipitation_sum: [], precipitation_probability_max: [], wind_speed_10m_max: [],
      et0_fao_evapotranspiration: [] };
    pattern.forEach(function (row, i) {
      const d = new Date(base.getTime() + i * 86400000);
      daily.time.push(d.toISOString().slice(0, 10));
      daily.weather_code.push(row[0]); daily.temperature_2m_max.push(row[1]);
      daily.temperature_2m_min.push(row[2]); daily.precipitation_sum.push(row[3]);
      daily.precipitation_probability_max.push(row[4]); daily.wind_speed_10m_max.push(row[5]);
      daily.et0_fao_evapotranspiration.push(row[6]);
    });
    return {
      current: { time: daily.time[0] + "T12:00", temperature_2m: 25.4, relative_humidity_2m: 58, wind_speed_10m: 14.2, weather_code: 1 },
      daily: daily,
    };
  }

  return {
    CITIES: CITIES,
    describeCode: describeCode,
    buildForecastUrl: buildForecastUrl,
    parseForecast: parseForecast,
    irrigationAdvice: irrigationAdvice,
    fieldAdvice: fieldAdvice,
    summarizeWeek: summarizeWeek,
    buildDemoForecast: buildDemoForecast,
  };
});
