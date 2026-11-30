const swaggerDocument = {
  openapi: "3.0.3",

  info: {
    title: "SmartFarm API",
    version: "1.0.0",
    description:
      "API quản lý trang trại thông minh, giám sát cảm biến ESP32 Wokwi, điều khiển thiết bị MQTT, tự động hóa, thống kê và cảnh báo.",
  },

  servers: [
    {
      url: "https://smartfarm-xfa6.onrender.com",
      description: "Render Cloud",
    },
    {
      url: "http://localhost:3000",
      description: "Local Development",
    },
  ],

  tags: [
    { name: "System" },
    { name: "Authentication" },
    { name: "Sensors" },
    { name: "Devices" },
    { name: "Automation" },
    { name: "Statistics" },
    { name: "Alerts" },
    { name: "Areas" },
    { name: "Users" },
  ],

  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
  },

  security: [{ bearerAuth: [] }],

  paths: {},
};

function addEndpoint(
  path,
  method,
  tag,
  summary,
  options = {}
) {
  if (!swaggerDocument.paths[path]) {
    swaggerDocument.paths[path] = {};
  }

  swaggerDocument.paths[path][method] = {
    tags: [tag],
    summary,
    responses: {
      200: { description: "Thành công" },
      400: { description: "Dữ liệu không hợp lệ" },
      401: { description: "Chưa xác thực" },
      403: { description: "Không có quyền" },
      500: { description: "Lỗi máy chủ" },
    },
    ...options,
  };
}

function jsonBody(properties, required = []) {
  return {
    required: true,
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties,
          required,
        },
      },
    },
  };
}

const idParameter = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "integer" },
};

const areaParameter = {
  name: "area_id",
  in: "query",
  schema: {
    type: "integer",
    default: 1,
  },
};

const periodParameter = {
  name: "period",
  in: "query",
  schema: {
    type: "string",
    enum: ["24h", "7d", "30d"],
    default: "24h",
  },
};

// SYSTEM

addEndpoint(
  "/api/health",
  "get",
  "System",
  "Kiểm tra Backend",
  { security: [] }
);

// AUTHENTICATION

addEndpoint(
  "/api/auth/register",
  "post",
  "Authentication",
  "Đăng ký tài khoản",
  {
    security: [],
    requestBody: jsonBody(
      {
        full_name: { type: "string" },
        email: {
          type: "string",
          format: "email",
        },
        password: {
          type: "string",
          format: "password",
          minLength: 8,
        },
      },
      ["full_name", "email", "password"]
    ),
    responses: {
      201: { description: "Đăng ký thành công" },
      400: { description: "Dữ liệu không hợp lệ" },
      409: { description: "Email đã tồn tại" },
      429: { description: "Quá nhiều yêu cầu" },
      500: { description: "Lỗi máy chủ" },
    },
  }
);

addEndpoint(
  "/api/auth/login",
  "post",
  "Authentication",
  "Đăng nhập và nhận JWT",
  {
    security: [],
    requestBody: jsonBody(
      {
        email: {
          type: "string",
          format: "email",
        },
        password: {
          type: "string",
          format: "password",
        },
      },
      ["email", "password"]
    ),
  }
);

addEndpoint(
  "/api/auth/me",
  "get",
  "Authentication",
  "Thông tin tài khoản hiện tại"
);

addEndpoint(
  "/api/auth/me",
  "patch",
  "Authentication",
  "Cập nhật thông tin cá nhân",
  {
    requestBody: jsonBody(
      {
        full_name: { type: "string" },
      },
      ["full_name"]
    ),
  }
);

// SENSORS

addEndpoint(
  "/api/sensors/latest",
  "get",
  "Sensors",
  "Lấy dữ liệu cảm biến mới nhất"
);

// DEVICES

addEndpoint(
  "/api/devices",
  "get",
  "Devices",
  "Danh sách thiết bị"
);

addEndpoint(
  "/api/devices/{id}/status",
  "patch",
  "Devices",
  "Bật hoặc tắt thiết bị mô phỏng",
  {
    parameters: [idParameter],

    requestBody: jsonBody(
      {
        status: {
          type: "string",
          enum: ["ON", "OFF"],
        },
      },
      ["status"]
    ),

    responses: {
      202: { description: "Đã gửi lệnh MQTT" },
      400: { description: "Dữ liệu không hợp lệ" },
      401: { description: "Chưa xác thực" },
      403: { description: "Không có quyền" },
      404: { description: "Không tìm thấy thiết bị" },
      409: { description: "Xung đột trạng thái" },
      503: { description: "MQTT chưa kết nối" },
    },
  }
);

