// =============================================================
// app.js - Car Analytics Dashboard Frontend
// Prices displayed in INR (₹), mileage in kilometers (km).
// =============================================================

let currentVehicles = [];
let currentAnalytics = {};
let currentClustering = { clusters: [], stats: [], k: 0 };
let allVehiclesUnfiltered = [];
let charts = {};

// DOM references
const elTotalVehicles  = document.getElementById('totalVehicles');
const elAvgPrice       = document.getElementById('avgPrice');
const elAvgMileage     = document.getElementById('avgMileage');
const elAvgEngineSize  = document.getElementById('avgEngineSize');
const elLastUpdated    = document.getElementById('lastUpdated');
const elConnectionStatus = document.getElementById('connectionStatus');
const elVehicleTableBody = document.getElementById('vehicleTableBody');
const elClusterStatsGrid = document.getElementById('clusterStatsGrid');
const elFilterBrand    = document.getElementById('filterBrand');

// -------------------------------------------------------------
// Formatting helpers — INR & km
// -------------------------------------------------------------

/**
 * Format a number as Indian Rupees with ₹ symbol.
 * Uses Indian numbering system (lakhs / crores).
 */
function formatINR(value) {
  return '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

/**
 * Format a number with comma separators (for mileage etc.)
 */
function formatNumber(value) {
  return Number(value).toLocaleString('en-IN', { maximumFractionDigits: 0 });
}

// -------------------------------------------------------------
// Socket.IO
// -------------------------------------------------------------
const socket = io();

socket.on('connect', () => {
  elConnectionStatus.textContent = 'Live';
  elConnectionStatus.className = 'status status-connected';
});

socket.on('disconnect', () => {
  elConnectionStatus.textContent = 'Disconnected';
  elConnectionStatus.className = 'status status-disconnected';
});

socket.on('dataUpdate', (payload) => {
  allVehiclesUnfiltered = payload.vehicles;
  currentClustering = payload.clustering;

  populateBrandOptions(allVehiclesUnfiltered);

  if (!areFiltersActive()) {
    currentVehicles = allVehiclesUnfiltered;
    currentAnalytics = payload.analytics;
    renderAll();
  } else {
    applyFilters();
  }

  if (payload.lastUpdated) {
    const d = new Date(payload.lastUpdated);
    elLastUpdated.textContent = 'Last updated: ' + d.toLocaleTimeString();
  }
});

// -------------------------------------------------------------
// Brand dropdown
// -------------------------------------------------------------
function populateBrandOptions(vehicles) {
  const currentValue = elFilterBrand.value;
  const brands = [...new Set(vehicles.map((v) => v.brand))].sort();
  elFilterBrand.innerHTML = '<option value="">All Brands</option>';
  brands.forEach((brand) => {
    const opt = document.createElement('option');
    opt.value = brand;
    opt.textContent = brand;
    elFilterBrand.appendChild(opt);
  });
  if (brands.includes(currentValue)) elFilterBrand.value = currentValue;
}

// -------------------------------------------------------------
// Filters
// -------------------------------------------------------------
function getFilterValues() {
  return {
    brand:       document.getElementById('filterBrand').value,
    fuelType:    document.getElementById('filterFuelType').value,
    minPrice:    document.getElementById('filterMinPrice').value,
    maxPrice:    document.getElementById('filterMaxPrice').value,
    minMileage:  document.getElementById('filterMinMileage').value,
    maxMileage:  document.getElementById('filterMaxMileage').value
  };
}

function areFiltersActive() {
  return Object.values(getFilterValues()).some((v) => v !== '' && v !== null && v !== undefined);
}

async function applyFilters() {
  const f = getFilterValues();
  const params = new URLSearchParams();
  Object.entries(f).forEach(([key, value]) => {
    if (value !== '' && value !== null && value !== undefined) params.append(key, value);
  });

  try {
    const [vehiclesRes, analyticsRes] = await Promise.all([
      fetch('/api/vehicles?' + params.toString()),
      fetch('/api/analytics?' + params.toString())
    ]);
    const vehiclesData  = await vehiclesRes.json();
    const analyticsData = await analyticsRes.json();
    currentVehicles  = vehiclesData.vehicles;
    currentAnalytics = analyticsData;
    renderAll();
  } catch (err) {
    console.error('Error applying filters:', err);
  }
}

function clearFilters() {
  document.getElementById('filterBrand').value      = '';
  document.getElementById('filterFuelType').value   = '';
  document.getElementById('filterMinPrice').value   = '';
  document.getElementById('filterMaxPrice').value   = '';
  document.getElementById('filterMinMileage').value = '';
  document.getElementById('filterMaxMileage').value = '';

  currentVehicles = allVehiclesUnfiltered;
  fetch('/api/analytics')
    .then((res) => res.json())
    .then((data) => { currentAnalytics = data; renderAll(); });
}

document.getElementById('applyFiltersBtn').addEventListener('click', applyFilters);
document.getElementById('clearFiltersBtn').addEventListener('click', clearFilters);
document.getElementById('refreshBtn').addEventListener('click', () => {
  fetch('/api/refresh', { method: 'POST' });
});

// -------------------------------------------------------------
// Master render
// -------------------------------------------------------------
function renderAll() {
  renderSummaryCards(currentAnalytics);
  renderPriceHistogram(currentVehicles);
  renderMileagePriceScatter(currentVehicles);
  renderFuelPieChart(currentAnalytics);
  renderAgeBarChart(currentAnalytics);
  renderClusterStats(currentClustering);
  renderClusterScatter(currentVehicles, currentClustering);
  renderVehicleTable(currentVehicles, currentClustering);
}

// -------------------------------------------------------------
// Summary cards
// -------------------------------------------------------------
function renderSummaryCards(analytics) {
  elTotalVehicles.textContent = formatNumber(analytics.totalVehicles || 0);
  elAvgPrice.textContent      = formatINR(analytics.avgPrice || 0);
  elAvgMileage.textContent    = formatNumber(analytics.avgMileage || 0) + ' km';
  elAvgEngineSize.textContent = (analytics.avgEngineSize || 0) + ' L';
}

// -------------------------------------------------------------
// Chart helper
// -------------------------------------------------------------
function destroyChart(key) {
  if (charts[key]) { charts[key].destroy(); delete charts[key]; }
}

// -------------------------------------------------------------
// Price Distribution Histogram  (₹)
// -------------------------------------------------------------
function renderPriceHistogram(vehicles) {
  const ctx = document.getElementById('priceHistogramChart');
  destroyChart('priceHistogram');
  if (vehicles.length === 0) return;

  const prices  = vehicles.map((v) => v.price);
  const min     = Math.min(...prices);
  const max     = Math.max(...prices);
  const binCount = 8;
  const binSize  = Math.max(1, Math.ceil((max - min) / binCount));

  const bins   = new Array(binCount).fill(0);
  const labels = [];
  for (let i = 0; i < binCount; i++) {
    const binStart = min + i * binSize;
    const binEnd   = binStart + binSize;
    labels.push(`₹${formatNumber(binStart)} – ₹${formatNumber(binEnd)}`);
  }

  prices.forEach((price) => {
    let idx = Math.floor((price - min) / binSize);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx]++;
  });

  charts.priceHistogram = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label: 'Number of Vehicles', data: bins, backgroundColor: '#4f8cff' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#9aa4c2', maxRotation: 45, minRotation: 45 }, grid: { color: '#2c3554' } },
        y: { ticks: { color: '#9aa4c2' }, grid: { color: '#2c3554' }, beginAtZero: true }
      }
    }
  });
}

