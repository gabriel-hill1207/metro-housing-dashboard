const state = {
  data: null,
  search: "",
  sort: "build_desc",
};

// series_years: [2018, 2019, 2020, 2021, 2022, 2023, 2024]
// Indices:        0     1     2     3     4     5     6
const PERIOD_START_IDX = 1; // 2019
const PERIOD_END_IDX = 3;   // 2021 (inclusive)
const REBASE_IDX = 3;       // 2021 = 100

const elements = {
  periodAvg: document.getElementById("periodAvg"),
  rateUnit: document.getElementById("rateUnit"),
  aboveCount: document.getElementById("aboveCount"),
  cityCount: document.getElementById("cityCount"),
  aboveGrid: document.getElementById("aboveGrid"),
  belowGrid: document.getElementById("belowGrid"),
  cardTemplate: document.getElementById("cardTemplate"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  // Summary elements
  summaryAboveSub: document.getElementById("summaryAboveSub"),
  summaryAboveBuild: document.getElementById("summaryAboveBuild"),
  summaryAboveRentPost: document.getElementById("summaryAboveRentPost"),
  summaryAboveRentFull: document.getElementById("summaryAboveRentFull"),
  summaryAboveBuildChart: document.getElementById("summaryAboveBuildChart"),
  summaryAboveRentChart: document.getElementById("summaryAboveRentChart"),
  summaryBelowSub: document.getElementById("summaryBelowSub"),
  summaryBelowBuild: document.getElementById("summaryBelowBuild"),
  summaryBelowRentPost: document.getElementById("summaryBelowRentPost"),
  summaryBelowRentFull: document.getElementById("summaryBelowRentFull"),
  summaryBelowBuildChart: document.getElementById("summaryBelowBuildChart"),
  summaryBelowRentChart: document.getElementById("summaryBelowRentChart"),
};

const formatNumber = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
});

const formatPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

const formatPop = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

function avgSlice(arr, start, end) {
  const slice = arr.slice(start, end + 1);
  return slice.reduce((s, v) => s + v, 0) / slice.length;
}

function rebaseIndex(rentSeries, baseIdx) {
  const baseVal = rentSeries[baseIdx];
  return rentSeries.map((v) => (v / baseVal) * 100);
}

function computeDerived(city, periodAvg) {
  const buildPeriodAvg = avgSlice(city.build_rate_series, PERIOD_START_IDX, PERIOD_END_IDX);
  const rentRebased = rebaseIndex(city.rent_real_index, REBASE_IDX);
  const rentPostChange = (rentRebased[rentRebased.length - 1] - 100) / 100;
  const rentFullChange =
    (city.rent_real_index[city.rent_real_index.length - 1] - city.rent_real_index[0]) /
    city.rent_real_index[0];

  return {
    ...city,
    buildPeriodAvg,
    rentRebased,
    rentPostChange,
    rentFullChange,
    isAbove: buildPeriodAvg >= periodAvg,
  };
}

function getPeriodAverage(cities) {
  const avgs = cities.map((c) => avgSlice(c.build_rate_series, PERIOD_START_IDX, PERIOD_END_IDX));
  return avgs.reduce((s, v) => s + v, 0) / avgs.length;
}

function computePooledSeries(cities) {
  if (cities.length === 0) {
    return {
      buildSeries: [],
      rentRebased: [],
      buildPeriodAvg: 0,
      rentPostChange: 0,
      rentFullChange: 0,
      totalPop: 0,
      cityCount: 0,
    };
  }

  const seriesLength = cities[0].build_rate_series.length;
  const totalPop = cities.reduce((sum, c) => sum + c.population, 0);

  const buildSeries = [];
  const rentRaw = [];

  for (let t = 0; t < seriesLength; t++) {
    let buildW = 0;
    let rentW = 0;

    for (const city of cities) {
      const w = city.population / totalPop;
      buildW += city.build_rate_series[t] * w;
      rentW += city.rent_real_index[t] * w;
    }

    buildSeries.push(buildW);
    rentRaw.push(rentW);
  }

  const rentRebased = rebaseIndex(rentRaw, REBASE_IDX);
  const buildPeriodAvg = avgSlice(buildSeries, PERIOD_START_IDX, PERIOD_END_IDX);
  const rentPostChange = (rentRebased[rentRebased.length - 1] - 100) / 100;
  const rentFullChange = (rentRaw[rentRaw.length - 1] - rentRaw[0]) / rentRaw[0];

  return { buildSeries, rentRebased, buildPeriodAvg, rentPostChange, rentFullChange, totalPop, cityCount: cities.length };
}

let gradientCounter = 0;

function createSparkline(values, color) {
  const width = 180;
  const height = 70;
  const padding = 6;
  const gradientId = `sparkGrad${gradientCounter++}`;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;

  const points = values.map((value, index) => {
    const x = padding + (index / (values.length - 1)) * (width - padding * 2);
    const y = height - padding - ((value - min) / span) * (height - padding * 2);
    return [x, y];
  });

  const path = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${point[0]},${point[1]}`)
    .join(" ");

  return `
    <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.35" />
          <stop offset="100%" stop-color="${color}" stop-opacity="0.95" />
        </linearGradient>
      </defs>
      <path d="${path}" fill="none" stroke="url(#${gradientId})" stroke-width="3" stroke-linecap="round" />
      <circle cx="${points[points.length - 1][0]}" cy="${points[points.length - 1][1]}" r="4" fill="${color}" />
    </svg>
  `;
}

function createBars(values, color) {
  const width = 180;
  const height = 70;
  const padding = 6;
  const max = Math.max(...values) || 1;
  const barWidth = (width - padding * 2) / values.length;

  const bars = values
    .map((value, index) => {
      const barHeight = ((value / max) * (height - padding * 2)) || 1;
      const x = padding + index * barWidth + 2;
      const y = height - padding - barHeight;
      const w = barWidth - 4;
      return `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${barHeight.toFixed(2)}" rx="2" fill="${color}" opacity="${0.2 + index / values.length * 0.6}" />`;
    })
    .join("");

  return `
    <svg viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      ${bars}
    </svg>
  `;
}

