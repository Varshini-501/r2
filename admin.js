mapboxgl.accessToken = "pk.eyJ1IjoidmFyc2hpbmktNTAxIiwiYSI6ImNtanJ5YTBkODQ3NWYzY3F6MTM2aWw3dXcifQ.8-RbB2q5T3JNbUH1QM4ArQ";




// ===============================
// ADMIN MAP INITIALIZATION
// ===============================
const map = new mapboxgl.Map({
  container: "map",
  style: "mapbox://styles/mapbox/streets-v12",
  center: [78.4867, 17.3850], // Hyderabad
  zoom: 12
});

map.addControl(new mapboxgl.NavigationControl());

// ===============================
// RIDERS DATA MODEL
// ===============================

const riders = [
  {
    id: "Rider-1 (YOU)",
    capacity: 3,
    currentOrders: [],
    coords: [78.4867, 17.3850], // central Hyderabad
    color: "purple",
    marker: null
  },
  {
    id: "Rider-2",
    capacity: 3,
    currentOrders: [],
    coords: [78.4483, 17.4065], // Kukatpally
    color: "blue",
    marker: null
  },
  {
    id: "Rider-3",
    capacity: 3,
    currentOrders: [],
    coords: [78.5046, 17.4435], // Uppal
    color: "green",
    marker: null
  }
];
// ===============================
// ORDERS DATA
// ===============================
let orders = [];
let orderIdCounter = 1;
// ===============================

// ===============================
// ADD RIDERS TO MAP
// ===============================

function addRidersToMap() {
  riders.forEach(rider => {
    const el = document.createElement("div");
    el.style.width = "14px";
    el.style.height = "14px";
    el.style.borderRadius = "50%";
    el.style.background = rider.color;
    el.style.border = "2px solid white";
    el.title = `${rider.id} | Capacity: ${rider.capacity}`;

    rider.marker = new mapboxgl.Marker(el)
      .setLngLat(rider.coords)
      .addTo(map);
  });
}

addRidersToMap();

async function addOrder() {
  const name = document.getElementById("orderName").value;
  const address = document.getElementById("orderAddress").value;
  const priority = document.getElementById("orderPriority").value;

  if (!name || !address) {
    alert("Enter all details");
    return;
  }

  const coords = await geocode(address);

  // Send order to backend
  const res = await fetch("/api/order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name,
      address,
      priority,
      lat: coords[1],
      lng: coords[0]
    })
  });

  const data = await res.json();

  alert(`Order assigned to ${data.driver}`);

  document.getElementById("orderName").value = "";
  document.getElementById("orderAddress").value = "";
}


function assignOrders() {
  // Sort orders by priority
  const priorityRank = { HIGH: 1, MEDIUM: 2, LOW: 3 };
  const sortedOrders = [...orders].sort(
    (a, b) => priorityRank[a.priority] - priorityRank[b.priority]
  );

  sortedOrders.forEach(order => {
    if (order.assignedTo) return;

    // Find available riders (capacity not full)
    const availableRiders = riders.filter(
      r => r.currentOrders.length < r.capacity
    );

    if (availableRiders.length === 0) return;

    // Pick nearest rider (simple distance)
    let bestRider = null;
    let bestDistance = Infinity;

    availableRiders.forEach(rider => {
      const dx = rider.coords[0] - 78.4867;
      const dy = rider.coords[1] - 17.3850;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist < bestDistance) {
        bestDistance = dist;
        bestRider = rider;
      }
    });

    if (bestRider) {
      bestRider.currentOrders.push(order);
      order.assignedTo = bestRider.id;
    }
  });
}
function renderOrders() {
  const div = document.getElementById("ordersList");
  div.innerHTML = "<strong>Orders</strong><br>";

  orders.forEach(o => {
    div.innerHTML += `
      <div style="margin-top:6px">
        #${o.id} | ${o.name} | ${o.priority} <br>
        Assigned: ${o.assignedTo ?? "UNASSIGNED"}
      </div>
    `;
  });
}

// WEATHER CONFIG
// ===============================
const WEATHER_API_KEY = "8b8f57d9763fa35b1eeb6d15251720b0";
const CITY = "Hyderabad";

