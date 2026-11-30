
const { pool } = require("../config/database");

// Ngan xu ly chong cheo trong cung khu vuc
const processingAreas = new Set();

// ========================================
// CAU HINH CANH BAO MAC DINH
// ========================================

const ALERT_CONFIGS = [
  {
    sensor: "temperature",
    type: "high_temperature",
    title: "Nhiệt độ quá cao",
    condition: "above",
    on: 32,
    off: 28,
    unit: "°C",
    severity: "warning"
  },
  {
    sensor: "soil_moisture",
    type: "low_soil_moisture",
    title: "Độ ẩm đất thấp",
    condition: "below",
    on: 35,
    off: 60,
    unit: "%",
    severity: "warning"
  },
  {
    sensor: "light_intensity",
    type: "low_light",
    title: "Thiếu ánh sáng",
    condition: "below",
    on: 300,
    off: 500,
    unit: " lux",
    severity: "warning"
  },
  {
    sensor: "air_humidity",
    type: "high_air_humidity",
    title: "Độ ẩm không khí cao",
    condition: "above",
    on: 85,
    off: 75,
    unit: "%",
    severity: "warning"
  }
];

// ========================================
// KIEM TRA DIEU KIEN CANH BAO
// ========================================

function shouldCreateAlert(config, value) {
  if (config.condition === "above") {
    return value > config.on;
  }

  if (config.condition === "below") {
    return value < config.on;
  }

  return false;
}

function shouldResolveAlert(config, value) {
  if (config.condition === "above") {
    return value <= config.off;
  }

  if (config.condition === "below") {
    return value >= config.off;
  }

  return false;
}

// ========================================
// DOC NGUONG TU MYSQL
// ========================================

async function getAlertConfigs(areaId) {
  const [rules] = await pool.execute(`
    SELECT
      r.sensor_type,
      r.condition_type,
      r.on_threshold,
      r.off_threshold
    FROM automation_rules r
    JOIN devices d ON r.device_id = d.id
    WHERE d.area_id = ?
    ORDER BY d.id ASC
  `, [areaId]);

  return ALERT_CONFIGS.map(config => {
    const rule = rules.find(
      item =>
        item.sensor_type === config.sensor &&
        item.condition_type === config.condition
    );

    if (!rule) {
      return { ...config };
    }

    return {
      ...config,
      on: Number(rule.on_threshold),
      off: Number(rule.off_threshold)
    };
  });
}

// ========================================
// TAO NOI DUNG CANH BAO
// ========================================

function createMessage(config, value) {
  const currentValue = value.toFixed(2);

  if (config.condition === "above") {
    return (
      `${config.title}. ` +
      `Giá trị hiện tại: ${currentValue}${config.unit}. ` +
      `Ngưỡng cảnh báo: ${config.on}${config.unit}.`
    );
  }

  return (
    `${config.title}. ` +
    `Giá trị hiện tại: ${currentValue}${config.unit}. ` +
    `Thấp hơn ngưỡng ${config.on}${config.unit}.`
  );
}

// ========================================
// XU LY MOT LOAI CANH BAO
// ========================================

async function processSingleAlert(
  areaId,
  config,
  value
) {
  const [existing] = await pool.execute(`
    SELECT id
    FROM alerts
    WHERE area_id = ?
      AND alert_type = ?
      AND is_resolved = 0
    ORDER BY id DESC
    LIMIT 1
  `, [areaId, config.type]);

  const activeAlert = existing[0];

  // Neu dang co canh bao
  if (activeAlert) {

    // Moi truong da tro lai nguong phu hop
    if (shouldResolveAlert(config, value)) {
      await pool.execute(`
        UPDATE alerts
        SET
          is_resolved = 1,
          resolved_at = CURRENT_TIMESTAMP
        WHERE area_id = ?
          AND alert_type = ?
          AND is_resolved = 0
      `, [areaId, config.type]);

      console.log(
        `[ALERT] Đã giải quyết: ${config.title}`
      );

      return;
    }

    // Cap nhat canh bao cu, khong tao ban ghi moi
    await pool.execute(`
      UPDATE alerts
      SET
        sensor_value = ?,
        message = ?
      WHERE id = ?
    `, [
      value,
      shouldCreateAlert(config, value)
        ? createMessage(config, value)
        : `${config.title}. Giá trị hiện tại: ` +
          `${value.toFixed(2)}${config.unit}. ` +
          `Chưa đạt ngưỡng giải quyết.`,
      activeAlert.id
    ]);

    return;
  }

  // Khong co canh bao va cam bien vuot nguong
  if (shouldCreateAlert(config, value)) {
    await pool.execute(`
      INSERT INTO alerts (
        area_id,
        alert_type,
        title,
        message,
        sensor_value,
        severity,
        is_read,
        is_resolved
      )
      VALUES (?, ?, ?, ?, ?, ?, 0, 0)
    `, [
      areaId,
      config.type,
      config.title,
      createMessage(config, value),
      value,
      config.severity
    ]);

    console.log("============================");
    console.log("[ALERT] Cảnh báo mới");
    console.log("Khu vực:", areaId);
    console.log("Loại:", config.type);
    console.log("Giá trị:", value);
    console.log("Nội dung:", config.title);
    console.log("============================");
  }
}

// ========================================
// XU LY TOAN BO DU LIEU CAM BIEN
// ========================================


async function processAlerts(sensorData) {
  console.log("[ALERT DEBUG] Đã gọi processAlerts");
  console.log("[ALERT DEBUG] Dữ liệu:", sensorData);

  const areaId = Number(sensorData.area_id);

  if (!Number.isInteger(areaId) || areaId <= 0) {
    console.log("[ALERT DEBUG] Area ID không hợp lệ");
    return;
  }

  if (processingAreas.has(areaId)) {
    console.log("[ALERT DEBUG] Khu vực đang xử lý");
    return;
  }

  processingAreas.add(areaId);

  try {
    const configs = await getAlertConfigs(areaId);

    console.log("[ALERT DEBUG] Cấu hình:", configs);

    for (const config of configs) {
      const rawValue = sensorData[config.sensor];

      if (
        rawValue === undefined ||
        rawValue === null ||
        rawValue === ""
      ) {
        console.log(
          "[ALERT DEBUG] Thiếu cảm biến:",
          config.sensor
        );
        continue;
      }

      const value = Number(rawValue);

      if (!Number.isFinite(value)) {
        continue;
      }

      console.log("[ALERT DEBUG]", {
        sensor: config.sensor,
        value: value,
        condition: config.condition,
        on_threshold: config.on,
        off_threshold: config.off,
        shouldCreate: shouldCreateAlert(config, value),
        shouldResolve: shouldResolveAlert(config, value)
      });

      await processSingleAlert(
        areaId,
        config,
        value
      );
    }

  } catch (error) {
    console.error("[ALERT ERROR]", error);

  } finally {
    processingAreas.delete(areaId);
  }
}


module.exports = {
  processAlerts
};
