
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { pool } = require("../config/database");

const SALT_ROUNDS = 12;

// ========================================
// 1. HAM HO TRO
// ========================================

function normalizeEmail(email) {
  return typeof email === "string"
    ? email.trim().toLowerCase()
    : "";
}

function isValidEmail(email) {
  return (
    email.length <= 255 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

// ========================================
// TAO JWT
// ========================================

function createToken(user) {

  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET chưa được cấu hình");
  }

  const tokenVersion = Number(user.token_version);

  if (
    user.token_version == null ||
    !Number.isSafeInteger(tokenVersion) ||
    tokenVersion < 0
  ) {
    throw new Error("token_version không hợp lệ");
  }

  return jwt.sign(
    {
      sub: String(user.id),
      token_version: tokenVersion
    },
    process.env.JWT_SECRET,
    {
      algorithm: "HS256",
      expiresIn: process.env.JWT_EXPIRES_IN || "24h",
      issuer: "smartfarm-api",
      audience: "smartfarm-mobile"
    }
  );
}

// ========================================
// THONG TIN TAI KHOAN CONG KHAI
// ========================================

function publicUser(user) {

  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    is_active: Boolean(Number(user.is_active)),
    last_login: user.last_login ?? null,
    created_at: user.created_at
  };
}

// ========================================
// 2. DANG KY
// ========================================

exports.register = async (req, res) => {

  try {

    const {
      full_name,
      email,
      password
    } = req.body || {};

    const fullName =
      typeof full_name === "string"
        ? full_name.trim()
        : "";

    const normalizedEmail =
      normalizeEmail(email);

    // KIEM TRA HO TEN

    if (
      fullName.length < 2 ||
      fullName.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Họ tên phải từ 2 đến 100 ký tự"
      });
    }

    // KIEM TRA EMAIL

    if (!isValidEmail(normalizedEmail)) {

      return res.status(400).json({
        success: false,
        message: "Email không hợp lệ"
      });
    }

    // KIEM TRA MAT KHAU

    if (
      typeof password !== "string" ||
      password.length < 8 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {

      return res.status(400).json({
        success: false,
        message:
          "Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte"
      });
    }

    // KIEM TRA EMAIL TON TAI

    const [existingUsers] =
      await pool.execute(
        `SELECT id
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [normalizedEmail]
      );

    if (existingUsers.length > 0) {

      return res.status(409).json({
        success: false,
        message: "Email đã được sử dụng"
      });
    }

    // BAM MAT KHAU

    const hashedPassword =
      await bcrypt.hash(
        password,
        SALT_ROUNDS
      );

    // TAO TAI KHOAN VOI QUYEN USER

    const [result] = await pool.execute(
      `INSERT INTO users (
        full_name,
        email,
        password,
        role,
        is_active,
        token_version
      )
      VALUES (?, ?, ?, 'user', 1, 0)`,
      [
        fullName,
        normalizedEmail,
        hashedPassword
      ]
    );

    // LAY TAI KHOAN VUA TAO

    const [users] = await pool.execute(
      `SELECT
        id,
        full_name,
        email,
        role,
        is_active,
        last_login,
        created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: "Đăng ký thành công",
      data: publicUser(users[0])
    });

  } catch (error) {

    if (error.code === "ER_DUP_ENTRY") {

      return res.status(409).json({
        success: false,
        message: "Email đã được sử dụng"
      });
    }

    console.error(
      "[AUTH] Register:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể đăng ký tài khoản"
    });
  }
};

// ========================================
// 3. DANG NHAP
// ========================================

exports.login = async (req, res) => {

  try {

    const {
      email,
      password
    } = req.body || {};

    const normalizedEmail =
      normalizeEmail(email);

    // KIEM TRA DU LIEU

    if (
      !isValidEmail(normalizedEmail) ||
      typeof password !== "string" ||
      password.length === 0 ||
      Buffer.byteLength(password, "utf8") > 72
    ) {

      return res.status(400).json({
        success: false,
        message: "Email hoặc mật khẩu không hợp lệ"
      });
    }

    // TIM TAI KHOAN

    const [users] = await pool.execute(
      `SELECT
        id,
        full_name,
        email,
        password,
        role,
        is_active,
        last_login,
        created_at,
        token_version
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [normalizedEmail]
    );

    if (users.length === 0) {

      return res.status(401).json({
        success: false,
        message: "Sai email hoặc mật khẩu"
      });
    }

    const user = users[0];

    // KIEM TRA MAT KHAU

    const passwordMatched =
      await bcrypt.compare(
        password,
        user.password
      );

    if (!passwordMatched) {

      return res.status(401).json({
        success: false,
        message: "Sai email hoặc mật khẩu"
      });
    }

    // KIEM TRA TRANG THAI TAI KHOAN

    if (!Number(user.is_active)) {

      return res.status(403).json({
        success: false,
        code: "ACCOUNT_LOCKED",
        message: "Tài khoản đã bị khóa"
      });
    }

    // ========================================
    // TAO JWT - DA SUA LOI AUDIENCE
    // ========================================

    const token = createToken(user);

    // CAP NHAT LAN DANG NHAP CUOI

    await pool.execute(
      `UPDATE users
       SET last_login = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [user.id]
    );

    // LAY THONG TIN TAI KHOAN

    const [updatedUsers] =
      await pool.execute(
        `SELECT
          id,
          full_name,
          email,
          role,
          is_active,
          last_login,
          created_at
         FROM users
         WHERE id = ?
         LIMIT 1`,
        [user.id]
      );

    console.log(
      `[AUTH] Đăng nhập thành công - User ID: ${user.id}`
    );

    return res.json({
      success: true,
      message: "Đăng nhập thành công",
      data: {
        token,
        token_type: "Bearer",
        user: publicUser(updatedUsers[0])
      }
    });

  } catch (error) {

    console.error(
      "[AUTH] Login:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể đăng nhập"
    });
  }
};

// ========================================
// 4. LAY THONG TIN CA NHAN
// ========================================

exports.getProfile = async (req, res) => {

  return res.json({
    success: true,
    data: publicUser(req.user)
  });
};

// ========================================
// 5. CAP NHAT HO TEN
// ========================================

exports.updateProfile = async (req, res) => {

  try {

    const fullName =
      typeof req.body?.full_name === "string"
        ? req.body.full_name.trim()
        : "";

    if (
      fullName.length < 2 ||
      fullName.length > 100
    ) {

      return res.status(400).json({
        success: false,
        message: "Họ tên phải từ 2 đến 100 ký tự"
      });
    }

    // CAP NHAT HO TEN

    await pool.execute(
      `UPDATE users
       SET full_name = ?
       WHERE id = ?`,
      [fullName, req.user.id]
    );

    // LAY THONG TIN MOI

    const [users] = await pool.execute(
      `SELECT
        id,
        full_name,
        email,
        role,
        is_active,
        last_login,
        created_at
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [req.user.id]
    );

    return res.json({
      success: true,
      message: "Cập nhật thông tin thành công",
      data: publicUser(users[0])
    });

  } catch (error) {

    console.error(
      "[AUTH] Update profile:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể cập nhật thông tin"
    });
  }
};
