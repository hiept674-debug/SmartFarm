
const { pool } = require('../config/database');

// GET: Lay danh sach khu vuc
exports.getAllAreas = async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT * FROM farm_areas ORDER BY id DESC'
        );

        res.status(200).json({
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

// GET: Lay chi tiet khu vuc
exports.getAreaById = async (req, res) => {
    try {
        const [rows] = await pool.execute(
            'SELECT * FROM farm_areas WHERE id = ?',
            [req.params.id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay khu vuc'
            });
        }

        res.json({
            success: true,
            data: rows[0]
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// POST: Them khu vuc
exports.createArea = async (req, res) => {
    try {
        const {
            name,
            crop_type,
            area_size,
            description
        } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Ten khu vuc khong duoc de trong'
            });
        }

        const [result] = await pool.execute(
            `INSERT INTO farm_areas
            (name, crop_type, area_size, description)
            VALUES (?, ?, ?, ?)`,
            [
                name.trim(),
                crop_type || null,
                area_size ?? null,
                description || null
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Them khu vuc thanh cong',
            id: result.insertId
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// PUT: Cap nhat khu vuc
exports.updateArea = async (req, res) => {
    try {
        const {
            name,
            crop_type,
            area_size,
            description
        } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: 'Ten khu vuc khong duoc de trong'
            });
        }

        const [result] = await pool.execute(
            `UPDATE farm_areas
             SET name = ?, crop_type = ?,
                 area_size = ?, description = ?
             WHERE id = ?`,
            [
                name.trim(),
                crop_type || null,
                area_size ?? null,
                description || null,
                req.params.id
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay khu vuc'
            });
        }

        res.json({
            success: true,
            message: 'Cap nhat khu vuc thanh cong'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// DELETE: Xoa khu vuc
exports.deleteArea = async (req, res) => {
    try {
        const [result] = await pool.execute(
            'DELETE FROM farm_areas WHERE id = ?',
            [req.params.id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Khong tim thay khu vuc'
            });
        }

        res.json({
            success: true,
            message: 'Xoa khu vuc thanh cong'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