// -------------------------------------------------------------
// Mileage vs Price Scatter  (km on X, ₹ on Y)
// -------------------------------------------------------------
function renderMileagePriceScatter(vehicles) {
  const ctx = document.getElementById('mileagePriceScatterChart');
  destroyChart('mileagePriceScatter');

  const data = vehicles.map((v) => ({ x: v.mileage, y: v.price }));

  charts.mileagePriceScatter = new Chart(ctx, {
    type: 'scatter',
    data: {
      datasets: [{ label: 'Vehicles', data, backgroundColor: 'rgba(79, 140, 255, 0.6)' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: {
          title: { display: true, text: 'Mileage (km)', color: '#9aa4c2' },
          ticks: { color: '#9aa4c2' },
          grid: { color: '#2c3554' }
        },
        y: {
          title: { display: true, text: 'Price (₹)', color: '#9aa4c2' },
          ticks: {
            color: '#9aa4c2',
            callback: (val) => '₹' + formatNumber(val)
          },
          grid: { color: '#2c3554' }
        }
      }
    }
  });
}

// -------------------------------------------------------------
// Fuel Type Pie Chart
// -------------------------------------------------------------
function renderFuelPieChart(analytics) {
  const ctx = document.getElementById('fuelPieChart');
  destroyChart('fuelPie');

  const dist   = analytics.fuelDistribution || {};
  const labels = Object.keys(dist);
  const data   = Object.values(dist);
  const colors = ['#4f8cff', '#34d399', '#fbbf24', '#f472b6', '#a78bfa', '#f87171'];

  charts.fuelPie = new Chart(ctx, {
    type: 'pie',
    data: { labels, datasets: [{ data, backgroundColor: colors.slice(0, labels.length) }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: '#e8ecf7' } } }
    }
  });
}

