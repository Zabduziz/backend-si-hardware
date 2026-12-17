const { dataLabModel, historyKegiatanModel, historyDetailModel, barangModel, userModel, dosenModel, kelasModel, kelasDosenModel, sequelize, tipePraktikumModel } = require('../models')
const { generateId } = require('../helper/idGenerator')
const { notifyPraktikumAdded } = require('../services/telegramService')
const path = require('path')
const { Op } = require('sequelize')

const validatePositiveNumber = (val) => {
    if (typeof val !== "number" || isNaN(val) || val < 0) {
        return false;
    }
    return true;
};

const addPraktikumData = async (req, res) => {
    const idUser = req.user.idUser
    const file = req.file
    const { idPraktikum, idLab } = req.params
    const { tanggal, idDosen, tindakLanjut, waktu, idKelas, pertemuan, idKelasDosen } = req.body
    const photoPraktikum = file ? `uploads/${file.filename}` : null
    if (!idPraktikum || !idLab || !tanggal || !idKelasDosen) {
        return res.status(400).send('Please put the valid parameter')
    }
    const idKelasDosenInt = Number(idKelasDosen)
    if (!Number.isInteger(idKelasDosenInt) || idKelasDosenInt <= 0) {
        return res.status(400).json({ message: "idKelasDosen tidak valid." })
    }
    // Periode akademik hanya berasal dari kelas-dosen; idDosen/idKelas diturunkan dari baris ini.
    const kelasDosen = await kelasDosenModel.findByPk(idKelasDosenInt)
    if (!kelasDosen) {
        return res.status(404).json({ message: "Kelas dosen tidak ditemukan." })
    }
    if ((idDosen && idDosen !== kelasDosen.idDosen) || (idKelas && idKelas !== kelasDosen.idKelas)) {
        return res.status(400).json({ message: "idDosen/idKelas tidak sesuai dengan idKelasDosen." })
    }
    const pertemuanInt = Number(pertemuan)
    if (!pertemuan && pertemuan !== 0) {
        return res.status(400).json({ message: "Pertemuan wajib diisi!" })
    }
    if (!Number.isInteger(pertemuanInt) || pertemuanInt < 1 || pertemuanInt > 16) {
        return res.status(400).json({ message: "Pertemuan harus bilangan bulat 1-16." })
    }
    const tipePraktikum = await tipePraktikumModel.findByPk(idPraktikum, {
        attributes: ['idPraktikum', 'butuhPerangkat']
    })
    if (!tipePraktikum) {
        return res.status(404).json({ message: "Tipe praktikum tidak ditemukan." })
    }
    const butuhPerangkat = tipePraktikum.butuhPerangkat !== false

    // Validasi dan hitung detail sebelum transaksi. Stok datalab TIDAK diubah di sini:
    // perubahan stok baru diterapkan saat admin menyetujui kegiatan (changeStatusApproval).
    const detailRows = []
    if (butuhPerangkat) {
        let detailAlat = req.body.dataAlat
        if (typeof detailAlat === 'string') {
            try {
                detailAlat = JSON.parse(detailAlat)
            } catch (e) {
                return res.status(400).json({ message: "Format detailAlat tidak valid." })
            }
        }
        if (!detailAlat || !Array.isArray(detailAlat) || detailAlat.length === 0) {
            return res.status(400).json({ message: "Jumlah detailAlat tidak valid." })
        }

        for (const detail of detailAlat) {
            if (!validatePositiveNumber(detail.jumlahAkhir)) {
                return res.status(400).json({ message: "Input harus berupa angka positif!"})
            }
            const dataLab = await dataLabModel.findOne({
                where: { idBarang: detail.idBarang, idLab: idLab },
                attributes: [
                    'idDataLab',
                    'jumlahNormal',
                    'jumlahRusak',
                    [sequelize.literal('"jumlahNormal" - "jumlahRusak"'), 'jumlahTersedia']
                ]
            })
            if (!dataLab) {
                return res.status(404).json({ message: `Barang ${detail.idBarang} tidak ditemukan di lab ${idLab}.` })
            }
            const jumlahTersedia = parseInt(dataLab.get('jumlahTersedia'))
            if (detail.jumlahAkhir > jumlahTersedia) {
                return res.status(400).json({ message: `Jumlah akhir ${detail.jumlahAkhir} tidak boleh lebih besar dari jumlah awal ${jumlahTersedia}` })
            }
            const jumlahRusak = jumlahTersedia - detail.jumlahAkhir
            detailRows.push({
                idDataLab: dataLab.idDataLab,
                jumlahAwal: jumlahTersedia,
                jumlahAkhir: detail.jumlahAkhir,
                jumlahRusak: jumlahRusak,
                isResolved: jumlahRusak > 0 ? false : true,
                catatan: detail.catatan
            })
        }
    }

    const t = await sequelize.transaction()
    try {
        const historyKegiatan = await historyKegiatanModel.create({
            idUser: idUser,
            idPraktikum: idPraktikum,
            idLab: idLab,
            idDosen: kelasDosen.idDosen,
            idKelas: kelasDosen.idKelas,
            idKelasDosen: idKelasDosenInt,
            pertemuan: pertemuanInt,
            status_approval: 'pending',
            tanggal: tanggal,
            waktu: waktu,
            tindakLanjut: tindakLanjut,
            ttd: photoPraktikum
        }, { transaction: t })

        const alatList = detailRows.length
            ? await historyDetailModel.bulkCreate(
                detailRows.map(row => ({ ...row, idHistory: historyKegiatan.idHistory })),
                { transaction: t }
            )
            : []
        await t.commit()

        res.status(200).json({
            message: 'Successfully added history',
            history: historyKegiatan,
            historyDetail: alatList
        })

        // Fire-and-forget: laporan sudah tersimpan dan respons sudah terkirim;
        // kegagalan notifikasi tidak memengaruhi hasil pelaporan.
        notifyPraktikumAdded({
            idHistory: historyKegiatan.idHistory,
            idUser: historyKegiatan.idUser,
            idPraktikum: historyKegiatan.idPraktikum,
            idLab: historyKegiatan.idLab,
            idDosen: historyKegiatan.idDosen,
            idKelas: historyKegiatan.idKelas,
            pertemuan: historyKegiatan.pertemuan,
            tanggal: historyKegiatan.tanggal,
            waktu: historyKegiatan.waktu
        })
    } catch (e) {
        await t.rollback()
        console.error(e.message)
        res.status(500).json({ error: e.message })
    }
}

