const ExcelJS = require('exceljs')
const { getShortHariIndonesia, NAMA_BULAN } = require('./absenRekapService')

const SHORT_BULAN = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

const COLORS = {
    navy: 'FF1F4E78',
    lightBlue: 'FFD9E1F2',
    zebra: 'FFF7FAFC',
    white: 'FFFFFFFF',
    border: 'FFD9D9D9',
    textDark: 'FF1F2937',
    textMuted: 'FF595959',
    greenFill: 'FFE2EFDA',
    greenFont: 'FF375623',
    redFill: 'FFFCE4D6',
    redFont: 'FF9C0006',
    yellowFill: 'FFFFF2CC',
    yellowFont: 'FF7F6000'
}

const solidFill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })

const THIN_BORDER = {
    top: { style: 'thin', color: { argb: COLORS.border } },
    left: { style: 'thin', color: { argb: COLORS.border } },
    bottom: { style: 'thin', color: { argb: COLORS.border } },
    right: { style: 'thin', color: { argb: COLORS.border } }
}

const SUMMARY_BORDER = {
    ...THIN_BORDER,
    top: { style: 'medium', color: { argb: COLORS.navy } }
}

// String disimpan sebagai tipe string ExcelJS (bukan objek formula), sehingga tidak dieksekusi sebagai formula
const safeText = (value) => (value === undefined || value === null ? '' : String(value))

const setCell = (ws, rowNumber, colNumber, value, { font, fill, alignment, border = THIN_BORDER, numFmt } = {}) => {
    const cell = ws.getRow(rowNumber).getCell(colNumber)
    cell.value = value
    if (font) cell.font = font
    if (fill) cell.fill = fill
    if (alignment) cell.alignment = alignment
    if (border) cell.border = border
    if (numFmt) cell.numFmt = numFmt
    return cell
}

const setColumnWidths = (ws, widths) => {
    widths.forEach((width, index) => {
        ws.getColumn(index + 1).width = width
    })
}

const setPrintSetup = (ws, printTitlesRow) => {
    ws.pageSetup = {
        orientation: 'landscape',
        paperSize: 9, // A4
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 0
    }
    if (printTitlesRow) {
        ws.pageSetup.printTitlesRow = printTitlesRow
    }
}

const styleBanner = (ws, rowNumber, colCount, text, { navy = true, fontSize = 15 } = {}) => {
    ws.mergeCells(rowNumber, 1, rowNumber, colCount)
    const fill = solidFill(navy ? COLORS.navy : COLORS.lightBlue)
    for (let c = 1; c <= colCount; c += 1) {
        setCell(ws, rowNumber, c, null, { fill, border: null })
    }
    ws.getRow(rowNumber).getCell(1).value = text
    for (let c = 1; c <= colCount; c += 1) {
        ws.getRow(rowNumber).getCell(c).font = {
            name: 'Calibri',
            size: c === 1 ? fontSize : 11,
            bold: navy || c === 1,
            italic: !navy,
            color: { argb: navy ? 'FFFFFFFF' : COLORS.navy }
        }
        ws.getRow(rowNumber).getCell(c).alignment = { vertical: 'middle', horizontal: navy ? 'center' : 'left', indent: navy ? 0 : 1 }
    }
    ws.getRow(rowNumber).height = navy ? 28 : 21
}

const formatWibDateTime = (value) => {
    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return safeText(value)
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(date)
    const get = (type) => parts.find((part) => part.type === type).value
    return `${get('year')}-${get('month')}-${get('day')} ${get('hour')}:${get('minute')}`
}

