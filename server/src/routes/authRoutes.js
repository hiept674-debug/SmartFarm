
const express = require("express");

const {
  rateLimit
} = require("express-rate-limit");

const authController =
  require("../controllers/authController");

const {
  authenticate,
  authorize
} = require("../middlewares/authMiddleware");

const router = express.Router();

// Gioi han so lan thu dang nhap

const loginLimiter = rateLimit({

  windowMs: 15 * 60 * 1000,

  limit: 20,

  standardHeaders: true,

  legacyHeaders: false,

  skipSuccessfulRequests: true,

  message: {
    success: false,
    message:
      "Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau."
  }
});

// Gioi han dang ky

const registerLimiter = rateLimit({

  windowMs: 60 * 60 * 1000,

  limit: 10,

  standardHeaders: true,

  legacyHeaders: false,

  message: {
    success: false,
    message:
      "Đã vượt quá số lần đăng ký cho phép"
  }
});

// Public routes

router.post(
  "/register",
  registerLimiter,
  authController.register
);

router.post(
  "/login",
  loginLimiter,
  authController.login
);

// Protected routes

router.get(
  "/me",
  authenticate,
  authController.getProfile
);

router.patch(
  "/me",
  authenticate,
  authController.updateProfile
);

// Route kiem tra quyen Admin

router.get(
  "/admin-check",
  authenticate,
  authorize("admin"),
  (req, res) => {
    res.json({
      success: true,
      message: "Bạn có quyền Admin"
    });
  }
);

module.exports = router;
