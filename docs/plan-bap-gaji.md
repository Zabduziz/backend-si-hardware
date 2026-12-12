# Plan: BAP Gaji dari Laporan Praktikum

Status: **implemented — 2026-12-12**
Tanggal: 2026-12-12

## 1. Ringkasan

Masalah utama bukan belum adanya tabel BAP, melainkan **laporan praktikum tidak menyimpan
identitas periode akademik**. `historykegiatan-table` hanya menyimpan `idDosen` + `idKelas`,
sedangkan `tahunAjar`/`tahunSelesai`/`semester` hanya ada di `kelasdosen-table`. Join berdasarkan
pasangan dosen+kelas bersifat 1:N lintas tahun (kelas seperti `TI-4A` dipakai ulang tiap periode),
sehingga periode laporan tidak bisa ditentukan dengan pasti.

Rencana ini:

- Menambahkan `idKelasDosen` ke `historykegiatan-table` sebagai identitas periode laporan.
- Menjadikan laporan berstatus `approved` sebagai **satu-satunya sumber data BAP** (tanpa tabel BAP baru).
- Menegakkan anti-double-BAP di level database lewat partial unique index.
- Menambah endpoint rekap admin dengan filter tahun ajaran, semester, dan pertemuan.
- Memutuskan data lama sebagai **arsip** (cutover), tidak dihitung sebagai BAP.

## 2. Keputusan Desain

| Topik | Keputusan | Alasan |
|---|---|---|
| Sumber data BAP | Laporan `status_approval = 'approved'` | Tidak ada duplikasi data; approval sudah jadi gate; status `approved` tidak bisa diubah lagi. |
| Identitas periode | FK `idKelasDosen` ke `kelasdosen-table` | Satu sumber kebenaran; join `(idDosen, idKelas)` ambigu karena kelas dipakai ulang tiap periode. |
| Nama tabel baru | Tidak ada | Rekap cukup query + filter; tabel baru tanpa fakta baru hanya menambah risiko drift. |
| Hapus kelas-dosen | `ON DELETE RESTRICT` | `CASCADE` akan menghapus riwayat gaji saat admin menghapus assignment; BAP harus tahan terhadap perubahan master. |
| Unit BAP | 1 asisten × 1 kelas-dosen × 1 pertemuan | Satu sesi praktikum = satu BAP. `unique (idUser, idKelasDosen, pertemuan) WHERE approved`. |
| Penugasan asisten | Tidak divalidasi terhadap jadwal | Jadwal fleksibel (sakit, diganti); admin yang memverifikasi lewat approval. |
| Data lama | Cutover: `idKelasDosen IS NULL` = arsip | `pertemuan` lama sudah di-backfill jadi `1`, tidak layak jadi dasar pembayaran. |
| Audit approval | Tambah `approvedBy`, `approvedAt` | BAP gaji harus bisa dipertanggungjawabkan: siapa approve dan kapan. |
| Status pembayaran | Di luar scope | Belum dibutuhkan; lihat bagian 11. |

## 3. Skema Database

### 3.1 Migration baru

File: `src/migrations/20261212000000-add-kelasdosen-and-approval-audit-to-historykegiatan.js`

```sql
-- 1. Kolom periode + audit. Nullable agar baris lama tidak melanggar.
ALTER TABLE "historykegiatan-table"
  ADD COLUMN "idKelasDosen" INTEGER,
  ADD COLUMN "approvedBy" VARCHAR(255),
  ADD COLUMN "approvedAt" TIMESTAMP WITH TIME ZONE;

-- 2. FK periode: RESTRICT, bukan CASCADE.
ALTER TABLE "historykegiatan-table"
  ADD CONSTRAINT "historykegiatan_idKelasDosen_fkey"
  FOREIGN KEY ("idKelasDosen") REFERENCES "kelasdosen-table"("idKelasDosen")
  ON DELETE RESTRICT ON UPDATE CASCADE;

-- 3. Audit approval.
ALTER TABLE "historykegiatan-table"
  ADD CONSTRAINT "historykegiatan_approvedBy_fkey"
  FOREIGN KEY ("approvedBy") REFERENCES "user-table"("idUser")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- 4. Anti double-BAP: satu pertemuan hanya boleh punya satu laporan approved per asisten.
CREATE UNIQUE INDEX "history_bap_unique"
  ON "historykegiatan-table" ("idUser", "idKelasDosen", "pertemuan")
  WHERE "status_approval" = 'approved';

-- 5. Index untuk query rekap.
CREATE INDEX "history_bap_period_idx"
  ON "historykegiatan-table" ("idKelasDosen", "pertemuan")
  WHERE "status_approval" = 'approved';
```

