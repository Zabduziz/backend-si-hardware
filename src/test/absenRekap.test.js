const test = require('node:test')
const assert = require('node:assert/strict')
const ExcelJS = require('exceljs')
const {
    buildHariKerja,
    buildRekapAsisten,
    buildDataMentah,
    buildRentangMingguan,
    buildRentangTahunan,
    buildChecklistBulananAsisten,
    getHariIndonesia
} = require('../services/absenRekapService')
const { buildAbsenWorkbook, buildChecklistAsistenWorkbook, formatWibDateTime } = require('../services/absenExcelService')

const bulanIndo = (bulan) => [
    '', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
][bulan]

test('buildHariKerja hanya menghasilkan Senin-Jumat dan menangani batas bulan', () => {
    const hariKerja = buildHariKerja('2026-12-01', '2027-01-01')
    assert.equal(hariKerja.length, 23)
    assert.equal(hariKerja[0], '2026-12-01')
    assert.equal(hariKerja.at(-1), '2026-12-31')
    for (const tanggal of hariKerja) {
        assert.ok(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat'].includes(getHariIndonesia(tanggal)))
    }
    assert.ok(!hariKerja.includes('2026-12-05')) // Sabtu
    assert.ok(!hariKerja.includes('2026-12-06')) // Minggu

    const febKabisat = buildHariKerja('2028-02-01', '2028-03-01')
    assert.ok(febKabisat.includes('2028-02-29'))
    assert.equal(febKabisat.length, 21)
})

test('buildRekapAsisten menghitung H/TH/Tidak Diisi dengan benar dan memenuhi invarian', () => {
    const hariKerjaList = buildHariKerja('2026-12-01', '2027-01-01')
    const asistenList = [
        { idUser: 'U1', nama: 'Budi', nim: '111', status: 'ACTIVE' },
        { idUser: 'U2', nama: 'Ani', nim: '222', status: 'ACTIVE' },
        { idUser: 'U3', nama: 'Pending Tanpa Absen', nim: '333', status: 'PENDING' },
        { idUser: 'U4', nama: 'Disabled Punya Absen', nim: '444', status: 'DISABLED' }
    ]
    const absenList = [
        { idUser: 'U1', tanggalAbsen: '2026-12-01', statusKehadiran: 'Hadir' }, // Selasa
        { idUser: 'U1', tanggalAbsen: '2026-12-02', statusKehadiran: 'Tidak Hadir' }, // Rabu
        { idUser: 'U1', tanggalAbsen: '2026-12-05', statusKehadiran: 'Hadir' }, // Sabtu -> tidak dihitung
        { idUser: 'U1', tanggalAbsen: '2026-12-06', statusKehadiran: 'Tidak Hadir' }, // Minggu -> tidak dihitung
        { idUser: 'U4', tanggalAbsen: '2026-12-07', statusKehadiran: 'Hadir' } // Senin
    ]

    const { baris, totalRingkasan } = buildRekapAsisten({ asistenList, absenList, hariKerjaList })
    // U3 terfilter keluar; urutan nama: Ani, Budi, Disabled Punya Absen
    assert.deepEqual(baris.map((b) => b.idUser), ['U2', 'U1', 'U4'])

    const budi = baris.find((b) => b.idUser === 'U1')
    assert.equal(budi.jumlahHadir, 1)
    assert.equal(budi.jumlahTidakHadir, 1)
    assert.equal(budi.jumlahTidakDiisi, 21)
    assert.equal(budi.jumlahAkhirPekan, 2)
    assert.equal(budi.jumlahHadir + budi.jumlahTidakHadir + budi.jumlahTidakDiisi, budi.totalHariKerja)
    assert.equal(budi.mapTanggal['2026-12-01'], 'H')
    assert.equal(budi.mapTanggal['2026-12-02'], 'TH')
    assert.equal(budi.mapTanggal['2026-12-03'], '-')
    assert.equal(budi.keterangan, 'Kurang 21 hari')

    const ani = baris.find((b) => b.idUser === 'U2')
    assert.equal(ani.jumlahTidakDiisi, 23)
    assert.equal(ani.persentaseHadir, 0)

    assert.equal(totalRingkasan.jumlahHadir, 2)
    assert.equal(totalRingkasan.jumlahTidakHadir, 1)
})

test('buildDataMentah mempertahankan semua record termasuk akhir pekan dan mengurutkannya', () => {
    const dataMentah = buildDataMentah([
        { idUser: 'U1', nama: 'Budi', nim: '1', tanggalAbsen: '2026-12-06', statusKehadiran: 'Hadir', deskripsi: 'Minggu' },
        { idUser: 'U1', nama: 'Budi', nim: '1', tanggalAbsen: '2026-12-01', statusKehadiran: 'Hadir', deskripsi: 'Selasa' }
    ])
    assert.deepEqual(dataMentah.map((d) => d.tanggal), ['2026-12-01', '2026-12-06'])
    assert.equal(dataMentah[0].kategoriHari, 'Hari Kerja')
    assert.equal(dataMentah[1].kategoriHari, 'Akhir Pekan')
    assert.equal(dataMentah[1].hari, 'Minggu')
})

test('formatWibDateTime mengonversi UTC ke WIB dengan benar', () => {
    assert.equal(formatWibDateTime('2026-12-01T17:30:00.000Z'), '2026-12-02 00:30')
})

test('workbook dapat di-load ulang dan berisi 3 sheet ber-style dengan nilai yang benar', async (t) => {
    await t.test('kasus berisi data', async () => {
        const periode = { bulan: 12, tahun: 2026 }
        const hariKerjaList = buildHariKerja('2026-12-01', '2027-01-01')
        const absenList = [
            {
                idUser: 'U1', nama: 'Budi', nim: '87654321', tanggalAbsen: '2026-12-01',
                statusKehadiran: 'Hadir', deskripsi: 'Merapikan lab', waktuAbsen: '2026-12-01T01:15:00.000Z'
            },
            {
                idUser: 'U1', nama: 'Budi', nim: '87654321', tanggalAbsen: '2026-12-05',
                statusKehadiran: 'Hadir', deskripsi: 'Piket Sabtu', waktuAbsen: '2026-12-05T02:00:00.000Z'
            }
        ]
        const { baris, totalRingkasan } = buildRekapAsisten({
            asistenList: [{ idUser: 'U1', nama: 'Budi', nim: '87654321', status: 'ACTIVE' }],
            absenList,
            hariKerjaList
        })
        const buffer = await buildAbsenWorkbook({
            periode,
            hariKerjaList,
            rekapBaris: baris,
            totalRingkasan,
            dataMentah: buildDataMentah(absenList)
        })
        assert.ok(Buffer.isBuffer(buffer) || buffer instanceof Uint8Array)
        assert.equal(periode.bulan, 12)
        assert.ok(bulanIndo(periode.bulan))

        const wb = new ExcelJS.Workbook()
        await wb.xlsx.load(buffer)
        assert.deepEqual(wb.worksheets.map((ws) => ws.name), ['Ringkasan', 'Matriks Harian', 'Data Absen'])

        const ringkasan = wb.getWorksheet('Ringkasan')
        assert.equal(ringkasan.getCell('A1').value, 'REKAP ABSENSI ASISTEN')
        assert.ok(String(ringkasan.getCell('A5').fill.fgColor.argb).endsWith('1F4E78'))
        assert.equal(ringkasan.views[0].state, 'frozen')
        assert.ok(ringkasan.autoFilter)
        assert.equal(ringkasan.getCell('C6').value, 'Budi')
        assert.equal(ringkasan.getCell('D6').value, 23)
        assert.equal(ringkasan.getCell('E6').value, 1)
        assert.equal(ringkasan.getCell('F6').value, 0)
        assert.equal(ringkasan.getCell('G6').value, 22)
        assert.equal(ringkasan.getCell('I6').value, 1)
        assert.equal(ringkasan.getCell('A7').value, 'TOTAL SELURUH ASISTEN')

        const matriks = wb.getWorksheet('Matriks Harian')
        // 3 kolom identitas + 23 hari kerja + 3 kolom total = 29 kolom (AC)
        assert.equal(matriks.getColumn(29).number, 29)
        assert.equal(matriks.getRow(4).getCell(4).value, '01\nSel')
        assert.equal(matriks.getRow(5).getCell(4).value, 'H')
        assert.equal(matriks.getRow(5).getCell(5).value, '-')

        const dataAbsen = wb.getWorksheet('Data Absen')
        assert.equal(dataAbsen.rowCount, 5) // 3 header + 2 data
        assert.equal(dataAbsen.getRow(4).getCell(4).value, 'Hari Kerja')
        assert.equal(dataAbsen.getRow(5).getCell(4).value, 'Akhir Pekan')
        assert.equal(dataAbsen.getRow(4).getCell(9).value, '2026-12-01 08:15')
    })

    await t.test('kasus kosong tetap menghasilkan workbook valid', async () => {
        const hariKerjaList = buildHariKerja('2026-11-01', '2026-12-01')
        const { baris, totalRingkasan } = buildRekapAsisten({ asistenList: [], absenList: [], hariKerjaList })
        const buffer = await buildAbsenWorkbook({
            periode: { bulan: 11, tahun: 2026 },
            hariKerjaList,
            rekapBaris: baris,
            totalRingkasan,
            dataMentah: []
        })
        const wb = new ExcelJS.Workbook()
        await wb.xlsx.load(buffer)
        assert.equal(wb.worksheets.length, 3)
        assert.ok(String(wb.getWorksheet('Ringkasan').getCell('A6').value).includes('Tidak ada data asisten'))
        assert.ok(String(wb.getWorksheet('Data Absen').getCell('A4').value).includes('Tidak ada record absen'))
    })
})

test('buildRentangMingguan menormalkan ke Senin-Minggu termasuk lintas tahun dan menolak tanggal invalid', () => {
    const midWeek = buildRentangMingguan('2026-12-16') // Rabu
    assert.equal(midWeek.jenisPeriode, 'mingguan')
    assert.equal(midWeek.awal, '2026-12-14')
    assert.equal(midWeek.akhirExclusive, '2026-12-21')
    assert.equal(buildHariKerja(midWeek.awal, midWeek.akhirExclusive).length, 5)
    assert.ok(midWeek.namaFile.includes('2026-12-14-sd-2026-12-20'))

    // Minggu Minggu 13 Des: mundur ke Senin 7 Des
    const sunday = buildRentangMingguan('2026-12-13')
    assert.equal(sunday.awal, '2026-12-07')

    // Lintas tahun: Jumat 1 Jan 2027 masuk minggu Senin 28 Des 2026
    const crossYear = buildRentangMingguan('2027-01-01')
    assert.equal(crossYear.awal, '2026-12-28')
    assert.equal(crossYear.akhirExclusive, '2027-01-04')
    const hkCross = buildHariKerja(crossYear.awal, crossYear.akhirExclusive)
    assert.equal(hkCross.length, 5)
    assert.ok(hkCross.includes('2027-01-01'))

    for (const bad of ['2026-02-30', '16-12-2026', 'abc', '2026-12-16T00:00:00Z']) {
        assert.ok(buildRentangMingguan(bad).error, `harus error untuk ${bad}`)
    }
    // Default tanpa tanggal -> minggu yang valid (5 hari kerja)
    const def = buildRentangMingguan(undefined)
    assert.ok(!def.error)
    assert.equal(buildHariKerja(def.awal, def.akhirExclusive).length, 5)
})

test('buildRentangTahunan dan rekap perBulan konsisten dengan total setahun', () => {
    const p = buildRentangTahunan('2026')
    assert.equal(p.awal, '2026-01-01')
    assert.equal(p.akhirExclusive, '2027-01-01')
    assert.ok(buildRentangTahunan('2021-01').error)
    assert.ok(buildRentangTahunan(1800).error)

    const hariKerjaList = buildHariKerja(p.awal, p.akhirExclusive)
    const { baris } = buildRekapAsisten({
        asistenList: [{ idUser: 'U1', nama: 'Budi', nim: '1', status: 'ACTIVE' }],
        absenList: [
            { idUser: 'U1', tanggalAbsen: '2026-12-14', statusKehadiran: 'Hadir' },
            { idUser: 'U1', tanggalAbsen: '2026-12-15', statusKehadiran: 'Tidak Hadir' },
            { idUser: 'U1', tanggalAbsen: '2026-01-05', statusKehadiran: 'Hadir' }
        ],
        hariKerjaList
    })
    assert.equal(baris[0].perBulan.length, 12)
    const sumHadirBulan = baris[0].perBulan.reduce((s, b) => s + b.jumlahHadir, 0)
    const sumBulanTotal = baris[0].perBulan.reduce((s, b) => s + b.jumlahHariKerja, 0)
    assert.equal(sumHadirBulan, baris[0].jumlahHadir)
    assert.equal(sumHadirBulan, 2)
    assert.equal(sumBulanTotal, hariKerjaList.length)
})

test('workbook mingguan (5 kolom kerja) dan tahunan (14 sheet) dapat di-load ulang dengan benar', async () => {
    // Mingguan
    const wm = buildRentangMingguan('2026-12-16')
    const hkM = buildHariKerja(wm.awal, wm.akhirExclusive)
    const absenM = [{ idUser: 'U1', nama: 'Budi', nim: '1', tanggalAbsen: '2026-12-14', statusKehadiran: 'Hadir', deskripsi: 'x', waktuAbsen: '2026-12-14T01:00:00Z' }]
    const rkM = buildRekapAsisten({ asistenList: [{ idUser: 'U1', nama: 'Budi', nim: '1', status: 'ACTIVE' }], absenList: absenM, hariKerjaList: hkM })
    const wbM = new ExcelJS.Workbook()
    await wbM.xlsx.load(await buildAbsenWorkbook({ periode: wm, hariKerjaList: hkM, rekapBaris: rkM.baris, totalRingkasan: rkM.totalRingkasan, dataMentah: buildDataMentah(absenM) }))
    assert.deepEqual(wbM.worksheets.map((w) => w.name), ['Ringkasan', 'Matriks Harian', 'Data Absen'])
    // 3 identitas + 5 hari kerja + 3 total = 11 kolom
    assert.equal(wbM.getWorksheet('Matriks Harian').getRow(4).cellCount, 11)
    assert.equal(wbM.getWorksheet('Ringkasan').getCell('D6').value, 5)
    assert.equal(wbM.getWorksheet('Ringkasan').getCell('E6').value, 1)

    // Tahunan
    const yt = buildRentangTahunan('2026')
    const hkY = buildHariKerja(yt.awal, yt.akhirExclusive)
    const absenY = [
        { idUser: 'U1', nama: 'Budi', nim: '1', tanggalAbsen: '2026-01-05', statusKehadiran: 'Hadir', deskripsi: 'Jan', waktuAbsen: '2026-01-05T01:00:00Z' },
        { idUser: 'U1', nama: 'Budi', nim: '1', tanggalAbsen: '2026-12-14', statusKehadiran: 'Tidak Hadir', deskripsi: 'Des', waktuAbsen: '2026-12-14T01:00:00Z' }
    ]
    const rkY = buildRekapAsisten({ asistenList: [{ idUser: 'U1', nama: 'Budi', nim: '1', status: 'ACTIVE' }], absenList: absenY, hariKerjaList: hkY })
    const wbY = new ExcelJS.Workbook()
    await wbY.xlsx.load(await buildAbsenWorkbook({ periode: yt, hariKerjaList: hkY, rekapBaris: rkY.baris, totalRingkasan: rkY.totalRingkasan, dataMentah: buildDataMentah(absenY) }))
    assert.equal(wbY.worksheets.length, 14)
    assert.equal(wbY.worksheets[0].name, 'Ringkasan')
    assert.equal(wbY.worksheets[1].name, 'Jan')
    assert.equal(wbY.worksheets[12].name, 'Des')
    assert.equal(wbY.worksheets[13].name, 'Data Absen')
    // Ringkasan tahunan: kolom D = Jan (hadir 1), kolom O = Des (hadir 0)
    assert.equal(wbY.getWorksheet('Ringkasan').getCell('D6').value, 1)
    assert.equal(wbY.getWorksheet('Ringkasan').getCell('O6').value, 0)
    assert.equal(wbY.getWorksheet('Ringkasan').getCell('Q6').value, 1) // total Hadir tahunan di kolom Q (17)
    // Tab Des: total Hadir = 0, Tidak Hadir = 1
    const desSheet = wbY.getWorksheet('Des')
    const lastCol = desSheet.getRow(4).cellCount
    assert.equal(desSheet.getRow(5).getCell(lastCol - 2).value, 0)
    assert.equal(desSheet.getRow(5).getCell(lastCol - 1).value, 1)
})

test('buildChecklistBulananAsisten menghasilkan semua tanggal kalender dengan simbol ceklis dan workbook 1 halaman', async () => {
    const p = { bulan: 12, tahun: 2026, awal: '2026-12-01', akhirExclusive: '2027-01-01' }
    const absenList = [
        { idUser: 'U1', tanggalAbsen: '2026-12-14', statusKehadiran: 'Hadir', deskripsi: 'Masuk lab', waktuAbsen: '2026-12-14T01:05:00.000Z' },
        { idUser: 'U1', tanggalAbsen: '2026-12-15', statusKehadiran: 'Tidak Hadir', deskripsi: 'Sakit', waktuAbsen: '2026-12-15T02:00:00.000Z' },
        { idUser: 'U1', tanggalAbsen: '2026-12-13', statusKehadiran: 'Hadir', deskripsi: 'Piket Minggu', waktuAbsen: '2026-12-13T02:00:00.000Z' }
    ]
    const detail = buildChecklistBulananAsisten({
        asisten: { idUser: 'U1', nama: 'Budi', nim: '123' },
        absenList,
        ...p
    })
    assert.equal(detail.hari.length, 31)
    assert.equal(detail.hari[0].tanggal, '2026-12-01')
    assert.equal(detail.hari.at(-1).tanggal, '2026-12-31')

    const byTgl = Object.fromEntries(detail.hari.map((h) => [h.tanggal, h]))
    assert.equal(byTgl['2026-12-14'].simbol, '✓')
    assert.equal(byTgl['2026-12-14'].jamAbsenWib, '08:05')
    assert.equal(byTgl['2026-12-15'].simbol, '✗')
    assert.equal(byTgl['2026-12-16'].simbol, '-')
    assert.equal(byTgl['2026-12-13'].status, 'Akhir Pekan')
    assert.equal(byTgl['2026-12-13'].adalahHariKerja, false)

    const r = detail.ringkasan
    assert.equal(r.jumlahHadir, 1) // Minggu 13 tidak ikut
    assert.equal(r.jumlahTidakHadir, 1)
    assert.equal(r.jumlahAkhirPekan, 1)
    assert.equal(r.jumlahHadir + r.jumlahTidakHadir + r.jumlahTidakDiisi, r.totalHariKerja)

    const buf = await buildChecklistAsistenWorkbook(detail)
    const wb = new ExcelJS.Workbook()
    await wb.xlsx.load(buf)
    assert.equal(wb.worksheets.length, 1)
    const ws = wb.getWorksheet('Checklist Bulanan')
    assert.equal(ws.pageSetup.orientation, 'portrait')
    assert.equal(ws.getCell('C3').value, '123') // NIM di C3:F3
    // Baris tanggal 14 Des: idx di hari = 13 -> row = 9 + 13 = 22
    const row14 = 9 + detail.hari.findIndex((h) => h.tanggal === '2026-12-14')
    assert.equal(ws.getRow(row14).getCell(3).value, '✓')
    const row15 = 9 + detail.hari.findIndex((h) => h.tanggal === '2026-12-15')
    assert.equal(ws.getRow(row15).getCell(3).value, '✗')
})
