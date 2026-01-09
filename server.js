const express = require("express");
const app = express();

app.use(express.json());
app.use(express.static(__dirname));

const drivers = {
  driver1: { id: "driver1", orders: [] },
  driver2: { id: "driver2", orders: [] },
  driver3: { id: "driver3", orders: [] }
};

let allOrders = [];

// Admin sends new order
app.post("/api/order", (req, res) => {
  const order = {
    id: "ORD" + Date.now(),
    name: req.body.name,
    address: req.body.address,
    priority: req.body.priority,
    location: {
      lat: req.body.lat,
      lng: req.body.lng
    }
  };

  allOrders.push(order);

  // Assign to Rider-1
  drivers.driver1.orders.push(order);

  console.log("Assigned to driver1:", order.address);

  res.json({ status: "assigned", driver: "driver1" });
});

// Driver requests assigned orders
app.get("/api/driver/:id/orders", (req, res) => {
  const driver = drivers[req.params.id];
  if (!driver) return res.json([]);
  res.json(driver.orders);
});

// Driver sends GPS
app.post("/api/driver/location", (req, res) => {
  console.log("Driver location:", req.body);
  res.sendStatus(200);
});

app.listen(3000, () => {
  console.log("Server running at http://localhost:3000");
});