Catatan:

- Baris lama ber-`idKelasDosen` NULL tidak saling bentrok di unique index karena NULL dianggap
  berbeda oleh PostgreSQL.
- `idKelasDosen` sengaja nullable: data lama tidak bisa dipulihkan dengan benar.
  Kewajiban mengisi ditegakkan di aplikasi saat create laporan.
- `down`: drop kedua index, drop kedua constraint, lalu drop tiga kolom.

### 3.2 Kolom baru

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `idKelasDosen` | INTEGER | ya | - | FK ke `kelasdosen-table`, `ON DELETE RESTRICT`. NULL = data arsip. |
| `approvedBy` | STRING | ya | - | FK ke `user-table.idUser`, `ON DELETE SET NULL`. Diisi server saat approve. |
| `approvedAt` | DATE | ya | - | Waktu approve, diisi server. |

### 3.3 Model

- `src/models/historyKegiatanModel.js`
  - Tambah 3 kolom di atas.
  - `this.belongsTo(models.kelasDosenModel, { foreignKey: 'idKelasDosen' })`
  - `this.belongsTo(models.userModel, { foreignKey: 'approvedBy', as: 'approver' })`
    (butuh alias karena `userModel` sudah dipakai untuk `idUser`).
- `src/models/kelasDosenModel.js`
  - `this.hasMany(models.historyKegiatanModel, { foreignKey: 'idKelasDosen' })`

## 4. Perubahan pada Alur Laporan

### 4.1 Create laporan — `addPraktikumData`

- Body wajib menambah `idKelasDosen`.
- Ambil baris `kelasdosen-table` berdasarkan `idKelasDosen`:
  - tidak ada → `404` `"Kelas dosen tidak ditemukan."`
- `idDosen` dan `idKelas` **diturunkan dari baris kelas-dosen**, bukan dipercaya dari body.
  - Jika body masih mengirim `idDosen`/`idKelas` dan nilainya berbeda → `400`
    `"idDosen/idKelas tidak sesuai dengan idKelasDosen."`
  - Ini menjaga kompatibilitas client lama tanpa membuka celah data tidak konsisten.
- Perbaiki guard lama: `idKelas` sekarang ikut divalidasi (sebelumnya body tanpa `idKelas`
  berujung error `500` dari NOT NULL).
- Simpan `idKelasDosen` pada baris history.

### 4.2 Approve laporan — `changeStatusApproval`

- Saat `approved`:
  - `approvedBy = req.user.idUser`, `approvedAt = new Date()`, dalam transaksi yang sama.
  - Tangkap `SequelizeUniqueConstraintError` → `409`
    `"BAP untuk pertemuan ini sudah pernah disetujui."`
- Saat `rejected`: `approvedBy`/`approvedAt` tetap `NULL`.
- Transisi `approved` → status lain sudah ditolak oleh pengecekan status yang ada.

### 4.3 Hapus kelas-dosen — `deleteKelasDosen`

- Tangkap `SequelizeForeignKeyConstraintError` → `409`
  `"Kelas-dosen sudah dipakai laporan dan tidak bisa dihapus."`
- Tanpa ini, FK RESTRICT akan muncul sebagai `500`.

## 5. Kontrak API

Semua endpoint memakai `verifyToken` dan hanya untuk role `ADM`. Prefix router: `/bap`.

### 5.1 GET `/bap/periode`

Mengisi dropdown filter admin. Distinct dari `kelasdosen-table`, urut `tahunAjar DESC`, lalu
`semester` (`Ganjil` sebelum `Genap`).

```json
{
  "message": "Daftar periode berhasil diambil.",
  "data": [
    { "tahunAjar": 2026, "tahunSelesai": 2027, "semester": "Ganjil" },
    { "tahunAjar": 2025, "tahunSelesai": 2026, "semester": "Genap" }
  ]
}
```

### 5.2 GET `/bap/rekap?tahunAjar=2026&semester=Ganjil&pertemuan=3`

- `tahunAjar` dan `semester` wajib; `semester` hanya `Ganjil`/`Genap`.
- `pertemuan` opsional, integer 1–16. Tanpa `pertemuan` = semua pertemuan pada periode.
- Hanya laporan `approved` dengan `idKelasDosen` tidak NULL yang dihitung.
- Query: group per `(idUser, idKelasDosen)`, lalu di-fold per asisten di JavaScript.

