# Plan: Export Excel Rekap Absensi (Admin)

Status: **implemented — 2026-12-28**
Tanggal: 2026-12-28

## 1. Ringkasan

Menambahkan endpoint **khusus Admin (`ADM`)** untuk mengunduh file **Excel (`.xlsx`)** rekap absensi
seluruh asisten pada periode tertentu, dengan fokus utama **bulanan**:

- Rekap per asisten: berapa **Hadir**, **Tidak Hadir**, dan **Tidak Diisi**.
- Hari yang dihitung hanya **Senin–Jumat (hari kerja)**; **Sabtu–Minggu tidak dihitung**.
- `Tidak Diisi` = hari kerja di periode tersebut yang **tidak punya baris record** di `absen-table`
  (berbeda dengan `Tidak Hadir` yang merupakan status eksplisit saat asisten submit absen).
- File Excel dibuat rapi dan enak dibaca: ada ringkasan berwarna, matriks kehadiran per tanggal kerja,
  dan daftar data mentah untuk audit/filter.

Tahunan dan mingguan tetap diperhitungkan di desain resolver periode (lihat bagian 8), tetapi
implementasi pertama difokuskan ke **bulanan** sesuai permintaan.

## 2. Kondisi Codebase Saat Ini (Dasar Rencana)

| Fakta di kode | Implikasi untuk fitur export |
|---|---|
| `src/controllers/absenController.js` sudah punya `parsePeriode(bulan, tahun)` | Dipakai ulang untuk query `bulan` + `tahun`. Default bulan berjalan WIB jika keduanya kosong; `400` jika hanya salah satu diisi atau tidak valid. Menghasilkan `awal` (`YYYY-MM-01`) dan `akhirExclusive` (`YYYY-MM-01` bulan berikutnya, sudah benar saat Desember → Januari tahun berikutnya). |
| Zona waktu absen adalah `Asia/Jakarta` (WIB) dan `tanggalAbsen` bertipe `DATEONLY` | Filter tanggal tetap memakai string `YYYY-MM-DD` dengan rentang setengah terbuka `>= awal` dan `< akhirExclusive`, konsisten dengan `getMyAbsensi` dan `getAllAbsensi`. Tidak perlu konversi timestamp di SQL. |
| `statusKehadiran` hanya ENUM `'Hadir'` dan `'Tidak Hadir'` | Hanya 2 status yang mungkin tercatat. Status ketiga (`Tidak Diisi`) **dihitung di aplikasi**, bukan disimpan ke database. |
| Unique index `absen_user_tanggal_unique` pada `(idUser, tanggalAbsen)` | Satu asisten maksimal punya 1 record per tanggal, sehingga perhitungan per hari kerja tidak bisa dobel. |
| `createAbsen` **tidak melarang submit hari Sabtu/Minggu** | Bisa ada record absen di akhir pekan. Record ini **dikeluarkan dari hitungan hari kerja**, tetapi tetap ditampilkan di sheet data mentah dengan penanda `Akhir Pekan` agar tidak ada data absen yang "hilang" diam-diam. |
| `createAbsen` membatasi role `AST`, tetapi `userModel` punya kolom `status` (`PENDING`, `ACTIVE`, `REJECTED`, `DISABLED`) | Rekap per orang sebaiknya menarik daftar asisten dari `user-table` (`idRole = 'AST'`), bukan hanya dari record absen yang ada — kalau tidak, asisten dengan 0 absen tidak akan muncul dan jumlah `Tidak Diisi`-nya tidak terlihat. |
| `getAllAbsensi` hanya mengambil baris absen yang ada | Logika rekap untuk export **tidak bisa sekadar memakai output `getAllAbsensi`**, karena perlu irisan daftar asisten × daftar hari kerja. |
| `package.json` belum punya library Excel | Tambah dependency **`exceljs`** (mendukung styling penuh, merge cell, freeze panes, autoFilter, warna conditional/manual, print setup, dan output `Buffer`). Tidak memakai `xlsx` dari npm karena versi di registry npm sudah lama dan dukungan styling terbatas. |
| `package.json` tidak punya test runner/script test | Verifikasi unit memakai `node:test` bawaan Node.js (Node v26 di environment ini), plus uji integrasi HTTP dan round-trip baca ulang file `.xlsx`. |

