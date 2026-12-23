# 🌱 AgriMétéo MA

**A farm-weather dashboard for Morocco that answers one question: _should I irrigate today?_**

Pick a farming city — Casablanca, Agadir, Fès, Marrakech, Meknès, Béni Mellal, Rabat or Oujda — and get a live 7-day forecast plus plain-language field advice: skip / light / normal / deep irrigation, heat and frost warnings, "don't spray, it's too windy", and a weekly water balance (rain vs. evapotranspiration).

> **Screenshot description:** a green header with the AgriMétéo MA logo, city pills underneath, a large current-temperature card next to four week stats (rain, ET₀, water balance, rainy days), an advice card reading "Irrigation: skip — expected rain in the next 48 h…", and a row of seven day cards with icons, temperatures and blue rain bars.

> Open `index.html` to see the real interface in seconds.

## Why

Moroccan smallholders and agronomy students often check a generic weather app and still have to guess what it means for irrigation. AgriMétéo MA turns raw forecast numbers (rain in mm, ET₀, wind) into decisions, with transparent rules you can read in the source — no black box, no account, no API key, no build step.

## Features

- **8 Moroccan agricultural cities** with real coordinates, region and typical crops.
- **Live data from [Open-Meteo](https://open-meteo.com)** — free, no key, CORS-enabled; current conditions + 7-day daily forecast (temperature, rain mm + probability, wind, FAO reference evapotranspiration ET₀).
- **Irrigation advice engine** (`lib/weather.js`): looks 48 h ahead so tomorrow's rain can save today's watering.
  - `skip` — ≥10 mm expected in 48 h (or ≥5 mm at ≥70% probability)
  - `light` — 3–10 mm on the way
  - `deep` — ET₀ ≥ 6 mm/day or ≥36 °C with a dry forecast
  - `normal` — otherwise
- **Field warnings**: heat stress (≥38 °C), frost (≤2 °C), spraying in wind (≥35 km/h), heavy rain, thunderstorms/hail.
- **Weekly water balance**: total rain vs. total ET₀, rainy-day count.
- **Offline demo fallback**: if the API is unreachable, the app shows clearly-labelled demo data (yellow banner) instead of a blank page — never silently fake.
- Click any day to see that day's advice. Responsive, keyboard-focusable, no frameworks, no CDN.

## Quickstart

No dependencies, no build step. Either open the file directly:

```bash
git clone https://github.com/MHETOS/agri-meteo-ma.git
cd agri-meteo-ma
# then open index.html in your browser
```

…or serve it locally (recommended, so `fetch` behaves exactly like production):

```bash
npm start          # python3 -m http.server 8000 — no npm install needed
# visit http://localhost:8000
```

Run the tests (Node ≥ 18, zero dependencies):

```bash
npm test           # = node test/self-check.js
```

Expected output ends with: `agri-meteo-ma self-check: 12 checks passed ✔`

## Example

For a day with 0 mm today but 12 mm forecast tomorrow, the advice engine returns:

```js
const W = require("./lib/weather.js");
W.irrigationAdvice(
  { precipMm: 0, precipProb: 10, tempMax: 26, et0: 4.5 },
  { precipMm: 12, precipProb: 90 }
);
// → { action: "skip", reason: "Expected rain in the next 48 h (12 mm) should cover…" }
```

## How it works

```
index.html ── app.js (UI wiring, fetch, rendering)
              └── lib/weather.js (pure logic, shared with tests)
                    ├── CITIES            real coordinates
                    ├── buildForecastUrl  Open-Meteo request
                    ├── parseForecast     validation + tidy shape
                    ├── irrigationAdvice  48 h rain / ET₀ rules
                    ├── fieldAdvice       heat / frost / wind / storm
                    └── buildDemoForecast offline fallback data
test/self-check.js — Node assert tests over a realistic API fixture
```

The same `lib/weather.js` runs in the browser and in Node, so the tested code is the shipped code.

## Tech

Vanilla HTML/CSS/JavaScript · Open-Meteo API · Node's built-in `assert` for tests. No frameworks, no bundler, no tracking.

## Roadmap

- [ ] Hourly view (best spraying / irrigation window of the day)
- [ ] More cities + "use my location"
- [ ] Crop-specific coefficients (Kc) for citrus, olives, cereals
- [ ] French / Arabic (Darija) interface toggle
- [ ] PWA install + cached last forecast for low-connectivity farms

## Disclaimer

Advice rules are transparent planning heuristics, not agronomic prescriptions. Always check soil moisture before irrigating. Weather data © Open-Meteo contributors, CC BY 4.0.

## License

MIT © 2026 WAHBI Mohamed Amine — see [LICENSE](LICENSE).
