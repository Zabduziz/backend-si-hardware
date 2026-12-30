const fs = require('fs')
const { jadwalAsistenModel, userModel } = require('../models')

const UPLOADER_INCLUDE = [
    { model: userModel, as: 'uploader', attributes: ['idUser', 'nama'] }
]

const findLatestJadwal = () => jadwalAsistenModel.findOne({
    order: [['createdAt', 'DESC'], ['idJadwal', 'DESC']],
    include: UPLOADER_INCLUDE
})

const formatJadwal = (jadwal, req) => {
    if (!jadwal) return null
    const gambar = jadwal.gambarPath.replace(/\\/g, '/')
    const baseUrl = `${req.protocol}://${req.get('host')}`
    return {
        idJadwal: jadwal.idJadwal,
        gambar,
        imageUrl: `${baseUrl}/${gambar}`,
        uploadedAt: jadwal.createdAt,
        uploader: jadwal.uploader
            ? { idUser: jadwal.uploader.idUser, nama: jadwal.uploader.nama }
            : null
    }
}

// SEMUA USER LOGIN (AST & ADM) MELIHAT JADWAL ASISTEN TERBARU
const getJadwalAsisten = async (req, res) => {
    try {
        const jadwal = await findLatestJadwal()
        return res.status(200).json({
            message: jadwal ? 'Jadwal asisten berhasil diambil' : 'Jadwal asisten belum tersedia',
            data: formatJadwal(jadwal, req)
        })
    } catch (e) {
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

// ADMIN UPLOAD JADWAL ASISTEN BARU
const uploadJadwalAsisten = async (req, res) => {
    if (req.user?.idRole !== 'ADM') {
        return res.status(403).json({ message: 'Hanya Admin yang dapat mengupload jadwal asisten!' })
    }
    if (!req.file) {
        return res.status(400).json({ message: 'Gambar jadwal wajib diupload pada field gambar!' })
    }

    const gambarPath = `uploads/jadwal/${req.file.filename}`
    try {
        const created = await jadwalAsistenModel.create({
            gambarPath,
            uploadedBy: req.user.idUser
        })
        const jadwal = await jadwalAsistenModel.findByPk(created.idJadwal, {
            include: UPLOADER_INCLUDE
        })
        return res.status(201).json({
            message: 'Jadwal asisten berhasil diupload',
            data: formatJadwal(jadwal, req)
        })
    } catch (e) {
        if (req.file?.path) {
            await fs.promises.unlink(req.file.path).catch(() => {})
        }
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

module.exports = {
    getJadwalAsisten,
    uploadJadwalAsisten
}