## 3. Keputusan Desain

| Topik | Keputusan | Alasan |
|---|---|---|
| Endpoint | `GET /absen/export?bulan=12&tahun=2026` | Tetap satu prefix resource `/absen`, konsisten dengan parameter `bulan` & `tahun` pada `GET /absen`. Mendaftarkan route `/export` sebelum `/`. |
| Hak akses | `verifyToken` + guard `req.user.idRole === 'ADM'` | Sesuai permintaan fitur admin dan pola controller absen yang sudah ada. Auth gagal / non-ADM → `403` (mengikuti `authMiddleware` dan guard absen saat ini). |
| Format response | Binary `.xlsx` langsung (`Content-Type` spreadsheetml, `Content-Disposition: attachment`) | Admin langsung mengunduh file dari browser/frontend tanpa perlu konversi di client. |
| Nama file | `rekap-absensi-2026-12.xlsx` (`bulan` di-pad 2 digit) | Dibangun hanya dari angka `tahun` dan `bulan` yang sudah divalidasi → aman dari header injection dan karakter non-ASCII. |
| Zona waktu | Hari kerja dan periode berbasis tanggal kalender WIB | `tanggalAbsen` sudah disimpan sebagai tanggal WIB (`YYYY-MM-DD`). |
| Perhitungan hari kerja | Iterasi kalender dari `awal` sampai `< akhirExclusive`, ambil hari dengan `day === 1..5` (Sen–Jum) via `Date.UTC(...)` + `getUTCDay()` | `Date.UTC` membuat perhitungan hari dalam minggu kebal terhadap timezone server (UTC atau WIB hasilnya sama). Jangan memakai `new Date('YYYY-MM-DD').getDay()` yang bergantung pada TZ proses. |
| Hari libur nasional | **Tidak dikeluarkan** dari hari kerja | Permintaan eksplisit hanya mengecualikan Sabtu–Minggu, dan proyek belum punya tabel kalender libur nasional. Dicantumkan jelas di catatan file Excel. |
| `Hadir` | Jumlah record `statusKehadiran = 'Hadir'` pada **tanggal hari kerja** di periode | Tidak menghitung record akhir pekan. |
| `Tidak Hadir` | Jumlah record `statusKehadiran = 'Tidak Hadir'` pada **tanggal hari kerja** di periode | Ini adalah ketidakhadiran yang eksplisit diisi asisten. |
| `Tidak Diisi` | Jumlah **tanggal hari kerja** di periode yang tidak punya record absen untuk asisten tersebut | Berasal dari selisih himpunan hari kerja dengan tanggal yang punya record. |
| Invarian per asisten | `Hadir + Tidak Hadir + Tidak Diisi = Total Hari Kerja Bulan` | Menjamin tidak ada hari kerja yang terlewat atau terhitung ganda. |
| Bulan berjalan | Default menghitung **seluruh hari kerja dalam bulan kalender** (termasuk sisa tanggal setelah hari ini) | Aturan sederhana dan invarian selalu terpenuhi. Alternatif cutoff `<= hari ini WIB` dibahas di bagian 11. |
| Populasi asisten | User dengan `idRole = 'AST'` dan (`status = 'ACTIVE'` ATAU punya record absen di periode tersebut) | Asisten aktif yang belum pernah absen tetap muncul dengan `Tidak Diisi` penuh. Asisten nonaktif yang sempat absen di bulan itu tidak hilang dari rekap. Akun `PENDING`/`REJECTED` yang belum pernah bisa login/absen tidak ikut mengotori laporan. |
| Rekap non-AST | Record absen milik user non-`AST` (jika ada dari data manual) tidak masuk tabel rekap asisten, tetapi tetap dicantumkan di sheet Data Mentah dengan label role-nya | Menjaga sheet utama tetap fokus "absen asisten", tanpa menghilangkan baris data fisik. |
| Nilai agregat di Excel | Ditulis sebagai **angka literal** (bukan rumus `SUM`/`COUNTIF` ExcelJS tanpa cached value) | Preview Excel mobile, LibreOffice viewer tertentu, atau parser seperti `openpyxl`/`pandas` bisa membaca sel bernilai kosong/0 jika formula tidak punya cached result. |
| Strategi kirim response | Bangun seluruh workbook menjadi `Buffer` (`await workbook.xlsx.writeBuffer()`) **sebelum** set header dan `res.send` | Jika terjadi error saat generate, client tetap menerima JSON `500` yang bersih, bukan file `.xlsx` setengah jadi yang rusak. |
| Perubahan database | **Tidak ada migration / perubahan model** | Semua kebutuhan sudah tersedia di `user-table` dan `absen-table`. |

