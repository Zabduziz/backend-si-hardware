const HARI_PENUH = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const HARI_SINGKAT = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab']
const NAMA_BULAN = [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
]

const WIB_TODAY_FORMATTER = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
})

const parseTanggalUtc = (tanggal) => {
    const [tahun, bulan, hari] = String(tanggal).split('-').map(Number)
    return new Date(Date.UTC(tahun, bulan - 1, hari))
}

const formatYmd = (date) => date.toISOString().slice(0, 10)

const getDayOfWeek = (tanggal) => parseTanggalUtc(tanggal).getUTCDay()

const isHariKerja = (tanggal) => {
    const day = getDayOfWeek(tanggal)
    return day >= 1 && day <= 5
}

const getHariIndonesia = (tanggal) => HARI_PENUH[getDayOfWeek(tanggal)]

const getShortHariIndonesia = (tanggal) => HARI_SINGKAT[getDayOfWeek(tanggal)]

// Daftar string YYYY-MM-DD untuk tanggal Senin-Jumat dalam [awal, akhirExclusive)
const buildHariKerja = (awal, akhirExclusive) => {
    const hasil = []
    let cursor = parseTanggalUtc(awal)
    const batas = parseTanggalUtc(akhirExclusive)

    while (cursor < batas) {
        const day = cursor.getUTCDay()
        if (day >= 1 && day <= 5) {
            hasil.push(formatYmd(cursor))
        }
        cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000)
    }

    return hasil
}

// Rekap per asisten: Hadir + Tidak Hadir + Tidak Diisi = totalHariKerja
const buildRekapAsisten = ({ asistenList, absenList, hariKerjaList }) => {
    const absenByUser = new Map()
    for (const record of absenList) {
        if (!absenByUser.has(record.idUser)) {
            absenByUser.set(record.idUser, [])
        }
        absenByUser.get(record.idUser).push(record)
    }

    const asistenTerpilih = asistenList
        .filter((asisten) => {
            const punyaRecord = (absenByUser.get(asisten.idUser) || []).length > 0
            return asisten.status === 'ACTIVE' || punyaRecord
        })
        .slice()
        .sort((a, b) => {
            const byNama = String(a.nama || '').localeCompare(String(b.nama || ''))
            if (byNama !== 0) return byNama
            return String(a.nim || '').localeCompare(String(b.nim || ''))
        })

    const baris = asistenTerpilih.map((asisten) => {
        const userAbsen = absenByUser.get(asisten.idUser) || []
        const recordByTanggal = new Map(userAbsen.map((r) => [r.tanggalAbsen, r]))

        let jumlahHadir = 0
        let jumlahTidakHadir = 0
        let jumlahTidakDiisi = 0
        const mapTanggal = {}

        for (const tanggal of hariKerjaList) {
            const record = recordByTanggal.get(tanggal)
            if (!record) {
                jumlahTidakDiisi += 1
                mapTanggal[tanggal] = '-'
            } else if (record.statusKehadiran === 'Hadir') {
                jumlahHadir += 1
                mapTanggal[tanggal] = 'H'
            } else {
                jumlahTidakHadir += 1
                mapTanggal[tanggal] = 'TH'
            }
        }

        const totalHariKerja = hariKerjaList.length
        const jumlahAkhirPekan = userAbsen.filter((r) => !isHariKerja(r.tanggalAbsen)).length

        const perBulanMap = new Map()
        for (const tanggal of hariKerjaList) {
            const bulanNum = Number(tanggal.slice(5, 7))
            if (!perBulanMap.has(bulanNum)) {
                perBulanMap.set(bulanNum, { bulan: bulanNum, jumlahHariKerja: 0, jumlahHadir: 0, jumlahTidakHadir: 0, jumlahTidakDiisi: 0 })
            }
            const stat = perBulanMap.get(bulanNum)
            stat.jumlahHariKerja += 1
            const record = recordByTanggal.get(tanggal)
            if (!record) stat.jumlahTidakDiisi += 1
            else if (record.statusKehadiran === 'Hadir') stat.jumlahHadir += 1
            else stat.jumlahTidakHadir += 1
        }

        return {
            idUser: asisten.idUser,
            nim: asisten.nim || '-',
            nama: asisten.nama || '-',
            totalHariKerja,
            jumlahHadir,
            jumlahTidakHadir,
            jumlahTidakDiisi,
            jumlahAkhirPekan,
            persentaseHadir: totalHariKerja > 0 ? jumlahHadir / totalHariKerja : 0,
            keterangan: jumlahTidakDiisi === 0 ? 'Lengkap' : `Kurang ${jumlahTidakDiisi} hari`,
            mapTanggal,
            perBulan: [...perBulanMap.values()].sort((a, b) => a.bulan - b.bulan)
        }
    })

    const totalRingkasan = baris.reduce(
        (acc, item) => ({
            totalHariKerja: acc.totalHariKerja + item.totalHariKerja,
            jumlahHadir: acc.jumlahHadir + item.jumlahHadir,
            jumlahTidakHadir: acc.jumlahTidakHadir + item.jumlahTidakHadir,
            jumlahTidakDiisi: acc.jumlahTidakDiisi + item.jumlahTidakDiisi,
            jumlahAkhirPekan: acc.jumlahAkhirPekan + item.jumlahAkhirPekan
        }),
        {
            totalHariKerja: 0,
            jumlahHadir: 0,
            jumlahTidakHadir: 0,
            jumlahTidakDiisi: 0,
            jumlahAkhirPekan: 0
        }
    )

    return { baris, totalRingkasan }
}

