mapboxgl.accessToken = "pk.eyJ1IjoidmFyc2hpbmktNTAxIiwiYSI6ImNtanJ5YTBkODQ3NWYzY3F6MTM2aWw3dXcifQ.8-RbB2q5T3JNbUH1QM4ArQ";

const DRIVER_ID = "driver1";

// ===============================
// MAP INIT
// ===============================
const map = new mapboxgl.Map({
  container: "map",
  style: "mapbox://styles/mapbox/streets-v12",
  center: [78.4867, 17.3850],
  zoom: 14
});

map.addControl(new mapboxgl.NavigationControl());

// ===============================
// STATE
// ===============================
let driverMarker = null;
let destinationCoords = null;

// ===============================
// HELPERS
// ===============================
async function geocode(place) {
  const res = await fetch(
    `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(place)}.json?access_token=${mapboxgl.accessToken}&limit=1`
  );
  const data = await res.json();
  if (!data.features.length) throw "Location not found";
  return data.features[0].center;
}

async function getRoutes(from, to) {
  const res = await fetch(
    `https://api.mapbox.com/directions/v5/mapbox/driving-traffic/${from[0]},${from[1]};${to[0]},${to[1]}?alternatives=true&geometries=geojson&overview=full&access_token=${mapboxgl.accessToken}`
  );
  const data = await res.json();
  return data.routes || [];
}

function drawRoutes(routes) {
  if (!routes.length) return;

  if (map.getLayer("best")) map.removeLayer("best");
  if (map.getSource("best")) map.removeSource("best");
  if (map.getLayer("alt")) map.removeLayer("alt");
  if (map.getSource("alt")) map.removeSource("alt");

  map.addSource("best", {
    type: "geojson",
    data: { type: "Feature", geometry: routes[0].geometry }
  });

  map.addLayer({
    id: "best",
    type: "line",
    source: "best",
    paint: { "line-color": "#22c55e", "line-width": 6 }
  });

  if (routes.length > 1) {
    map.addSource("alt", {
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
      id: "alt",
      type: "line",
      source: "alt",
      paint: { "line-color": "#94a3b8", "line-width": 4, "line-dasharray": [2,2] }
    });
  }
}

// ===============================
// GPS TRACKING
// ===============================
navigator.geolocation.watchPosition(
  async pos => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;

    if (!driverMarker) {
      driverMarker = new mapboxgl.Marker({ color: "purple" })
        .setLngLat([lng, lat])
        .addTo(map);
      map.setZoom(16);
    } else {
      driverMarker.setLngLat([lng, lat]);
    }

    map.setCenter([lng, lat]);

    // Send location to server
    fetch("/api/driver/location", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        driverId: DRIVER_ID,
        lat,
        lng
      })
    });

    // Draw route if destination exists
    if (destinationCoords) {
      const routes = await getRoutes([lng, lat], destinationCoords);
      drawRoutes(routes);
    }
  },
  err => {
    alert("Please allow GPS access");
    console.error(err);
  },
  {
    enableHighAccuracy: true,
    maximumAge: 0,
    timeout: 10000
  }
);

// ===============================
// GET ASSIGNED ORDER
// ===============================
async function fetchAssignedOrder() {
  const res = await fetch(`/api/driver/${DRIVER_ID}/orders`);
  const orders = await res.json();

  if (orders.length === 0) return;

  const order = orders[0];

  destinationCoords = [order.location.lng, order.location.lat];

  document.getElementById("driverStatus").innerHTML =
    "📦 Deliver to: " + order.address;
}


setInterval(fetchAssignedOrder, 5000);
document.querySelectorAll(".issue").forEach(btn => {
  btn.onclick = async () => {
    if (!destinationCoords || !driverMarker) {
      alert("No active delivery");
      return;
    }

    const pos = driverMarker.getLngLat();
    const issue = btn.dataset.type;

    const routes = await getRoutes([pos.lng, pos.lat], destinationCoords);

    let adjustedRoutes = routes;

    if (issue === "blocked" || issue === "accident") {
      adjustedRoutes = routes.slice(1);
    }

    if (issue === "flood") {
      adjustedRoutes = routes.filter(r => r.duration < 1.5 * routes[0].duration);
    }

    drawRoutes(adjustedRoutes);

    document.getElementById("driverStatus").innerHTML =
      "🔄 Rerouting due to " + issue.toUpperCase();
  };
});
