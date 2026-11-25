// UI Elements
const statusMessage = document.getElementById("statusMessage");
const statusDot = document.getElementById("statusDot");
const instructionTip = document.getElementById("instructionTip");
const distanceCard = document.getElementById("distanceCard");
const travelTimeVal = document.getElementById("travelTimeVal");
const etaVal = document.getElementById("etaVal");
const distanceVal = document.getElementById("distanceVal");
const speedVal = document.getElementById("speedVal");
const distanceTypeLabel = document.getElementById("distanceTypeLabel");
const cardVehicleTitle = document.getElementById("cardVehicleTitle");
const btnModeCurrent = document.getElementById("btnModeCurrent");
const btnModeTwoPoints = document.getElementById("btnModeTwoPoints");

// Search Elements
const searchInput = document.getElementById("searchInput");
const searchClearBtn = document.getElementById("searchClearBtn");
const searchResultsList = document.getElementById("searchResultsList");

// Simulation Elements
const btnSimToggle = document.getElementById("btnSimToggle");
const simProgressFill = document.getElementById("simProgressFill");
const simSpeedLive = document.getElementById("simSpeedLive");
const simRemainingLive = document.getElementById("simRemainingLive");
const simProgressPercent = document.getElementById("simProgressPercent");

function updateStatus(msg, state = "loading") {
  if (statusMessage) statusMessage.textContent = msg;
  if (statusDot) {
    statusDot.className = "status-dot";
    if (state === "active") statusDot.classList.add("active");
    if (state === "error") statusDot.classList.add("error");
  }
}

function showTip(text) {
  if (instructionTip) {
    if (text) {
      instructionTip.innerHTML = text;
      instructionTip.style.display = "block";
    } else {
      instructionTip.style.display = "none";
    }
  }
}

// 1. Initialize Map
const defaultCenter = [6.9271, 79.8612]; // Sri Lanka
const map = L.map("map").setView(defaultCenter, 13);

// Base Map Layers (Esri Streets, Satellite, OSM)
const streetsLayer = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
  {
    attribution: "Tiles &copy; Esri &mdash; DeLorme, NAVTEQ",
    maxZoom: 19,
  }
).addTo(map);

const satelliteLayer = L.tileLayer(
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
  {
    attribution: "Tiles &copy; Esri, Earthstar Geographics",
    maxZoom: 19,
  }
);

const osmLayer = L.tileLayer(
  "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  {
    attribution: "&copy; OpenStreetMap contributors",
    maxZoom: 19,
  }
);

L.control.layers(
  { "Street Map": streetsLayer, "Satellite": satelliteLayer, "OpenStreetMap": osmLayer },
  null,
  { position: "bottomright" }
).addTo(map);

// 2. User Live Location State
let userLocation = null;
let userMarker = null;
let accuracyCircle = null;
let isFirstLocation = true;

