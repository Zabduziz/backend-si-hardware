const express = require('express')
const router = express.Router()
const verifyToken = require('../middleware/authMiddleware')

const absenController = require('../controllers/absenController')

router.post('/', verifyToken, absenController.createAbsen)
router.get('/me', verifyToken, absenController.getMyAbsensi)
router.get('/', verifyToken, absenController.getAllAbsensi)

module.exports = router