addEndpoint(
  "/api/devices/{id}/mode",
  "patch",
  "Devices",
  "Thay đổi chế độ thiết bị - Admin",
  {
    parameters: [idParameter],

    requestBody: jsonBody(
      {
        mode: {
          type: "string",
          enum: ["manual", "automatic"],
        },
      },
      ["mode"]
    ),
  }
);

// AUTOMATION

addEndpoint(
  "/api/automation",
  "get",
  "Automation",
  "Danh sách quy tắc tự động"
);

addEndpoint(
  "/api/automation/{deviceId}",
  "get",
  "Automation",
  "Quy tắc tự động của thiết bị",
  {
    parameters: [
      {
        name: "deviceId",
        in: "path",
        required: true,
        schema: { type: "integer" },
      },
    ],
  }
);

addEndpoint(
  "/api/automation/{deviceId}",
  "patch",
  "Automation",
  "Cập nhật ngưỡng tự động - Admin",
  {
    parameters: [
      {
        name: "deviceId",
        in: "path",
        required: true,
        schema: { type: "integer" },
      },
    ],

    requestBody: jsonBody(
      {
        on_threshold: { type: "number" },
        off_threshold: { type: "number" },
        is_enabled: { type: "boolean" },
      },
      ["on_threshold", "off_threshold", "is_enabled"]
    ),
  }
);

// STATISTICS

addEndpoint(
  "/api/statistics/history",
  "get",
  "Statistics",
  "Lịch sử dữ liệu cảm biến",
  {
    parameters: [
      areaParameter,
      periodParameter,
      {
        name: "sensor_type",
        in: "query",
        schema: {
          type: "string",
          enum: [
            "temperature",
            "air_humidity",
            "soil_moisture",
            "light_intensity",
          ],
          default: "temperature",
        },
      },
    ],
  }
);

addEndpoint(
  "/api/statistics/summary",
  "get",
  "Statistics",
  "Thống kê dữ liệu cảm biến",
  {
    parameters: [areaParameter, periodParameter],
  }
);

addEndpoint(
  "/api/statistics/device-logs",
  "get",
  "Statistics",
  "Nhật ký điều khiển thiết bị",
  {
    parameters: [areaParameter],
  }
);

addEndpoint(
  "/api/statistics/device-history",
  "get",
  "Statistics",
  "Lịch sử hoạt động thiết bị",
  {
    parameters: [areaParameter, periodParameter],
  }
);

addEndpoint(
  "/api/statistics/device-activity-summary",
  "get",
  "Statistics",
  "Tổng hợp hoạt động thiết bị",
  {
    parameters: [areaParameter, periodParameter],
  }
);

// ALERTS

addEndpoint(
  "/api/alerts",
  "get",
  "Alerts",
  "Danh sách cảnh báo"
);

addEndpoint(
  "/api/alerts/summary",
  "get",
  "Alerts",
  "Tổng hợp cảnh báo"
);

addEndpoint(
  "/api/alerts/{id}/read",
  "patch",
  "Alerts",
  "Đánh dấu cảnh báo đã đọc",
  {
    parameters: [idParameter],
  }
);

addEndpoint(
  "/api/alerts/read-all",
  "patch",
  "Alerts",
  "Đánh dấu tất cả cảnh báo đã đọc"
);

// AREAS

addEndpoint(
  "/api/areas",
  "get",
  "Areas",
  "Danh sách khu vực trang trại"
);

// USERS

addEndpoint(
  "/api/users",
  "get",
  "Users",
  "Danh sách tài khoản - Admin"
);

addEndpoint(
  "/api/users/{id}/role",
  "patch",
  "Users",
  "Thay đổi quyền tài khoản - Admin",
  {
    parameters: [idParameter],

    requestBody: jsonBody(
      {
        role: {
          type: "string",
          enum: ["admin", "user"],
        },
      },
      ["role"]
    ),
  }
);

addEndpoint(
  "/api/users/{id}/status",
  "patch",
  "Users",
  "Khóa hoặc mở khóa tài khoản - Admin",
  {
    parameters: [idParameter],

    requestBody: jsonBody(
      {
        is_active: { type: "boolean" },
      },
      ["is_active"]
    ),
  }
);

addEndpoint(
  "/api/users/change-password",
  "patch",
  "Users",
  "Đổi mật khẩu",
  {
    requestBody: jsonBody(
      {
        current_password: {
          type: "string",
          format: "password",
        },
        new_password: {
          type: "string",
          format: "password",
          minLength: 8,
        },
      },
      ["current_password", "new_password"]
    ),
  }
);

module.exports = swaggerDocument;