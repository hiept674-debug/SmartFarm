
const express = require("express");

const automationController =
  require("../controllers/automationController");

const {
  authorize
} = require("../middlewares/authMiddleware");

const router = express.Router();

// Xem danh sach quy tac

router.get(
  "/",
  authorize("admin", "user"),
  automationController.getAllRules
);

// Xem quy tac cua thiet bi

router.get(
  "/:deviceId",
  authorize("admin", "user"),
  automationController.getRuleByDevice
);

// Chi Admin duoc cap nhat nguong

router.patch(
  "/:deviceId",
  authorize("admin"),
  automationController.updateRule
);

module.exports = router;
