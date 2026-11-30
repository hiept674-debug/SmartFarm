const { randomUUID } = require("crypto");

const commandMetadata = new Map();

const METADATA_TIMEOUT = 60000;
const mqtt = require("mqtt");
const { pool } = require("../config/database");
const fs = require("fs");
const path = require("path");

let mqttClient;
const { processAlerts } = require("./alertService");
const SENSOR_TOPIC = "smartfarm/sensors";
const CONTROL_TOPIC = "smartfarm/devices/control";
const STATUS_TOPIC = "smartfarm/devices/status";
const {
  processAutomation,
  confirmDeviceStatus
} = require("./autoControlService");
// ========================================
// KET NOI MQTT BROKER
// ========================================

function connectMQTT() {
  const host = process.env.MQTT_HOST;
  const port = process.env.MQTT_PORT || 8883;
  const username = process.env.MQTT_USERNAME;
  const password = process.env.MQTT_PASSWORD;

  if (!host || !username || !password) {
    console.error("Thiếu cấu hình MQTT");
    return;
  }

  const caPath = path.join(
    __dirname,
    "../../certs/emqx-ca.crt"
  );

  if (!fs.existsSync(caPath)) {
    console.error("Không tìm thấy chứng chỉ CA");
    return;
  }

  mqttClient = mqtt.connect(
    `mqtts://${host}:${port}`,
    {
      username,
      password,
      clientId: `smartfarm_backend_${Date.now()}`,
      ca: fs.readFileSync(caPath),
      rejectUnauthorized: true,
      clean: true,
      connectTimeout: 30000,
      reconnectPeriod: 5000,
      keepalive: 60
    }
  );

  mqttClient.on("connect", () => {
    console.log("Đã kết nối EMQX Cloud");

    mqttClient.subscribe(
      [SENSOR_TOPIC, STATUS_TOPIC],
      { qos: 1 },
      (error, granted) => {
        if (error) {
          console.error("Lỗi subscribe:", error.message);
          return;
        }

        for (const item of granted || []) {
          if (item.qos >= 128) {
            console.error(
              "Broker từ chối:", item.topic
            );
          } else {
            console.log(
              "Đang lắng nghe", item.topic
            );
          }
        }
      }
    );
  });

  


mqttClient.on("message", async (topic, message) => {
  try {
    const data = JSON.parse(message.toString());

    if (topic === SENSOR_TOPIC) {
      console.log("[MQTT] Nhận dữ liệu cảm biến");

      const saved = await saveSensorData(data);

      console.log("[DEBUG] saved =", saved);

      if (saved) {
        console.log("[DEBUG] Bắt đầu xử lý tự động và cảnh báo");

        const results = await Promise.allSettled([
          processAutomation(
            data,
            publishDeviceControl
          ),
          processAlerts(data)
        ]);

        results.forEach((result, index) => {
          if (result.status === "rejected") {
            console.error(
              index === 0 ? "[AUTO ERROR]" : "[ALERT ERROR]",
              result.reason
            );
          }
        });

        console.log("[DEBUG] Kết thúc xử lý");
      } else {
        console.log("[DEBUG] Bỏ qua vì chưa lưu cảm biến");
      }
    }

    if (topic === STATUS_TOPIC) {
      await saveDeviceStatus(data);
    }

  } catch (error) {
    console.error("[MQTT ERROR]", error);
  }
});




  mqttClient.on("error", (error) => {
    console.error("Lỗi MQTT:", error.message);
  });

  mqttClient.on("reconnect", () => {
    console.log("Đang kết nối lại EMQX Cloud...");
  });

  mqttClient.on("offline", () => {
    console.log("MQTT đang mất kết nối");
  });

  mqttClient.on("close", () => {
    console.log("Kết nối MQTT đã đóng");
  });

  return mqttClient;
}

// ========================================
// LUU DU LIEU CAM BIEN
// ========================================


async function saveSensorData(data) {
  const {
    area_id,
    temperature,
    air_humidity,
    soil_moisture,
    light_intensity
  } = data;

  const values = [
    temperature,
    air_humidity,
    soil_moisture,
    light_intensity
  ];

  if (
    !Number.isInteger(Number(area_id)) ||
    Number(area_id) <= 0 ||
    values.some(v =>
      v === undefined ||
      v === null ||
      v === "" ||
      !Number.isFinite(Number(v))
    )
  ) {
    console.error("Dữ liệu cảm biến không hợp lệ");
    return false;
  }

  await pool.execute(`
    INSERT INTO sensor_readings (
      area_id,
      temperature,
      air_humidity,
      soil_moisture,
      light_intensity
    )
    VALUES (?, ?, ?, ?, ?)
  `, [
    Number(area_id),
    Number(temperature),
    Number(air_humidity),
    Number(soil_moisture),
    Number(light_intensity)
  ]);

  console.log("Đã lưu dữ liệu cảm biến:", data);

  return true;
}


// ========================================
// GUI LENH DIEU KHIEN DEN WOKWI
// ========================================


