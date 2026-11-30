
const { pool } = require("../config/database");

// ========================================
// CAU HINH CAM BIEN
// ========================================

const SENSOR_CONFIG = {
  temperature: {
    name: "Nhiệt độ",
    unit: "°C"
  },

  air_humidity: {
    name: "Độ ẩm không khí",
    unit: "%"
  },

  soil_moisture: {
    name: "Độ ẩm đất",
    unit: "%"
  },

  light_intensity: {
    name: "Ánh sáng",
    unit: "lux"
  }
};

// ========================================
// CAU HINH KHOANG THOI GIAN
// ========================================

const PERIOD_CONFIG = {
  "24h": {
    interval: "24 HOUR",
    format: "%Y-%m-%d %H:00:00",
    groupBy: "hour"
  },

  "7d": {
    interval: "7 DAY",
    format: "%Y-%m-%d",
    groupBy: "day"
  },

  "30d": {
    interval: "30 DAY",
    format: "%Y-%m-%d",
    groupBy: "day"
  }
};

// ========================================
// HAM HO TRO
// ========================================

function validAreaId(areaId) {
  return (
    Number.isSafeInteger(areaId) &&
    areaId > 0
  );
}

function toNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

function hasKey(object, key) {
  return Object.prototype.hasOwnProperty.call(
    object,
    key
  );
}

// ========================================
// 1. LICH SU DU LIEU CAM BIEN
// ========================================

exports.getSensorHistory = async (req, res) => {

  try {

    const areaId = Number(
      req.query.area_id ?? 1
    );

    const sensorType =
      req.query.sensor_type ?? "temperature";

    const period =
      req.query.period ?? "24h";

    // Kiem tra khu vuc

    if (!validAreaId(areaId)) {
      return res.status(400).json({
        success: false,
        message: "ID khu vực không hợp lệ"
      });
    }

    // Kiem tra loai cam bien

    if (
      typeof sensorType !== "string" ||
      !hasKey(SENSOR_CONFIG, sensorType)
    ) {
      return res.status(400).json({
        success: false,
        message: "Loại cảm biến không hợp lệ"
      });
    }

    // Kiem tra khoang thoi gian

    if (
      typeof period !== "string" ||
      !hasKey(PERIOD_CONFIG, period)
    ) {
      return res.status(400).json({
        success: false,
        message: "Chỉ hỗ trợ 24h, 7d hoặc 30d"
      });
    }

    const config = PERIOD_CONFIG[period];

    // sensorType va interval da duoc
    // kiem tra bang danh sach cho phep

    const sql = `
      SELECT
        DATE_FORMAT(
          recorded_at,
          '${config.format}'
        ) AS time_label,

        ROUND(
          AVG(${sensorType}), 2
        ) AS avg_value,

        ROUND(
          MIN(${sensorType}), 2
        ) AS min_value,

        ROUND(
          MAX(${sensorType}), 2
        ) AS max_value,

        COUNT(${sensorType}) AS sample_count

      FROM sensor_readings

      WHERE area_id = ?

        AND recorded_at >=
          DATE_SUB(
            NOW(),
            INTERVAL ${config.interval}
          )

        AND recorded_at <= NOW()

        AND ${sensorType} IS NOT NULL

      GROUP BY time_label

      ORDER BY time_label ASC
    `;

    const [rows] = await pool.execute(
      sql,
      [areaId]
    );

    const data = rows.map(row => ({
      time_label: row.time_label,
      avg_value: toNumber(row.avg_value),
      min_value: toNumber(row.min_value),
      max_value: toNumber(row.max_value),
      sample_count: Number(row.sample_count)
    }));

    return res.json({
      success: true,

      area_id: areaId,

      sensor_type: sensorType,

      sensor_name:
        SENSOR_CONFIG[sensorType].name,

      unit:
        SENSOR_CONFIG[sensorType].unit,

      period,

      group_by: config.groupBy,

      count: data.length,

      data
    });

  } catch (error) {

    console.error(
      "[STATISTICS] History error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể lấy lịch sử cảm biến"
    });
  }
};

// ========================================
// 2. THONG KE TONG HOP CAM BIEN
// ========================================