const buildRingkasanSheet = (workbook, { labelPeriode, jumlahHariKerja, rekapBaris, totalRingkasan }) => {
    const ws = workbook.addWorksheet('Ringkasan')
    const totalHariKerjaLabel = jumlahHariKerja ?? (rekapBaris[0] ? rekapBaris[0].totalHariKerja : 0)
    ws.properties.defaultRowHeight = 20
    setColumnWidths(ws, [6, 15, 30, 15, 10, 14, 13, 12, 16, 22])

    styleBanner(ws, 1, 10, 'REKAP ABSENSI ASISTEN')
    styleBanner(ws, 2, 10, `Periode: ${labelPeriode} • Hari Kerja Senin–Jumat (${totalHariKerjaLabel} hari) • Zona Waktu: Asia/Jakarta`, { navy: false })
    ws.mergeCells(3, 1, 3, 10)
    for (let c = 1; c <= 10; c += 1) {
        setCell(ws, 3, c, null, {
            border: null,
            font: { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.textMuted } },
            alignment: { vertical: 'middle', horizontal: 'left', wrapText: true }
        })
    }
    ws.getRow(3).getCell(1).value =
        'Catatan: Sabtu & Minggu tidak dihitung. Hari libur nasional tidak dikecualikan. "Tidak Diisi" = hari kerja tanpa pengisian absen. Kolom "Absen Akhir Pekan" hanya informasi tambahan.'
    ws.getRow(3).height = 28
    ws.getRow(4).height = 8

    const headers = [
        'No', 'NIM', 'Nama Asisten', 'Total Hari Kerja', 'Hadir',
        'Tidak Hadir', 'Tidak Diisi', '% Hadir', 'Absen Akhir Pekan', 'Status Ringkas'
    ]
    headers.forEach((header, index) => {
        setCell(ws, 5, index + 1, header, {
            fill: solidFill(COLORS.navy),
            font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
            alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }
        })
    })
    ws.getRow(5).height = 30

    const center = { horizontal: 'center', vertical: 'middle' }
    const left = { horizontal: 'left', vertical: 'middle' }

    if (rekapBaris.length === 0) {
        ws.mergeCells(6, 1, 6, 10)
        for (let c = 1; c <= 10; c += 1) {
            setCell(ws, 6, c, null, { font: { name: 'Calibri', size: 11, italic: true, color: { argb: COLORS.textMuted } } })
        }
        ws.getRow(6).getCell(1).value = 'Tidak ada data asisten pada periode ini.'
        ws.getRow(6).height = 24
    } else {
        rekapBaris.forEach((item, index) => {
            const r = 6 + index
            const baseFill = solidFill(index % 2 === 0 ? COLORS.white : COLORS.zebra)
            const values = [
                index + 1,
                safeText(item.nim),
                safeText(item.nama),
                item.totalHariKerja,
                item.jumlahHadir,
                item.jumlahTidakHadir,
                item.jumlahTidakDiisi,
                item.persentaseHadir,
                item.jumlahAkhirPekan,
                item.keterangan
            ]
            values.forEach((value, colIdx) => {
                let cellFill = baseFill
                let cellFont = { name: 'Calibri', size: 11, color: { argb: COLORS.textDark } }
                if (colIdx === 4) {
                    cellFill = solidFill(COLORS.greenFill)
                    cellFont = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.greenFont } }
                } else if (colIdx === 5) {
                    cellFill = solidFill(COLORS.redFill)
                    cellFont = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.redFont } }
                } else if (colIdx === 6) {
                    cellFill = solidFill(COLORS.yellowFill)
                    cellFont = { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.yellowFont } }
                } else if (colIdx === 3 || colIdx === 9) {
                    cellFont = { ...cellFont, bold: colIdx === 3 }
                }
                setCell(ws, r, colIdx + 1, value, {
                    fill: cellFill,
                    font: cellFont,
                    alignment: colIdx === 2 ? left : center,
                    numFmt: colIdx === 7 ? '0.0%' : undefined
                })
            })
            ws.getRow(r).height = 21
        })

        const totalRow = 6 + rekapBaris.length
        ws.mergeCells(totalRow, 1, totalRow, 3)
        for (let c = 1; c <= 10; c += 1) {
            setCell(ws, totalRow, c, null, {
                fill: solidFill(COLORS.lightBlue),
                border: SUMMARY_BORDER,
                font: { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.navy } },
                alignment: center
            })
        }
        const totalPersentase = totalRingkasan.totalHariKerja > 0
            ? totalRingkasan.jumlahHadir / totalRingkasan.totalHariKerja
            : 0
        const totalValues = {
            1: 'TOTAL SELURUH ASISTEN',
            4: totalRingkasan.totalHariKerja,
            5: totalRingkasan.jumlahHadir,
            6: totalRingkasan.jumlahTidakHadir,
            7: totalRingkasan.jumlahTidakDiisi,
            8: totalPersentase,
            9: totalRingkasan.jumlahAkhirPekan,
            10: `${rekapBaris.length} asisten`
        }
        Object.entries(totalValues).forEach(([col, value]) => {
            const cell = ws.getRow(totalRow).getCell(Number(col))
            cell.value = value
            if (Number(col) === 1) cell.alignment = left
            if (Number(col) === 8) cell.numFmt = '0.0%'
        })
        ws.getRow(totalRow).height = 24
    }

    ws.views = [{ state: 'frozen', ySplit: 5 }]
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: 10 } }
    setPrintSetup(ws, '5:5')
}

