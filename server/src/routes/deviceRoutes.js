
const express = require("express");

const deviceController =
  require("../controllers/deviceController");

const {
  authorize
} = require("../middlewares/authMiddleware");

const router = express.Router();

// Admin va User duoc xem thiet bi

router.get(
  "/",
  authorize("admin", "user"),
  deviceController.getAllDevices
);

// Admin va User duoc dieu khien thu cong

router.patch(
  "/:id/status",
  authorize("admin", "user"),
  deviceController.updateDeviceStatus
);

// Chi Admin duoc thay doi che do

router.patch(
  "/:id/mode",
  authorize("admin"),
  deviceController.updateDeviceMode
);

module.exports = router;