// Icon Creators
function createPinIcon(label, bgClass) {
  return L.divIcon({
    html: `<div class="point-pin ${bgClass}">${label}</div>`,
    className: "",
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

function createVehicleMarkerIcon(iconClass, bgClass = "#2563eb", heading = 0) {
  return L.divIcon({
    html: `<div class="vehicle-live-marker" style="background:${bgClass}; transform: rotate(${heading}deg);"><i class="${iconClass}"></i></div>`,
    className: "",
    iconSize: [42, 42],
    iconAnchor: [21, 21],
  });
}

// 3. Vehicles Configuration
let selectedVehicle = "car";

const vehicleProfiles = {
  car: {
    name: "Car",
    avgSpeedKmh: 55,
    icon: "fa-solid fa-car",
    type: "road",
    color: "#2563eb",
    weight: 5,
    dash: null,
  },
  van: {
    name: "Van",
    avgSpeedKmh: 48,
    icon: "fa-solid fa-van-shuttle",
    type: "road",
    color: "#0284c7",
    weight: 5,
    dash: null,
  },
  bus: {
    name: "Bus",
    avgSpeedKmh: 32,
    icon: "fa-solid fa-bus",
    fixedDelayMins: 5,
    type: "road",
    color: "#d97706",
    weight: 5,
    dash: null,
  },
  bicycle: {
    name: "Bicycle",
    avgSpeedKmh: 16,
    icon: "fa-solid fa-bicycle",
    type: "road",
    color: "#059669",
    weight: 4,
    dash: null,
  },
  foot: {
    name: "Foot",
    avgSpeedKmh: 4.8,
    icon: "fa-solid fa-person-walking",
    type: "road",
    color: "#10b981",
    weight: 4,
    dash: "6, 8",
  },
  train: {
    name: "Train",
    avgSpeedKmh: 75,
    icon: "fa-solid fa-train",
    fixedDelayMins: 10,
    distanceMultiplier: 1.15,
    type: "rail",
    color: "#dc2626",
    weight: 5,
    dash: "12, 6",
  },
  helicopter: {
    name: "Helicopter",
    avgSpeedKmh: 220,
    icon: "fa-solid fa-helicopter",
    fixedDelayMins: 6,
    type: "flight",
    color: "#eab308",
    weight: 4,
    dash: "8, 6",
  },
  plane: {
    name: "Plane",
    avgSpeedKmh: 800,
    icon: "fa-solid fa-plane-departure",
    fixedDelayMins: 30,
    type: "flight",
    color: "#8b5cf6",
    weight: 4,
    dash: "10, 6",
  },
};

// 4. Vehicle Selection Handler
function selectVehicle(vehicleKey) {
  selectedVehicle = vehicleKey;

  document.querySelectorAll(".vehicle-pill").forEach((btn) => {
    btn.classList.remove("active");
    if (btn.getAttribute("onclick")?.includes(`'${vehicleKey}'`)) {
      btn.classList.add("active");
    }
  });

  const profile = vehicleProfiles[vehicleKey] || vehicleProfiles.car;
  if (cardVehicleTitle) {
    cardVehicleTitle.innerHTML = `<i class="${profile.icon}"></i> ${profile.name} Trip Details`;
  }

  if (pointA && pointB) {
    updateVehicleMetricsAndRoute();
  }
}

// 5. Distance Measurement State & Cached Route
let currentMode = "current_to_place"; // Default to From My Location
let pointA = null;
let pointB = null;
let markerA = null;
let markerB = null;
let routePolyline = null;
let activeRouteCoordinates = [];
let cachedRoadGeometry = null;
let cachedRoadDistanceMeters = null;
let cachedDirectDistanceMeters = null;

// Initialize mode button highlight
btnModeCurrent.classList.add("active");

function setMode(mode) {
  if (currentMode === mode) {
    clearMeasurement();
    return;
  }

  currentMode = mode;
  btnModeCurrent.classList.toggle("active", mode === "current_to_place");
  btnModeTwoPoints.classList.toggle("active", mode === "two_places");

  resetPointsOnly();

  if (mode === "current_to_place") {
    if (!userLocation) {
      showTip("Finding your GPS location... Make sure location is allowed.");
      findUserLocation();
      return;
    }
    pointA = [userLocation.lat, userLocation.lng];
    createMarkerA(pointA, "Your Location");
    showTip("👉 <strong>Search a city/address above</strong> or <strong>click on the map</strong>!");
  } else if (mode === "two_places") {
    showTip("👉 <strong>Search or click on the map</strong> for Point A (Start)!");
  }
}

function resetPointsOnly() {
  stopSimulation();
  if (markerA) { map.removeLayer(markerA); markerA = null; }
  if (markerB) { map.removeLayer(markerB); markerB = null; }
  if (routePolyline) { map.removeLayer(routePolyline); routePolyline = null; }
  if (simMarker) { map.removeLayer(simMarker); simMarker = null; }
  pointA = null;
  pointB = null;
  activeRouteCoordinates = [];
  cachedRoadGeometry = null;
  cachedRoadDistanceMeters = null;
  cachedDirectDistanceMeters = null;
  if (distanceCard) distanceCard.style.display = "none";
}

function clearMeasurement() {
  resetPointsOnly();
  currentMode = "current_to_place";
  btnModeCurrent.classList.add("active");
  btnModeTwoPoints.classList.remove("active");
  clearSearch();
  showTip("");
}

// Map Click Listener
map.on("click", (e) => {
  const clickedLatLng = [e.latlng.lat, e.latlng.lng];

  if (currentMode === "current_to_place") {
    if (!userLocation) {
      alert("Please wait for your current location to be detected first, or click 'Me'.");
      return;
    }
    pointA = [userLocation.lat, userLocation.lng];
    pointB = clickedLatLng;

    createMarkerA(pointA, "Your Location");
    createMarkerB(pointB, "Destination");
    fetchAndDisplayRoute(pointA, pointB);
    showTip("Distance calculated! Click <strong>Start Trip</strong> below to watch vehicle!");
  } else if (currentMode === "two_places") {
    if (!pointA) {
      pointA = clickedLatLng;
      createMarkerA(pointA, "Point A (Start)");
      showTip("👉 Now <strong>click or search</strong> for Point B (End)!");
    } else if (!pointB) {
      pointB = clickedLatLng;
      createMarkerB(pointB, "Point B (Destination)");
      fetchAndDisplayRoute(pointA, pointB);
      showTip("Distance calculated! Click <strong>Start Trip</strong> below to watch vehicle!");
    } else {
      resetPointsOnly();
      pointA = clickedLatLng;
      createMarkerA(pointA, "Point A (Start)");
      showTip("Point A set. 👉 Click second place for Point B!");
    }
  }
});

function createMarkerA(latlng, title) {
  if (markerA) map.removeLayer(markerA);
  markerA = L.marker(latlng, {
    icon: createPinIcon("A", "pin-a"),
    draggable: true,
  }).addTo(map).bindPopup(`<b>${title}</b><br>${latlng[0].toFixed(4)}, ${latlng[1].toFixed(4)}`);

  markerA.on("dragend", (ev) => {
    pointA = [ev.target.getLatLng().lat, ev.target.getLatLng().lng];
    if (pointB) fetchAndDisplayRoute(pointA, pointB);
  });
}

function createMarkerB(latlng, title) {
  if (markerB) map.removeLayer(markerB);
  markerB = L.marker(latlng, {
    icon: createPinIcon("B", "pin-b"),
    draggable: true,
  }).addTo(map).bindPopup(`<b>${title}</b><br>${latlng[0].toFixed(4)}, ${latlng[1].toFixed(4)}`);

  markerB.on("dragend", (ev) => {
    pointB = [ev.target.getLatLng().lat, ev.target.getLatLng().lng];
    if (pointA) fetchAndDisplayRoute(pointA, pointB);
  });
}

// 6. Fetch Route Geometry & Calculate Distances
async function fetchAndDisplayRoute(pA, pB) {
  const latLngA = L.latLng(pA[0], pA[1]);
  const latLngB = L.latLng(pB[0], pB[1]);
  cachedDirectDistanceMeters = latLngA.distanceTo(latLngB);

  travelTimeVal.textContent = "Calculating...";
  distanceVal.textContent = "Calculating...";
  if (distanceCard) distanceCard.style.display = "flex";

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${pA[1]},${pA[0]};${pB[1]},${pB[0]}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();

    if (data.code === "Ok" && data.routes && data.routes.length > 0) {
      const route = data.routes[0];
      cachedRoadDistanceMeters = route.distance;
      cachedRoadGeometry = route.geometry.coordinates.map((c) => [c[1], c[0]]);
    } else {
      cachedRoadDistanceMeters = cachedDirectDistanceMeters * 1.25;
      cachedRoadGeometry = [pA, pB];
    }
  } catch (err) {
    console.warn("OSRM routing unavailable:", err);
    cachedRoadDistanceMeters = cachedDirectDistanceMeters * 1.25;
    cachedRoadGeometry = [pA, pB];
  }

  updateVehicleMetricsAndRoute();
}

function updateVehicleMetricsAndRoute() {
  if (!pointA || !pointB) return;

  const profile = vehicleProfiles[selectedVehicle] || vehicleProfiles.car;
  let finalDistanceMeters = 0;
  let lineCoords = [];

  if (profile.type === "flight") {
    finalDistanceMeters = cachedDirectDistanceMeters;
    lineCoords = generateFlightArc(pointA, pointB);
    distanceTypeLabel.innerHTML = `<i class="fa-solid fa-plane"></i> Flight Distance`;
  } else if (profile.type === "rail") {
    finalDistanceMeters = cachedDirectDistanceMeters * (profile.distanceMultiplier || 1.15);
    lineCoords = [pointA, pointB];
    distanceTypeLabel.innerHTML = `<i class="fa-solid fa-train"></i> Rail Distance`;
  } else {
    finalDistanceMeters = cachedRoadDistanceMeters || cachedDirectDistanceMeters * 1.25;
    lineCoords = cachedRoadGeometry || [pointA, pointB];
    distanceTypeLabel.innerHTML = `<i class="fa-solid fa-road"></i> Road Distance`;
  }

  activeRouteCoordinates = lineCoords;

  const speedMetersPerSec = (profile.avgSpeedKmh * 1000) / 3600;
  let totalSeconds = finalDistanceMeters / speedMetersPerSec;

  if (profile.fixedDelayMins) {
    totalSeconds += profile.fixedDelayMins * 60;
  }

  const formattedDistance =
    finalDistanceMeters >= 1000
      ? `${(finalDistanceMeters / 1000).toFixed(2)} km`
      : `${Math.round(finalDistanceMeters)} m`;
  distanceVal.textContent = formattedDistance;

  travelTimeVal.textContent = formatDuration(totalSeconds);
  speedVal.textContent = `Avg Speed: ~${profile.avgSpeedKmh} km/h`;

  const arrivalDate = new Date(Date.now() + totalSeconds * 1000);
  etaVal.textContent = `ETA: Arrive by ${arrivalDate.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;

  drawRouteLine(lineCoords, profile);
  resetSimulation();
}

function generateFlightArc(p1, p2) {
  const points = [];
  const numSteps = 50;
  const midLat = (p1[0] + p2[0]) / 2;
  const midLng = (p1[1] + p2[1]) / 2;
  const dLat = p2[0] - p1[0];
  const dLng = p2[1] - p1[1];
  const controlLat = midLat - dLng * 0.15;
  const controlLng = midLng + dLat * 0.15;

  for (let i = 0; i <= numSteps; i++) {
    const t = i / numSteps;
    const lat = (1 - t) * (1 - t) * p1[0] + 2 * (1 - t) * t * controlLat + t * t * p2[0];
    const lng = (1 - t) * (1 - t) * p1[1] + 2 * (1 - t) * t * controlLng + t * t * p2[1];
    points.push([lat, lng]);
  }
  return points;
}

function drawRouteLine(coords, profile) {
  if (routePolyline) map.removeLayer(routePolyline);

  routePolyline = L.polyline(coords, {
    color: profile.color || "#2563eb",
    weight: profile.weight || 5,
    opacity: 0.9,
    dashArray: profile.dash || null,
    lineJoin: "round",
  }).addTo(map);

  map.fitBounds(routePolyline.getBounds(), { padding: [80, 80] });
}

function formatDuration(seconds) {
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 60) {
    return `~${Math.max(1, totalMins)} min${totalMins > 1 ? "s" : ""}`;
  }
  const hours = Math.floor(totalMins / 60);
  const remainingMins = totalMins % 60;
  if (remainingMins === 0) {
    return `~${hours} hr${hours > 1 ? "s" : ""}`;
  }
  return `~${hours}h ${remainingMins}m`;
}

// ==========================================
// 7. ROBUST PLACE SEARCH (Open-Meteo with CORS + Coordinates Parser)
// ==========================================
let searchDebounceTimer = null;

searchInput.addEventListener("input", (e) => {
  const query = e.target.value.trim();
  searchClearBtn.style.display = query.length > 0 ? "block" : "none";

  clearTimeout(searchDebounceTimer);
  if (query.length < 2) {
    searchResultsList.style.display = "none";
    searchResultsList.innerHTML = "";
    return;
  }

  searchDebounceTimer = setTimeout(() => {
    executePlaceSearch(query);
  }, 200);
});

async function executePlaceSearch(query) {
  // Check if query is latitude, longitude (e.g. "6.9271, 79.8612")
  const coordMatch = query.match(/^([-+]?[0-9]*\.?[0-9]+)\s*,\s*([-+]?[0-9]*\.?[0-9]+)$/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    renderSearchResults([
      {
        name: `Coordinates: ${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        sub: "Custom Map Coordinates",
        lat,
        lng,
      },
    ]);
    return;
  }

  try {
    const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
    const res = await fetch(url);
    const data = await res.json();

    if (data && data.results && data.results.length > 0) {
      const items = data.results.map((r) => {
        const sub = [r.admin1, r.country].filter(Boolean).join(", ");
        return {
          name: r.name,
          sub: sub || r.country || "Location",
          lat: r.latitude,
          lng: r.longitude,
        };
      });
      renderSearchResults(items);
    } else {
      searchResultsList.innerHTML = `<div style="padding:12px 16px; font-size:0.85rem; color:#64748b;">No matching places found. Try another city name.</div>`;
      searchResultsList.style.display = "block";
    }
  } catch (err) {
    console.error("Geocoding fetch error:", err);
    searchResultsList.innerHTML = `<div style="padding:12px 16px; font-size:0.85rem; color:#ef4444;">Search error. Check your connection.</div>`;
    searchResultsList.style.display = "block";
  }
}