const buildMatriksSheet = (workbook, { labelPeriode, hariKerjaList, rekapBaris, tabName = 'Matriks Harian' }) => {
    const ws = workbook.addWorksheet(tabName)
    ws.properties.defaultRowHeight = 20
    const totalCols = 3 + hariKerjaList.length + 3
    setColumnWidths(ws, [
        6,
        15,
        32,
        ...hariKerjaList.map(() => 6),
        9,
        12,
        12
    ])

    styleBanner(ws, 1, totalCols, `MATRIKS KEHADIRAN HARIAN — ${labelPeriode.toUpperCase()}`)

    // Legenda warna
    ws.mergeCells(2, 1, 2, 2)
    setCell(ws, 2, 1, 'Legenda:', {
        border: null,
        font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.textDark } },
        alignment: { horizontal: 'right', vertical: 'middle' }
    })
    const legends = [
        { start: 3, end: 4, text: 'H = Hadir', bg: COLORS.greenFill, fg: COLORS.greenFont },
        { start: 5, end: 7, text: 'TH = Tidak Hadir', bg: COLORS.redFill, fg: COLORS.redFont },
        { start: 8, end: 10, text: '- = Tidak Diisi', bg: COLORS.yellowFill, fg: COLORS.yellowFont }
    ]
    for (const leg of legends) {
        const start = Math.min(leg.start, totalCols)
        const end = Math.min(leg.end, totalCols)
        if (end > start) ws.mergeCells(2, start, 2, end)
        for (let c = start; c <= end; c += 1) {
            setCell(ws, 2, c, null, {
                fill: solidFill(leg.bg),
                font: { name: 'Calibri', size: 10, bold: true, color: { argb: leg.fg } },
                alignment: { horizontal: 'center', vertical: 'middle' }
            })
        }
        ws.getRow(2).getCell(start).value = leg.text
    }
    ws.getRow(2).height = 22

    ws.mergeCells(3, 1, 3, totalCols)
    setCell(ws, 3, 1, 'Sabtu & Minggu tidak ditampilkan karena tidak dihitung sebagai hari kerja. Arahkan kursor ke header tanggal untuk melihat tanggal lengkap (YYYY-MM-DD).', {
        border: null,
        font: { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.textMuted } },
        alignment: { horizontal: 'left', vertical: 'middle' }
    })
    ws.getRow(3).height = 18

    const center = { horizontal: 'center', vertical: 'middle' }
    const headerStyle = {
        fill: solidFill(COLORS.navy),
        font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }
    }

    setCell(ws, 4, 1, 'No', headerStyle)
    setCell(ws, 4, 2, 'NIM', headerStyle)
    setCell(ws, 4, 3, 'Nama Asisten', headerStyle)
    hariKerjaList.forEach((tanggal, index) => {
        const label = `${tanggal.slice(8, 10)}\n${getShortHariIndonesia(tanggal)}`
        const cell = setCell(ws, 4, 4 + index, label, headerStyle)
        cell.note = tanggal
    })
    setCell(ws, 4, 4 + hariKerjaList.length, 'Hadir', { ...headerStyle, fill: solidFill(COLORS.greenFill), font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.greenFont } } })
    setCell(ws, 4, 5 + hariKerjaList.length, 'Tidak Hadir', { ...headerStyle, fill: solidFill(COLORS.redFill), font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.redFont } } })
    setCell(ws, 4, 6 + hariKerjaList.length, 'Tidak Diisi', { ...headerStyle, fill: solidFill(COLORS.yellowFill), font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.yellowFont } } })
    ws.getRow(4).height = 32

    const codeStyle = {
        H: { fill: solidFill(COLORS.greenFill), font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.greenFont } } },
        TH: { fill: solidFill(COLORS.redFill), font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.redFont } } },
        '-': { fill: solidFill(COLORS.yellowFill), font: { name: 'Calibri', size: 10, color: { argb: COLORS.yellowFont } } }
    }

    rekapBaris.forEach((item, rowIndex) => {
        const r = 5 + rowIndex
        const baseFill = solidFill(rowIndex % 2 === 0 ? COLORS.white : COLORS.zebra)
        const baseFont = { name: 'Calibri', size: 11, color: { argb: COLORS.textDark } }
        setCell(ws, r, 1, rowIndex + 1, { fill: baseFill, font: baseFont, alignment: center })
        setCell(ws, r, 2, safeText(item.nim), { fill: baseFill, font: baseFont, alignment: center })
        setCell(ws, r, 3, safeText(item.nama), { fill: baseFill, font: baseFont, alignment: { horizontal: 'left', vertical: 'middle' } })

        hariKerjaList.forEach((tanggal, dayIdx) => {
            const code = item.mapTanggal[tanggal] || '-'
            setCell(ws, r, 4 + dayIdx, code, { ...codeStyle[code], alignment: center })
        })

        const summaryStart = 4 + hariKerjaList.length
        setCell(ws, r, summaryStart, item.jumlahHadir, { ...codeStyle.H, font: { ...codeStyle.H.font, size: 11 }, alignment: center })
        setCell(ws, r, summaryStart + 1, item.jumlahTidakHadir, { ...codeStyle.TH, font: { ...codeStyle.TH.font, size: 11 }, alignment: center })
        setCell(ws, r, summaryStart + 2, item.jumlahTidakDiisi, { ...codeStyle['-'], font: { ...codeStyle['-'].font, size: 11, bold: true }, alignment: center })
        ws.getRow(r).height = 21
    })

    if (rekapBaris.length === 0) {
        ws.mergeCells(5, 1, 5, totalCols)
        setCell(ws, 5, 1, 'Tidak ada data asisten pada periode ini.', {
            border: null,
            font: { name: 'Calibri', size: 11, italic: true, color: { argb: COLORS.textMuted } }
        })
    }

    ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 4 }]
    ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: totalCols } }
    setPrintSetup(ws, '4:4')
}

