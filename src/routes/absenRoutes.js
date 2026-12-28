const express = require('express')
const router = express.Router()
const verifyToken = require('../middleware/authMiddleware')

const absenController = require('../controllers/absenController')

router.post('/', verifyToken, absenController.createAbsen)
router.get('/me', verifyToken, absenController.getMyAbsensi)
router.get('/export', verifyToken, absenController.exportAbsen)
router.get('/export/:idUser', verifyToken, absenController.exportDetailAbsenAsisten)
router.get('/detail/:idUser', verifyToken, absenController.getDetailAbsenAsisten)
router.get('/', verifyToken, absenController.getAllAbsensi)

module.exports = router
