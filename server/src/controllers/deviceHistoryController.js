
const { pool } = require("../config/database");

// ========================================
// 1. CAU HINH BO LOC
// ========================================

const PERIOD_HOURS = {
  "24h": 24,
  "7d": 168,
  "30d": 720
};

const VALID_SOURCES = [
  "all",
  "manual",
  "automatic",
  "system",
  "unknown"
];

const VALID_ACTIONS = [
  "all",
  "ON",
  "OFF"
];

// ========================================
// 2. KIEM TRA THAM SO
// ========================================

function parsePositiveInteger(value) {

  if (
    typeof value !== "string" &&
    typeof value !== "number"
  ) {
    return null;
  }

  const number = Number(value);

  if (
    !Number.isSafeInteger(number) ||
    number <= 0
  ) {
    return null;
  }

  return number;
}

function buildFilters(query) {

  const areaId = parsePositiveInteger(
    query.area_id ?? 1
  );

  const period = query.period ?? "24h";

  const source = query.source ?? "all";

  const action = query.action ?? "all";

  if (!areaId) {
    throw new Error("area_id không hợp lệ");
  }

  if (
    typeof period !== "string" ||
    !Object.prototype.hasOwnProperty.call(
      PERIOD_HOURS,
      period
    )
  ) {
    throw new Error("period không hợp lệ");
  }

  if (!VALID_SOURCES.includes(source)) {
    throw new Error("source không hợp lệ");
  }

  if (!VALID_ACTIONS.includes(action)) {
    throw new Error("action không hợp lệ");
  }

  const conditions = [
    "d.area_id = ?",
    "dl.created_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)",
    "dl.created_at <= NOW()"
  ];

  const params = [
    areaId,
    PERIOD_HOURS[period]
  ];

  if (
    query.device_id !== undefined &&
    query.device_id !== "all"
  ) {

    const deviceId = parsePositiveInteger(
      query.device_id
    );

    if (!deviceId) {
      throw new Error(
        "device_id không hợp lệ"
      );
    }

    conditions.push("dl.device_id = ?");

    params.push(deviceId);
  }

  if (source !== "all") {

    conditions.push(
      "dl.control_source = ?"
    );

    params.push(source);
  }

  if (action !== "all") {

    conditions.push("dl.action = ?");

    params.push(action);
  }

  return {
    where: conditions.join(" AND "),
    params
  };
}

// ========================================
// 3. LAY LICH SU CO PHAN TRANG
// ========================================

exports.getDeviceHistory = async (req, res) => {

  let filters;

  try {

    filters = buildFilters(req.query);

  } catch (error) {

    return res.status(400).json({
      success: false,
      message: error.message
    });
  }

  const page = parsePositiveInteger(
    req.query.page ?? 1
  );

  const limit = parsePositiveInteger(
    req.query.limit ?? 20
  );

  if (
    !page ||
    !limit ||
    limit > 100 ||
    page > 100000
  ) {

    return res.status(400).json({
      success: false,
      message: "page hoặc limit không hợp lệ"
    });
  }

  const offset = (page - 1) * limit;

  try {

    const [countRows] = await pool.execute(

      `SELECT COUNT(*) AS total

       FROM device_logs dl

       JOIN devices d
         ON dl.device_id = d.id

       WHERE ${filters.where}`,

      filters.params
    );

    const total = Number(
      countRows[0].total
    );

    const [rows] = await pool.execute(

      `SELECT

         dl.id,

         dl.device_id,

         d.name AS device_name,

         d.device_type,

         d.area_id,

         dl.action,

         dl.control_source,

         dl.command_id,

         dl.reason,

         dl.sensor_type,

         dl.sensor_value,

         dl.created_at

       FROM device_logs dl

       JOIN devices d
         ON dl.device_id = d.id

       WHERE ${filters.where}

       ORDER BY
         dl.created_at DESC,
         dl.id DESC

       LIMIT ? OFFSET ?`,

      [
        ...filters.params,
        limit,
        offset
      ]
    );

    return res.json({

      success: true,

      data: rows,

      pagination: {

        page,

        limit,

        total,

        total_pages: Math.ceil(
          total / limit
        ),

        has_more:
          offset + rows.length < total
      }
    });

  } catch (error) {

    console.error(
      "[HISTORY] Lỗi:",
      error.message
    );

    return res.status(500).json({

      success: false,

      message:
        "Không thể lấy lịch sử thiết bị"
    });
  }
};

// ========================================
// 4. THONG KE HOAT DONG
// ========================================

exports.getDeviceActivitySummary =
  async (req, res) => {

    let filters;

    try {

      filters = buildFilters(req.query);

    } catch (error) {

      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    try {

      const [rows] = await pool.execute(

        `SELECT

          COUNT(*) AS total,

          COALESCE(SUM(
            CASE WHEN dl.action = 'ON'
            THEN 1 ELSE 0 END
          ), 0) AS total_on,

          COALESCE(SUM(
            CASE WHEN dl.action = 'OFF'
            THEN 1 ELSE 0 END
          ), 0) AS total_off,

          COALESCE(SUM(
            CASE WHEN dl.control_source = 'manual'
            THEN 1 ELSE 0 END
          ), 0) AS manual,

          COALESCE(SUM(
            CASE WHEN dl.control_source = 'automatic'
            THEN 1 ELSE 0 END
          ), 0) AS automatic,

          COALESCE(SUM(
            CASE WHEN dl.control_source = 'system'
            THEN 1 ELSE 0 END
          ), 0) AS system,

          COALESCE(SUM(
            CASE WHEN dl.control_source = 'unknown'
            THEN 1 ELSE 0 END
          ), 0) AS unknown

         FROM device_logs dl

         JOIN devices d
           ON dl.device_id = d.id

         WHERE ${filters.where}`,

        filters.params
      );

      const summary = Object.fromEntries(

        Object.entries(rows[0]).map(
          ([key, value]) => [
            key,
            Number(value)
          ]
        )
      );

      const [byDevice] = await pool.execute(

        `SELECT

           d.id AS device_id,

           d.name AS device_name,

           d.device_type,

           COUNT(*) AS total,

           SUM(
             CASE WHEN dl.action = 'ON'
             THEN 1 ELSE 0 END
           ) AS total_on,

           SUM(
             CASE WHEN dl.action = 'OFF'
             THEN 1 ELSE 0 END
           ) AS total_off

         FROM device_logs dl

         JOIN devices d
           ON dl.device_id = d.id

         WHERE ${filters.where}

         GROUP BY
           d.id,
           d.name,
           d.device_type

         ORDER BY d.id ASC`,

        filters.params
      );

      return res.json({

        success: true,

        data: {

          ...summary,

          by_device: byDevice.map(
            item => ({

              ...item,

              total: Number(item.total),

              total_on: Number(
                item.total_on
              ),

              total_off: Number(
                item.total_off
              )
            })
          )
        }
      });

    } catch (error) {

      console.error(
        "[ACTIVITY] Lỗi:",
        error.message
      );

      return res.status(500).json({

        success: false,

        message:
          "Không thể thống kê hoạt động"
      });
    }
};
