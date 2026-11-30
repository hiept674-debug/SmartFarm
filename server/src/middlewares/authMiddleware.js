
const jwt = require("jsonwebtoken");

const { pool } = require("../config/database");

// ========================================
// 1. XAC THUC TOKEN
// ========================================

exports.authenticate = async (req, res, next) => {

  const authorization =
    req.headers.authorization || "";

  const match =
    /^Bearer\s+(\S+)$/i.exec(authorization);

  if (!match) {

    return res.status(401).json({
      success: false,
      code: "AUTH_REQUIRED",
      message: "Bạn chưa đăng nhập"
    });
  }

  const token = match[1];

  // KIEM TRA CAU HINH JWT

  if (!process.env.JWT_SECRET) {

    return res.status(500).json({
      success: false,
      message: "Lỗi cấu hình xác thực"
    });
  }

  let decoded;

  // ========================================
  // KIEM TRA CHU KY JWT
  // ========================================

  try {

    decoded = jwt.verify(
      token,
      process.env.JWT_SECRET,
      {
        algorithms: ["HS256"],
        issuer: "smartfarm-api",
        audience: "smartfarm-mobile"
      }
    );

  } catch (error) {

    console.error(
      "JWT VERIFY ERROR:",
      error.name,
      error.message
    );

    if (error.name === "TokenExpiredError") {

      return res.status(401).json({
        success: false,
        code: "AUTH_EXPIRED",
        message: "Phiên đăng nhập đã hết hạn"
      });
    }

    return res.status(401).json({
      success: false,
      code: "AUTH_INVALID",
      message: "Token không hợp lệ"
    });
  }

  // ========================================
  // KIEM TRA ID TAI KHOAN
  // ========================================

  const userId = Number(decoded.sub);

  if (
    !Number.isSafeInteger(userId) ||
    userId <= 0
  ) {

    console.error(
      "[AUTH] Token không có subject hợp lệ"
    );

    return res.status(401).json({
      success: false,
      code: "AUTH_INVALID",
      message: "Token không hợp lệ"
    });
  }

  try {

    // ========================================
    // LAY TAI KHOAN TU MYSQL
    // ========================================

    const [users] = await pool.execute(
      `SELECT
        id,
        full_name,
        email,
        role,
        is_active,
        last_login,
        created_at,
        token_version
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [userId]
    );

    // KIEM TRA TAI KHOAN TON TAI

    if (users.length === 0) {

      return res.status(401).json({
        success: false,
        code: "ACCOUNT_NOT_FOUND",
        message: "Tài khoản không tồn tại"
      });
    }

    const user = users[0];

    // ========================================
    // KIEM TRA TAI KHOAN BI KHOA
    // ========================================

    if (!Number(user.is_active)) {

      return res.status(403).json({
        success: false,
        code: "ACCOUNT_LOCKED",
        message: "Tài khoản đã bị khóa"
      });
    }

    // ========================================
    // KIEM TRA TOKEN VERSION
    // ========================================

    if (
      !Number.isInteger(decoded.token_version) ||
      decoded.token_version !==
        Number(user.token_version)
    ) {

      console.log(
        "[AUTH] Token version không hợp lệ"
      );

      return res.status(401).json({
        success: false,
        code: "AUTH_REVOKED",
        message: "Phiên đăng nhập không còn hợp lệ"
      });
    }

    // ========================================
    // GAN THONG TIN TAI KHOAN
    // ========================================

    req.user = user;

    next();

  } catch (error) {

    console.error(
      "[AUTH] Middleware:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể xác thực tài khoản"
    });
  }
};

// ========================================
// 2. PHAN QUYEN
// ========================================

exports.authorize = (...allowedRoles) => {

  return (req, res, next) => {

    if (!req.user) {

      return res.status(401).json({
        success: false,
        code: "AUTH_REQUIRED",
        message: "Bạn chưa đăng nhập"
      });
    }

    if (!allowedRoles.includes(req.user.role)) {

      return res.status(403).json({
        success: false,
        code: "FORBIDDEN",
        message:
          "Bạn không có quyền thực hiện chức năng này"
      });
    }

    next();
  };
};
