const mysql = require("mysql2/promise");
require("dotenv").config();

const useSSL = process.env.DB_SSL === "true";

const config = {
  host: process.env.DB_HOST || "localhost",

  port: Number(process.env.DB_PORT || 3306),

  user: process.env.DB_USER,

  password: process.env.DB_PASSWORD,

  database: process.env.DB_NAME || "smartfarm_db",

  waitForConnections: true,

  connectionLimit: 5,

  queueLimit: 0,

  connectTimeout: 15000,

  enableKeepAlive: true,

  keepAliveInitialDelay: 0,
};

// Kết nối bảo mật khi sử dụng database Cloud
if (useSSL) {
  config.ssl = {
    rejectUnauthorized: true,
    verifyIdentity: true,
  };

  if (process.env.DB_SSL_CA) {
    config.ssl.ca =
      process.env.DB_SSL_CA.replace(/\\n/g, "\n");
  }
}

// Khởi tạo Connection Pool
const pool = mysql.createPool(config);

// Kiểm tra kết nối database
async function testConnection() {
  let connection;

  try {
    connection = await pool.getConnection();

    await connection.query("SELECT 1");

    console.log("MySQL connected successfully");

    return true;
  } catch (error) {
    console.error(
      "MySQL connection failed:",
      error.message
    );

    throw error;
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

module.exports = {
  pool,
  testConnection,
};