// -------------------------------------------------------------
// Vehicle Age Distribution Bar Chart
// -------------------------------------------------------------
function renderAgeBarChart(analytics) {
  const ctx = document.getElementById('ageBarChart');
  destroyChart('ageBar');

  const dist   = analytics.ageDistribution || {};
  const labels = Object.keys(dist);
  const data   = Object.values(dist);

  charts.ageBar = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: labels.map((l) => l + ' yrs'),
      datasets: [{ label: 'Number of Vehicles', data, backgroundColor: '#34d399' }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { color: '#9aa4c2' }, grid: { color: '#2c3554' } },
        y: { ticks: { color: '#9aa4c2' }, grid: { color: '#2c3554' }, beginAtZero: true }
      }
    }
  });
}

// -------------------------------------------------------------
// Cluster Stats Cards  (₹ + km)
// -------------------------------------------------------------
function renderClusterStats(clustering) {
  elClusterStatsGrid.innerHTML = '';

  if (!clustering.stats || clustering.stats.length === 0) {
    elClusterStatsGrid.innerHTML = '<p style="color:#9aa4c2;">No clustering data available.</p>';
    return;
  }

  clustering.stats.forEach((stat) => {
    const card = document.createElement('div');
    card.className = 'cluster-card';
    card.innerHTML = `
      <h4>${stat.label} <span class="cluster-badge cluster-${stat.clusterId}">Cluster ${stat.clusterId}</span></h4>
      <div>Vehicles: ${stat.count}</div>
      <div>Avg Price: ${formatINR(stat.avgPrice)}</div>
      <div>Avg Mileage: ${formatNumber(stat.avgMileage)} km</div>
      <div>Avg Engine Size: ${stat.avgEngineSize} L</div>
      <div>Avg Age: ${stat.avgAge} yrs</div>
    `;
    elClusterStatsGrid.appendChild(card);
  });
}

// -------------------------------------------------------------
// Cluster Scatter Plot  (km on X, ₹ on Y)
// -------------------------------------------------------------
function renderClusterScatter(vehicles, clustering) {
  const ctx = document.getElementById('clusterScatterChart');
  destroyChart('clusterScatter');

  if (!clustering.clusters || clustering.clusters.length === 0) return;

  const displayedIds = new Set(vehicles.map((v) => v.id));
  const colors    = ['#4f8cff', '#34d399', '#fbbf24', '#f472b6', '#a78bfa'];
  const labelMap  = {};
  clustering.stats.forEach((s) => { labelMap[s.clusterId] = s.label; });

  const datasetsMap = {};
  clustering.clusters.forEach((v) => {
    if (!displayedIds.has(v.id)) return;
    if (!datasetsMap[v.clusterId]) datasetsMap[v.clusterId] = [];
    datasetsMap[v.clusterId].push({ x: v.mileage, y: v.price });
  });

  const datasets = Object.keys(datasetsMap).map((clusterId) => ({
    label: `${labelMap[clusterId] || 'Cluster'} (${clusterId})`,
    data: datasetsMap[clusterId],
    backgroundColor: colors[clusterId % colors.length]
  }));

  charts.clusterScatter = new Chart(ctx, {
    type: 'scatter',
    data: { datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom', labels: { color: '#e8ecf7' } } },
      scales: {
        x: {
          title: { display: true, text: 'Mileage (km)', color: '#9aa4c2' },
          ticks: { color: '#9aa4c2' },
          grid: { color: '#2c3554' }
        },
        y: {
          title: { display: true, text: 'Price (₹)', color: '#9aa4c2' },
          ticks: {
            color: '#9aa4c2',
            callback: (val) => '₹' + formatNumber(val)
          },
          grid: { color: '#2c3554' }
        }
      }
    }
  });
}

// -------------------------------------------------------------
// Vehicle Table  (₹ + km)
// -------------------------------------------------------------
function renderVehicleTable(vehicles, clustering) {
  elVehicleTableBody.innerHTML = '';

  const clusterMap = {};
  if (clustering.clusters) {
    clustering.clusters.forEach((c) => {
      clusterMap[c.id] = { clusterId: c.clusterId, label: c.clusterLabel };
    });
  }

  const rows = vehicles.slice(0, 200);

  rows.forEach((v) => {
    const tr = document.createElement('tr');
    const clusterInfo = clusterMap[v.id];
    const clusterCell = clusterInfo
      ? `<span class="cluster-badge cluster-${clusterInfo.clusterId}">${clusterInfo.label}</span>`
      : '-';

    tr.innerHTML = `
      <td>${v.brand}</td>
      <td>${v.model}</td>
      <td>${v.fuelType}</td>
      <td>${v.year}</td>
      <td>${v.age}</td>
      <td>${formatINR(v.price)}</td>
      <td>${formatNumber(v.mileage)} km</td>
      <td>${v.engineSize} L</td>
      <td>${clusterCell}</td>
    `;
    elVehicleTableBody.appendChild(tr);
  });

  if (vehicles.length === 0) {
    elVehicleTableBody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#9aa4c2;">No vehicles match the current filters.</td></tr>';
  }
}