const buildDataAbsenSheet = (workbook, { labelPeriode, dataMentah }) => {
    const ws = workbook.addWorksheet('Data Absen')
    ws.properties.defaultRowHeight = 20
    setColumnWidths(ws, [6, 14, 12, 15, 15, 28, 14, 55, 22])

    styleBanner(ws, 1, 9, `DATA ABSEN TERCATAT — ${labelPeriode.toUpperCase()}`)
    ws.mergeCells(2, 1, 2, 9)
    setCell(ws, 2, 1, 'Berisi seluruh record absen yang benar-benar ada pada periode ini. Record dengan Kategori Hari = Akhir Pekan ditampilkan untuk audit dan tidak dihitung di Ringkasan.', {
        border: null,
        font: { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.textMuted } },
        alignment: { horizontal: 'left', vertical: 'middle' }
    })
    ws.getRow(2).height = 19

    const headers = ['No', 'Tanggal', 'Hari', 'Kategori Hari', 'NIM', 'Nama', 'Status', 'Deskripsi', 'Waktu Submit (WIB)']
    headers.forEach((header, index) => {
        setCell(ws, 3, index + 1, header, {
            fill: solidFill(COLORS.navy),
            font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
            alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }
        })
    })
    ws.getRow(3).height = 28

    const center = { horizontal: 'center', vertical: 'middle' }
    const leftWrap = { horizontal: 'left', vertical: 'top', wrapText: true }

    if (dataMentah.length === 0) {
        ws.mergeCells(4, 1, 4, 9)
        for (let c = 1; c <= 9; c += 1) {
            setCell(ws, 4, c, null, { font: { name: 'Calibri', size: 11, italic: true, color: { argb: COLORS.textMuted } } })
        }
        ws.getRow(4).getCell(1).value = 'Tidak ada record absen pada periode ini.'
        ws.getRow(4).height = 24
    } else {
        dataMentah.forEach((item, index) => {
            const r = 4 + index
            const baseFill = solidFill(index % 2 === 0 ? COLORS.white : COLORS.zebra)
            const baseFont = { name: 'Calibri', size: 11, color: { argb: COLORS.textDark } }
            const isWeekend = item.kategoriHari === 'Akhir Pekan'
            const isHadir = item.status === 'Hadir'

            setCell(ws, r, 1, index + 1, { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 2, item.tanggal, { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 3, item.hari, { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 4, item.kategoriHari, {
                fill: solidFill(isWeekend ? COLORS.yellowFill : COLORS.lightBlue),
                font: { name: 'Calibri', size: 11, bold: isWeekend, color: { argb: isWeekend ? COLORS.yellowFont : COLORS.navy } },
                alignment: center
            })
            setCell(ws, r, 5, safeText(item.nim), { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 6, safeText(item.nama), { fill: baseFill, font: baseFont, alignment: { horizontal: 'left', vertical: 'top' } })
            setCell(ws, r, 7, item.status, {
                fill: solidFill(isHadir ? COLORS.greenFill : COLORS.redFill),
                font: { name: 'Calibri', size: 11, bold: true, color: { argb: isHadir ? COLORS.greenFont : COLORS.redFont } },
                alignment: center
            })
            setCell(ws, r, 8, safeText(item.deskripsi), { fill: baseFill, font: baseFont, alignment: leftWrap })
            setCell(ws, r, 9, formatWibDateTime(item.waktuAbsen), { fill: baseFill, font: baseFont, alignment: center })
            // Tinggi baris dibiarkan otomatis oleh Excel/LibreOffice agar wrapText Deskripsi tampil penuh
            ws.getRow(r).height = undefined
        })
    }

    ws.views = [{ state: 'frozen', ySplit: 3 }]
    ws.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3, column: 9 } }
    setPrintSetup(ws, '3:3')
}

const buildRingkasanTahunanSheet = (workbook, { tahun, rekapBaris, totalRingkasan }) => {
    const ws = workbook.addWorksheet('Ringkasan')
    const totalCols = 22 // 3 identitas + 12 bulan + 7 total
    ws.properties.defaultRowHeight = 20
    setColumnWidths(ws, [6, 14, 32, ...Array(12).fill(6), 11, 8, 11, 11, 10, 12, 19])

    styleBanner(ws, 1, totalCols, `REKAP ABSENSI ASISTEN — TAHUN ${tahun}`)
    styleBanner(ws, 2, totalCols, `Periode: Tahun ${tahun} • Hari Kerja Senin–Jumat • Zona Waktu: Asia/Jakarta`, { navy: false })
    ws.mergeCells(3, 1, 3, totalCols)
    for (let c = 1; c <= totalCols; c += 1) {
        setCell(ws, 3, c, null, {
            border: null,
            font: { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.textMuted } },
            alignment: { vertical: 'middle', horizontal: 'left' }
        })
    }
    ws.getRow(3).getCell(1).value =
        'Kolom Jan–Des = jumlah HADIR per bulan. Rincian per tanggal (H, TH, -) tersedia pada tab Jan–Des. Sabtu & Minggu tidak dihitung.'
    ws.getRow(3).height = 18
    ws.getRow(4).height = 8

    const headerStyle = {
        fill: solidFill(COLORS.navy),
        font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } },
        alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }
    }
    const headers = [
        'No', 'NIM', 'Nama Asisten',
        ...SHORT_BULAN.slice(1),
        'Total Hari Kerja', 'Hadir', 'Tidak Hadir', 'Tidak Diisi', '% Hadir', 'Absen Akhir Pekan', 'Status Ringkas'
    ]
    headers.forEach((h, idx) => setCell(ws, 5, idx + 1, h, headerStyle))
    ws.getRow(5).height = 30

    const center = { horizontal: 'center', vertical: 'middle' }
    const left = { horizontal: 'left', vertical: 'middle' }

    if (rekapBaris.length === 0) {
        ws.mergeCells(6, 1, 6, totalCols)
        setCell(ws, 6, 1, 'Tidak ada data asisten pada periode ini.', {
            font: { name: 'Calibri', size: 11, italic: true, color: { argb: COLORS.textMuted } }
        })
    } else {
        rekapBaris.forEach((item, rowIdx) => {
            const r = 6 + rowIdx
            const baseFill = solidFill(rowIdx % 2 === 0 ? COLORS.white : COLORS.zebra)
            const baseFont = { name: 'Calibri', size: 11, color: { argb: COLORS.textDark } }

            setCell(ws, r, 1, rowIdx + 1, { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 2, safeText(item.nim), { fill: baseFill, font: baseFont, alignment: center })
            setCell(ws, r, 3, safeText(item.nama), { fill: baseFill, font: baseFont, alignment: left })

            for (let m = 1; m <= 12; m += 1) {
                const stat = item.perBulan.find((p) => p.bulan === m)
                const hadirBulan = stat ? stat.jumlahHadir : 0
                setCell(ws, r, 3 + m, hadirBulan, {
                    fill: solidFill(hadirBulan > 0 ? COLORS.greenFill : COLORS.white),
                    font: {
                        name: 'Calibri',
                        size: 11,
                        bold: hadirBulan > 0,
                        color: { argb: hadirBulan > 0 ? COLORS.greenFont : 'FF9CA3AF' }
                    },
                    alignment: center
                })
            }

            const tailStart = 16
            const tailValues = [
                item.totalHariKerja,
                item.jumlahHadir,
                item.jumlahTidakHadir,
                item.jumlahTidakDiisi,
                item.persentaseHadir,
                item.jumlahAkhirPekan,
                item.keterangan
            ]
            const tailColors = [null, COLORS.greenFill, COLORS.redFill, COLORS.yellowFill, null, null, null]
            tailValues.forEach((val, i) => {
                setCell(ws, r, tailStart + i, val, {
                    fill: solidFill(tailColors[i] || (rowIdx % 2 === 0 ? COLORS.white : COLORS.zebra)),
                    font: { ...baseFont, bold: i === 1 || i === 2 || i === 3 },
                    alignment: i === 6 ? left : center,
                    numFmt: i === 4 ? '0.0%' : undefined
                })
            })
            ws.getRow(r).height = 20
        })

        // Baris total per kolom
        const totalRow = 6 + rekapBaris.length
        ws.mergeCells(totalRow, 1, totalRow, 3)
        for (let c = 1; c <= totalCols; c += 1) {
            setCell(ws, totalRow, c, null, {
                fill: solidFill(COLORS.lightBlue),
                border: SUMMARY_BORDER,
                font: { name: 'Calibri', size: 11, bold: true, color: { argb: COLORS.navy } },
                alignment: center
            })
        }
        ws.getRow(totalRow).getCell(1).value = 'TOTAL SELURUH ASISTEN'
        ws.getRow(totalRow).getCell(1).alignment = left

        for (let m = 1; m <= 12; m += 1) {
            const sum = rekapBaris.reduce((acc, it) => {
                const st = it.perBulan.find((p) => p.bulan === m)
                return acc + (st ? st.jumlahHadir : 0)
            }, 0)
            ws.getRow(totalRow).getCell(3 + m).value = sum
        }
        const totalPersentase = totalRingkasan.totalHariKerja > 0
            ? totalRingkasan.jumlahHadir / totalRingkasan.totalHariKerja
            : 0
        const tailTotals = [
            totalRingkasan.totalHariKerja,
            totalRingkasan.jumlahHadir,
            totalRingkasan.jumlahTidakHadir,
            totalRingkasan.jumlahTidakDiisi,
            totalPersentase,
            totalRingkasan.jumlahAkhirPekan,
            `${rekapBaris.length} asisten`
        ]
        tailTotals.forEach((val, i) => {
            const cell = ws.getRow(totalRow).getCell(16 + i)
            cell.value = val
            if (i === 4) cell.numFmt = '0.0%'
            if (i === 6) cell.alignment = left
        })
        ws.getRow(totalRow).height = 24
    }

    ws.views = [{ state: 'frozen', xSplit: 3, ySplit: 5 }]
    ws.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5, column: totalCols } }
    setPrintSetup(ws, '5:5')
}