## 4. Aturan Perhitungan & Contoh Kasus

Misalkan periode `bulan=12&tahun=2026` → rentang `2026-12-01` sampai `< 2027-01-01`.
Jumlah hari Senin–Jumat pada Desember 2026 = **23 hari kerja** (8 hari Sabtu/Minggu tidak dihitung).

Contoh asisten **Budi**:

- Tanggal 1 (Sel): record `Hadir` → **Hadir**.
- Tanggal 2 (Rab): record `Tidak Hadir` → **Tidak Hadir**.
- Tanggal 5 (Sab): record `Hadir` → **tidak masuk hitungan** (akhir pekan); tampil di sheet *Data Absen* sebagai `Akhir Pekan`.
- Tanggal 3, 4, 7, 8, ... tidak ada record → masing-masing **Tidak Diisi**.

Hasil baris ringkasan Budi:

| Total Hari Kerja | Hadir | Tidak Hadir | Tidak Diisi | Persentase Hadir |
|---:|---:|---:|---:|---:|
| 23 | 1 | 2 | 20 | `4,3%` (`1/23`) |

Cek: `1 + 2 + 20 = 23`.

Edge case lain yang harus dijamin:

1. **Asisten tanpa 1 pun record di bulan itu** → tetap muncul di sheet Ringkasan dengan `Hadir = 0`,
   `Tidak Hadir = 0`, `Tidak Diisi = 23`.
2. **Bulan tanpa data absen sama sekali** → tetap `200 OK` menghasilkan `.xlsx` valid berisi semua asisten
   dengan `Tidak Diisi` penuh (bukan `404` atau workbook kosong tanpa header).
3. **Bulan kabisat & pergantian tahun** → Februari 2028 punya rentang `< 2028-03-01`; Desember 2026
   punya rentang `< 2027-01-01` (sudah ditangani `parsePeriode` existing).
4. **`persentaseHadir`** = `hadir / totalHariKerja` (angka desimal, di Excel diformat `0.0%`; aman dibagi
   karena setiap bulan selalu punya minimal 19–20 hari kerja > 0).

## 5. Kontrak API

### `GET /absen/export?bulan=12&tahun=2026`

- **Header:** `Authorization: Bearer <token-admin>`
- **Role:** `ADM` saja.
- **Query:**
  - `bulan`: opsional, integer 1–12.
  - `tahun`: opsional, integer 2020–2100 (mengikuti `parsePeriode` existing).
  - Keduanya kosong → bulan & tahun berjalan WIB.
  - Hanya salah satu diisi / di luar rentang → `400` dengan pesan dari `parsePeriode`.
  - Route didaftarkan sebagai `router.get('/export', verifyToken, absenController.exportAbsen)`
    sebelum `router.get('/')` (walaupun di Express `/` tidak menangkap `/export`, penempatan eksplisit
    di atas mencegah masalah jika nanti ditambah route parameter `:id`).

