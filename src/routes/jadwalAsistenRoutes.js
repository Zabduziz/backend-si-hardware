const express = require('express')
const router = express.Router()
const multer = require('multer')
const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const verifyToken = require('../middleware/authMiddleware')
const jadwalAsistenController = require('../controllers/jadwalAsistenController')

const UPLOAD_DIR = path.join(__dirname, '../../public/uploads/jadwal')
const MAX_FILE_SIZE = 5 * 1024 * 1024
const MIME_EXT = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp'
}

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, UPLOAD_DIR)
    },
    filename: (req, file, cb) => {
        cb(null, `${crypto.randomUUID()}${MIME_EXT[file.mimetype]}`)
    }
})

const upload = multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
    fileFilter: (req, file, cb) => {
        if (!MIME_EXT[file.mimetype]) {
            return cb(new Error('Format gambar harus JPG, PNG, atau WEBP!'))
        }
        cb(null, true)
    }
})

const requireAdmin = (req, res, next) => {
    if (req.user?.idRole !== 'ADM') {
        return res.status(403).json({ message: 'Hanya Admin yang dapat mengupload jadwal asisten!' })
    }
    next()
}

const uploadGambarJadwal = (req, res, next) => {
    upload.single('gambar')(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            const message = err.code === 'LIMIT_FILE_SIZE'
                ? 'Ukuran gambar maksimal 5 MB!'
                : `Upload gagal: ${err.message}`
            return res.status(400).json({ message })
        }
        if (err) {
            return res.status(400).json({ message: err.message || 'File gambar tidak valid!' })
        }
        next()
    })
}

router.get('/', verifyToken, jadwalAsistenController.getJadwalAsisten)
router.post(
    '/',
    verifyToken,
    requireAdmin,
    uploadGambarJadwal,
    jadwalAsistenController.uploadJadwalAsisten
)

module.exports = router