const buildChecklistAsistenWorkbook = async (detail) => {
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'SI Hardware - Admin'
    workbook.created = new Date()
    workbook.modified = new Date()
    workbook.views = [{ activeTab: 0, firstSheet: 0 }]

    const ws = workbook.addWorksheet('Checklist Bulanan')
    const labelPeriode = `${NAMA_BULAN[detail.periode.bulan]} ${detail.periode.tahun}`
    const r = detail.ringkasan

    ws.properties.defaultRowHeight = 19
    setColumnWidths(ws, [14, 11, 10, 15, 16, 50])

    styleBanner(ws, 1, 6, 'DETAIL ABSENSI ASISTEN')

    // Blok identitas
    const identitas = [
        { label: 'Nama Asisten', value: detail.asisten.nama },
        { label: 'NIM', value: detail.asisten.nim },
        { label: 'Periode', value: `${labelPeriode} • Hari kerja Senin–Jumat (${r.totalHariKerja} hari)` }
    ]
    identitas.forEach((rowInfo, idx) => {
        const rn = 2 + idx
        ws.mergeCells(rn, 1, rn, 2)
        ws.mergeCells(rn, 3, rn, 6)
        for (let c = 1; c <= 6; c += 1) {
            setCell(ws, rn, c, null, {
                fill: solidFill(c <= 2 ? COLORS.lightBlue : COLORS.white),
                font: {
                    name: 'Calibri',
                    size: 10,
                    bold: c <= 2 || (idx === 0 && c === 3),
                    color: { argb: c <= 2 ? COLORS.navy : COLORS.textDark }
                },
                alignment: { horizontal: 'left', vertical: 'middle', indent: 1 }
            })
        }
        ws.getRow(rn).getCell(1).value = rowInfo.label
        ws.getRow(rn).getCell(3).value = safeText(rowInfo.value)
        ws.getRow(rn).height = 21
    })

    // Strip ringkasan 3 status
    const strip = [
        { start: 1, end: 2, text: `Hadir: ${r.jumlahHadir}`, bg: COLORS.greenFill, fg: COLORS.greenFont },
        { start: 3, end: 4, text: `Tidak Hadir: ${r.jumlahTidakHadir}`, bg: COLORS.redFill, fg: COLORS.redFont },
        { start: 5, end: 6, text: `Tidak Diisi: ${r.jumlahTidakDiisi}`, bg: COLORS.yellowFill, fg: COLORS.yellowFont }
    ]
    for (const item of strip) {
        ws.mergeCells(5, item.start, 5, item.end)
        for (let c = item.start; c <= item.end; c += 1) {
            setCell(ws, 5, c, null, {
                fill: solidFill(item.bg),
                font: { name: 'Calibri', size: 11, bold: true, color: { argb: item.fg } },
                alignment: { horizontal: 'center', vertical: 'middle' }
            })
        }
        ws.getRow(5).getCell(item.start).value = item.text
    }
    ws.getRow(5).height = 23

    const persenStr = `${(r.persentaseHadir * 100).toFixed(1).replace('.', ',')}%`
    ws.mergeCells(6, 1, 6, 6)
    setCell(ws, 6, 1, `Keterangan: ✓ = Hadir, ✗ = Tidak Hadir, - = Tidak Diisi. % Hadir hari kerja: ${persenStr}. Sabtu & Minggu (abu-abu) tidak dihitung.`, {
        border: null,
        font: { name: 'Calibri', size: 9, italic: true, color: { argb: COLORS.textMuted } },
        alignment: { horizontal: 'left', vertical: 'middle' }
    })
    ws.getRow(6).height = 19
    ws.getRow(7).height = 7

    // Header tabel
    const headers = ['Tanggal', 'Hari', 'Ceklis', 'Status', 'Jam Absen (WIB)', 'Keterangan / Deskripsi']
    headers.forEach((h, idx) => {
        setCell(ws, 8, idx + 1, h, {
            fill: solidFill(COLORS.navy),
            font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } },
            alignment: { horizontal: 'center', vertical: 'middle' }
        })
    })
    ws.getRow(8).height = 25

    const center = { horizontal: 'center', vertical: 'middle' }
    const leftWrap = { horizontal: 'left', vertical: 'middle', wrapText: true }

    detail.hari.forEach((item, idx) => {
        const rn = 9 + idx
        const weekend = !item.adalahHariKerja
        const weekendFill = solidFill('FFF2F2F2')
        const plainFill = solidFill(idx % 2 === 0 ? COLORS.white : COLORS.zebra)

        let simbolBg = COLORS.yellowFill
        let simbolFg = COLORS.yellowFont
        let statusBg = COLORS.yellowFill
        let statusFg = COLORS.yellowFont

        if (item.status === 'Hadir') {
            simbolBg = COLORS.greenFill; simbolFg = COLORS.greenFont
            statusBg = COLORS.greenFill; statusFg = COLORS.greenFont
        } else if (item.status === 'Tidak Hadir') {
            simbolBg = COLORS.redFill; simbolFg = COLORS.redFont
            statusBg = COLORS.redFill; statusFg = COLORS.redFont
        }

        setCell(ws, rn, 1, item.tanggal, {
            fill: weekend ? weekendFill : plainFill,
            font: { name: 'Calibri', size: 10, color: { argb: weekend ? COLORS.textMuted : COLORS.textDark } },
            alignment: center
        })
        setCell(ws, rn, 2, item.hari, {
            fill: weekend ? weekendFill : plainFill,
            font: { name: 'Calibri', size: 10, italic: weekend, color: { argb: weekend ? COLORS.textMuted : COLORS.textDark } },
            alignment: center
        })
        setCell(ws, rn, 3, item.simbol, {
            fill: weekend ? weekendFill : solidFill(simbolBg),
            font: {
                name: 'Calibri',
                size: 13,
                bold: true,
                color: { argb: weekend ? COLORS.textMuted : simbolFg }
            },
            alignment: center
        })
        setCell(ws, rn, 4, item.status, {
            fill: weekend ? weekendFill : solidFill(statusBg),
            font: {
                name: 'Calibri',
                size: 10,
                bold: !weekend,
                color: { argb: weekend ? COLORS.textMuted : statusFg }
            },
            alignment: center
        })
        setCell(ws, rn, 5, item.jamAbsenWib, {
            fill: weekend ? weekendFill : plainFill,
            font: { name: 'Calibri', size: 10, color: { argb: COLORS.textDark } },
            alignment: center
        })
        setCell(ws, rn, 6, item.keterangan, {
            fill: weekend ? weekendFill : plainFill,
            font: { name: 'Calibri', size: 10, color: { argb: weekend ? COLORS.textMuted : COLORS.textDark } },
            alignment: leftWrap
        })
        ws.getRow(rn).height = 19
    })

    const lastRow = 9 + detail.hari.length
    ws.mergeCells(lastRow, 1, lastRow, 6)
    for (let c = 1; c <= 6; c += 1) {
        setCell(ws, lastRow, c, null, {
            fill: solidFill(COLORS.lightBlue),
            border: SUMMARY_BORDER,
            font: { name: 'Calibri', size: 10, bold: true, color: { argb: COLORS.navy } },
            alignment: center
        })
    }
    ws.getRow(lastRow).getCell(1).value =
        `Ringkasan Hari Kerja (Senin–Jumat): Hadir ${r.jumlahHadir} • Tidak Hadir ${r.jumlahTidakHadir} • Tidak Diisi ${r.jumlahTidakDiisi} • Total ${r.totalHariKerja} hari`
    ws.getRow(lastRow).height = 24

    ws.views = [{ state: 'frozen', ySplit: 8 }]
    ws.pageSetup = {
        orientation: 'portrait',
        paperSize: 9, // A4
        fitToPage: true,
        fitToWidth: 1,
        fitToHeight: 1,
        margins: { left: 0.35, right: 0.35, top: 0.35, bottom: 0.35, header: 0.2, footer: 0.2 }
    }

    return workbook.xlsx.writeBuffer()
}