function renderSearchResults(items) {
  searchResultsList.innerHTML = "";

  items.forEach((item) => {
    const div = document.createElement("div");
    div.className = "search-item";
    div.innerHTML = `
      <i class="fa-solid fa-location-dot"></i>
      <div class="search-item-info">
        <div class="search-item-title">${escapeHtml(item.name)}</div>
        <div class="search-item-sub">${escapeHtml(item.sub)}</div>
      </div>
    `;

    div.addEventListener("click", () => {
      onSelectSearchedPlace([item.lat, item.lng], item.name);
    });

    searchResultsList.appendChild(div);
  });

  searchResultsList.style.display = "block";
}

function onSelectSearchedPlace(latlng, placeName) {
  searchResultsList.style.display = "none";
  searchInput.value = placeName;

  if (currentMode === "current_to_place") {
    if (!userLocation) {
      findUserLocation();
    }
    // If userLocation not yet acquired, default to Sri Lanka center or wait
    const startPt = userLocation ? [userLocation.lat, userLocation.lng] : defaultCenter;
    pointA = startPt;
    pointB = latlng;

    createMarkerA(pointA, userLocation ? "Your Location" : "Start Location");
    createMarkerB(pointB, placeName);
    fetchAndDisplayRoute(pointA, pointB);
    showTip(`Route set to <strong>${escapeHtml(placeName)}</strong>! Click <strong>Start Trip</strong> below.`);
  } else if (currentMode === "two_places") {
    if (!pointA) {
      pointA = latlng;
      createMarkerA(pointA, placeName);
      showTip(`Point A set to <strong>${escapeHtml(placeName)}</strong>. 👉 Search or click for Point B!`);
      map.setView(latlng, 14);
    } else {
      pointB = latlng;
      createMarkerB(pointB, placeName);
      fetchAndDisplayRoute(pointA, pointB);
      showTip(`Route calculated to <strong>${escapeHtml(placeName)}</strong>! Click <strong>Start Trip</strong>.`);
    }
  }
}

