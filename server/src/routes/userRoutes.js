
const express = require("express");

const userController =
  require("../controllers/userController");

const {
  authenticate,
  authorize
} = require("../middlewares/authMiddleware");

const router = express.Router();

// Tat ca API yeu cau dang nhap

router.use(authenticate);

// Admin va User duoc doi mat khau

router.patch(
  "/change-password",
  authorize("admin", "user"),
  userController.changePassword
);

// Chi Admin duoc xem danh sach

router.get(
  "/",
  authorize("admin"),
  userController.getAllUsers
);

// Chi Admin duoc thay doi quyen

router.patch(
  "/:id/role",
  authorize("admin"),
  userController.updateUserRole
);

// Chi Admin duoc khoa/mo khoa

router.patch(
  "/:id/status",
  authorize("admin"),
  userController.updateUserStatus
);

module.exports = router;