function renderSummaryCard(pooled, els) {
  els.sub.textContent = `${pooled.cityCount} metros \u00b7 Pop. ${formatPop.format(pooled.totalPop)}`;
  els.build.textContent = formatNumber.format(pooled.buildPeriodAvg);
  els.rentPost.textContent = formatPercent.format(pooled.rentPostChange);
  els.rentPost.classList.toggle("positive", pooled.rentPostChange >= 0);
  els.rentPost.classList.toggle("negative", pooled.rentPostChange < 0);
  els.rentFull.textContent = formatPercent.format(pooled.rentFullChange);
  els.rentFull.classList.toggle("positive", pooled.rentFullChange >= 0);
  els.rentFull.classList.toggle("negative", pooled.rentFullChange < 0);
  els.buildChart.innerHTML = createBars(pooled.buildSeries, "#1f4d4a");
  els.rentChart.innerHTML = createSparkline(pooled.rentRebased, "#111111");
}

function renderGrid(container, cities) {
  container.innerHTML = "";
  cities.forEach((city, index) => {
    const card = elements.cardTemplate.content.cloneNode(true);
    const title = card.querySelector(".city-card__title");
    const subtitle = card.querySelector(".city-card__subtitle");
    const pill = card.querySelector(".pill");
    const metricValues = card.querySelectorAll(".metric__value");
    const buildChart = card.querySelector(".chart__svg.build");
    const rentChart = card.querySelector(".chart__svg.rent");
    const article = card.querySelector(".city-card");

    title.textContent = city.name;
    subtitle.textContent = `Population ${formatNumber.format(city.population)}`;
    pill.textContent = city.isAbove ? "High builder" : "Low builder";

    metricValues[0].textContent = formatNumber.format(city.buildPeriodAvg);
    metricValues[1].textContent = formatPercent.format(city.rentPostChange);
    metricValues[1].classList.toggle("positive", city.rentPostChange >= 0);
    metricValues[1].classList.toggle("negative", city.rentPostChange < 0);

    buildChart.innerHTML = createBars(city.build_rate_series, "#1f4d4a");
    rentChart.innerHTML = createSparkline(city.rentRebased, "#111111");

    article.style.transitionDelay = `${index * 40}ms`;
    container.appendChild(card);
  });
}

function render() {
  if (!state.data) return;

  gradientCounter = 0;

  const meta = state.data.meta;
  const allCities = state.data.cities;
  const periodAvg = getPeriodAverage(allCities);
  const enriched = allCities.map((c) => computeDerived(c, periodAvg));

  const allAbove = enriched.filter((c) => c.isAbove);
  const allBelow = enriched.filter((c) => !c.isAbove);

  // Pooled summaries (full dataset, not search-filtered)
  const pooledAbove = computePooledSeries(allAbove);
  const pooledBelow = computePooledSeries(allBelow);

  renderSummaryCard(pooledAbove, {
    sub: elements.summaryAboveSub,
    build: elements.summaryAboveBuild,
    rentPost: elements.summaryAboveRentPost,
    rentFull: elements.summaryAboveRentFull,
    buildChart: elements.summaryAboveBuildChart,
    rentChart: elements.summaryAboveRentChart,
  });

  renderSummaryCard(pooledBelow, {
    sub: elements.summaryBelowSub,
    build: elements.summaryBelowBuild,
    rentPost: elements.summaryBelowRentPost,
    rentFull: elements.summaryBelowRentFull,
    buildChart: elements.summaryBelowBuildChart,
    rentChart: elements.summaryBelowRentChart,
  });

  // Filtered + sorted cities for detail grids
  const filtered = enriched.filter((c) => c.name.toLowerCase().includes(state.search));

  const sorted = filtered.sort((a, b) => {
    switch (state.sort) {
      case "rent_post_asc":
        return a.rentPostChange - b.rentPostChange;
      case "rent_post_desc":
        return b.rentPostChange - a.rentPostChange;
      case "alpha":
        return a.name.localeCompare(b.name);
      case "build_desc":
      default:
        return b.buildPeriodAvg - a.buildPeriodAvg;
    }
  });

  const above = sorted.filter((c) => c.isAbove);
  const below = sorted.filter((c) => !c.isAbove);

  elements.periodAvg.textContent = formatNumber.format(periodAvg);
  elements.rateUnit.textContent = meta.build_rate_unit;
  elements.aboveCount.textContent = allAbove.length;
  elements.cityCount.textContent = `of ${enriched.length} cities`;

  renderGrid(elements.aboveGrid, above);
  renderGrid(elements.belowGrid, below);

  requestAnimationFrame(() => document.body.classList.add("is-ready"));
}

function bindEvents() {
  elements.search.addEventListener("input", (event) => {
    state.search = event.target.value.trim().toLowerCase();
    render();
  });

  elements.sort.addEventListener("change", (event) => {
    state.sort = event.target.value;
    render();
  });
}

async function loadData() {
  const primary = await fetch("data/cities.json");
  if (primary.ok) {
    return primary.json();
  }
  const fallback = await fetch("data/cities.sample.json");
  return fallback.json();
}

async function init() {
  state.data = await loadData();
  bindEvents();
  render();
}

init();
