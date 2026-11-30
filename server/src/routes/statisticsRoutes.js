
const express = require("express");

const router = express.Router();

const statisticsController = require(
  "../controllers/statisticsController"
);
const deviceHistoryController =
  require("../controllers/deviceHistoryController");
// Lich su cam bien

router.get(
  "/history",
  statisticsController.getSensorHistory
);

// Thong ke tong hop

router.get(
  "/summary",
  statisticsController.getSensorSummary
);

// Lich su hoat dong thiet bi

router.get(
  "/device-logs",
  statisticsController.getDeviceLogs
);
router.get(
  "/device-history",
  deviceHistoryController.getDeviceHistory
);

router.get(
  "/device-activity-summary",
  deviceHistoryController.getDeviceActivitySummary
);
module.exports = router;
