
const express = require("express");
const router = express.Router();

const alertController = require(
  "../controllers/alertController"
);

router.get(
  "/",
  alertController.getAllAlerts
);

router.get(
  "/summary",
  alertController.getAlertSummary
);

router.patch(
  "/read-all",
  alertController.markAllAsRead
);

router.patch(
  "/:id/read",
  alertController.markAsRead
);

module.exports = router;
