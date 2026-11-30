
require("dotenv").config();
const mqtt = require("mqtt");

const host = process.env.MQTT_HOST;
const port = process.env.MQTT_PORT || 8883;

const client = mqtt.connect(`mqtt://${host}:${port}`, {
  username: process.env.MQTT_USERNAME,
  password: process.env.MQTT_PASSWORD,
  clientId: `smartfarm_simulator_${Date.now()}`,
  clean: true,
  reconnectPeriod: 5000
});

client.on("connect", () => {
  console.log("ESP32 giả lập đã kết nối HiveMQ");

  setInterval(() => {
    const sensorData = {
      area_id: 1,
      temperature: Number((25 + Math.random() * 8).toFixed(1)),
      air_humidity: Math.floor(60 + Math.random() * 25),
      soil_moisture: Math.floor(30 + Math.random() * 40),
      light_intensity: Math.floor(500 + Math.random() * 500)
    };

    client.publish(
      "smartfarm/sensors",
      JSON.stringify(sensorData),
      { qos: 1 },
      (error) => {
        if (error) {
          console.error("Gửi dữ liệu thất bại:", error.message);
        } else {
          console.log("Đã gửi:", sensorData);
        }
      }
    );
  }, 5000);
});

client.on("error", (error) => {
  console.error("Simulator MQTT error:", error.message);
});