const buildAbsenWorkbook = async ({ periode, hariKerjaList, rekapBaris, totalRingkasan, dataMentah }) => {
    const workbook = new ExcelJS.Workbook()
    workbook.creator = 'SI Hardware - Admin'
    workbook.created = new Date()
    workbook.modified = new Date()
    workbook.views = [{ activeTab: 0, firstSheet: 0 }]

    const jenisPeriode = periode.jenisPeriode || 'bulanan'
    const labelPeriode = periode.labelPeriode || `${NAMA_BULAN[periode.bulan]} ${periode.tahun}`

    if (jenisPeriode === 'tahunan') {
        const tahun = periode.tahun
        buildRingkasanTahunanSheet(workbook, { tahun, rekapBaris, totalRingkasan })
        for (let m = 1; m <= 12; m += 1) {
            const hariKerjaBulan = hariKerjaList.filter((t) => Number(t.slice(5, 7)) === m)
            const barisBulan = rekapBaris.map((item) => {
                const stat = item.perBulan.find((p) => p.bulan === m)
                return {
                    ...item,
                    jumlahHadir: stat ? stat.jumlahHadir : 0,
                    jumlahTidakHadir: stat ? stat.jumlahTidakHadir : 0,
                    jumlahTidakDiisi: stat ? stat.jumlahTidakDiisi : 0
                }
            })
            buildMatriksSheet(workbook, {
                labelPeriode: `${NAMA_BULAN[m]} ${tahun}`,
                hariKerjaList: hariKerjaBulan,
                rekapBaris: barisBulan,
                tabName: SHORT_BULAN[m]
            })
        }
        buildDataAbsenSheet(workbook, { labelPeriode, dataMentah })
    } else {
        buildRingkasanSheet(workbook, { labelPeriode, jumlahHariKerja: hariKerjaList.length, rekapBaris, totalRingkasan })
        buildMatriksSheet(workbook, { labelPeriode, hariKerjaList, rekapBaris })
        buildDataAbsenSheet(workbook, { labelPeriode, dataMentah })
    }

    return workbook.xlsx.writeBuffer()
}

module.exports = { buildAbsenWorkbook, buildChecklistAsistenWorkbook, formatWibDateTime }
