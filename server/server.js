// =============================================================
// server.js
// =============================================================

const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const { fetchVehicleData } = require('./api');
const { runKMeans } = require('./clustering');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const FETCH_INTERVAL_MS = 30 * 1000;

let vehicleData = [];
let clusterResult = { clusters: [], stats: [], k: 0 };
let lastUpdated = null;

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

/**
 * Computes summary analytics.
 * price in INR, mileage in km.
 */
function computeAnalytics(data) {
  const total = data.length;
  if (total === 0) {
    return {
      totalVehicles: 0,
      avgPrice: 0,
      avgMileage: 0,
      avgEngineSize: 0,
      fuelDistribution: {},
      ageDistribution: {}
    };
  }

  const sum = (key) => data.reduce((acc, v) => acc + v[key], 0);

  const fuelDistribution = {};
  data.forEach((v) => {
    fuelDistribution[v.fuelType] = (fuelDistribution[v.fuelType] || 0) + 1;
  });

  const ageBins = { '0-2': 0, '3-5': 0, '6-10': 0, '11-15': 0, '16+': 0 };
  data.forEach((v) => {
    const age = v.age;
    if (age <= 2) ageBins['0-2']++;
    else if (age <= 5) ageBins['3-5']++;
    else if (age <= 10) ageBins['6-10']++;
    else if (age <= 15) ageBins['11-15']++;
    else ageBins['16+']++;
  });

  return {
    totalVehicles: total,
    avgPrice: Math.round(sum('price') / total),       // INR
    avgMileage: Math.round(sum('mileage') / total),   // km
    avgEngineSize: parseFloat((sum('engineSize') / total).toFixed(2)),
    fuelDistribution,
    ageDistribution: ageBins
  };
}

async function refreshData() {
  try {
    const newData = await fetchVehicleData(60);
    vehicleData = newData;
    lastUpdated = new Date().toISOString();

    clusterResult = runKMeans(vehicleData);
    const analytics = computeAnalytics(vehicleData);

    io.emit('dataUpdate', {
      vehicles: vehicleData,
      analytics,
      clustering: clusterResult,
      lastUpdated
    });

    console.log(`[${lastUpdated}] Data refreshed: ${vehicleData.length} vehicles, ${clusterResult.k} clusters`);
  } catch (err) {
    console.error('Error refreshing vehicle data:', err.message);
  }
}

app.get('/api/vehicles', (req, res) => {
  const { brand, fuelType, minPrice, maxPrice, minMileage, maxMileage } = req.query;
  let filtered = [...vehicleData];
  if (brand) filtered = filtered.filter((v) => v.brand.toLowerCase() === brand.toLowerCase());
  if (fuelType) filtered = filtered.filter((v) => v.fuelType.toLowerCase() === fuelType.toLowerCase());
  if (minPrice) filtered = filtered.filter((v) => v.price >= Number(minPrice));
  if (maxPrice) filtered = filtered.filter((v) => v.price <= Number(maxPrice));
  if (minMileage) filtered = filtered.filter((v) => v.mileage >= Number(minMileage));
  if (maxMileage) filtered = filtered.filter((v) => v.mileage <= Number(maxMileage));
  res.json({ count: filtered.length, vehicles: filtered });
});

app.get('/api/analytics', (req, res) => {
  const { brand, fuelType, minPrice, maxPrice, minMileage, maxMileage } = req.query;
  let filtered = [...vehicleData];
  if (brand) filtered = filtered.filter((v) => v.brand.toLowerCase() === brand.toLowerCase());
  if (fuelType) filtered = filtered.filter((v) => v.fuelType.toLowerCase() === fuelType.toLowerCase());
  if (minPrice) filtered = filtered.filter((v) => v.price >= Number(minPrice));
  if (maxPrice) filtered = filtered.filter((v) => v.price <= Number(maxPrice));
  if (minMileage) filtered = filtered.filter((v) => v.mileage >= Number(minMileage));
  if (maxMileage) filtered = filtered.filter((v) => v.mileage <= Number(maxMileage));
  res.json(computeAnalytics(filtered));
});

app.get('/api/clusters', (req, res) => {
  res.json(clusterResult);
});

app.get('/api/brands', (req, res) => {
  const brands = [...new Set(vehicleData.map((v) => v.brand))].sort();
  res.json(brands);
});

app.post('/api/refresh', async (req, res) => {
  await refreshData();
  res.json({ message: 'Data refreshed', lastUpdated });
});

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.emit('dataUpdate', {
    vehicles: vehicleData,
    analytics: computeAnalytics(vehicleData),
    clustering: clusterResult,
    lastUpdated
  });
  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

refreshData();
setInterval(refreshData, FETCH_INTERVAL_MS);

server.listen(PORT, () => {
  console.log(`Car Analytics Dashboard server running on http://localhost:${PORT}`);
});