- **Response sukses (`200`):**
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="rekap-absensi-2026-12.xlsx"`
  - `Content-Length: <byte length buffer>`
  - Body: binary `.xlsx`.

- **Error:**
  - `400` — parameter bulan/tahun tidak valid (JSON `{ message }`).
  - `403` — tanpa token / token invalid (dari `verifyToken`), atau `req.user.idRole !== 'ADM'`
    dengan pesan `'Hanya Admin yang dapat mengekspor rekap absen!'`.
  - `500` — error database / generate workbook sebelum buffer dikirim (`res.status(500).json({ message: e.message })`,
    mengikuti pola error handler controller lain di repo ini).

### Catatan integrasi Frontend Admin

Karena butuh header `Authorization: Bearer ...`, download tidak bisa memakai `<a href>` biasa.
Frontend perlu `fetch` (atau axios dengan `responseType: 'blob'`) → buat `URL.createObjectURL(blob)`
→ klik sementara `<a download="...">`. Jangan mengoper token di query string URL.

## 6. Desain File Excel ("Enak Dilihat")

Workbook memakai palet konsisten agar terlihat seperti laporan resmi, bukan dump tabel mentah:

- **Font global:** Calibri 11; judul 15 bold; subjudul 10 italic abu gelap.
- **Warna utama:**
  - Header utama / banner: navy `#1F4E78`, teks putih bold.
  - Sub-header / accent: biru muda `#D9E1F2`.
  - Baris ganjil (zebra): `#F7FAFC`; baris genap: putih `#FFFFFF`.
  - Border sel tabel: abu tipis `#D9D9D9` (`thin`).
- **Kode warna status (konsisten di semua sheet):**

| Status / Kode | Fill | Warna teks | Arti |
|---|---|---|---|
| `H` (Hadir) | Hijau lembut `#E2EFDA` | Hijau tua `#375623` | Asisten mengisi `Hadir` |
| `TH` (Tidak Hadir) | Merah muda/oranye `#FCE4D6` | Merah tua `#9C0006` | Asisten mengisi `Tidak Hadir` |
| `-` (Tidak Diisi) | Abu-kuning lembut `#FFF2CC` (atau abu `#F2F2F2`) | Cokelat/abu `#7F6000` | Tidak ada record pada hari kerja |

- **Print & layar:** `views: [{ state: 'frozen', ySplit: ... }]` (freeze header dan kolom identitas pada
  matriks), `autoFilter` pada baris header tabel, orientasi `landscape` dengan
  `fitToPage: true, fitToWidth: 1, fitToHeight: 0`, margin halaman wajar.
- **Pencegahan formula injection:** `nama`, `nim`, dan `deskripsi` ditulis sebagai cell string biasa
  (tipe string ExcelJS, bukan objek `{ formula }`); untuk teks yang diawali `=`, `+`, atau `@`, tambahkan
  prefix `'` agar aman dibuka di spreadsheet apa pun.

### Sheet 1 — `Ringkasan` (tab pertama yang langsung terbuka)

Layout dari atas:

1. Baris 1–2 (merge `A1:J1` dan `A2:J2`):
   - `REKAP ABSENSI ASISTEN`
   - `Periode: Desember 2026 • Hari Kerja Senin–Jumat (23 hari) • Zona Waktu: Asia/Jakarta`
2. Baris 3 (merge `A3:J3`, teks kecil abu):
   - `Catatan: Sabtu & Minggu tidak dihitung. Hari libur nasional tidak dikecualikan. "Tidak Diisi" = hari kerja tanpa pengisian absen.`
3. Baris kosong, lalu tabel utama mulai baris 5 (header) dan data mulai baris 6:

| Kolom | Lebar | Format / Isi | Gaya |
|---|---:|---|---|
| `A` — No | 6 | 1, 2, 3... | Rata tengah |
| `B` — NIM | 15 | `nim` user (bisa `-` jika null) | Rata tengah |
| `C` — Nama Asisten | 30 | `nama` user | Rata kiri, wrap off |
| `D` — Total Hari Kerja | 15 | Angka hari Sen–Jum bulan itu (23) | Rata tengah, bold ringan |
| `E` — Hadir | 10 | Angka bulat | Rata tengah, fill hijau lembut |
| `F` — Tidak Hadir | 14 | Angka bulat | Rata tengah, fill oranye/merah lembut |
| `G` — Tidak Diisi | 13 | Angka bulat | Rata tengah, fill kuning/abu lembut |
| `H` — % Hadir | 12 | Angka desimal, `numFmt: '0.0%'` | Rata tengah |
| `I` — Absen Akhir Pekan | 16 | Jumlah record absen pada Sab/Min di bulan itu (info tambahan, **tidak** masuk D–G) | Rata tengah, teks abu |
| `J` — Status Ringkas | 22 | Misalnya `"Lengkap"` jika `Tidak Diisi = 0`, atau `"Kurang 20 hari"` | Rata tengah |

