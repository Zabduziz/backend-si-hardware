const { sequelize } = require('../models')
const { QueryTypes } = require('sequelize')

const SEMESTERS = ['Ganjil', 'Genap']

const parsePeriodeQuery = (query) => {
    const tahunAjar = Number(query.tahunAjar)
    if (!query.tahunAjar || !Number.isInteger(tahunAjar) || tahunAjar < 1900 || tahunAjar > 2100) {
        return { error: "tahunAjar wajib berupa tahun 4 digit." }
    }
    if (!SEMESTERS.includes(query.semester)) {
        return { error: "semester wajib 'Ganjil' atau 'Genap'." }
    }
    let pertemuan = null
    if (query.pertemuan !== undefined && query.pertemuan !== '') {
        pertemuan = Number(query.pertemuan)
        if (!Number.isInteger(pertemuan) || pertemuan < 1 || pertemuan > 16) {
            return { error: "pertemuan harus bilangan bulat 1-16." }
        }
    }
    return { tahunAjar, semester: query.semester, pertemuan }
}

const ROLES = ['ADM', 'AST']

const requireBapAccess = (req, res) => {
    if (!ROLES.includes(req.user?.idRole)) {
        res.status(403).json({ message: "You are not authorized" })
        return false
    }
    return true
}

const isAdmin = (req) => req.user.idRole === 'ADM'

