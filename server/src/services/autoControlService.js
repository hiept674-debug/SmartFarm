
const { pool } = require("../config/database");

// ========================================
// CAU HINH DIEU KHIEN TU DONG
// ========================================

const COMMAND_TIMEOUT = 15000;

const pendingCommands = new Map();
const processingAreas = new Set();

const supportedSensors = [
  "temperature",
  "air_humidity",
  "soil_moisture",
  "light_intensity"
];

// ========================================
// TINH TOAN TRANG THAI MONG MUON
// ========================================

function calculateDesiredStatus(rule, sensorValue) {
  const onThreshold = Number(rule.on_threshold);
  const offThreshold = Number(rule.off_threshold);

  if (
    !Number.isFinite(onThreshold) ||
    !Number.isFinite(offThreshold)
  ) {
    return null;
  }

  if (rule.condition_type === "below") {
    if (onThreshold >= offThreshold) {
      return null;
    }

    if (sensorValue < onThreshold) {
      return "ON";
    }

    if (sensorValue >= offThreshold) {
      return "OFF";
    }
  }

  if (rule.condition_type === "above") {
    if (onThreshold <= offThreshold) {
      return null;
    }

    if (sensorValue > onThreshold) {
      return "ON";
    }

    if (sensorValue <= offThreshold) {
      return "OFF";
    }
  }

  // Nam giua hai nguong: giu nguyen
  return null;
}

// ========================================
// XU LY DIEU KHIEN TU DONG
// ========================================

async function processAutomation(
  sensorData,
  publishDeviceControl
) {
  const areaId = Number(sensorData.area_id);

  // Hien tai chi mo phong khu vuc 1
  if (areaId !== 1) {
    return;
  }

  // Khong xu ly chong cheo cung khu vuc
  if (processingAreas.has(areaId)) {
    return;
  }

  processingAreas.add(areaId);

  try {
    const [rules] = await pool.execute(`
      SELECT
        r.*,
        d.id AS device_id,
        d.name AS device_name,
        d.area_id,
        d.device_type,
        d.status,
        d.mode
      FROM automation_rules r
      JOIN devices d
        ON r.device_id = d.id
      WHERE d.area_id = ?
        AND d.mode = 'automatic'
        AND r.is_enabled = 1
    `, [areaId]);

    for (const rule of rules) {
      const deviceId = Number(rule.device_id);

      if (
        !["pump", "fan", "light"].includes(
          rule.device_type
        )
      ) {
        continue;
      }

      if (!supportedSensors.includes(rule.sensor_type)) {
        continue;
      }

      const rawValue = sensorData[rule.sensor_type];

      if (
        rawValue === undefined ||
        rawValue === null ||
        rawValue === ""
      ) {
        continue;
      }

      const sensorValue = Number(rawValue);

      if (!Number.isFinite(sensorValue)) {
        continue;
      }

      // Kiem tra lenh dang cho phan hoi
      const pending = pendingCommands.get(deviceId);

      if (pending) {
        const elapsed = Date.now() - pending.sentAt;

        if (elapsed < COMMAND_TIMEOUT) {
          continue;
        }

        pendingCommands.delete(deviceId);

        console.warn(
          `[AUTO] Device ${deviceId}: het thoi gian cho`
        );
      }

      const desiredStatus = calculateDesiredStatus(
        rule,
        sensorValue
      );

      // Khong can thay doi trang thai
      if (
        desiredStatus === null ||
        desiredStatus === rule.status
      ) {
        continue;
      }

      // Kiem tra lai che do truoc khi gui lenh
      const [current] = await pool.execute(`
        SELECT d.mode, d.status, r.is_enabled
        FROM devices d
        JOIN automation_rules r
          ON r.device_id = d.id
        WHERE d.id = ?
      `, [deviceId]);

      if (
        current.length === 0 ||
        current[0].mode !== "automatic" ||
        Number(current[0].is_enabled) !== 1 ||
        current[0].status === desiredStatus
      ) {
        continue;
      }

      pendingCommands.set(deviceId, {
        status: desiredStatus,
        sentAt: Date.now()
      });

      try {
        await publishDeviceControl({

  device_id: deviceId,

  area_id: areaId,

  device_type: rule.device_type,

  status: desiredStatus,

  control_source: "automatic",

  reason: desiredStatus === "ON"
    ? "Cảm biến đạt điều kiện bật tự động"
    : "Cảm biến đạt điều kiện tắt tự động",

  sensor_type: rule.sensor_type,

  sensor_value: sensorValue

});

        console.log("============================");
        console.log("[AUTO] Dieu khien tu dong");
        console.log("Thiet bi:", rule.device_name);
        console.log("Cam bien:", rule.sensor_type);
        console.log("Gia tri:", sensorValue);
        console.log("Nguong bat:", rule.on_threshold);
        console.log("Nguong tat:", rule.off_threshold);
        console.log("Lenh:", desiredStatus);
        console.log("============================");

      } catch (error) {
        pendingCommands.delete(deviceId);

        console.error(
          "[AUTO] Loi gui lenh:",
          error.message
        );
      }
    }

  } catch (error) {
    console.error(
      "[AUTO] Loi xu ly:",
      error.message
    );

  } finally {
    processingAreas.delete(areaId);
  }
}

// ========================================
// XAC NHAN TRANG THAI TU WOKWI
// ========================================

function confirmDeviceStatus(deviceId, status) {
  deviceId = Number(deviceId);

  const pending = pendingCommands.get(deviceId);

  if (pending && pending.status === status) {
    pendingCommands.delete(deviceId);

    console.log(
      `[AUTO] Device ${deviceId} confirmed: ${status}`
    );
  }
}

module.exports = {
  processAutomation,
  confirmDeviceStatus,
  calculateDesiredStatus
};