- Urutan baris: `nama ASC` (tie-breaker `nim ASC`).
- Freeze pane di bawah baris header (`ySplit: 5`).
- Baris paling bawah: baris **TOTAL** (merge kolom A–C jadi label `TOTAL SELURUH ASISTEN`, kolom D–G
  dan I berisi jumlah total tiap kolom sebagai angka literal, fill biru muda `#D9E1F2` bold, border atas medium).
- Jika tidak ada asisten sama sekali: tabel header tetap tampil + satu baris merge `A6:J6`
  berisi `"Tidak ada data asisten pada periode ini."`.

### Sheet 2 — `Matriks Harian`

Satu baris per asisten, satu kolom sempit per **tanggal kerja** (Sabtu/Minggu memang tidak dibuat kolomnya):

- Baris 1 (merge semua kolom): `MATRIKS KEHADIRAN HARIAN — DESEMBER 2026` (navy banner).
- Baris 2: legenda berwarna (sel kecil `H` hijau = Hadir, `TH` merah muda = Tidak Hadir, `-` kuning/abu = Tidak Diisi).
  Juga diberi comment/note pada header tanggal berisi tanggal lengkap `YYYY-MM-DD` dan jumlah hari kerja bulan itu.
- Baris 4 (header tabel):
  - `A`: `No` (width 6)
  - `B`: `NIM` (width 15)
  - `C`: `Nama Asisten` (width 28)
  - Kolom hari kerja ke-1..ke-23: lebar `6`, header dua baris via wrap text (`1\nSel` atau `01\nSel` menggunakan label singkat hari Indonesia: `Sen`, `Sel`, `Rab`, `Kam`, `Jum`; bisa digabung `01\nSel` dengan row height header `30`).
  - 3 kolom penutup di kanan: `Hadir` (width 9), `Tidak Hadir` (width 12), `Tidak Diisi` (width 12) dengan fill hijau/merah/kuning lembut dan angka bold, supaya admin tidak perlu pindah sheet untuk melihat total per orang.
- Isi sel matriks: kode `H`, `TH`, atau `-` rata tengah, masing-masing diberi fill dan warna font sesuai tabel kode warna di atas.
- Freeze pane `xSplit: 3, ySplit: 4` sehingga saat digeser ke kanan, kolom NIM/Nama tetap terlihat.
- Print landscape `fitToWidth: 1` supaya 23 kolom sempit + 3 kolom total muat rapi dalam 1 halaman lebar.

Contoh tampilan potongan matriks:

```text
No | NIM      | Nama Asisten | 01\nSel | 02\nRab | 03\nKam | ... | Hadir | Tidak Hadir | Tidak Diisi
1  | 87654321 | Budi         | H       | TH      | -       | ... | 1     | 2           | 20
```

### Sheet 3 — `Data Absen`

Daftar record absen yang **benar-benar ada** pada rentang tanggal tersebut (termasuk hari Sabtu/Minggu dan record non-AST bila ada), berguna untuk audit `deskripsi` dan waktu submit:

| Kolom | Isi | Lebar | Format |
|---|---|---:|---|
| `No` | Urut nomor | 6 | Tengah |
| `Tanggal` | `tanggalAbsen` (`YYYY-MM-DD` atau objek Date UTC dengan `numFmt: 'yyyy-mm-dd'`) | 14 | Tengah |
| `Hari` | `Senin`, `Selasa`, ..., `Sabtu`, `Minggu` (Indonesia) | 12 | Tengah |
| `Kategori Hari` | `Hari Kerja` atau `Akhir Pekan` (fill abu/kuning lembut bila `Akhir Pekan`) | 15 | Tengah |
| `NIM` | `userModel.nim` (atau `-`) | 15 | Tengah |
| `Nama` | `userModel.nama` | 28 | Kiri |
| `Status` | `Hadir` / `Tidak Hadir` dengan fill warna status | 14 | Tengah |
| `Deskripsi` | `deskripsi` lengkap | 55 | Kiri, `wrapText: true`, vertical top |
| `Waktu Submit (WIB)` | `waktuAbsen` diformat `YYYY-MM-DD HH:mm` menggunakan `Intl.DateTimeFormat` `timeZone: 'Asia/Jakarta'` | 22 | Tengah |

- Urutan: `tanggalAbsen ASC`, lalu `nama ASC` (ascending supaya kronologis untuk audit harian).
- Freeze baris header, `autoFilter` aktif. Jika tidak ada record sama sekali, header tetap ada + baris info `"Tidak ada record absen pada periode ini."`.

## 7. Arsitektur Kode & File yang Diubah/Ditambah

Pemisahan logika murni (perhitungan) dari pembangkit Excel dan HTTP handler supaya mudah diuji tanpa server/DB:

| File | Aksi | Isi |
|---|---|---|
| `package.json` & `package-lock.json` | Ubah | Tambah dependency `exceljs` (`npm install exceljs`, saat ini versi stabil `^4.4.0`). |
| `src/services/absenRekapService.js` | **Baru** | Fungsi murni tanpa DB/HTTP/ExcelJS: `buildHariKerja(awal, akhirExclusive)` menghasilkan array tanggal `YYYY-MM-DD` Sen–Jum + label hari; `buildRekapAsisten({ asistenList, absenList, hariKerjaList })` menghasilkan array baris ringkasan (`jumlahHadir`, `jumlahTidakHadir`, `jumlahTidakDiisi`, `jumlahAkhirPekan`, `persentaseHadir`, `mapTanggal` berisi `'H' | 'TH' | '-'` per tanggal kerja) + daftar total keseluruhan. |
| `src/services/absenExcelService.js` | **Baru** | Menerima data hasil `absenRekapService` + metadata periode, membangun 3 sheet dengan style di atas, mengembalikan `Buffer` dari `workbook.xlsx.writeBuffer()`. Tidak mengenal `req`/`res`. |
| `src/controllers/absenController.js` | Ubah | Menambah handler `exportAbsen`: cek role `ADM` → `parsePeriode` → query asisten dan query record absen secara paralel (`Promise.all`) → hitung via service → generate buffer → set header → `res.status(200).send(buffer)`. Export juga fungsi baru ini di `module.exports`. Helper `parsePeriode` tetap dipakai internal file ini (tidak perlu mengubah export existing bila helper dipanggil dari controller yang sama). |
| `src/routes/absenRoutes.js` | Ubah | Tambah `router.get('/export', verifyToken, absenController.exportAbsen)` di atas `router.get('/')`. |
| `api-docs.md` | Ubah | Tambah sub-bagian **Export Rekap Absensi (Excel)** di bawah section Absensi: query, role, header response, nama sheet, arti H/TH/Tidak Diisi, aturan akhir pekan, dan contoh error. |
| `src/test/absenRekap.test.js` (atau `src/services/absenRekapService.test.js`) | **Baru (opsional tapi disarankan)** | Unit test `node:test` untuk fungsi murni perhitungan (lihat bagian 9). Tidak menambah framework test baru. |

### Detail Query Database di `exportAbsen`

Dua query paralel, tanpa N+1:

1. **Daftar asisten kandidat** (`userModel.findAll`):
   - `attributes: ['idUser', 'nama', 'nim', 'status']`
   - `where: { idRole: 'AST' }` (filter status akhir bisa dilakukan di JS setelah record absen periode diambil, karena kita perlu tahu siapa yang punya record).