// Semua record yang benar-benar ada pada periode, termasuk akhir pekan, untuk audit
const buildDataMentah = (absenList) => {
    return absenList
        .slice()
        .sort((a, b) => {
            const byTanggal = String(a.tanggalAbsen).localeCompare(String(b.tanggalAbsen))
            if (byTanggal !== 0) return byTanggal
            return String(a.nama || '').localeCompare(String(b.nama || ''))
        })
        .map((record) => ({
            tanggal: record.tanggalAbsen,
            hari: getHariIndonesia(record.tanggalAbsen),
            kategoriHari: isHariKerja(record.tanggalAbsen) ? 'Hari Kerja' : 'Akhir Pekan',
            nim: record.nim || '-',
            nama: record.nama || '-',
            status: record.statusKehadiran,
            deskripsi: record.deskripsi,
            waktuAbsen: record.waktuAbsen
        }))
}

const getWibTodayYmd = () => WIB_TODAY_FORMATTER.format(new Date())

const isBlankParam = (value) => value === undefined || value === null || value === ''

const isValidYmd = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
    const d = parseTanggalUtc(value)
    if (Number.isNaN(d.getTime())) return false
    return formatYmd(d) === value
}

const formatLabelTanggal = (ymd) => {
    const [tahun, bulan, hari] = ymd.split('-').map(Number)
    return `${hari} ${NAMA_BULAN[bulan]} ${tahun}`
}

// Periode mingguan: Senin-Minggu yang memuat tanggal anchor (default hari ini WIB)
const buildRentangMingguan = (tanggalParam) => {
    const tanggal = isBlankParam(tanggalParam) ? getWibTodayYmd() : String(tanggalParam)
    if (!isValidYmd(tanggal)) {
        return { error: 'Parameter tanggal wajib berformat YYYY-MM-DD yang valid (contoh: 2026-12-16).' }
    }

    const tahun = Number(tanggal.slice(0, 4))
    if (tahun < 2020 || tahun > 2100) {
        return { error: 'Tahun pada parameter tanggal harus antara 2020-2100.' }
    }

    const base = parseTanggalUtc(tanggal)
    const offsetSenin = (base.getUTCDay() + 6) % 7 // Minggu=0 -> mundur 6 hari ke Senin
    const senin = new Date(base.getTime() - offsetSenin * 86400000)
    const akhirExclusiveDate = new Date(senin.getTime() + 7 * 86400000)
    const minggu = new Date(akhirExclusiveDate.getTime() - 86400000)

    const awal = formatYmd(senin)
    const akhirExclusive = formatYmd(akhirExclusiveDate)
    const akhirLabel = formatYmd(minggu)

    return {
        jenisPeriode: 'mingguan',
        awal,
        akhirExclusive,
        labelPeriode: `${formatLabelTanggal(awal)} - ${formatLabelTanggal(akhirLabel)}`,
        namaFile: `rekap-absensi-mingguan-${awal}-sd-${akhirLabel}.xlsx`
    }
}

