// =============================================================
// clustering.js
// -------------------------------------------------------------
// K-Means clustering on vehicle data using 4 numeric features:
//   [price (INR), mileage (km), engineSize, age]
// =============================================================

const FEATURES = ['price', 'mileage', 'engineSize', 'age'];
const NUM_CLUSTERS = 3;
const MAX_ITERATIONS = 50;

function computeFeatureRanges(vehicles) {
  const ranges = {};
  FEATURES.forEach((f) => {
    const values = vehicles.map((v) => v[f]);
    ranges[f] = { min: Math.min(...values), max: Math.max(...values) };
  });
  return ranges;
}

function normalizeVehicle(vehicle, ranges) {
  return FEATURES.map((f) => {
    const { min, max } = ranges[f];
    if (max === min) return 0;
    return (vehicle[f] - min) / (max - min);
  });
}

function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += (a[i] - b[i]) ** 2;
  }
  return Math.sqrt(sum);
}

function initializeCentroids(data, k) {
  const shuffled = [...data].sort(() => 0.5 - Math.random());
  return shuffled.slice(0, k).map((point) => [...point]);
}

function assignClusters(data, centroids) {
  return data.map((point) => {
    let minDist = Infinity;
    let clusterIndex = 0;
    centroids.forEach((centroid, idx) => {
      const dist = euclideanDistance(point, centroid);
      if (dist < minDist) {
        minDist = dist;
        clusterIndex = idx;
      }
    });
    return clusterIndex;
  });
}

function recomputeCentroids(data, assignments, k, dims) {
  const sums = Array.from({ length: k }, () => new Array(dims).fill(0));
  const counts = new Array(k).fill(0);

  data.forEach((point, i) => {
    const cluster = assignments[i];
    counts[cluster]++;
    for (let d = 0; d < dims; d++) {
      sums[cluster][d] += point[d];
    }
  });

  return sums.map((sum, idx) => {
    if (counts[idx] === 0) {
      return [...data[Math.floor(Math.random() * data.length)]];
    }
    return sum.map((s) => s / counts[idx]);
  });
}

function kMeans(data, k, maxIterations) {
  if (data.length === 0) {
    return { assignments: [], centroids: [] };
  }
  const effectiveK = Math.min(k, data.length);
  let centroids = initializeCentroids(data, effectiveK);
  let assignments = new Array(data.length).fill(-1);

  for (let iter = 0; iter < maxIterations; iter++) {
    const newAssignments = assignClusters(data, centroids);
    const changed = newAssignments.some((a, i) => a !== assignments[i]);
    assignments = newAssignments;
    if (!changed && iter > 0) break;
    centroids = recomputeCentroids(data, assignments, effectiveK, data[0].length);
  }

  return { assignments, centroids };
}

function runKMeans(vehicles, k = NUM_CLUSTERS, maxIterations = MAX_ITERATIONS) {
  if (!vehicles || vehicles.length === 0) {
    return { clusters: [], centroids: [], stats: [] };
  }

  const ranges = computeFeatureRanges(vehicles);
  const normalizedData = vehicles.map((v) => normalizeVehicle(v, ranges));

  const { assignments, centroids } = kMeans(normalizedData, k, maxIterations);

  const clusteredVehicles = vehicles.map((v, i) => ({
    ...v,
    clusterId: assignments[i]
  }));

  const effectiveK = centroids.length;
  const stats = [];
  for (let c = 0; c < effectiveK; c++) {
    const members = clusteredVehicles.filter((v) => v.clusterId === c);
    if (members.length === 0) {
      stats.push({ clusterId: c, count: 0, avgPrice: 0, avgMileage: 0, avgEngineSize: 0, avgAge: 0, label: 'Empty' });
      continue;
    }
    const avg = (key) => members.reduce((sum, v) => sum + v[key], 0) / members.length;

    stats.push({
      clusterId: c,
      count: members.length,
      avgPrice: Math.round(avg('price')),       // INR
      avgMileage: Math.round(avg('mileage')),   // km
      avgEngineSize: parseFloat(avg('engineSize').toFixed(2)),
      avgAge: parseFloat(avg('age').toFixed(1))
    });
  }

  const sortedByPrice = [...stats].filter((s) => s.count > 0).sort((a, b) => a.avgPrice - b.avgPrice);
  const labelNames = ['Budget', 'Mid-range', 'Premium', 'Luxury', 'Ultra-Luxury'];
  sortedByPrice.forEach((s, idx) => {
    const target = stats.find((st) => st.clusterId === s.clusterId);
    target.label = labelNames[idx] || `Segment ${idx + 1}`;
  });

  const labelMap = {};
  stats.forEach((s) => { labelMap[s.clusterId] = s.label; });
  clusteredVehicles.forEach((v) => { v.clusterLabel = labelMap[v.clusterId] || 'Unknown'; });

  return { clusters: clusteredVehicles, stats, k: effectiveK };
}

module.exports = { runKMeans };