function publishDeviceControl(device) {

  return new Promise((resolve, reject) => {

    if (!mqttClient || !mqttClient.connected) {

      return reject(
        new Error("MQTT chưa kết nối")
      );
    }

    const commandId = randomUUID();

    const command = {

      command_id: commandId,

      device_id: Number(device.device_id),

      area_id: Number(device.area_id),

      device_type: device.device_type,

      status: device.status
    };

    const metadata = {

      ...command,

      control_source:
        ["manual", "automatic", "system"]
          .includes(device.control_source)
          ? device.control_source
          : "unknown",

      reason: device.reason ?? null,

      sensor_type: device.sensor_type ?? null,

      sensor_value: device.sensor_value ?? null,

      sent_at: Date.now()
    };

    commandMetadata.set(
      commandId,
      metadata
    );

    // Xoa thong tin lenh het han

    const timer = setTimeout(() => {

      commandMetadata.delete(commandId);

    }, METADATA_TIMEOUT);

    timer.unref?.();

    const payload = JSON.stringify(command);

    mqttClient.publish(

      CONTROL_TOPIC,

      payload,

      {
        qos: 1,
        retain: false
      },

      error => {

        if (error) {

          clearTimeout(timer);

          commandMetadata.delete(commandId);

          return reject(error);
        }

        console.log(
          "[MQTT] Đã gửi lệnh:",
          payload
        );

        console.log(
          "[MQTT] Nguồn điều khiển:",
          metadata.control_source
        );

        resolve(commandId);
      }
    );
  });
}

// ========================================
// NHAN PHAN HOI TRANG THAI TU WOKWI
// ========================================


async function saveDeviceStatus(data) {

  const {

    device_id,
    area_id,
    device_type,
    status,
    command_id,
    sync

  } = data;

  const deviceId = Number(device_id);
  const areaId = Number(area_id);

  // Kiem tra du lieu

  if (

    !Number.isSafeInteger(deviceId) ||

    deviceId <= 0 ||

    areaId !== 1 ||

    !["pump", "fan", "light"]
      .includes(device_type) ||

    !["ON", "OFF"].includes(status)

  ) {

    console.error(
      "[MQTT] Phản hồi không hợp lệ"
    );

    return;
  }

  const validCommandId =

    typeof command_id === "string" &&

    command_id.length > 0 &&

    command_id.length <= 64

      ? command_id

      : null;

  const metadata = validCommandId

    ? commandMetadata.get(validCommandId)

    : null;

  // Doi chieu thong tin lenh

  if (metadata) {

    if (

      metadata.device_id !== deviceId ||

      metadata.area_id !== areaId ||

      metadata.device_type !== device_type ||

      metadata.status !== status

    ) {

      console.error(
        "[MQTT] Phản hồi không khớp lệnh"
      );

      return;
    }
  }

  let source = "unknown";

  let reason = null;

  let sensorType = null;

  let sensorValue = null;

  if (metadata) {

    source = metadata.control_source;

    reason = metadata.reason;

    sensorType = metadata.sensor_type;

    sensorValue = metadata.sensor_value;

  } else if (
    !validCommandId &&
    sync === true
  ) {

    source = "system";

    reason =
      "Đồng bộ trạng thái từ Wokwi";
  }

  const connection =
    await pool.getConnection();

  try {

    await connection.beginTransaction();

    // Khoa ban ghi thiet bi

    const [devices] =
      await connection.execute(

        `SELECT id, status

         FROM devices

         WHERE id = ?

         AND area_id = ?

         AND device_type = ?

         FOR UPDATE`,

        [
          deviceId,
          areaId,
          device_type
        ]
      );

    if (devices.length === 0) {

      await connection.rollback();

      console.error(
        "Không tìm thấy thiết bị"
      );

      return;
    }

    // Kiem tra lenh da duoc ghi lich su

    if (validCommandId) {

      const [existingLogs] =
        await connection.execute(

          `SELECT id

           FROM device_logs

           WHERE command_id = ?

           LIMIT 1`,

          [validCommandId]
        );

      if (existingLogs.length > 0) {

        await connection.rollback();

        commandMetadata.delete(
          validCommandId
        );

        console.log(
          "[MQTT] Bỏ qua phản hồi trùng"
        );

        return;
      }
    }

    const oldStatus = devices[0].status;

    // Chi ghi lich su khi thay doi trang thai

    if (oldStatus !== status) {

      await connection.execute(

        `UPDATE devices

         SET status = ?

         WHERE id = ?`,

        [
          status,
          deviceId
        ]
      );

      await connection.execute(

        `INSERT INTO device_logs (

          device_id,

          action,

          control_source,

          command_id,

          reason,

          sensor_type,

          sensor_value

        )

        VALUES (?, ?, ?, ?, ?, ?, ?)`,

        [

          deviceId,

          status,

          source,

          validCommandId,

          reason,

          sensorType,

          sensorValue

        ]
      );

      console.log(
        "[DEVICE LOG]",
        {
          device_id: deviceId,
          status,
          source,
          reason,
          sensor_type: sensorType,
          sensor_value: sensorValue
        }
      );
    }

    await connection.commit();

    // Xac nhan lenh tu dong da xu ly

    confirmDeviceStatus(
      deviceId,
      status
    );

    if (validCommandId) {

      commandMetadata.delete(
        validCommandId
      );
    }

    console.log(
      "[MQTT] Đã xác nhận trạng thái:",
      deviceId,
      status
    );

  } catch (error) {

    await connection.rollback();

    throw error;

  } finally {

    connection.release();
  }
}


module.exports = {
  connectMQTT,
  publishDeviceControl,
  processAlerts
};