```sql
SELECT u."idUser", u."nama", u."nim",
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
  AND (:pertemuan::int IS NULL OR h."pertemuan" = :pertemuan)
GROUP BY u."idUser", u."nama", u."nim",
         kd."idKelasDosen", kd."tahunAjar", kd."tahunSelesai", kd."semester",
         k."idKelas", k."namaKelas", d."namaDosen"
ORDER BY u."nama", k."namaKelas";
```

Gunakan `sequelize.query` dengan `replacements` (binding), bukan interpolasi string.

Contoh response:

```json
{
  "message": "Rekap BAP berhasil diambil.",
  "periode": { "tahunAjar": 2026, "tahunSelesai": 2027, "semester": "Ganjil", "pertemuan": null },
  "ringkasan": { "totalBap": 7, "totalAsisten": 2 },
  "data": [
    {
      "idUser": "USR00002",
      "nama": "Assistant",
      "nim": "87654321",
      "jumlahBap": 4,
      "pertemuan": [1, 2, 3, 4],
      "kelas": [
        {
          "idKelasDosen": 1,
          "idKelas": "KLS00001",
          "namaKelas": "TI-4A",
          "namaDosen": "Dr. Ahmad",
          "jumlahBap": 3,
          "pertemuan": [1, 2, 3]
        },
        {
          "idKelasDosen": 4,
          "idKelas": "KLS00002",
          "namaKelas": "TI-4B",
          "namaDosen": "Dr. Budi",
          "jumlahBap": 1,
          "pertemuan": [4]
        }
      ]
    }
  ]
}
```

- Rekap kosong tetap `200` dengan `data: []` dan `ringkasan` bernilai 0.
- Urutan asisten: `nama ASC`.

### 5.3 GET `/bap/detail?idUser=USR00002&tahunAjar=2026&semester=Ganjil&pertemuan=3`

Drill-down bukti per BAP untuk audit admin sebelum/ sesudah pembayaran.

- `tahunAjar`, `semester` wajib; `idUser` dan `pertemuan` opsional.
- Urutan: `tanggal ASC, pertemuan ASC`.

```json
{
  "message": "Detail BAP berhasil diambil.",
  "periode": { "tahunAjar": 2026, "tahunSelesai": 2027, "semester": "Ganjil", "pertemuan": 3 },
  "data": [
    {
      "idHistory": "550e8400-e29b-41d4-a716-446655440001",
      "idUser": "USR00002",
      "nama": "Assistant",
      "nim": "87654321",
      "tanggal": "2026-10-07",
      "pertemuan": 3,
      "idKelasDosen": 1,
      "idKelas": "KLS00001",
      "namaKelas": "TI-4A",
      "idDosen": "DSN00001",
      "namaDosen": "Dr. Ahmad",
      "idPraktikum": "PRTK00001",
      "namaPraktikum": "Merakit Komputer",
      "idLab": "LAB00001",
      "ruanganLab": "R.609",
      "approvedAt": "2026-10-08T02:15:00.000Z",
      "approvedBy": "USR00001"
    }
  ]
}
```

## 6. Matriks Hak Akses

| Endpoint | Tanpa token | `AST` | `ADM` |
|---|---|---|---|
| `POST /praktikum/addPraktikum/:idLab/:idPraktikum` | `403` | `200` / `400` / `404` | `403` |
| `PUT /praktikum/changeStatusApproval/:idHistory` | `403` | `403` | `200` / `409` |
| `GET /bap/periode` | `403` | `200` | `200` |
| `GET /bap/rekap` | `403` | `200` / `400` (baris sendiri) | `200` / `400` |
| `GET /bap/detail` | `403` | `200` / `400` (baris sendiri) | `200` / `400` |

Status auth mengikuti `authMiddleware` yang sudah ada (`403`, bukan `401`). `AST` selalu dibatasi ke `idUser` miliknya; parameter `idUser` pada detail hanya berlaku untuk `ADM`.

## 7. Aturan Bisnis & Validasi

1. `idKelasDosen` wajib saat create laporan baru; baris lama boleh NULL.
2. `idDosen` dan `idKelas` pada laporan selalu disalin dari baris `kelasdosen`, bukan dari body.
3. Satu asisten hanya boleh punya **satu** BAP per `(idKelasDosen, pertemuan)`.
   Pengecekan dua lapis:
   - `findOne` sebelum approve, untuk pesan `409` yang ramah;
   - partial unique index untuk request bersamaan.
4. Unique index hanya berlaku untuk `status_approval = 'approved'`, sehingga laporan `pending`
   atau `rejected` ganda tetap boleh ada dan bisa dilaporkan ulang.
5. Tidak ada validasi asisten-vs-jadwal: penggantian asisten adalah hal normal, admin memverifikasi
   saat approval. Asisten pengganti melapor atas `idUser` miliknya sendiri, bukan atas nama asisten
   yang digantikan.
