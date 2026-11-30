
const bcrypt = require("bcryptjs");

const { pool } = require("../config/database");

// ========================================
// 1. DOI MAT KHAU
// ========================================

exports.changePassword = async (req, res) => {

  try {

    const userId = Number(req.user.id);

    const {
      current_password,
      new_password
    } = req.body || {};

    if (
      typeof current_password !== "string" ||
      typeof new_password !== "string"
    ) {

      return res.status(400).json({
        success: false,
        message: "Vui lòng nhập đầy đủ mật khẩu"
      });
    }

    if (
      new_password.length < 8 ||
      Buffer.byteLength(new_password, "utf8") > 72
    ) {

      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới cần ít nhất 8 ký tự và tối đa 72 byte"
      });
    }

    if (current_password === new_password) {

      return res.status(400).json({
        success: false,
        message: "Mật khẩu mới phải khác mật khẩu cũ"
      });
    }

    const [rows] = await pool.execute(
      `SELECT id, password, token_version
       FROM users
       WHERE id = ? AND is_active = 1`,
      [userId]
    );

    if (!rows.length) {

      return res.status(401).json({
        success: false,
        message: "Tài khoản không còn hợp lệ"
      });
    }

    const user = rows[0];

    const matched = await bcrypt.compare(
      current_password,
      user.password
    );

    if (!matched) {

      return res.status(400).json({
        success: false,
        message: "Mật khẩu hiện tại không chính xác"
      });
    }

    const hashedPassword = await bcrypt.hash(
      new_password,
      12
    );

    const [result] = await pool.execute(
      `UPDATE users
       SET password = ?,
           token_version = token_version + 1
       WHERE id = ?
         AND token_version = ?
         AND is_active = 1`,
      [
        hashedPassword,
        userId,
        user.token_version
      ]
    );

    if (result.affectedRows !== 1) {

      return res.status(409).json({
        success: false,
        message: "Tài khoản vừa thay đổi, vui lòng thử lại"
      });
    }

    return res.json({
      success: true,
      message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại"
    });

  } catch (error) {

    console.error(
      "Lỗi đổi mật khẩu:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể đổi mật khẩu"
    });
  }
};

// ========================================
// 2. DANH SACH TAI KHOAN
// ========================================

exports.getAllUsers = async (req, res) => {

  try {

    const search = String(
      req.query.search || ""
    ).trim().slice(0, 100);

    const [rows] = await pool.execute(
      `SELECT
          id,
          full_name,
          email,
          role,
          is_active,
          created_at
       FROM users
       WHERE full_name LIKE ?
          OR email LIKE ?
       ORDER BY id DESC
       LIMIT 100`,
      [
        `%${search}%`,
        `%${search}%`
      ]
    );

    const [summaryRows] = await pool.query(
      `SELECT
          COUNT(*) AS total,
          COALESCE(SUM(is_active = 1), 0) AS active,
          COALESCE(SUM(is_active = 0), 0) AS locked,
          COALESCE(SUM(role = 'admin'), 0) AS admins
       FROM users`
    );

    const summary = summaryRows[0];

    return res.json({
      success: true,
      count: rows.length,
      summary: {
        total: Number(summary.total),
        active: Number(summary.active),
        locked: Number(summary.locked),
        admins: Number(summary.admins)
      },
      data: rows
    });

  } catch (error) {

    console.error(
      "Lỗi lấy tài khoản:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể lấy danh sách tài khoản"
    });
  }
};

// ========================================
// 3. CAP NHAT QUYEN
// ========================================

exports.updateUserRole = async (req, res) => {

  try {

    const targetId = Number(req.params.id);

    const currentId = Number(req.user.id);

    const { role } = req.body || {};

    if (
      !Number.isSafeInteger(targetId) ||
      targetId <= 0
    ) {

      return res.status(400).json({
        success: false,
        message: "ID tài khoản không hợp lệ"
      });
    }

    if (!["admin", "user"].includes(role)) {

      return res.status(400).json({
        success: false,
        message: "Quyền tài khoản không hợp lệ"
      });
    }

    if (targetId === currentId) {

      return res.status(400).json({
        success: false,
        message: "Không thể tự thay đổi quyền của mình"
      });
    }

    const [result] = await pool.execute(
      `UPDATE users
       SET role = ?,
           token_version = token_version + 1
       WHERE id = ?`,
      [role, targetId]
    );

    if (!result.affectedRows) {

      return res.status(404).json({
        success: false,
        message: "Không tìm thấy tài khoản"
      });
    }

    return res.json({
      success: true,
      message: "Cập nhật quyền thành công"
    });

  } catch (error) {

    console.error(
      "Lỗi cập nhật quyền:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể cập nhật quyền"
    });
  }
};

// ========================================
// 4. KHOA VA MO KHOA TAI KHOAN
// ========================================

exports.updateUserStatus = async (req, res) => {

  try {

    const targetId = Number(req.params.id);

    const currentId = Number(req.user.id);

    const { is_active } = req.body || {};

    if (
      !Number.isSafeInteger(targetId) ||
      targetId <= 0
    ) {

      return res.status(400).json({
        success: false,
        message: "ID tài khoản không hợp lệ"
      });
    }

    if (typeof is_active !== "boolean") {

      return res.status(400).json({
        success: false,
        message: "Trạng thái tài khoản không hợp lệ"
      });
    }

    if (targetId === currentId) {

      return res.status(400).json({
        success: false,
        message: "Không thể tự khóa tài khoản của mình"
      });
    }

    const [result] = await pool.execute(
      `UPDATE users
       SET is_active = ?,
           token_version = token_version + 1
       WHERE id = ?`,
      [
        is_active ? 1 : 0,
        targetId
      ]
    );

    if (!result.affectedRows) {

      return res.status(404).json({
        success: false,
        message: "Không tìm thấy tài khoản"
      });
    }

    return res.json({
      success: true,
      message: is_active
        ? "Mở khóa tài khoản thành công"
        : "Khóa tài khoản thành công"
    });

  } catch (error) {

    console.error(
      "Lỗi cập nhật trạng thái:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể cập nhật trạng thái tài khoản"
    });
  }
};