const getPraktikum = async (req, res) => {
    const idPraktikum = req.params.idPraktikum
    if (!idPraktikum) {
        return res.status(400).json({ message: "Please put idPraktikum!" })
    }
    try {
        const allHistories = await historyKegiatanModel.findAll({
            where: { idPraktikum: idPraktikum },
            include: [{
                model: userModel,
                attributes: ['nama']
            },
            {
                model: dosenModel,
                attributes: ['namaDosen']
            },
            {
                model: kelasModel,
                attributes: ['namaKelas']
            }
            ],
            order: [['createdAt', 'DESC'], ['idHistory', 'DESC']],
            limit: 200,
        })
        if (allHistories.length === 0) {
            return res.status(404).json({ message: "No histories found." })
        }

        const baseUrl = `${req.protocol}://${req.get('host')}`
        const formattedHistory = allHistories.map(history => {
            return {
                ...history.toJSON(),
                ttd: `${baseUrl}/${history.ttd.replace(/\\/g, '/').replace('public/', '')}`
            }
        })

        res.status(200).json({
            message: 'Histories successfully get!',
            data: formattedHistory
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ error: e.message })
    }
}

const getDetailHistory = async (req, res) => {
    const idHistory = req.params.idHistory
    if (!idHistory) { return res.status(400).json({ message: "Please put idHistory!" }) }
    try {
        const [allDetail, history] = await Promise.all([
            historyDetailModel.findAll({
                where: { idHistory: idHistory },
                include: [
                    {
                        model: dataLabModel,
                        attributes: ['idDataLab'],
                        include: [
                            {
                                model: barangModel,
                                attributes: ['namaBarang']
                            }
                        ]
                    }
                ],
                attributes: ['idHistory', 'jumlahAwal', 'jumlahAkhir', 'jumlahRusak', 'catatan'],
                order: [['idHistoryDetail', 'DESC']]
            }),
            historyKegiatanModel.findByPk(idHistory, {
                include: [
                    { model: userModel, attributes: ['nama'] },
                    { model: dosenModel, attributes: ['namaDosen'] },
                    { model: kelasModel, attributes: ['namaKelas'] },
                    { model: tipePraktikumModel, attributes: ['namaPraktikum'] }
                ]
            })
        ])
        const baseUrl = `${req.protocol}://${req.get('host')}`
        const historyJson = history ? history.toJSON() : null
        const historyWithPhoto = historyJson
            ? {
                ...historyJson,
                ttd: historyJson.ttd
                    ? `${baseUrl}/${historyJson.ttd.replace(/\\/g, '/').replace('public/', '')}`
                    : null
            }
            : null
        res.status(200).json({
            message: 'Histories successfully get!',
            data: allDetail,
            // Header laporan lengkap: metadata, foto laporan, status, dan alasan penolakan.
            history: historyWithPhoto
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ error: e.message })
    }
}