exports.getSensorSummary = async (req, res) => {

  try {

    const areaId = Number(
      req.query.area_id ?? 1
    );

    const period =
      req.query.period ?? "24h";

    if (!validAreaId(areaId)) {
      return res.status(400).json({
        success: false,
        message: "ID khu vực không hợp lệ"
      });
    }

    if (
      typeof period !== "string" ||
      !hasKey(PERIOD_CONFIG, period)
    ) {
      return res.status(400).json({
        success: false,
        message: "Khoảng thời gian không hợp lệ"
      });
    }

    const config = PERIOD_CONFIG[period];

    const sql = `
      SELECT

        COUNT(*) AS total_readings,

        ROUND(AVG(temperature), 2)
          AS temperature_avg,

        ROUND(MIN(temperature), 2)
          AS temperature_min,

        ROUND(MAX(temperature), 2)
          AS temperature_max,

        ROUND(AVG(air_humidity), 2)
          AS air_humidity_avg,

        ROUND(MIN(air_humidity), 2)
          AS air_humidity_min,

        ROUND(MAX(air_humidity), 2)
          AS air_humidity_max,

        ROUND(AVG(soil_moisture), 2)
          AS soil_moisture_avg,

        ROUND(MIN(soil_moisture), 2)
          AS soil_moisture_min,

        ROUND(MAX(soil_moisture), 2)
          AS soil_moisture_max,

        ROUND(AVG(light_intensity), 2)
          AS light_intensity_avg,

        ROUND(MIN(light_intensity), 2)
          AS light_intensity_min,

        ROUND(MAX(light_intensity), 2)
          AS light_intensity_max,

        MIN(recorded_at)
          AS first_recorded_at,

        MAX(recorded_at)
          AS last_recorded_at

      FROM sensor_readings

      WHERE area_id = ?

        AND recorded_at >=
          DATE_SUB(
            NOW(),
            INTERVAL ${config.interval}
          )

        AND recorded_at <= NOW()
    `;

    const [rows] = await pool.execute(
      sql,
      [areaId]
    );

    const row = rows[0];

    const data = {
      total_readings:
        Number(row.total_readings),

      first_recorded_at:
        row.first_recorded_at,

      last_recorded_at:
        row.last_recorded_at,

      sensors: {}
    };

    for (const sensorType of Object.keys(
      SENSOR_CONFIG
    )) {

      data.sensors[sensorType] = {

        name:
          SENSOR_CONFIG[sensorType].name,

        unit:
          SENSOR_CONFIG[sensorType].unit,

        avg: toNumber(
          row[`${sensorType}_avg`]
        ),

        min: toNumber(
          row[`${sensorType}_min`]
        ),

        max: toNumber(
          row[`${sensorType}_max`]
        )
      };
    }

    return res.json({
      success: true,
      area_id: areaId,
      period,
      data
    });

  } catch (error) {

    console.error(
      "[STATISTICS] Summary error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể lấy thống kê cảm biến"
    });
  }
};

// ========================================
// 3. LICH SU HOAT DONG THIET BI
// ========================================

exports.getDeviceLogs = async (req, res) => {

  try {

    const areaId = Number(
      req.query.area_id ?? 1
    );

    const limit = Number(
      req.query.limit ?? 50
    );

    if (!validAreaId(areaId)) {
      return res.status(400).json({
        success: false,
        message: "ID khu vực không hợp lệ"
      });
    }

    if (
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 200
    ) {
      return res.status(400).json({
        success: false,
        message: "Limit phải từ 1 đến 200"
      });
    }

    const params = [areaId];

    let sql = `
      SELECT

        dl.id,

        dl.device_id,

        d.name AS device_name,

        d.device_type,

        d.area_id,

        a.name AS area_name,

        dl.action,

        dl.created_at

      FROM device_logs dl

      INNER JOIN devices d
        ON dl.device_id = d.id

      LEFT JOIN farm_areas a
        ON d.area_id = a.id

      WHERE d.area_id = ?
    `;

    // Loc theo thiet bi neu co

    if (req.query.device_id !== undefined) {

      const deviceId = Number(
        req.query.device_id
      );

      if (!validAreaId(deviceId)) {
        return res.status(400).json({
          success: false,
          message: "ID thiết bị không hợp lệ"
        });
      }

      sql += " AND dl.device_id = ?";

      params.push(deviceId);
    }

    // limit da duoc kiem tra la so nguyen

    sql += `
      ORDER BY
        dl.created_at DESC,
        dl.id DESC

      LIMIT ${limit}
    `;

    const [rows] = await pool.execute(
      sql,
      params
    );

    return res.json({
      success: true,
      count: rows.length,
      data: rows
    });

  } catch (error) {

    console.error(
      "[STATISTICS] Device logs error:",
      error.message
    );

    return res.status(500).json({
      success: false,
      message: "Không thể lấy lịch sử thiết bị"
    });
  }
};
