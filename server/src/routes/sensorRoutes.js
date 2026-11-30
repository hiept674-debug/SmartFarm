const express = require('express');
const router = express.Router();
const {
  authorize
} = require("../middlewares/authMiddleware");
const sensorController = require('../controllers/sensorController');

router.get('/latest', sensorController.getLatestReadings);
router.post('/',authorize("admin"), sensorController.createReading);

module.exports = router;