2. **Record absen dalam periode** (`absenModel.findAll`):
   - `where: { tanggalAbsen: { [Op.gte]: periode.awal, [Op.lt]: periode.akhirExclusive } }`
   - `include: [{ model: userModel, attributes: ['idUser', 'nama', 'nim', 'idRole', 'status'] }]`
   - Tanpa pagination (maksimal `jumlah_user × jumlah_hari` baris; untuk 100 user sebulan pun ≤ ~3.100 baris, sangat kecil).

Di memori:
- Bangun `Map` key `${idUser}|${tanggalAbsen}` → record (unique index menjamin 1 key = maksimal 1 record).
- Filter `asistenList` sesuai aturan populasi (bagian 3), urutkan `localeCompare` nama.
- Loop `asistenList × hariKerjaList` (orde ribuan operasi per bulan) untuk mengisi kode sel dan counter.
- Baris `Data Absen` diambil dari `absenList` apa adanya (semua record dalam periode), diurutkan
  `tanggalAbsen ASC` lalu `nama ASC`.

## 8. Rencana Ekstensi Mingguan & Tahunan (Non-Blocking untuk Fase Bulanan)

Supaya fase bulanan tidak perlu dibongkar saat nanti admin minta mingguan/tahunan:

1. **Pisahkan resolver periode dari kalkulator kehadiran.**
   Kalkulator di `absenRekapService.js` menerima `daftarTanggalKerja: string[]` — tidak peduli apakah
   daftar itu isinya 5 hari (mingguan), ~23 hari (bulanan), atau ~261 hari (tahunan).
2. **Parameter query yang diusulkan untuk fase berikutnya** (bisa disiapkan di validasi, tapi scope awal
   cukup `bulanan`):
   - `jenisPeriode=bulanan` (default) + `bulan` & `tahun` → nama file `rekap-absensi-2026-12.xlsx`.
   - `jenisPeriode=mingguan` + `tanggal=YYYY-MM-DD` (tanggal anchor dalam minggu; server menormalkan ke
     Senin minggu itu dan mengambil Senin–Jumat) → nama file `rekap-absensi-2026-12-07-sd-2026-12-11.xlsx`.
     Matriks harian tetap 5 kolom kerja, cocok langsung dipakai ulang.
   - `jenisPeriode=tahunan` + `tahun` → **jangan** membuat matriks 261 kolom tanggal karena tidak enak dibaca.
     Untuk tahunan, sheet `Ringkasan` menggabungkan kolom `Jan`…`Des` (masing-masing berisi persentase/jumlah hadir
     per bulan) ditambah total `Hadir`, `Tidak Hadir`, `Tidak Diisi` setahun, atau 12 tab matriks bulanan (`Jan 2026` … `Des 2026`).
     Karena user menekankan "fokuskan bulanan", desain tahunan final bisa diputuskan saat fitur tahunan benar-benar diminta.

## 9. Langkah Implementasi & Rencana Verifikasi

### Urutan implementasi

1. Install `exceljs`.
2. Buat `src/services/absenRekapService.js` (hari kerja UTC-safe, grouping record, kode `H`/`TH`/`-`, total).
3. Buat `src/services/absenExcelService.js` (3 sheet, styling, freeze, filter, print setup, buffer output).
4. Tambah `exportAbsen` di `src/controllers/absenController.js` dan daftarkan di `src/routes/absenRoutes.js`.
5. Update `api-docs.md`.

### Verifikasi otomatis (cepat, tanpa DB bersama)

1. **Unit test fungsi murni (`node --test`):**
   - Desember 2026 menghasilkan tepat 23 hari kerja; hari pertama/terakhir selalu Sen–Jum.
   - Februari 2028 (kabisat) dan Desember (tahun rollover) menghasilkan rentang benar.
   - Asisten dengan kombinasi `Hadir` + `Tidak Hadir` + kosong memenuhi invarian `H + TH + TD = totalHariKerja`.
   - Record Sabtu/Minggu tidak menambah `Hadir`/`Tidak Hadir`, tetapi menambah `jumlahAkhirPekan`.
   - **Round-trip workbook**: jalankan `buildAbsenWorkbook(...)` → `Buffer` → load ulang memakai
     `new ExcelJS.Workbook().xlsx.load(buffer)` → assert:
     - 3 sheet ada dengan nama benar dan `Ringkasan` menjadi worksheet pertama.
     - Nilai sel `Hadir`, `Tidak Hadir`, `Tidak Diisi`, dan baris `TOTAL` sesuai angka hasil hitung.
     - Baris header punya fill navy (`1F4E78`), freeze pane aktif, `autoFilter` terpasang.
