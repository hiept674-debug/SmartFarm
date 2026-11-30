#include <ArduinoJson.h>
#include <Arduino.h>
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <PubSubClient.h>
#include <DHTesp.h>
#include <math.h>
#include <time.h>

// =====================================
// CAU HINH WIFI
// =====================================

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// =====================================
// CAU HINH EMQX CLOUD
// =====================================

const char* MQTT_HOST = "e1eca02b.ala.asia-southeast1.emqxsl.com";
const int MQTT_PORT = 8883;

const char* MQTT_USERNAME = "smartfarm_wokwi";
const char* MQTT_PASSWORD = "123456";

const char* SENSOR_TOPIC = "smartfarm/sensors";
const char* CONTROL_TOPIC = "smartfarm/devices/control";
const char* STATUS_TOPIC = "smartfarm/devices/status";
// Dan toan bo noi dung file emqx-ca.crt vao day
const char* ROOT_CA = R"PEM(
-----BEGIN CERTIFICATE-----
MIIDjjCCAnagAwIBAgIQAzrx5qcRqaC7KGSxHQn65TANBgkqhkiG9w0BAQsFADBh
MQswCQYDVQQGEwJVUzEVMBMGA1UEChMMRGlnaUNlcnQgSW5jMRkwFwYDVQQLExB3
d3cuZGlnaWNlcnQuY29tMSAwHgYDVQQDExdEaWdpQ2VydCBHbG9iYWwgUm9vdCBH
MjAeFw0xMzA4MDExMjAwMDBaFw0zODAxMTUxMjAwMDBaMGExCzAJBgNVBAYTAlVT
MRUwEwYDVQQKEwxEaWdpQ2VydCBJbmMxGTAXBgNVBAsTEHd3dy5kaWdpY2VydC5j
b20xIDAeBgNVBAMTF0RpZ2lDZXJ0IEdsb2JhbCBSb290IEcyMIIBIjANBgkqhkiG
9w0BAQEFAAOCAQ8AMIIBCgKCAQEAuzfNNNx7a8myaJCtSnX/RrohCgiN9RlUyfuI
2/Ou8jqJkTx65qsGGmvPrC3oXgkkRLpimn7Wo6h+4FR1IAWsULecYxpsMNzaHxmx
1x7e/dfgy5SDN67sH0NO3Xss0r0upS/kqbitOtSZpLYl6ZtrAGCSYP9PIUkY92eQ
q2EGnI/yuum06ZIya7XzV+hdG82MHauVBJVJ8zUtluNJbd134/tJS7SsVQepj5Wz
tCO7TG1F8PapspUwtP1MVYwnSlcUfIKdzXOS0xZKBgyMUNGPHgm+F6HmIcr9g+UQ
vIOlCsRnKPZzFBQ9RnbDhxSJITRNrw9FDKZJobq7nMWxM4MphQIDAQABo0IwQDAP
BgNVHRMBAf8EBTADAQH/MA4GA1UdDwEB/wQEAwIBhjAdBgNVHQ4EFgQUTiJUIBiV
5uNu5g/6+rkS7QYXjzkwDQYJKoZIhvcNAQELBQADggEBAGBnKJRvDkhj6zHd6mcY
1Yl9PMWLSn/pvtsrF9+wX3N3KjITOYFnQoQj8kVnNeyIv/iPsGEMNKSuIEyExtv4
NeF22d+mQrvHRAiGfzZ0JFrabA0UWTW98kndth/Jsw1HKj2ZL7tcu7XUIOGZX1NG
Fdtom/DzMNU+MeKNhJ7jitralj41E6Vf8PlwUHBHQRFXGU7Aj64GxJUTFy8bJZ91
8rGOmaFvE7FBcf6IKshPECBV1/MUReXgRPTqh5Uykw7+U0b6LJ3/iyK5S9kJRaTe
pLiaWN0bfVKfjllDiIGknibVb63dDcY3fe0Dkhvld1927jyNxF1WW6LZZm6zNTfl
MrY=
-----END CERTIFICATE-----

)PEM";

// =====================================
// KHAI BAO CAM BIEN VA LED AO
// =====================================

#define DHT_PIN 15
#define SOIL_PIN 34
#define LIGHT_PIN 35

#define PUMP_PIN 26
#define FAN_PIN 27
#define LED_PIN 25

