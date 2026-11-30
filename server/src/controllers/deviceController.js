
const { pool } = require("../config/database");

const {
  publishDeviceControl
} = require("../services/mqttService");

// =====================================
// LAY DANH SACH THIET BI
// =====================================

exports.getAllDevices = async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT d.*, a.name AS area_name
      FROM devices d
      LEFT JOIN farm_areas a
        ON d.area_id = a.id
      ORDER BY d.id DESC
    `);

    res.json({
      success: true,
      data: rows
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// =====================================
// GUI LENH BAT / TAT THIET BI
// =====================================

exports.updateDeviceStatus = async (req, res) => {
  try {
    const deviceId = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID thiết bị không hợp lệ"
      });
    }

    if (!["ON", "OFF"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Trạng thái phải là ON hoặc OFF"
      });
    }

    // Tim thiet bi trong MySQL
    const [devices] = await pool.execute(
      `SELECT id, area_id, name, device_type, mode
       FROM devices
       WHERE id = ?`,
      [deviceId]
    );

    if (devices.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy thiết bị"
      });
    }

    const device = devices[0];
if (device.mode !== "manual") {
  return res.status(409).json({
    success: false,
    message: "Hãy chuyển sang chế độ thủ công trước khi điều khiển"
  });
}
    // Chi dieu khien thiet bi mo phong khu vuc 1
    if (
      Number(device.area_id) !== 1 ||
      !["pump", "fan", "light"].includes(
        device.device_type
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Thiết bị chưa được hỗ trợ trên Wokwi"
      });
    }

    // Gui lenh MQTT
    try {
      await publishDeviceControl({
  device_id: device.id,
  area_id: device.area_id,
  device_type: device.device_type,
  status: status,

  control_source: "manual",

  reason: "Điều khiển thủ công qua REST API"
});

    } catch (error) {
      return res.status(503).json({
        success: false,
        message: "Không gửi được lệnh MQTT"
      });
    }

    // Cho Wokwi phan hoi trang thai thuc te
    res.status(202).json({
      success: true,
      message: "Đã gửi lệnh, đang chờ Wokwi phản hồi",
      data: {
        id: deviceId,
        requested_status: status,
        pending: true
      }
    });

  } catch (error) {
    console.error("Lỗi điều khiển:", error.message);

    res.status(500).json({
      success: false,
      message: "Lỗi xử lý thiết bị"
    });
  }
};

// ========================================
// CHUYEN DOI CHE DO MANUAL / AUTOMATIC
// ========================================

exports.updateDeviceMode = async (req, res) => {
  try {
    const deviceId = Number(req.params.id);
    const { mode } = req.body;

    if (!Number.isInteger(deviceId) || deviceId <= 0) {
      return res.status(400).json({
        success: false,
        message: "ID thiết bị không hợp lệ"
      });
    }

    if (!["manual", "automatic"].includes(mode)) {
      return res.status(400).json({
        success: false,
        message: "Chế độ phải là manual hoặc automatic"
      });
    }

    const [devices] = await pool.execute(`
      SELECT *
      FROM devices
      WHERE id = ?
    `, [deviceId]);

    if (devices.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Không tìm thấy thiết bị"
      });
    }

    const device = devices[0];

    if (mode === "automatic") {
      if (
        Number(device.area_id) !== 1 ||
        !["pump", "fan", "light"].includes(
          device.device_type
        )
      ) {
        return res.status(400).json({
          success: false,
          message: "Thiết bị chưa hỗ trợ mô phỏng tự động"
        });
      }

      const [rules] = await pool.execute(`
        SELECT id
        FROM automation_rules
        WHERE device_id = ?
          AND is_enabled = 1
      `, [deviceId]);

      if (rules.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Thiết bị chưa có quy tắc tự động được bật"
        });
      }
    }

    await pool.execute(`
      UPDATE devices
      SET mode = ?
      WHERE id = ?
    `, [mode, deviceId]);

    const [updated] = await pool.execute(`
      SELECT *
      FROM devices
      WHERE id = ?
    `, [deviceId]);

    res.json({
      success: true,
      message: "Cập nhật chế độ thành công",
      data: updated[0]
    });

  } catch (error) {
    console.error("Lỗi cập nhật chế độ:", error.message);

    res.status(500).json({
      success: false,
      message: "Không thể cập nhật chế độ thiết bị"
    });
  }
};