6. Rekap hanya membaca laporan `approved` dengan `idKelasDosen` tidak NULL. Data lama tidak pernah
   muncul di BAP.
7. `approvedBy`/`approvedAt` tidak pernah diambil dari body.
8. `semester` pada filter divalidasi terhadap ENUM yang ada (`Ganjil`, `Genap`).
9. `pertemuan` pada filter divalidasi 1–16 (samakan dengan constraint tabel).
10. Menghapus kelas-dosen yang sudah direferensikan laporan → `409`, bukan `500`.
11. Tidak ada pagination pada rekap: jumlah asisten × kelas masih wajar; detail dibatasi oleh
    filter periode/pertemuan.

## 8. File yang Akan Diubah / Ditambah

| File | Aksi |
|---|---|
| `src/migrations/20261212000000-add-kelasdosen-and-approval-audit-to-historykegiatan.js` | Baru: 3 kolom, 2 FK, 2 index, `down` lengkap. |
| `src/models/historyKegiatanModel.js` | Tambah kolom + asosiasi `kelasDosenModel` dan `approver`. |
| `src/models/kelasDosenModel.js` | Tambah `hasMany(historyKegiatanModel)`. |
| `src/controllers/praktikumController.js` | `addPraktikumData`: wajibkan & validasi `idKelasDosen`. `changeStatusApproval`: isi audit + tangkap unique violation. |
| `src/controllers/kelasDosenController.js` | `deleteKelasDosen`: tangkap FK violation → `409`. |
| `src/controllers/bapController.js` | Baru: `getPeriode`, `getRekap`, `getDetail`. |
| `src/routes/bapRoutes.js` | Baru: 3 route + `verifyToken`. |
| `src/app.js` | Mount `app.use('/bap', bapRoutes)`. |
| `src/seeders/20251227100005-demo-history-kegiatan.js` | Isi `idKelasDosen` untuk sebagian baris; **ubah `pertemuan`** agar tidak bentrok dengan unique index; sisakan 2 baris NULL sebagai contoh arsip. Di-rename dari `20251227100003` agar berjalan **setelah** seeder kelas-dosen. |
| `api-docs.md` | Tambah section endpoint BAP + perubahan kontrak create laporan. |
| `docs/erd.md` | Tambah relasi `KELASDOSEN_TABLE ||--o{ HISTORYKEGIATAN_TABLE` dan kolom baru. |
| `docs/plan-bap-gaji.md` | Dokumen plan ini. |

Catatan seeder: data demo saat ini punya dua kelompok yang akan bentrok dengan unique index:
`USR00001` + `DSN00001`/`KLS00001` muncul 3 kali dan `USR00002` + `DSN00002`/`KLS00002` muncul
2 kali, semuanya `pertemuan = 1`. Kalau baris-baris itu diisi `idKelasDosen` yang sama,
unique index akan menolak. Jadi `pertemuan` harus dibedakan (mis. 1, 2, 3) atau sebagian barisnya
dibiarkan NULL sebagai contoh arsip.

## 9. Langkah Implementasi

1. **Migration**
   - Buat file migration sesuai bagian 3.1.
   - Jalankan `npx sequelize-cli db:migrate` di database dev.
   - Uji `down` lalu `up` ulang untuk memastikan reversibel.
2. **Model**
   - Tambah 3 kolom dan 2 asosiasi di `historyKegiatanModel`.
   - Tambah `hasMany` di `kelasDosenModel`.
3. **Create laporan**
   - Wajibkan `idKelasDosen`; ambil baris kelas-dosen; turunkan `idDosen`/`idKelas`.
   - Tolak mismatch `400`, kelas-dosen tidak ada `404`.
4. **Approval**
   - Isi `approvedBy`/`approvedAt` saat approve.
   - Tangkap `SequelizeUniqueConstraintError` → `409`.
5. **Kelas-dosen**
   - Tangkap `SequelizeForeignKeyConstraintError` pada delete → `409`.
6. **BAP controller + routes**
   - `getPeriode`: distinct periode dari `kelasdosen`, urut menurun.
   - `getRekap`: validasi query, query agregat, fold per asisten.
   - `getDetail`: validasi query, join lengkap, urut tanggal.
   - Mount `/bap` di `app.js`.
7. **Seeder**
   - Sesuaikan `idKelasDosen` + `pertemuan` seperti catatan bagian 8.
   - Seeder history harus berjalan setelah seeder kelas-dosen (lihat timestamp file).
8. **Dokumentasi**
   - Tambah section BAP dan perubahan body create laporan di `api-docs.md`.
   - Perbarui `docs/erd.md`.

