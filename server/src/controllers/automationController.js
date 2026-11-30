
const { pool } = require("../config/database");

// ========================================
// LAY DANH SACH QUY TAC TU DONG
// ========================================

exports.getAllRules = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        r.*,
        d.name AS device_name,
        d.device_type,
        d.status,
        d.mode,
        d.area_id,
        a.name AS area_name
      FROM automation_rules r
      JOIN devices d ON r.device_id = d.id
      LEFT JOIN farm_areas a ON d.area_id = a.id
      ORDER BY r.device_id ASC
    `);

    res.json({
      success: true,
      data: rows
    });

  } catch (error) {
    console.error("Lỗi lấy quy tắc:", error.message);

    res.status(500).json({
      success: false,
      message: "Không thể lấy danh sách quy tắc"
    });
  }
};

// ========================================
// LAY QUY TAC THEO ID THIET BI
// ========================================

exports.getRuleByDevice = async (req, res) => {
  try {
    const deviceId = Number(req.params.deviceId);

    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID thiết bị không hợp lệ"
      });
    }

    const [rows] = await pool.execute(`
      SELECT
        r.*,
        d.name AS device_name,
        d.device_type,
        d.status,
        d.mode
      FROM automation_rules r
      JOIN devices d ON r.device_id = d.id
      WHERE r.device_id = ?
    `, [deviceId]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy quy tắc"
      });
    }

    res.json({
      success: true,
      data: rows[0]
    });

  } catch (error) {
    console.error(error.message);

    res.status(500).json({
      success: false,
      message: "Lỗi lấy quy tắc thiết bị"
    });
  }
};

// ========================================
// CAP NHAT NGUONG TU DONG
// ========================================

exports.updateRule = async (req, res) => {
  try {
    const deviceId = Number(req.params.deviceId);

    const {
      on_threshold,
      off_threshold,
      is_enabled
    } = req.body;

    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID thiết bị không hợp lệ"
      });
    }

    if (
      typeof on_threshold !== "number" ||
      typeof off_threshold !== "number" ||
      !Number.isFinite(on_threshold) ||
      !Number.isFinite(off_threshold)
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngưỡng cảm biến phải là số hợp lệ"
      });
    }

    if (typeof is_enabled !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "is_enabled phải là true hoặc false"
      });
    }

    const [rules] = await pool.execute(`
      SELECT *
      FROM automation_rules
      WHERE device_id = ?
    `, [deviceId]);

    if (rules.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy quy tắc"
      });
    }

    const rule = rules[0];

    const ranges = {
      temperature: [-40, 80],
      air_humidity: [0, 100],
      soil_moisture: [0, 100],
      light_intensity: [0, 10000]
    };

    const range = ranges[rule.sensor_type];

    if (
      !range ||
      on_threshold < range[0] ||
      on_threshold > range[1] ||
      off_threshold < range[0] ||
      off_threshold > range[1]
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngưỡng nằm ngoài phạm vi cho phép"
      });
    }

    // Lam tron theo DECIMAL(10,2) trong MySQL
    const onValue = Number(on_threshold.toFixed(2));
    const offValue = Number(off_threshold.toFixed(2));

    if (
      rule.condition_type === "below" &&
      onValue >= offValue
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngưỡng bật phải nhỏ hơn ngưỡng tắt"
      });
    }

    if (
      rule.condition_type === "above" &&
      onValue <= offValue
    ) {
      return res.status(400).json({
        success: false,
        message: "Ngưỡng bật phải lớn hơn ngưỡng tắt"
      });
    }

    await pool.execute(`
      UPDATE automation_rules
      SET
        on_threshold = ?,
        off_threshold = ?,
        is_enabled = ?
      WHERE device_id = ?
    `, [
      onValue,
      offValue,
      is_enabled ? 1 : 0,
      deviceId
    ]);

    const [updated] = await pool.execute(`
      SELECT *
      FROM automation_rules
      WHERE device_id = ?
    `, [deviceId]);

    res.json({
      success: true,
      message: "Cập nhật quy tắc thành công",
      data: updated[0]
    });

  } catch (error) {
    console.error("Lỗi cập nhật quy tắc:", error.message);

    res.status(500).json({
      success: false,
      message: "Không thể cập nhật quy tắc"
    });
  }
};
