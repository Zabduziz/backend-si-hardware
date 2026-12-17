const { absenModel, userModel } = require('../models')
const { Op, UniqueConstraintError } = require('sequelize')

const WIB_TIME_ZONE = 'Asia/Jakarta'
const STATUS_ABSEN = ['Hadir', 'Tidak Hadir']

const WIB_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
    timeZone: WIB_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
})

const getWibParts = (date = new Date()) => {
    const parts = WIB_DATE_FORMATTER.formatToParts(date)
    const value = (type) => parts.find((part) => part.type === type).value
    return {
        tahun: Number(value('year')),
        bulan: Number(value('month')),
        hari: Number(value('day'))
    }
}

const pad = (value) => String(value).padStart(2, '0')

const getWibToday = () => {
    const { tahun, bulan, hari } = getWibParts()
    return `${tahun}-${pad(bulan)}-${pad(hari)}`
}

const isBlank = (value) => value === undefined || value === null || value === ''

const parsePeriode = (bulanParam, tahunParam) => {
    const bulanBlank = isBlank(bulanParam)
    const tahunBlank = isBlank(tahunParam)

    if (bulanBlank !== tahunBlank) {
        return { error: 'Bulan dan tahun harus diisi bersamaan.' }
    }

    let bulan
    let tahun
    if (bulanBlank) {
        const now = getWibParts()
        bulan = now.bulan
        tahun = now.tahun
    } else {
        bulan = Number(bulanParam)
        tahun = Number(tahunParam)
    }

    if (!Number.isInteger(bulan) || bulan < 1 || bulan > 12) {
        return { error: 'Bulan harus berupa angka 1-12.' }
    }
    if (!Number.isInteger(tahun) || tahun < 2020 || tahun > 2100) {
        return { error: 'Tahun harus berupa angka 4 digit antara 2020-2100.' }
    }

    const nextBulan = bulan === 12 ? 1 : bulan + 1
    const nextTahun = bulan === 12 ? tahun + 1 : tahun

    return {
        bulan,
        tahun,
        awal: `${tahun}-${pad(bulan)}-01`,
        akhirExclusive: `${nextTahun}-${pad(nextBulan)}-01`
    }
}

const formatAbsen = (absen) => ({
    idAbsen: absen.idAbsen,
    status: absen.statusKehadiran,
    deskripsi: absen.deskripsi,
    tanggalAbsen: absen.tanggalAbsen,
    waktuAbsen: absen.waktuAbsen
})

// ASSISTANT MENGISI ABSEN
const createAbsen = async (req, res) => {
    if (req.user.idRole !== 'AST') {
        return res.status(403).json({ message: 'Hanya Assistant yang dapat melakukan absen!' })
    }

    const { status, deskripsi } = req.body || {}
    if (!STATUS_ABSEN.includes(status)) {
        return res.status(400).json({ message: "Status absen harus 'Hadir' atau 'Tidak Hadir'!" })
    }
    if (typeof deskripsi !== 'string' || deskripsi.trim().length === 0) {
        return res.status(400).json({ message: 'Deskripsi wajib diisi!' })
    }
    const deskripsiBersih = deskripsi.trim()
    if (deskripsiBersih.length > 255) {
        return res.status(400).json({ message: 'Deskripsi maksimal 255 karakter!' })
    }

    const idUser = req.user.idUser
    const tanggalAbsen = getWibToday()

    try {
        const user = await userModel.findOne({
            where: { idUser },
            attributes: ['idUser', 'nama']
        })
        if (!user) {
            return res.status(404).json({ message: 'User tidak ditemukan!' })
        }

        const existing = await absenModel.findOne({
            where: { idUser, tanggalAbsen }
        })
        if (existing) {
            return res.status(409).json({ message: 'Anda sudah melakukan absen hari ini!' })
        }

        const absen = await absenModel.create({
            idUser,
            statusKehadiran: status,
            deskripsi: deskripsiBersih,
            tanggalAbsen,
            waktuAbsen: new Date()
        })

        return res.status(201).json({
            message: 'Absen berhasil dicatat.',
            data: {
                idAbsen: absen.idAbsen,
                idUser: absen.idUser,
                nama: user.nama,
                status: absen.statusKehadiran,
                deskripsi: absen.deskripsi,
                tanggalAbsen: absen.tanggalAbsen,
                waktuAbsen: absen.waktuAbsen
            }
        })
    } catch (e) {
        if (e instanceof UniqueConstraintError || e.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ message: 'Anda sudah melakukan absen hari ini!' })
        }
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

// ASSISTANT MELIHAT REKAP ABSENNYA SENDIRI
const getMyAbsensi = async (req, res) => {
    if (req.user.idRole !== 'AST') {
        return res.status(403).json({ message: 'Hanya Assistant yang dapat melihat rekap absen ini!' })
    }

    const periode = parsePeriode(req.query.bulan, req.query.tahun)
    if (periode.error) {
        return res.status(400).json({ message: periode.error })
    }

    try {
        const absensi = await absenModel.findAll({
            where: {
                idUser: req.user.idUser,
                tanggalAbsen: {
                    [Op.gte]: periode.awal,
                    [Op.lt]: periode.akhirExclusive
                }
            },
            order: [['tanggalAbsen', 'DESC'], ['waktuAbsen', 'DESC']]
        })

        return res.status(200).json({
            message: 'Rekap absensi berhasil diambil.',
            periode: { bulan: periode.bulan, tahun: periode.tahun },
            data: absensi.map(formatAbsen)
        })
    } catch (e) {
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

// ADMIN MELIHAT REKAP SELURUH ASSISTANT
const getAllAbsensi = async (req, res) => {
    if (req.user.idRole !== 'ADM') {
        return res.status(403).json({ message: 'Hanya Admin yang dapat melihat rekap seluruh assistant!' })
    }

    const periode = parsePeriode(req.query.bulan, req.query.tahun)
    if (periode.error) {
        return res.status(400).json({ message: periode.error })
    }

    try {
        const absensi = await absenModel.findAll({
            where: {
                tanggalAbsen: {
                    [Op.gte]: periode.awal,
                    [Op.lt]: periode.akhirExclusive
                }
            },
            include: [{
                model: userModel,
                attributes: ['nama', 'nim']
            }],
            order: [
                ['tanggalAbsen', 'DESC'],
                ['waktuAbsen', 'DESC'],
                [{ model: userModel, as: 'userModel' }, 'nama', 'ASC']
            ]
        })

        return res.status(200).json({
            message: 'Rekap absensi seluruh assistant berhasil diambil.',
            periode: { bulan: periode.bulan, tahun: periode.tahun },
            data: absensi.map((absen) => {
                const data = absen.toJSON()
                return {
                    idAbsen: data.idAbsen,
                    idUser: data.idUser,
                    nama: data.userModel ? data.userModel.nama : null,
                    nim: data.userModel ? data.userModel.nim : null,
                    status: data.statusKehadiran,
                    deskripsi: data.deskripsi,
                    tanggalAbsen: data.tanggalAbsen,
                    waktuAbsen: data.waktuAbsen
                }
            })
        })
    } catch (e) {
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

module.exports = {
    createAbsen,
    getMyAbsensi,
    getAllAbsensi
}