DHTesp dhtSensor;

WiFiClientSecure secureClient;
PubSubClient mqttClient(secureClient);

unsigned long lastSend = 0;
unsigned long lastReconnect = 0;

const unsigned long SEND_INTERVAL = 5000;

// =====================================
// KET NOI WIFI
// =====================================


void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.disconnect();
  delay(1000);

  Serial.println("Connecting to Wokwi-GUEST...");

  WiFi.begin("Wokwi-GUEST", "", 6);

  unsigned long startTime = millis();

  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");

    if (millis() - startTime >= 20000) {
      Serial.println();
      Serial.println("WiFi connection timeout!");
      Serial.print("WiFi status: ");
      Serial.println(WiFi.status());

      delay(3000);
      ESP.restart();
      return;
    }
  }

  Serial.println();
  Serial.println("WiFi connected!");

  Serial.print("IP address: ");
  Serial.println(WiFi.localIP());
}



void publishDeviceStatus(
  int deviceId,
  const char* deviceType,
  const char* status,
  const char* commandId = ""
) {

  JsonDocument doc;

  doc["device_id"] = deviceId;
  doc["area_id"] = 1;
  doc["device_type"] = deviceType;
  doc["status"] = status;

  if (
    commandId != nullptr &&
    strlen(commandId) > 0
  ) {

    doc["command_id"] = commandId;

  } else {

    doc["sync"] = true;
  }

  char payload[384];

  serializeJson(
    doc,
    payload,
    sizeof(payload)
  );

  bool published = mqttClient.publish(
    STATUS_TOPIC,
    payload
  );

  if (published) {

    Serial.println(
      "===== DEVICE STATUS SENT ====="
    );

    Serial.println(payload);

  } else {

    Serial.println(
      "Failed to publish device status"
    );
  }
}


void syncAllDeviceStatus() {
  Serial.println("===== SYNC DEVICE STATUS =====");

  publishDeviceStatus(
    1,
    "pump",
    digitalRead(PUMP_PIN) == HIGH ? "ON" : "OFF"
  );

  publishDeviceStatus(
    2,
    "fan",
    digitalRead(FAN_PIN) == HIGH ? "ON" : "OFF"
  );

  publishDeviceStatus(
    3,
    "light",
    digitalRead(LED_PIN) == HIGH ? "ON" : "OFF"
  );

  Serial.println("Device status sync sent!");
}


void mqttCallback(
  char* topic,
  byte* payload,
  unsigned int length
) {

  if (
    strcmp(topic, CONTROL_TOPIC) != 0
  ) {
    return;
  }

  JsonDocument doc;

  DeserializationError error =
    deserializeJson(
      doc,
      payload,
      length
    );

  if (error) {

    Serial.println("Invalid MQTT JSON");

    return;
  }

  int deviceId =
    doc["device_id"] | 0;

  int areaId =
    doc["area_id"] | 0;

  const char* deviceType =
    doc["device_type"] | "";

  const char* status =
    doc["status"] | "";

  const char* commandId =
    doc["command_id"] | "";

  if (areaId != 1) {

    Serial.println("Invalid area");

    return;
  }

  if (
    strcmp(status, "ON") != 0 &&
    strcmp(status, "OFF") != 0
  ) {

    Serial.println("Invalid status");

    return;
  }

  int pin = -1;

  // May bom mo phong

  if (
    deviceId == 1 &&
    strcmp(deviceType, "pump") == 0
  ) {

    pin = PUMP_PIN;
  }

  // Quat mo phong

  else if (
    deviceId == 2 &&
    strcmp(deviceType, "fan") == 0
  ) {

    pin = FAN_PIN;
  }

  // Den mo phong

  else if (
    deviceId == 3 &&
    strcmp(deviceType, "light") == 0
  ) {

    pin = LED_PIN;
  }

  if (pin == -1) {

    Serial.println("Unknown device");

    return;
  }

  bool turnOn =
    strcmp(status, "ON") == 0;

  digitalWrite(
    pin,
    turnOn ? HIGH : LOW
  );

  const char* actualStatus =
    digitalRead(pin) == HIGH
      ? "ON"
      : "OFF";

  Serial.println(
    "===== DEVICE CONTROL ====="
  );

  Serial.print("Command ID: ");
  Serial.println(commandId);

  Serial.print("Device: ");
  Serial.println(deviceType);

  Serial.print("Status: ");
  Serial.println(actualStatus);

  publishDeviceStatus(
    deviceId,
    deviceType,
    actualStatus,
    commandId
  );
}


