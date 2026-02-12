const state = {
  data: null,
  search: "",
  sort: "build_desc",
};

const elements = {
  nationalAvg: document.getElementById("nationalAvg"),
  rateUnit: document.getElementById("rateUnit"),
  aboveCount: document.getElementById("aboveCount"),
  cityCount: document.getElementById("cityCount"),
  baseYear: document.getElementById("baseYear"),
  aboveGrid: document.getElementById("aboveGrid"),
  belowGrid: document.getElementById("belowGrid"),
  cardTemplate: document.getElementById("cardTemplate"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  // Summary elements
  summaryAboveSub: document.getElementById("summaryAboveSub"),
  summaryAboveBuild: document.getElementById("summaryAboveBuild"),
  summaryAboveRent: document.getElementById("summaryAboveRent"),
  summaryAboveBuildChart: document.getElementById("summaryAboveBuildChart"),
  summaryAboveRentChart: document.getElementById("summaryAboveRentChart"),
  summaryBelowSub: document.getElementById("summaryBelowSub"),
  summaryBelowBuild: document.getElementById("summaryBelowBuild"),
  summaryBelowRent: document.getElementById("summaryBelowRent"),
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

function computeDerived(city, nationalAvg) {
  const buildSeries = city.build_rate_series;
  const rentSeries = city.rent_real_index;
  const buildLatest = buildSeries[buildSeries.length - 1];
  const rentChange = (rentSeries[rentSeries.length - 1] - rentSeries[0]) / rentSeries[0];

  return {
    ...city,
    buildLatest,
    rentChange,
    isAbove: buildLatest >= nationalAvg,
  };
}

function getNationalAverage(data) {
  if (typeof data?.meta?.national_avg_build_rate === "number") {
    return data.meta.national_avg_build_rate;
  }

  const lastValues = data.cities.map((city) => city.build_rate_series[city.build_rate_series.length - 1]);
  const total = lastValues.reduce((sum, value) => sum + value, 0);
  return total / lastValues.length;
}

function computePooledSeries(cities) {
  if (cities.length === 0) {
    return { buildSeries: [], rentSeries: [], buildLatest: 0, rentChange: 0, totalPop: 0, cityCount: 0 };
  }

  const seriesLength = cities[0].build_rate_series.length;
  const totalPop = cities.reduce((sum, c) => sum + c.population, 0);

  const buildSeries = [];
  const rentSeries = [];

  for (let t = 0; t < seriesLength; t++) {
    let buildWeighted = 0;
    let rentWeighted = 0;

    for (const city of cities) {
      const weight = city.population / totalPop;
      buildWeighted += city.build_rate_series[t] * weight;
      rentWeighted += city.rent_real_index[t] * weight;
    }

    buildSeries.push(buildWeighted);
    rentSeries.push(rentWeighted);
  }

  const buildLatest = buildSeries[buildSeries.length - 1];
  const rentChange = (rentSeries[rentSeries.length - 1] - rentSeries[0]) / rentSeries[0];

  return { buildSeries, rentSeries, buildLatest, rentChange, totalPop, cityCount: cities.length };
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

function renderSummaryCard(pooled, elSub, elBuild, elRent, elBuildChart, elRentChart) {
  elSub.textContent = `${pooled.cityCount} metros · Pop. ${formatPop.format(pooled.totalPop)}`;
  elBuild.textContent = formatNumber.format(pooled.buildLatest);
  elRent.textContent = formatPercent.format(pooled.rentChange);
  elRent.classList.toggle("positive", pooled.rentChange >= 0);
  elRent.classList.toggle("negative", pooled.rentChange < 0);
  elBuildChart.innerHTML = createBars(pooled.buildSeries, "#1f4d4a");
  elRentChart.innerHTML = createSparkline(pooled.rentSeries, "#111111");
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
    pill.textContent = city.isAbove ? "Above avg" : "Below avg";

    metricValues[0].textContent = formatNumber.format(city.buildLatest);
    metricValues[1].textContent = formatPercent.format(city.rentChange);
    metricValues[1].classList.toggle("positive", city.rentChange >= 0);
    metricValues[1].classList.toggle("negative", city.rentChange < 0);

    buildChart.innerHTML = createBars(city.build_rate_series, "#1f4d4a");
    rentChart.innerHTML = createSparkline(city.rent_real_index, "#111111");

    article.style.transitionDelay = `${index * 40}ms`;
    container.appendChild(card);
  });
}

function render() {
  if (!state.data) return;

  // Reset gradient counter each render to keep IDs predictable
  gradientCounter = 0;

  const nationalAvg = getNationalAverage(state.data);
  const meta = state.data.meta;

  // All cities (unfiltered) for the summary panels
  const allCities = state.data.cities.map((city) => computeDerived(city, nationalAvg));
  const allAbove = allCities.filter((city) => city.isAbove);
  const allBelow = allCities.filter((city) => !city.isAbove);

  // Pooled summaries (always based on full dataset, not search-filtered)
  const pooledAbove = computePooledSeries(allAbove);
  const pooledBelow = computePooledSeries(allBelow);

  renderSummaryCard(
    pooledAbove,
    elements.summaryAboveSub,
    elements.summaryAboveBuild,
    elements.summaryAboveRent,
    elements.summaryAboveBuildChart,
    elements.summaryAboveRentChart,
  );

  renderSummaryCard(
    pooledBelow,
    elements.summaryBelowSub,
    elements.summaryBelowBuild,
    elements.summaryBelowRent,
    elements.summaryBelowBuildChart,
    elements.summaryBelowRentChart,
  );

  // Filtered cities for the detail grids
  const cities = allCities.filter((city) => city.name.toLowerCase().includes(state.search));

  const sorted = cities.sort((a, b) => {
    switch (state.sort) {
      case "rent_asc":
        return a.rentChange - b.rentChange;
      case "rent_desc":
        return b.rentChange - a.rentChange;
      case "alpha":
        return a.name.localeCompare(b.name);
      case "build_desc":
      default:
        return b.buildLatest - a.buildLatest;
    }
  });

  const above = sorted.filter((city) => city.isAbove);
  const below = sorted.filter((city) => !city.isAbove);

  elements.nationalAvg.textContent = formatNumber.format(nationalAvg);
  elements.rateUnit.textContent = meta.build_rate_unit;
  elements.aboveCount.textContent = allAbove.length;
  elements.cityCount.textContent = `of ${allCities.length} cities`;
  elements.baseYear.textContent = meta.rent_index_base_year;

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
