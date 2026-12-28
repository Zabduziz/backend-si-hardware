const { absenModel, userModel } = require('../models')
const { Op, UniqueConstraintError } = require('sequelize')
const {
    buildHariKerja,
    buildRekapAsisten,
    buildDataMentah,
    buildRentangMingguan,
    buildRentangTahunan,
    buildChecklistBulananAsisten,
    NAMA_BULAN
} = require('../services/absenRekapService')
const { buildAbsenWorkbook, buildChecklistAsistenWorkbook } = require('../services/absenExcelService')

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

const parsePeriodeExport = (query) => {
    const jenisRaw = isBlank(query.jenisPeriode) ? 'bulanan' : String(query.jenisPeriode).toLowerCase()
    if (!['bulanan', 'mingguan', 'tahunan'].includes(jenisRaw)) {
        return { error: "jenisPeriode harus 'bulanan', 'mingguan', atau 'tahunan'." }
    }

    if (jenisRaw === 'mingguan') {
        return buildRentangMingguan(query.tanggal)
    }
    if (jenisRaw === 'tahunan') {
        return buildRentangTahunan(query.tahun)
    }

    const p = parsePeriode(query.bulan, query.tahun)
    if (p.error) return p
    return {
        jenisPeriode: 'bulanan',
        bulan: p.bulan,
        tahun: p.tahun,
        awal: p.awal,
        akhirExclusive: p.akhirExclusive,
        labelPeriode: `${NAMA_BULAN[p.bulan]} ${p.tahun}`,
        namaFile: `rekap-absensi-${p.tahun}-${pad(p.bulan)}.xlsx`
    }
}

// ADMIN MENGEKSPOR REKAP ABSENSI (BULANAN, MINGGUAN, TAHUNAN) KE EXCEL
const exportAbsen = async (req, res) => {
    if (req.user.idRole !== 'ADM') {
        return res.status(403).json({ message: 'Hanya Admin yang dapat mengekspor rekap absen!' })
    }

    const periode = parsePeriodeExport(req.query)
    if (periode.error) {
        return res.status(400).json({ message: periode.error })
    }

    try {
        const [asistenRows, absenRows] = await Promise.all([
            userModel.findAll({
                where: { idRole: 'AST' },
                attributes: ['idUser', 'nama', 'nim', 'status']
            }),
            absenModel.findAll({
                where: {
                    tanggalAbsen: {
                        [Op.gte]: periode.awal,
                        [Op.lt]: periode.akhirExclusive
                    }
                },
                include: [{
                    model: userModel,
                    attributes: ['idUser', 'nama', 'nim', 'idRole', 'status']
                }]
            })
        ])

        const asistenList = asistenRows.map((row) => row.toJSON())
        const absenList = absenRows.map((row) => {
            const data = row.toJSON()
            return {
                idUser: data.idUser,
                tanggalAbsen: data.tanggalAbsen,
                statusKehadiran: data.statusKehadiran,
                deskripsi: data.deskripsi,
                waktuAbsen: data.waktuAbsen,
                nama: data.userModel ? data.userModel.nama : null,
                nim: data.userModel ? data.userModel.nim : null
            }
        })

        const hariKerjaList = buildHariKerja(periode.awal, periode.akhirExclusive)
        const { baris, totalRingkasan } = buildRekapAsisten({
            asistenList,
            absenList,
            hariKerjaList
        })
        const dataMentah = buildDataMentah(absenList)

        // Bangun Buffer penuh sebelum set header agar error tidak menghasilkan file rusak
        const buffer = await buildAbsenWorkbook({
            periode,
            hariKerjaList,
            rekapBaris: baris,
            totalRingkasan,
            dataMentah
        })

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        res.setHeader('Content-Disposition', `attachment; filename="${periode.namaFile}"`)
        res.setHeader('Content-Length', buffer.length)
        return res.status(200).send(buffer)
    } catch (e) {
        console.error(e.message)
        if (!res.headersSent) {
            return res.status(500).json({ message: e.message })
        }
    }
}

// Helper akses + data checklist bulanan 1 asisten (dipakai endpoint JSON dan Excel)
const loadDetailAbsenAsisten = async (req, res) => {
    const targetId = req.params.idUser
    if (!targetId) {
        res.status(400).json({ message: 'idUser wajib diisi.' })
        return null
    }

    // Admin boleh memilih asisten mana pun; Assistant hanya boleh miliknya sendiri
    if (req.user.idRole === 'AST') {
        if (req.user.idUser !== targetId) {
            res.status(403).json({ message: 'Assistant hanya dapat melihat detail absen milik sendiri!' })
            return null
        }
    } else if (req.user.idRole !== 'ADM') {
        res.status(403).json({ message: 'Tidak memiliki akses ke detail absensi ini!' })
        return null
    }

    const periode = parsePeriode(req.query.bulan, req.query.tahun)
    if (periode.error) {
        res.status(400).json({ message: periode.error })
        return null
    }

    const user = await userModel.findOne({ where: { idUser: targetId } })
    if (!user) {
        res.status(404).json({ message: 'User tidak ditemukan!' })
        return null
    }
    if (user.idRole !== 'AST') {
        res.status(400).json({ message: 'User yang dipilih bukan Assistant!' })
        return null
    }

    const absenRows = await absenModel.findAll({
        where: {
            idUser: targetId,
            tanggalAbsen: {
                [Op.gte]: periode.awal,
                [Op.lt]: periode.akhirExclusive
            }
        },
        order: [['tanggalAbsen', 'ASC']]
    })

    const absenList = absenRows.map((row) => {
        const d = row.toJSON()
        return {
            idUser: d.idUser,
            tanggalAbsen: d.tanggalAbsen,
            statusKehadiran: d.statusKehadiran,
            deskripsi: d.deskripsi,
            waktuAbsen: d.waktuAbsen
        }
    })

    const detail = buildChecklistBulananAsisten({
        asisten: user.toJSON(),
        absenList,
        bulan: periode.bulan,
        tahun: periode.tahun,
        awal: periode.awal,
        akhirExclusive: periode.akhirExclusive
    })

    return { detail }
}

// DETAIL CHECKLIST ABSEN 1 ASISTEN PER BULAN (JSON)
const getDetailAbsenAsisten = async (req, res) => {
    try {
        const result = await loadDetailAbsenAsisten(req, res)
        if (!result) return
        return res.status(200).json({
            message: 'Detail absensi asisten berhasil diambil.',
            data: result.detail
        })
    } catch (e) {
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

// EKSPOR CHECKLIST ABSEN 1 ASISTEN PER BULAN KE EXCEL
const exportDetailAbsenAsisten = async (req, res) => {
    try {
        const result = await loadDetailAbsenAsisten(req, res)
        if (!result) return

        const { detail } = result
        const buffer = await buildChecklistAsistenWorkbook(detail)
        const safeId = String(detail.asisten.idUser).replace(/[^A-Za-z0-9_-]/g, '') || 'asisten'
        const filename = `detail-absensi-${safeId}-${detail.periode.tahun}-${pad(detail.periode.bulan)}.xlsx`

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
        res.setHeader('Content-Length', buffer.length)
        return res.status(200).send(buffer)
    } catch (e) {
        console.error(e.message)
        if (!res.headersSent) {
            return res.status(500).json({ message: e.message })
        }
    }
}

module.exports = {
    createAbsen,
    getMyAbsensi,
    getAllAbsensi,
    exportAbsen,
    getDetailAbsenAsisten,
    exportDetailAbsenAsisten
}
