const express = require('express');
const router = express.Router();
const {
  authorize
} = require("../middlewares/authMiddleware");
const areaController = require('../controllers/areaController');

router.get('/', authorize("admin"), areaController.getAllAreas);
router.get('/:id', authorize("admin"), areaController.getAreaById);
router.post('/', authorize("admin"), areaController.createArea);
router.put('/:id', authorize("admin"), areaController.updateArea);
router.delete('/:id', authorize("admin"), areaController.deleteArea);

module.exports = router;