const buildRentangTahunan = (tahunParam) => {
    const tahun = isBlankParam(tahunParam) ? Number(getWibTodayYmd().slice(0, 4)) : Number(tahunParam)
    if (!Number.isInteger(tahun) || tahun < 2020 || tahun > 2100) {
        return { error: 'Tahun harus berupa angka 4 digit antara 2020-2100.' }
    }
    return {
        jenisPeriode: 'tahunan',
        tahun,
        awal: `${tahun}-01-01`,
        akhirExclusive: `${tahun + 1}-01-01`,
        labelPeriode: `Tahun ${tahun}`,
        namaFile: `rekap-absensi-tahunan-${tahun}.xlsx`
    }
}

const formatWibJam = (value) => {
    if (!value) return '-'
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return '-'
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date)
    const get = (type) => parts.find((part) => part.type === type).value
    return `${get('hour')}:${get('minute')}`
}

// Detail checklist 1 asisten per bulan: memuat semua tanggal kalender (1..akhir bulan)
const buildChecklistBulananAsisten = ({ asisten, absenList, bulan, tahun, awal, akhirExclusive }) => {
    const recordByTanggal = new Map(absenList.map((r) => [r.tanggalAbsen, r]))
    const hari = []

    let cursor = parseTanggalUtc(awal)
    const batas = parseTanggalUtc(akhirExclusive)
    let totalHariKerja = 0
    let jumlahHadir = 0
    let jumlahTidakHadir = 0
    let jumlahTidakDiisi = 0
    let jumlahAkhirPekan = 0

    while (cursor < batas) {
        const tanggal = formatYmd(cursor)
        const kerja = isHariKerja(tanggal)
        const record = recordByTanggal.get(tanggal) || null

        let simbol = '-'
        let kode = '-'
        let status = ''
        let keterangan = ''

        if (!kerja) {
            status = 'Akhir Pekan'
            keterangan = record
                ? `Akhir pekan (tidak dihitung) • ${record.statusKehadiran}: ${record.deskripsi}`
                : 'Libur akhir pekan'
            if (record) {
                simbol = record.statusKehadiran === 'Hadir' ? '✓' : '✗'
                jumlahAkhirPekan += 1
            }
        } else {
            totalHariKerja += 1
            if (!record) {
                status = 'Tidak Diisi'
                simbol = '-'
                kode = '-'
                keterangan = 'Tidak ada pengisian absen'
                jumlahTidakDiisi += 1
            } else if (record.statusKehadiran === 'Hadir') {
                status = 'Hadir'
                simbol = '✓'
                kode = 'H'
                keterangan = record.deskripsi
                jumlahHadir += 1
            } else {
                status = 'Tidak Hadir'
                simbol = '✗'
                kode = 'TH'
                keterangan = record.deskripsi
                jumlahTidakHadir += 1
            }
        }

        hari.push({
            tanggal,
            hari: getHariIndonesia(tanggal),
            adalahHariKerja: kerja,
            status,
            simbol,
            kode,
            jamAbsenWib: record ? formatWibJam(record.waktuAbsen) : '-',
            keterangan,
            absen: record
                ? {
                    status: record.statusKehadiran,
                    deskripsi: record.deskripsi,
                    waktuAbsen: record.waktuAbsen
                }
                : null
        })

        cursor = new Date(cursor.getTime() + 86400000)
    }

    return {
        asisten: {
            idUser: asisten.idUser,
            nama: asisten.nama,
            nim: asisten.nim || '-'
        },
        periode: { bulan, tahun, awal, akhirExclusive },
        ringkasan: {
            totalHariKerja,
            jumlahHadir,
            jumlahTidakHadir,
            jumlahTidakDiisi,
            jumlahAkhirPekan,
            persentaseHadir: totalHariKerja > 0 ? jumlahHadir / totalHariKerja : 0
        },
        hari
    }
}

module.exports = {
    buildHariKerja,
    buildRekapAsisten,
    buildDataMentah,
    buildRentangMingguan,
    buildRentangTahunan,
    buildChecklistBulananAsisten,
    isHariKerja,
    getHariIndonesia,
    getShortHariIndonesia,
    getWibTodayYmd,
    NAMA_BULAN
}