async function fetchWeather() {
  const url = `https://api.openweathermap.org/data/2.5/weather?q=${CITY}&appid=${WEATHER_API_KEY}&units=metric`;

  const res = await fetch(url);
  const data = await res.json();

  return {
    condition: data.weather[0].main,
    description: data.weather[0].description,
    temp: data.main.temp
  };
}
function getWeatherSpeedFactor(condition) {
  switch (condition) {
    case "Clear":
      return 1.0;
    case "Clouds":
      return 0.9;
    case "Rain":
      return 0.75;
    case "Drizzle":
      return 0.8;
    case "Fog":
    case "Mist":
      return 0.7;
    case "Thunderstorm":
      return 0.6;
    default:
      return 0.85;
  }
}
async function updateWeatherUI() {
  try {
    const weather = await fetchWeather();
    const factor = getWeatherSpeedFactor(weather.condition);

    document.getElementById("weatherBox").innerHTML = `
      🌦 Condition: <b>${weather.condition}</b><br>
      🌡 Temp: ${weather.temp}°C<br>
      🚦 Speed Factor: ${factor}
    `;

    // Save globally for routing later
    window.currentWeatherFactor = factor;

  } catch (err) {
    document.getElementById("weatherBox").innerHTML =
      "Weather unavailable";
  }
}
updateWeatherUI();

async function getRoutes(from, to) {
  const url = `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/` +
    `${from[0]},${from[1]};${to[0]},${to[1]}` +
    `?alternatives=true&geometries=geojson&overview=full` +
    `&access_token=${mapboxgl.accessToken}`;

  const res = await fetch(url);
  const data = await res.json();

  return data.routes || [];
}
async function geocode(place) {
  const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/` +
    `${encodeURIComponent(place)}.json?limit=1&access_token=${mapboxgl.accessToken}`;

  const res = await fetch(url);
  const data = await res.json();

  if (!data.features.length) throw "Location not found";
  return data.features[0].center;
}
function drawRoutes(routes) {
  // Remove old layers
  if (map.getLayer("route-main")) map.removeLayer("route-main");
  if (map.getSource("route-main")) map.removeSource("route-main");

  if (map.getLayer("route-alt")) map.removeLayer("route-alt");
  if (map.getSource("route-alt")) map.removeSource("route-alt");

  // Best route
  map.addSource("route-main", {
    type: "geojson",
    data: {
      type: "Feature",
      geometry: routes[0].geometry
    }
  });

  map.addLayer({
    id: "route-main",
    type: "line",
    source: "route-main",
    paint: {
      "line-color": "#16a34a",
      "line-width": 6
    }
  });

  // Alternatives
  if (routes.length > 1) {
    map.addSource("route-alt", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "MultiLineString",
          coordinates: routes.slice(1).map(r => r.geometry.coordinates)
        }
      }
    });

    map.addLayer({
      id: "route-alt",
      type: "line",
      source: "route-alt",
      paint: {
        "line-color": "#64748b",
        "line-width": 4,
        "line-dasharray": [2, 2]
      }
    });
  }
}
function rankRoutes(routes) {
  const factor = window.currentWeatherFactor || 1;

  return routes
    .map((r, i) => ({
      index: i,
      distance: r.distance,
      duration: r.duration,
      effectiveETA: r.duration / factor
    }))
    .sort((a, b) => a.effectiveETA - b.effectiveETA);
}
async function calculateRoutes() {
  const fromPlace = document.getElementById("routeFrom").value;
  const toPlace = document.getElementById("routeTo").value;

  if (!fromPlace || !toPlace) {
    alert("Enter both locations");
    return;
  }

  try {
    const fromCoords = await geocode(fromPlace);
    const toCoords = await geocode(toPlace);

    map.fitBounds([fromCoords, toCoords], { padding: 80 });

    const routes = await getRoutes(fromCoords, toCoords);

    if (routes.length === 0) {
      alert("No routes found");
      return;
    }

    const ranked = rankRoutes(routes);
    const best = ranked[0];

    drawRoutes([routes[best.index], ...routes.filter((_, i) => i !== best.index)]);
    showRouteResults(ranked);

  } catch (e) {
    alert("Routing failed");
  }
}
function showRouteResults(ranked) {
  const div = document.getElementById("routeResults");
  div.innerHTML = "<strong>Route Ranking</strong><br>";

  ranked.forEach((r, i) => {
    div.innerHTML += `
      <div>
        ${i === 0 ? "✅ BEST" : "•"} 
        ETA: ${Math.round(r.effectiveETA / 60)} min
      </div>
    `;
  });
}