// =====================================
// KET NOI MQTT
// =====================================



bool connectMQTT() {
  Serial.print("Connecting to EMQX Cloud...");

  String clientId = "smartfarm-wokwi-";

  clientId += String(
    (uint32_t)ESP.getEfuseMac(),
    HEX
  );

  bool connected = mqttClient.connect(
    clientId.c_str(),
    MQTT_USERNAME,
    MQTT_PASSWORD
  );

  if (connected) {
    Serial.println("Connected!");

    if (mqttClient.subscribe(CONTROL_TOPIC, 1)) {
      Serial.println("Subscribed to control topic");

      // Dong bo trang thai thiet bi
      syncAllDeviceStatus();

    } else {
      Serial.println("Subscribe request failed!");
      mqttClient.disconnect();
      return false;
    }

  } else {
    Serial.print("Failed, rc=");
    Serial.println(mqttClient.state());
  }

  return connected;
}



// =====================================
// DOC ANH SANG MO PHONG
// =====================================

float readLightLux() {
  const float GAMMA = 0.7;
  const float RL10 = 50.0;

  int raw = constrain(
    analogRead(LIGHT_PIN), 1, 4094
  );

  float voltage = raw / 4095.0 * 3.3;

  float resistance =
    10000.0 * voltage / (3.3 - voltage);

  float lux = pow(
    RL10 * 1000.0 * pow(10, GAMMA) / resistance,
    1.0 / GAMMA
  );

  return constrain(lux, 0.0f, 10000.0f);
}

// =====================================
// GUI DU LIEU CAM BIEN
// =====================================

void sendSensorData() {
  TempAndHumidity data =
    dhtSensor.getTempAndHumidity();

  if (isnan(data.temperature) ||
      isnan(data.humidity)) {
    Serial.println("DHT22 read failed!");
    return;
  }

  int soilRaw = analogRead(SOIL_PIN);

  int soilPercent = map(
    soilRaw, 0, 4095, 0, 100
  );

  float lightLux = readLightLux();

  char payload[256];

  snprintf(
    payload,
    sizeof(payload),
    "{\"area_id\":1,"
    "\"temperature\":%.1f,"
    "\"air_humidity\":%.1f,"
    "\"soil_moisture\":%d,"
    "\"light_intensity\":%.1f}",
    data.temperature,
    data.humidity,
    soilPercent,
    lightLux
  );

  if (mqttClient.publish(SENSOR_TOPIC, payload)) {
    Serial.println("===== SMARTFARM =====");
    Serial.println("Published sensor data:");
    Serial.println(payload);
  } else {
    Serial.println("Publish failed!");
  }

  
}

// =====================================
// SETUP
// =====================================

void setup() {
  Serial.begin(115200);

  dhtSensor.setup(DHT_PIN, DHTesp::DHT22);

  analogReadResolution(12);

  pinMode(PUMP_PIN, OUTPUT);
  pinMode(FAN_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);

  digitalWrite(PUMP_PIN, LOW);
  digitalWrite(FAN_PIN, LOW);
  digitalWrite(LED_PIN, LOW);

  connectWiFi();

  configTime(
    0, 0,
    "pool.ntp.org",
    "time.google.com"
  );

  Serial.print("Synchronizing clock");

  while (time(nullptr) < 1700000000) {
    delay(500);
    Serial.print(".");
  }

  Serial.println();

  secureClient.setCACert(ROOT_CA);

mqttClient.setServer(MQTT_HOST, MQTT_PORT);
mqttClient.setBufferSize(512);
mqttClient.setCallback(mqttCallback);

  connectMQTT();

  Serial.println("SmartFarm Wokwi started!");
}

// =====================================
// LOOP
// =====================================

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(500);
    return;
  }

  if (!mqttClient.connected()) {
    if (millis() - lastReconnect >= 5000) {
      lastReconnect = millis();
      connectMQTT();
    }

    delay(10);
    return;
  }

  mqttClient.loop();

  if (millis() - lastSend >= SEND_INTERVAL) {
    lastSend = millis();
    sendSensorData();
  }

  delay(10);
}