function clearSearch() {
  searchInput.value = "";
  searchClearBtn.style.display = "none";
  searchResultsList.style.display = "none";
}

document.addEventListener("click", (e) => {
  if (!e.target.closest(".search-container")) {
    searchResultsList.style.display = "none";
  }
});

function escapeHtml(str) {
  return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// ==========================================
// 8. LIVE VEHICLE TRIP SIMULATION (Uber Style Animation)
// ==========================================
let simMarker = null;
let isSimulating = false;
let simProgress = 0;
let simSpeedMultiplier = 1;
let animationFrameId = null;
let lastTimestamp = null;

function setSpeedMultiplier(mult, btn) {
  simSpeedMultiplier = mult;
  document.querySelectorAll(".speed-multiplier-btn").forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
}

function toggleSimulation() {
  if (!activeRouteCoordinates || activeRouteCoordinates.length < 2) {
    alert("Please search or select a destination first.");
    return;
  }

  if (isSimulating) {
    pauseSimulation();
  } else {
    startSimulation();
  }
}

function startSimulation() {
  isSimulating = true;
  btnSimToggle.innerHTML = `<i class="fa-solid fa-pause"></i> Pause`;
  btnSimToggle.className = "btn-sim btn-sim-pause";

  const profile = vehicleProfiles[selectedVehicle] || vehicleProfiles.car;

  if (!simMarker) {
    const startCoord = activeRouteCoordinates[0];
    simMarker = L.marker(startCoord, {
      icon: createVehicleMarkerIcon(profile.icon, profile.color, 0),
      zIndexOffset: 1000,
    }).addTo(map);
  }

  lastTimestamp = performance.now();
  animationFrameId = requestAnimationFrame(animateStep);
}

function pauseSimulation() {
  isSimulating = false;
  btnSimToggle.innerHTML = `<i class="fa-solid fa-play"></i> Resume`;
  btnSimToggle.className = "btn-sim btn-sim-play";
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
}

function stopSimulation() {
  isSimulating = false;
  if (animationFrameId) cancelAnimationFrame(animationFrameId);
  if (simMarker) {
    map.removeLayer(simMarker);
    simMarker = null;
  }
  simProgress = 0;
  if (simProgressFill) simProgressFill.style.width = "0%";
  if (simProgressPercent) simProgressPercent.textContent = "0%";
  if (btnSimToggle) {
    btnSimToggle.innerHTML = `<i class="fa-solid fa-play"></i> Start Trip`;
    btnSimToggle.className = "btn-sim btn-sim-play";
  }
  if (simSpeedLive) simSpeedLive.innerHTML = `<i class="fa-solid fa-gauge-high"></i> Speed: 0 km/h`;
  if (simRemainingLive) simRemainingLive.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> Left: --`;
}

function resetSimulation() {
  stopSimulation();
}

function animateStep(timestamp) {
  if (!isSimulating) return;

  const deltaMs = timestamp - lastTimestamp;
  lastTimestamp = timestamp;

  const profile = vehicleProfiles[selectedVehicle] || vehicleProfiles.car;
  const speedMps = (profile.avgSpeedKmh * 1000) / 3600;
  const totalMeters = cachedRoadDistanceMeters || cachedDirectDistanceMeters || 5000;
  const baseTripSeconds = Math.max(10, totalMeters / speedMps);

  const animDurationSeconds = Math.min(60, Math.max(15, baseTripSeconds * 0.15)) / simSpeedMultiplier;

  simProgress += (deltaMs / 1000) / animDurationSeconds;

  if (simProgress >= 1) {
    simProgress = 1;
    updateSimulationState(1, profile);
    pauseSimulation();
    btnSimToggle.innerHTML = `<i class="fa-solid fa-rotate-right"></i> Restart`;
    btnSimToggle.onclick = () => { resetSimulation(); startSimulation(); };
    simMarker.bindPopup(`<b>🎉 Arrived at destination!</b>`).openPopup();
    return;
  }

  updateSimulationState(simProgress, profile);
  animationFrameId = requestAnimationFrame(animateStep);
}

function updateSimulationState(progress, profile) {
  const coords = activeRouteCoordinates;
  const totalPoints = coords.length;
  const exactIndex = progress * (totalPoints - 1);
  const index = Math.floor(exactIndex);
  const nextIndex = Math.min(index + 1, totalPoints - 1);
  const factor = exactIndex - index;

  const p1 = coords[index];
  const p2 = coords[nextIndex];

  const curLat = p1[0] + (p2[0] - p1[0]) * factor;
  const curLng = p1[1] + (p2[1] - p1[1]) * factor;

  const heading = calculateBearing(p1[0], p1[1], p2[0], p2[1]);

  if (simMarker) {
    simMarker.setLatLng([curLat, curLng]);
    simMarker.setIcon(createVehicleMarkerIcon(profile.icon, profile.color, heading));
  }

  const pct = Math.round(progress * 100);
  simProgressFill.style.width = `${pct}%`;
  simProgressPercent.textContent = `${pct}%`;

  simSpeedLive.innerHTML = `<i class="fa-solid fa-gauge-high"></i> Speed: ${profile.avgSpeedKmh} km/h`;
  const totalMeters = cachedRoadDistanceMeters || cachedDirectDistanceMeters || 5000;
  const remainingMeters = Math.max(0, totalMeters * (1 - progress));
  const remainingStr = remainingMeters >= 1000 
    ? `${(remainingMeters / 1000).toFixed(1)} km left` 
    : `${Math.round(remainingMeters)} m left`;
  simRemainingLive.innerHTML = `<i class="fa-solid fa-hourglass-half"></i> ${remainingStr}`;
}

function calculateBearing(startLat, startLng, destLat, destLng) {
  const startLatRad = (startLat * Math.PI) / 180;
  const startLngRad = (startLng * Math.PI) / 180;
  const destLatRad = (destLat * Math.PI) / 180;
  const destLngRad = (destLng * Math.PI) / 180;

  const y = Math.sin(destLngRad - startLngRad) * Math.cos(destLatRad);
  const x =
    Math.cos(startLatRad) * Math.sin(destLatRad) -
    Math.sin(startLatRad) * Math.cos(destLatRad) * Math.cos(destLngRad - startLngRad);

  let brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

// ==========================================
// 9. LIVE GPS GEOLOCATION
// ==========================================
function findUserLocation() {
  if (!("geolocation" in navigator)) {
    updateStatus("Geolocation is not supported by your browser.", "error");
    return;
  }

  updateStatus("Tracking live location...", "loading");

  navigator.geolocation.watchPosition(
    (position) => {
      const lat = position.coords.latitude;
      const lng = position.coords.longitude;
      const accuracy = position.coords.accuracy;

      userLocation = { lat, lng, accuracy };

      if (!userMarker) {
        userMarker = L.marker([lat, lng]).addTo(map);
        userMarker.bindTooltip(
          `<img src="./assets/logo.png" alt="logo" style="width:5rem;" /><br/><b>You are here!</b>`,
          { permanent: false, direction: "top" }
        );
      } else {
        userMarker.setLatLng([lat, lng]);
      }

      if (!accuracyCircle) {
        accuracyCircle = L.circle([lat, lng], {
          radius: accuracy,
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.15,
          weight: 2,
        }).addTo(map);
      } else {
        accuracyCircle.setLatLng([lat, lng]);
        accuracyCircle.setRadius(accuracy);
      }

      if (isFirstLocation) {
        map.setView([lat, lng], 15);
        isFirstLocation = false;
      }

      if (currentMode === "current_to_place" && pointB && !isSimulating) {
        pointA = [lat, lng];
        createMarkerA(pointA, "Your Location");
        fetchAndDisplayRoute(pointA, pointB);
      }

      updateStatus(`Live Location: ${lat.toFixed(4)}, ${lng.toFixed(4)} (±${Math.round(accuracy)}m)`, "active");
    },
    (error) => {
      console.warn("Geolocation warning:", error.message);
      if (error.code === 1) {
        updateStatus("Location permission denied in browser.", "error");
      } else {
        fallbackToIpLocation();
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 1000 }
  );
}

async function fallbackToIpLocation() {
  try {
    const res = await fetch("https://ipapi.co/json/");
    const data = await res.json();
    if (data && data.latitude && data.longitude) {
      userLocation = { lat: data.latitude, lng: data.longitude, accuracy: 2000 };
      if (!userMarker) {
        userMarker = L.marker([data.latitude, data.longitude]).addTo(map);
      } else {
        userMarker.setLatLng([data.latitude, data.longitude]);
      }
      map.setView([data.latitude, data.longitude], 13);
      updateStatus(`Approx Location: ${data.city}, ${data.country_name}`, "active");
    }
  } catch (err) {
    updateStatus("Could not acquire location.", "error");
  }
}

function centerOnUser() {
  if (userLocation) {
    map.setView([userLocation.lat, userLocation.lng], 16);
    if (userMarker) userMarker.openPopup();
  } else {
    findUserLocation();
  }
}

// Start tracking on load
findUserLocation();