2. **Uji HTTP dengan server lokal & DB dev (tanpa `npm run dbtest` — script itu me-reset seluruh tabel dev!):**
   - Tanpa token → `403`.
   - Token `AST` → `403` dan body JSON (bukan file).
   - Token `ADM` + `bulan=13&tahun=2026` → `400`.
   - Token `ADM` + `bulan=12` tanpa `tahun` → `400`.
   - Token `ADM` + `GET /absen/export?bulan=12&tahun=2026` → `200`, header `Content-Type` & `Content-Disposition` benar,
     `file` mengenali output sebagai Microsoft Excel 2007+, file terbuka normal di LibreOffice/Excel tanpa warning repair.
   - Uji bulan tanpa data absen → tetap `200`, baris asisten aktif muncul dengan `Tidak Diisi = 23`.
   - Uji data yang punya absen Sabtu → kolom `Absen Akhir Pekan` naik, hitungan `Hadir` tidak naik, baris Sabtu muncul di `Data Absen`.

## 10. Di Luar Scope Fase Ini

- Perubahan tabel/migration database atau penambahan status absen baru di ENUM.
- Pengurangan hari kerja karena libur nasional / cuti bersama / tanggal merah (hanya Sab–Min yang dikecualikan).
- Memblokir submit absen di akhir pekan pada `POST /absen` (tetap diizinkan seperti sekarang, hanya tidak dihitung di rekap kerja).
- Koreksi / edit / hapus absen oleh admin.
- Export PDF/CSV atau pengiriman file otomatis lewat email/Telegram.

> Update 2026-12-28 (fase 2): Export **mingguan** (`jenisPeriode=mingguan&tanggal=...`) dan **tahunan**
> (`jenisPeriode=tahunan&tahun=...`) pada `GET /absen/export` sudah diimplementasikan, termasuk 12 tab matriks
> bulanan (`Jan`–`Des`) untuk file tahunan. Detail checklist 1 asisten juga sudah tersedia di
> `GET /absen/detail/:idUser` (JSON dengan simbol `✓`/`✗`/`-`) dan `GET /absen/export/:idUser` (Excel 1 halaman
> A4 portrait). Akses: `ADM` dapat memilih asisten mana pun, `AST` hanya boleh milik sendiri.

## 11. Pertanyaan Terbuka (Punya Default Rekomendasi, Tidak Menghambat Implementasi)

1. **Bulan berjalan (misal export tanggal 15): apakah tanggal 16–akhir bulan ikut dihitung `Tidak Diisi`?**
   - *Default rencana ini:* dihitung semua Sen–Jum sebulan (invarian `H + TH + TD = Total Hari Kerja Bulan` selalu berlaku).
   - *Alternatif:* untuk bulan berjalan, hari kerja di masa depan (`> tanggal WIB hari ini`) dikecualikan dari penyebut sehingga rekap mencerminkan progres sampai hari ini.
2. **Populasi asisten:** apakah asisten `PENDING`/`DISABLED` tanpa record absen perlu muncul dengan `Tidak Diisi` penuh, atau cukup `ACTIVE` + yang punya record di periode seperti default rencana ini?
3. **Label kolom `Absen Akhir Pekan` dan sheet `Data Absen`:** dipertahankan agar record Sabtu/Minggu tetap terlihat untuk audit, atau admin hanya ingin melihat 3 angka murni hari kerja saja tanpa info akhir pekan sama sekali?
4. **Libur nasional:** konfirmasi apakah libur nasional tetap dianggap hari kerja (sesuai instruksi "senin sampai jumat, sabtu minggu tidak dihitung"), atau nanti perlu kalender tanggal merah manual.
