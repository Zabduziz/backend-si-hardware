const express = require('express')
const router = express.Router()
const verifyToken = require('../middleware/authMiddleware')

const bapController = require('../controllers/bapController')

router.get('/periode', verifyToken, bapController.getPeriode)
router.get('/rekap', verifyToken, bapController.getRekap)
router.get('/detail', verifyToken, bapController.getDetail)

module.exports = router
