// =============================================================
// api.js
// -------------------------------------------------------------
// Prices in INR (₹), mileage in kilometers.
// USD_TO_INR conversion rate: 1 USD = 83.5 INR (approx)
// Miles to KM: 1 mile = 1.60934 km
// =============================================================

const BRANDS = [
  'Toyota', 'Honda', 'Ford', 'BMW', 'Mercedes', 'Audi',
  'Volkswagen', 'Hyundai', 'Kia', 'Nissan', 'Chevrolet', 'Tesla'
];

const FUEL_TYPES = ['Petrol', 'Diesel', 'Electric', 'Hybrid'];

const USD_TO_INR = 83.5;
const MILES_TO_KM = 1.60934;

function randRange(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(randRange(min, max + 1));
}

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Generates a single random vehicle record.
 * Fields:
 *  - price: in INR (₹)
 *  - mileage: in kilometers
 */
function generateVehicle(idSeed) {
  const currentYear = new Date().getFullYear();
  const year = randInt(currentYear - 15, currentYear);
  const age = currentYear - year;
  const fuelType = pick(FUEL_TYPES);
  const brand = pick(BRANDS);

  let engineSize;
  if (fuelType === 'Electric') {
    engineSize = parseFloat(randRange(0.5, 2.0).toFixed(1));
  } else {
    engineSize = parseFloat(randRange(1.0, 5.0).toFixed(1));
  }

  // Mileage in km (originally ~0-15000 miles/year * age, converted to km)
  const mileageKm = Math.round(
    (randRange(0, 15000) * age + randRange(0, 5000)) * MILES_TO_KM
  );

  // Price: computed in USD then converted to INR
  const luxuryBrands = ['BMW', 'Mercedes', 'Audi', 'Tesla'];
  const basePriceUSD = luxuryBrands.includes(brand)
    ? randRange(35000, 90000)
    : randRange(12000, 45000);
  const depreciationUSD = age * randRange(800, 2500) + (mileageKm / MILES_TO_KM) * 0.03;
  const priceUSD = Math.max(2000, Math.round(basePriceUSD - depreciationUSD));
  const priceINR = Math.round(priceUSD * USD_TO_INR);

  return {
    id: idSeed,
    brand,
    model: `${brand}-${randInt(100, 999)}`,
    fuelType,
    year,
    age,
    price: priceINR,       // ₹ INR
    mileage: mileageKm,    // km
    engineSize
  };
}

/**
 * Simulates fetching a fresh batch of vehicle data from a public API.
 * Returns a Promise that resolves to an array of vehicle objects.
 */
function fetchVehicleData(count = 60) {
  return new Promise((resolve) => {
    setTimeout(() => {
      const vehicles = [];
      for (let i = 0; i < count; i++) {
        vehicles.push(generateVehicle(`v_${Date.now()}_${i}`));
      }
      resolve(vehicles);
    }, 200);
  });
}

module.exports = { fetchVehicleData };
