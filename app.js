"use strict";
/* AgriMétéo MA — UI wiring. All logic lives in lib/weather.js (tested). */
(function () {
  const W = window.AgriMeteo;
  const $ = (id) => document.getElementById(id);
  let city = W.CITIES[0];
  let forecast = null;
  let selectedDay = 0;
  let requestSeq = 0;

  const fmtDay = (iso) =>
    new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { weekday: "short" });
  const fmtDate = (iso) =>
    new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const r1 = (n) => (n === null || n === undefined ? "—" : Math.round(n * 10) / 10);

  function renderCities() {
    $("cityBar").innerHTML = W.CITIES.map((c) =>
      '<button type="button" class="city-btn" data-id="' + c.id + '" aria-pressed="' +
      (c.id === city.id) + '">' + c.name + "</button>").join("");
    $("cityBar").querySelectorAll(".city-btn").forEach((btn) =>
      btn.addEventListener("click", () => {
        city = W.CITIES.find((c) => c.id === btn.dataset.id);
        selectedDay = 0;
        renderCities();
        load();
      }));
  }

  function banner(kind, text) {
    const b = $("statusBanner");
    b.hidden = false;
    b.className = "banner " + kind;
    b.textContent = text;
  }

  function render() {
    if (!forecast) return;
    const cur = forecast.current;
    const today = forecast.days[0];
    $("heroCity").textContent = city.name + " · " + city.region + " · " + city.crops;
    $("heroIcon").textContent = cur ? cur.icon : today.icon;
    $("heroTemp").textContent = (cur ? r1(cur.temp) : r1(today.tempMax)) + " °C";
    $("heroLabel").textContent = cur ? cur.label : today.label;
    $("heroMeta").textContent = cur
      ? "Humidity " + r1(cur.humidity) + "% · Wind " + r1(cur.wind) + " km/h · Today " +
        r1(today.tempMin) + "–" + r1(today.tempMax) + " °C"
      : "Today " + r1(today.tempMin) + "–" + r1(today.tempMax) + " °C";

    const s = W.summarizeWeek(forecast.days);
    $("weekStats").innerHTML = [
      ["Rain this week", s.totalPrecipMm + " mm"],
      ["Water loss (ET₀)", s.totalEt0Mm + " mm"],
      ["Water balance", (s.waterBalanceMm > 0 ? "+" : "") + s.waterBalanceMm + " mm"],
      ["Rainy days", s.rainyDays + " / " + forecast.days.length],
    ].map(([k, v]) => "<div><dt>" + k + "</dt><dd>" + v + "</dd></div>").join("");

    renderAdvice();
    const maxRain = Math.max(10, ...forecast.days.map((d) => d.precipMm));
    $("forecastGrid").innerHTML = forecast.days.map((d, i) =>
      '<button type="button" class="day-card' + (i === selectedDay ? " selected" : "") +
      '" data-i="' + i + '" aria-pressed="' + (i === selectedDay) + '">' +
      '<div class="dow">' + (i === 0 ? "Today" : fmtDay(d.date)) + '</div>' +
      '<div class="date">' + fmtDate(d.date) + "</div>" +
      '<div class="icon" aria-hidden="true">' + d.icon + "</div>" +
      '<div class="temps">' + r1(d.tempMax) + '° <span class="min">' + r1(d.tempMin) + "°</span></div>" +
      '<div class="rain">💧 ' + r1(d.precipMm) + " mm · " + Math.round(d.precipProb) + "%</div>" +
      '<div class="extra">ET₀ ' + r1(d.et0) + " mm · 💨 " + r1(d.windMax) + " km/h</div>" +
      '<div class="rain-bar"><i style="width:' + Math.round((d.precipMm / maxRain) * 100) + '%"></i></div>' +
      "</button>").join("");
    $("forecastGrid").querySelectorAll(".day-card").forEach((el) =>
      el.addEventListener("click", () => { selectedDay = Number(el.dataset.i); render(); }));
  }

  function renderAdvice() {
    const day = forecast.days[selectedDay];
    const next = forecast.days[selectedDay + 1] || null;
    $("adviceTitle").textContent =
      (selectedDay === 0 ? "Today" : fmtDay(day.date) + " " + fmtDate(day.date)) +
      " in the field — " + city.name;
    $("adviceList").innerHTML = W.fieldAdvice(day, next).map((a) =>
      '<article class="advice ' + a.level + '"><h3>' + a.title + "</h3><p>" + a.detail + "</p></article>"
    ).join("");
  }

  async function load() {
    const seq = ++requestSeq;
    $("heroLabel").textContent = "Loading forecast for " + city.name + "…";
    try {
      const res = await fetch(W.buildForecastUrl(city));
      if (!res.ok) throw new Error("Open-Meteo answered HTTP " + res.status);
      const parsed = W.parseForecast(await res.json());
      if (seq !== requestSeq) return; // a newer city was picked meanwhile
      forecast = parsed;
      banner("live", "🟢 Live forecast from Open-Meteo for " + city.name + ".");
    } catch (err) {
      if (seq !== requestSeq) return;
      // Offline / API unreachable: demo data, clearly labelled as such.
      forecast = W.parseForecast(W.buildDemoForecast());
      banner("demo", "⚠️ DEMO DATA — could not reach Open-Meteo (" + err.message +
        "). Showing invented sample numbers so you can explore the interface; do not use them for real irrigation decisions.");
    }
    render();
  }

  $("refreshBtn").addEventListener("click", load);
  renderCities();
  load();
})();
