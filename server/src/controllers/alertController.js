
const { pool } = require("../config/database");

// ========================================
// LAY DANH SACH CANH BAO
// ========================================

exports.getAllAlerts = async (req, res) => {
  try {
    const {
      unread,
      active,
      area_id
    } = req.query;

    let sql = `
      SELECT
        al.*,
        a.name AS area_name
      FROM alerts al
      LEFT JOIN farm_areas a
        ON al.area_id = a.id
      WHERE 1 = 1
    `;

    const params = [];

    if (unread === "true") {
      sql += " AND al.is_read = 0";
    }

    if (active === "true") {
      sql += " AND al.is_resolved = 0";
    }

    if (area_id !== undefined) {
      const areaId = Number(area_id);

      if (!Number.isInteger(areaId) || areaId <= 0) {
        return res.status(400).json({
          success: false,
          message: "ID khu vực không hợp lệ"
        });
      }

      sql += " AND al.area_id = ?";
      params.push(areaId);
    }

    sql += `
      ORDER BY al.created_at DESC, al.id DESC
      LIMIT 100
    `;

    const [rows] = await pool.execute(
      sql,
      params
    );

    res.json({
      success: true,
      count: rows.length,
      data: rows
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: "Không thể lấy danh sách cảnh báo"
    });
  }
};

// ========================================
// THONG KE CANH BAO
// ========================================

exports.getAlertSummary = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        COUNT(*) AS total,

        COALESCE(SUM(
          CASE WHEN is_read = 0
          THEN 1 ELSE 0 END
        ), 0) AS unread,

        COALESCE(SUM(
          CASE WHEN is_resolved = 0
          THEN 1 ELSE 0 END
        ), 0) AS active,

        COALESCE(SUM(
          CASE WHEN is_resolved = 1
          THEN 1 ELSE 0 END
        ), 0) AS resolved

      FROM alerts
    `);

    const summary = rows[0];

    res.json({
      success: true,
      data: {
        total: Number(summary.total),
        unread: Number(summary.unread),
        active: Number(summary.active),
        resolved: Number(summary.resolved)
      }
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: "Không thể thống kê cảnh báo"
    });
  }
};

// ========================================
// DANH DAU MOT CANH BAO DA DOC
// ========================================

exports.markAsRead = async (req, res) => {
  try {
    const alertId = Number(req.params.id);

    if (!Number.isSafeInteger(alertId) || alertId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID cảnh báo không hợp lệ"
      });
    }

    const [alerts] = await pool.execute(`
      SELECT id
      FROM alerts
      WHERE id = ?
    `, [alertId]);

    if (alerts.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy cảnh báo"
      });
    }

    await pool.execute(`
      UPDATE alerts
      SET is_read = 1
      WHERE id = ?
    `, [alertId]);

    res.json({
      success: true,
      message: "Đã đánh dấu cảnh báo là đã đọc"
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: "Không thể cập nhật cảnh báo"
    });
  }
};

// ========================================
// DANH DAU TAT CA DA DOC
// ========================================

exports.markAllAsRead = async (req, res) => {
  try {
    const [result] = await pool.execute(`
      UPDATE alerts
      SET is_read = 1
      WHERE is_read = 0
    `);

    res.json({
      success: true,
      message: "Đã đọc tất cả cảnh báo",
      updated: result.affectedRows
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: "Không thể cập nhật cảnh báo"
    });
  }
};