const getPeriode = async (req, res) => {
    if (!requireBapAccess(req, res)) return
    try {
        const data = await sequelize.query(
            `SELECT "tahunAjar", "tahunSelesai", "semester"
             FROM "kelasdosen-table"
             GROUP BY "tahunAjar", "tahunSelesai", "semester"
             ORDER BY "tahunAjar" DESC,
                      MIN(CASE WHEN "semester" = 'Ganjil' THEN 1 ELSE 2 END)`,
            { type: QueryTypes.SELECT }
        )
        res.status(200).json({
            message: "Daftar periode berhasil diambil.",
            data
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getRekap = async (req, res) => {
    if (!requireBapAccess(req, res)) return
    const parsed = parsePeriodeQuery(req.query)
    if (parsed.error) {
        return res.status(400).json({ message: parsed.error })
    }
    const { tahunAjar, semester, pertemuan } = parsed
    // Admin melihat semua asisten; AST hanya barisnya sendiri.
    const idUser = isAdmin(req) ? null : req.user.idUser
    // Filter opsional dibangun dari literal tetap, bukan input user.
    const pertemuanFilter = pertemuan === null ? '' : 'AND h."pertemuan" = :pertemuan'
    const userFilter = idUser === null ? '' : 'AND h."idUser" = :idUser'
    try {
        const rows = await sequelize.query(
            `SELECT u."idUser", u."nama", u."nim",
                    kd."idKelasDosen", kd."tahunAjar", kd."tahunSelesai", kd."semester",
                    k."idKelas", k."namaKelas", d."namaDosen",
                    COUNT(*)::int AS "jumlahBap",
                    array_agg(h."pertemuan" ORDER BY h."pertemuan") AS "pertemuan"
             FROM "historykegiatan-table" h
             JOIN "kelasdosen-table" kd ON kd."idKelasDosen" = h."idKelasDosen"
             JOIN "kelas-table" k ON k."idKelas" = kd."idKelas"
             JOIN "dosen-table" d ON d."idDosen" = kd."idDosen"
             JOIN "user-table" u ON u."idUser" = h."idUser"
             WHERE h."status_approval" = 'approved'
               AND kd."tahunAjar" = :tahunAjar
               AND kd."semester" = :semester
               ${pertemuanFilter}
               ${userFilter}
             GROUP BY u."idUser", u."nama", u."nim",
                      kd."idKelasDosen", kd."tahunAjar", kd."tahunSelesai", kd."semester",
                      k."idKelas", k."namaKelas", d."namaDosen"
             ORDER BY u."nama", k."namaKelas"`,
            {
                replacements: { tahunAjar, semester, pertemuan, idUser },
                type: QueryTypes.SELECT
            }
        )

        const byUser = new Map()
        for (const row of rows) {
            const pertemuanList = row.pertemuan.map(Number)
            let user = byUser.get(row.idUser)
            if (!user) {
                user = {
                    idUser: row.idUser,
                    nama: row.nama,
                    nim: row.nim,
                    jumlahBap: 0,
                    pertemuan: [],
                    kelas: []
                }
                byUser.set(row.idUser, user)
            }
            const jumlahBap = Number(row.jumlahBap)
            user.jumlahBap += jumlahBap
            user.pertemuan = [...new Set([...user.pertemuan, ...pertemuanList])]
                .sort((a, b) => a - b)
            user.kelas.push({
                idKelasDosen: row.idKelasDosen,
                idKelas: row.idKelas,
                namaKelas: row.namaKelas,
                namaDosen: row.namaDosen,
                jumlahBap,
                pertemuan: pertemuanList
            })
        }

        const data = [...byUser.values()]
        res.status(200).json({
            message: "Rekap BAP berhasil diambil.",
            periode: { tahunAjar, tahunSelesai: tahunAjar + 1, semester, pertemuan },
            ringkasan: {
                totalBap: data.reduce((sum, user) => sum + user.jumlahBap, 0),
                totalAsisten: data.length
            },
            data
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getDetail = async (req, res) => {
    if (!requireBapAccess(req, res)) return
    const parsed = parsePeriodeQuery(req.query)
    if (parsed.error) {
        return res.status(400).json({ message: parsed.error })
    }
    const { tahunAjar, semester, pertemuan } = parsed
    // AST tidak boleh melihat bukti milik asisten lain, walau mengirim idUser.
    const idUser = isAdmin(req) ? (req.query.idUser || null) : req.user.idUser
    const pertemuanFilter = pertemuan === null ? '' : 'AND h."pertemuan" = :pertemuan'
    const userFilter = idUser === null ? '' : 'AND h."idUser" = :idUser'
    try {
        const data = await sequelize.query(
            `SELECT h."idHistory", u."idUser", u."nama", u."nim",
                    to_char(h."tanggal", 'YYYY-MM-DD') AS "tanggal",
                    h."pertemuan", h."idKelasDosen",
                    k."idKelas", k."namaKelas", d."idDosen", d."namaDosen",
                    p."idPraktikum", p."namaPraktikum",
                    h."idLab", r."ruanganLab",
                    h."approvedAt", h."approvedBy",
                    a."nama" AS "approvedByName"
             FROM "historykegiatan-table" h
             JOIN "kelasdosen-table" kd ON kd."idKelasDosen" = h."idKelasDosen"
             JOIN "kelas-table" k ON k."idKelas" = kd."idKelas"
             JOIN "dosen-table" d ON d."idDosen" = kd."idDosen"
             JOIN "user-table" u ON u."idUser" = h."idUser"
             JOIN "tipepraktikum-table" p ON p."idPraktikum" = h."idPraktikum"
             JOIN "ruanglab-table" r ON r."idLab" = h."idLab"
             LEFT JOIN "user-table" a ON a."idUser" = h."approvedBy"
             WHERE h."status_approval" = 'approved'
               AND kd."tahunAjar" = :tahunAjar
               AND kd."semester" = :semester
               ${pertemuanFilter}
               ${userFilter}
             ORDER BY h."tanggal" DESC, h."pertemuan" DESC`,
            {
                replacements: { tahunAjar, semester, pertemuan, idUser },
                type: QueryTypes.SELECT
            }
        )
        res.status(200).json({
            message: "Detail BAP berhasil diambil.",
            periode: { tahunAjar, tahunSelesai: tahunAjar + 1, semester, pertemuan },
            data
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

module.exports = {
    getPeriode,
    getRekap,
    getDetail
}