## 10. Rencana Verifikasi

Prasyarat: database dev ter-migrate dan seeder berjalan. Untuk reset penuh:
`npm run dbtest` (destruktif, hanya untuk database dev).

### 10.1 Skema & constraint

```sql
-- FK dan index terpasang
\d "historykegiatan-table"
SELECT indexname, indexdef FROM pg_indexes
WHERE tablename = 'historykegiatan-table';
```

### 10.2 Create laporan

| Kasus | Hasil yang diharapkan |
|---|---|
| Body tanpa `idKelasDosen` | `400` |
| `idKelasDosen` tidak ada | `404` |
| `idDosen` body ≠ baris kelas-dosen | `400` |
| Body lama (tanpa `idDosen`/`idKelas`) + `idKelasDosen` valid | `200`, `idDosen`/`idKelas` terisi dari kelas-dosen |
| Body mengirim `idKelas` yang tidak cocok dengan `idKelasDosen` | `400` |

### 10.3 Approval & anti double-BAP

1. Buat dua laporan `pending` untuk asisten, kelas-dosen, dan pertemuan yang sama.
2. Approve yang pertama → `200`.
3. Approve yang kedua → `409` `"BAP untuk pertemuan ini sudah pernah disetujui."`
4. Pastikan baris pertama tetap `approved` dan stok tidak berubah dua kali.
5. Cek `approvedBy` terisi `USR00001` dan `approvedAt` tidak NULL.
6. Approve laporan `rejected` → tetap `409` (alur lama).

### 10.4 Hapus kelas-dosen

- Hapus `idKelasDosen` yang sudah dipakai laporan → `409`.
- Hapus `idKelasDosen` tanpa laporan → `200`.

### 10.5 Rekap

- `GET /bap/rekap?tahunAjar=2024&semester=Ganjil` (data seeder) → jumlah BAP sesuai baris
  approved yang punya `idKelasDosen`.
- Filter `pertemuan=1` → hanya pertemuan 1.
- Baris approved lama dengan `idKelasDosen` NULL → **tidak** muncul, `ringkasan.totalBap` tidak
  menghitungnya.
- Periode tanpa BAP → `200`, `data: []`, `ringkasan.totalBap = 0`.
- `semester=ganjil` (huruf kecil) → `400`.
- `pertemuan=17` → `400`.
- Role `AST` → `403`.
- `GET /bap/detail` dengan filter sama → jumlah baris = `jumlahBap` pada rekap.

### 10.6 Regresi

- `GET /praktikum/getPraktikumHistory/:idPraktikum` tetap menerima response lama (kolom baru
  hanya menambah field).
- `GET /praktikum/getApprovalList` tetap menampilkan laporan `pending`.
- Stok `datalab` hanya berubah sekali per approval (sudah ada, jangan sampai rusak).

## 11. Di Luar Scope

- Tabel BAP terpisah dengan `nominal`, `statusBayar`, `paidAt`.
- Tarif honor per BAP dan perhitungan total rupiah.
- Export BAP ke Excel/PDF.
- Backfill `idKelasDosen` untuk data lama.
- Validasi tanggal laporan harus di dalam rentang semester (bisa memblokir laporan telat).
- Tabel penugasan asisten ke kelas/jadwal formal.
- Soft delete `kelasdosen`.
- Laporan kelengkapan: daftar pertemuan 1–16 yang belum punya BAP `approved` per kelas-dosen.

## 12. Keputusan Final

Dikonfirmasi 2026-12-12:

1. **Rekap cukup jumlah BAP.** Tidak ada nominal, tarif, atau total rupiah di scope ini.
2. **Laporan boleh dibuat ulang.** `rejected` bukan status final untuk sebuah pertemuan: asisten
   yang sama boleh melapor ulang, atau asisten pengganti melapor atas namanya sendiri.
   Unique index hanya mengunci `approved`, sehingga pertemuan tersebut tetap bisa berakhir dengan
   BAP yang sah.
3. Karena kunci unique memakai `idUser`, satu kelas-dosen + pertemuan secara data boleh punya lebih
   dari satu BAP asalkan asistennya berbeda (mis. dua asisten dalam satu sesi, atau asisten utama
   dan pengganti). Admin yang memutuskan kombinasi mana yang disetujui; database hanya mencegah
   pembayaran ganda untuk orang yang sama.
4. Setiap pertemuan yang diselenggarakan harus punya minimal satu BAP `approved`. Pengecekan
   kelengkapan (pertemuan mana yang belum ada BAP-nya) belum masuk scope; lihat bagian 11.