const addTipePraktikum = async(req, res) => {
    const idRole = req.user.idRole
    const namaPraktikum = req.body.namaPraktikum
    if (idRole !== "ADM") {
        return res.status(403).json({ message: "You are not authorized" })
    }
    try {
        if(!namaPraktikum) {return res.status(400).json({ message: "Please input praktikum name!" })}
        const checkPraktikumName = await tipePraktikumModel.findOne({
            where: { namaPraktikum: namaPraktikum }
        })
        if (checkPraktikumName) {return res.status(400).json({ message: "Praktikum name already exists" })}
        const newPraktikum = await tipePraktikumModel.create({
            idPraktikum: await generateId(tipePraktikumModel, 'idPraktikum', 'PRTK'),
            namaPraktikum: namaPraktikum
        })
        res.status(200).json({
            message: "Successfully created praktikum! ",
            data: newPraktikum
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const viewPraktikumByDate = async(req, res) => {
    const { idPraktikum, tanggalMulai, tanggalAkhir } = req.query
    try {
        let resultPraktikum
        if (!idPraktikum) {
            const allPraktikum = await historyKegiatanModel.findAll({
                where: {
                    tanggal: {
                        [Op.between]: [
                            new Date(tanggalMulai),
                            new Date(tanggalAkhir)
                        ]
                    }
                },
                order: [['tanggal', 'DESC'], ['waktu', 'DESC'], ['createdAt', 'DESC']]
            })
            resultPraktikum = allPraktikum
        } else {
            const allPraktikum = await historyKegiatanModel.findAll({
                where: {
                    idPraktikum: idPraktikum,
                    tanggal: {
                        [Op.between]: [
                            new Date(tanggalMulai),
                            new Date(tanggalAkhir)
                        ]
                    }
                },
                order: [['tanggal', 'DESC'], ['waktu', 'DESC'], ['createdAt', 'DESC']]
            })
            resultPraktikum = allPraktikum
        }
        if (resultPraktikum.length === 0) {
            return res.status(404).json({ message: "No praktikum found." })
        }
        res.status(200).json({
            message: "Successfully get all praktikum by date!",
            data: resultPraktikum
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const viewProblem = async(req, res) => {
    try {
        const { idLab } = req.query;

        const whereCondition = {
            isResolved: false,
            jumlahRusak: {
                [Op.gte]: 0
            }
        };

        // Build include condition based on whether idLab is provided
        const includeCondition = [
            {
                model: historyKegiatanModel,
                attributes: [],
                include: [
                    {
                        model: userModel,
                        attributes: []
                    }
                ]
            },
            {
                model: dataLabModel,
                attributes: [],
                include: [
                    {
                        model: barangModel,
                        attributes: ['namaBarang']
                    }
                ]
            }
        ];

        // Hanya kegiatan yang sudah disetujui yang dianggap laporan sah.
        includeCondition[0].where = { status_approval: 'approved' }
        if (idLab) {
            includeCondition[0].where.idLab = idLab
        }

        const allReport = await historyDetailModel.findAll({
            where: whereCondition,
            attributes: {
                include: [
                    [sequelize.col('historyKegiatanModel.userModel.nama'), 'namaAssistant'],
                    [sequelize.col('historyKegiatanModel.userModel.idUser'), 'idUserAssistant'],
                    [sequelize.col('historyKegiatanModel.tanggal'), 'tanggalPraktikum'],
                    [sequelize.col('historyKegiatanModel.idLab'), 'idLab'],
                    [sequelize.col('dataLabModel.barangModel.namaBarang'), 'namaBarang']
                ]
            },
            include: includeCondition,
            order: [['createdAt', 'DESC'], ['idHistoryDetail', 'DESC']]
        })
        if (allReport.length === 0) {
            return res.status(200).json({ message: "No report found." })
        }
        res.status(200).json({
            message: "Successfully get all report!",
            data: allReport
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getApprovalList = async (req, res) => {
    const { status } = req.query
    if (req.user.idRole !== 'ADM') {
        return res.status(403).json({ message: "You are not authorized" })
    }
    if (status && !['pending', 'approved', 'rejected'].includes(status)) {
        return res.status(400).json({ message: "status harus pending, approved, atau rejected." })
    }
    try {
        const allHistories = await historyKegiatanModel.findAll({
            where: status ? { status_approval: status } : {},
            include: [
                { model: userModel, attributes: ['nama'] },
                { model: dosenModel, attributes: ['namaDosen'] },
                { model: kelasModel, attributes: ['namaKelas'] },
                { model: tipePraktikumModel, attributes: ['namaPraktikum'] }
            ],
            order: [['createdAt', 'DESC']]
        })
        const baseUrl = `${req.protocol}://${req.get('host')}`
        const data = allHistories.map(history => {
            const row = history.toJSON()
            return {
                ...row,
                ttd: row.ttd
                    ? `${baseUrl}/${row.ttd.replace(/\\/g, '/').replace('public/', '')}`
                    : null
            }
        })
        // List kosong tetap 200 agar halaman admin bisa menampilkan empty state.
        res.status(200).json({
            message: 'Approval list successfully get!',
            data
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const getMyHistories = async (req, res) => {
    // Riwayat milik pemilik token saja; dipakai menu "Pelaporan Saya" asisten.
    const idUser = req.user.idUser
    try {
        const allHistories = await historyKegiatanModel.findAll({
            where: { idUser },
            include: [
                { model: userModel, attributes: ['nama'] },
                { model: dosenModel, attributes: ['namaDosen'] },
                { model: kelasModel, attributes: ['namaKelas'] },
                { model: tipePraktikumModel, attributes: ['namaPraktikum'] }
            ],
            order: [['createdAt', 'DESC'], ['idHistory', 'DESC']],
            limit: 200,
        })
        const baseUrl = `${req.protocol}://${req.get('host')}`
        const data = allHistories.map(history => {
            const row = history.toJSON()
            return {
                ...row,
                ttd: row.ttd
                    ? `${baseUrl}/${row.ttd.replace(/\\/g, '/').replace('public/', '')}`
                    : null
            }
        })
        // List kosong tetap 200 agar halaman bisa menampilkan empty state.
        res.status(200).json({
            message: 'My histories successfully get!',
            data
        })
    } catch (e) {
        console.error(e.message)
        res.status(500).json({ message: e.message })
    }
}

const changeStatusApproval = async (req, res) => {
    const { idHistory } = req.params
    const { status_approval, rejectionReason } = req.body

    if (req.user.idRole !== 'ADM') {
        return res.status(403).json({ message: "You are not authorized" })
    }
    if (!['approved', 'rejected'].includes(status_approval)) {
        return res.status(400).json({
            message: "status_approval harus 'approved' atau 'rejected'."
        })
    }

    // Alasan penolakan wajib dan ditampilkan kembali ke pembuat laporan.
    const reason = typeof rejectionReason === 'string' ? rejectionReason.trim() : ''
    if (status_approval === 'rejected' && !reason) {
        return res.status(400).json({
            message: "rejectionReason wajib diisi saat menolak kegiatan."
        })
    }
    if (reason.length > 1000) {
        return res.status(400).json({
            message: "rejectionReason maksimal 1000 karakter."
        })
    }

    const t = await sequelize.transaction()
    try {
        // Lock baris kegiatan: aman dari double-approve bersamaan.
        const history = await historyKegiatanModel.findOne({
            where: { idHistory },
            transaction: t,
            lock: t.LOCK.UPDATE
        })
        if (!history) {
            await t.rollback()
            return res.status(404).json({ message: "Kegiatan tidak ditemukan." })
        }
        if (history.status_approval !== 'pending') {
            await t.rollback()
            return res.status(409).json({
                message: "Kegiatan sudah diproses.",
                status_approval: history.status_approval
            })
        }

        // Stok datalab hanya di-update saat approved. Pending/rejected tidak menyentuh stok.
        if (status_approval === 'approved') {
            const details = await historyDetailModel.findAll({
                where: { idHistory },
                transaction: t
            })
            for (const detail of details) {
                const dataLab = await dataLabModel.findByPk(detail.idDataLab, {
                    transaction: t,
                    lock: t.LOCK.UPDATE
                })
                if (!dataLab) {
                    await t.rollback()
                    return res.status(409).json({
                        message: `Data lab ${detail.idDataLab} tidak ditemukan, kegiatan tidak bisa disetujui.`
                    })
                }
                const jumlahTersedia = dataLab.jumlahNormal - dataLab.jumlahRusak
                if (detail.jumlahRusak > jumlahTersedia) {
                    await t.rollback()
                    return res.status(409).json({
                        message: `Stok tidak mencukupi untuk ${dataLab.idBarang} di lab ${dataLab.idLab}: butuh ${detail.jumlahRusak}, tersedia ${jumlahTersedia}.`
                    })
                }
                await dataLab.update(
                    { jumlahRusak: dataLab.jumlahRusak + detail.jumlahRusak },
                    { transaction: t }
                )
            }
        }

        if (status_approval === 'approved' && history.idKelasDosen) {
            // Cek ramah sebelum update; partial unique index tetap penjaga terakhir.
            const existingBap = await historyKegiatanModel.findOne({
                where: {
                    idUser: history.idUser,
                    idKelasDosen: history.idKelasDosen,
                    pertemuan: history.pertemuan,
                    status_approval: 'approved'
                },
                transaction: t,
                lock: t.LOCK.UPDATE
            })
            if (existingBap) {
                await t.rollback()
                return res.status(409).json({
                    message: "BAP untuk pertemuan ini sudah pernah disetujui.",
                    idHistory: existingBap.idHistory
                })
            }
        }

        await history.update(
            status_approval === 'approved'
                ? { status_approval, approvedBy: req.user.idUser, approvedAt: new Date(), rejectionReason: null }
                : { status_approval, rejectionReason: reason },
            { transaction: t }
        )
        await t.commit()

        return res.status(200).json({
            message: "Status approval berhasil diubah.",
            data: history
        })
    } catch (e) {
        await t.rollback()
        if (e.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({ message: "BAP untuk pertemuan ini sudah pernah disetujui." })
        }
        console.error(e.message)
        return res.status(500).json({ message: e.message })
    }
}

module.exports = {
    addPraktikumData,
    getPraktikum,
    getDetailHistory,
    addTipePraktikum,
    viewPraktikumByDate,
    viewProblem,
    getApprovalList,
    getMyHistories,
    changeStatusApproval
}
