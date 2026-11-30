const express = require('express');
const cors = require('cors');
const userRoutes = require("./src/routes/userRoutes");
require('dotenv').config();
const { connectMQTT } = require("./src/services/mqttService");
const { testConnection } = require('./src/config/database');
const statisticsRoutes = require(
  "./src/routes/statisticsRoutes"
);
const areaRoutes = require('./src/routes/areaRoutes');
const deviceRoutes = require('./src/routes/deviceRoutes');
const sensorRoutes = require('./src/routes/sensorRoutes');
const automationRoutes = require("./src/routes/automationRoutes");
const app = express();
const alertRoutes = require("./src/routes/alertRoutes");
const authRoutes = require("./src/routes/authRoutes");
const {
  authenticate
} = require("./src/middlewares/authMiddleware");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./src/config/swagger");
// Middleware
app.use(cors());
app.use(express.json());

// Trang chu API
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: 'Welcome to SmartFarm API',
        version: '1.0.0'
    });
});

// Kiem tra server
app.get('/api/health', (req, res) => {
    res.json({
        success: true,
        message: 'SmartFarm Server is running'
    });
});
// ==============================
// SWAGGER API DOCUMENTATION
// ==============================

app.get("/api-docs.json", (req, res) => {
  res.json(swaggerDocument);
});

app.use(
  "/api-docs",
  swaggerUi.serve,
  swaggerUi.setup(swaggerDocument, {
    explorer: true,

    customSiteTitle: "SmartFarm API Documentation",

    customCss: `
      .swagger-ui .topbar {
        background-color: #166534;
      }

      .swagger-ui .info .title {
        color: #166534;
      }
    `,

    swaggerOptions: {
      persistAuthorization: false,
      docExpansion: "list",
      filter: true,
      displayRequestDuration: true,
    },
  })
);

// Chuyen trang chu den Swagger UI

app.get("/", (req, res) => {
  res.redirect("/api-docs/");
});
// API tai khoan
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
// API nghiep vu yeu cau JWT
app.use("/api/areas", authenticate, areaRoutes);

app.use("/api/devices", authenticate, deviceRoutes);

app.use("/api/sensors", authenticate, sensorRoutes);

app.use("/api/automation", authenticate, automationRoutes);

app.use("/api/alerts", authenticate, alertRoutes);

app.use("/api/statistics", authenticate, statisticsRoutes);


// Xu ly route khong ton tai
app.use((req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found'
    });
});

// Khoi dong server
const PORT = process.env.PORT || 3000;

async function startServer() {
  try {
    await testConnection();

    connectMQTT();

    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Không thể khởi động server:", error);
  }
}

startServer();