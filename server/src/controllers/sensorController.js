
const { pool } = require('../config/database');

// Lay du lieu cam bien moi nhat
exports.getLatestReadings = async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT sr.*, a.name AS area_name
            FROM sensor_readings sr
            LEFT JOIN farm_areas a ON sr.area_id = a.id
            ORDER BY sr.recorded_at DESC
            LIMIT 20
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

// Luu du lieu cam bien
exports.createReading = async (req, res) => {
    try {
        const {
            area_id,
            temperature,
            air_humidity,
            soil_moisture,
            light_intensity
        } = req.body;

        const values = [
            temperature,
            air_humidity,
            soil_moisture,
            light_intensity
        ];

        if (
            !area_id ||
            values.some(value =>
                value === undefined ||
                value === null ||
                !Number.isFinite(Number(value))
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Du lieu cam bien khong hop le'
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO sensor_readings
            (area_id, temperature, air_humidity,
             soil_moisture, light_intensity)
            VALUES (?, ?, ?, ?, ?)`,
            [
                area_id,
                temperature,
                air_humidity,
                soil_moisture,
                light_intensity
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Luu du lieu cam bien thanh cong',
            id: result.insertId
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
