# Plan: Fitur Absensi Assistant

Sumber: `docs/tiket.md`
Status: **implemented — 2026-12-10**
Tanggal: 2026-12-10

## 1. Ringkasan

Menambahkan fitur absensi harian untuk role Assistant (`AST`):

- Assistant dapat mengirim absensi **1 kali per hari** dengan status `Hadir` atau `Tidak Hadir`.
- `deskripsi` wajib diisi: kegiatan jika `Hadir`, alasan jika `Tidak Hadir`.
- Assistant dapat melihat rekap absensinya sendiri untuk **satu bulan** dalam satu tahun.
- Admin (`ADM`) dapat melihat absensi **seluruh assistant** untuk satu bulan, hanya baris yang benar-benar ada.
- Admin **tidak** bisa memakai endpoint absen milik assistant.

## 2. Keputusan Desain

| Topik | Keputusan | Alasan |
|---|---|---|
| Nama tabel | `absen-table` | Mengikuti gaya `user-table`, `historykegiatan-table`. |
| Primary key | `idAbsen` INTEGER auto increment | Absensi bersifat transaksional/harian, sama seperti `historydetail-table`. |
| Kolom nama | Tidak diduplikasi di tabel; diambil lewat relasi `userModel.nama` | Mengikuti pola `historykegiatan-table` yang join ke `user-table`. Nama user yang berubah otomatis ikut tampil benar. |
| Status | `statusKehadiran` ENUM `('Hadir','Tidak Hadir')` | Hanya 2 status sesuai tiket, ditegakkan di aplikasi dan database. |
| Batas 1x/hari | Unique index `(idUser, tanggalAbsen)` | Mencegah spam walau ada request bersamaan; bukan hanya pengecekan aplikasi. |
| Tanggal absen | `tanggalAbsen` DATEONLY, dihitung server (bukan dari body) | Mencegah backdating dan memudahkan query per bulan. |
| Waktu absen | `waktuAbsen` DATE, default `CURRENT_TIMESTAMP` | Menyimpan jam submit yang sebenarnya. |
| Zona waktu | Hari & periode memakai **Asia/Jakarta (WIB)** | Server bisa berjalan di UTC; tanpa ini absen pukul 00:00–07:00 WIB bisa terhitung tanggal kemarin. |
| Resource API | `/absen` | Singkat dan sesuai nama fitur pada tiket. |
| Baris kosong | Tidak dibuat otomatis | Tiket meminta "tampilin yang ada aja"; hari tanpa record bukan otomatis `Tidak Hadir`/alpha. |

## 3. Skema Database

Tabel: `absen-table`

| Kolom | Tipe | Null | Default | Keterangan |
|---|---|---|---|---|
| `idAbsen` | INTEGER | tidak | auto increment | Primary key. |
| `idUser` | STRING | tidak | - | FK ke `user-table.idUser`, `ON DELETE CASCADE`, `ON UPDATE CASCADE`. |
| `statusKehadiran` | ENUM `('Hadir','Tidak Hadir')` | tidak | - | Status absensi. |
| `deskripsi` | STRING (255) | tidak | - | Kegiatan (Hadir) atau alasan (Tidak Hadir), wajib non-kosong. |
| `tanggalAbsen` | DATEONLY | tidak | - | Tanggal WIB saat submit, diisi server. |
| `waktuAbsen` | DATE | tidak | `CURRENT_TIMESTAMP` | Timestamp submit. |
| `createdAt` | DATE | tidak | `CURRENT_TIMESTAMP` | Mengikuti tabel lain. |
| `updatedAt` | DATE | tidak | `CURRENT_TIMESTAMP` | Mengikuti tabel lain. |

Index:

```sql
CREATE UNIQUE INDEX "absen_user_tanggal_unique"
ON "absen-table" ("idUser", "tanggalAbsen");
```

Relasi Sequelize:

- `absenModel.belongsTo(userModel, { foreignKey: 'idUser' })`
- `userModel.hasMany(absenModel, { foreignKey: 'idUser' })`

Catatan: kolom `nama`, `absent`, dan `waktu absent` pada tiket dipetakan ke `userModel.nama` (join),
`statusKehadiran`, dan pasangan `tanggalAbsen` + `waktuAbsen`. Nama kolom DB bisa disesuaikan
sebelum implementasi jika tim tetap ingin kolom `nama`/`absent` literal.

## 4. Kontrak API

Semua endpoint memakai header `Authorization: Bearer <token>` dan `verifyToken`.

### 4.1 POST `/absen` — Assistant mengisi absensi

- **Role:** `AST` saja.
- **Body:**

```json
{
  "status": "Hadir",
  "deskripsi": "Merapikan lab R.609 dan mengecek alat praktikum"
}
```

Contoh status lain:

```json
{
  "status": "Tidak Hadir",
  "deskripsi": "Sakit, ada surat keterangan dokter"
}
```

- **Aturan body:**
  - `status` wajib, hanya `"Hadir"` atau `"Tidak Hadir"` (case-sensitive).
  - `deskripsi` wajib, string, setelah `trim()` tidak boleh kosong, maksimal 255 karakter.
  - `idUser`, `nama`, `tanggalAbsen`, dan `waktuAbsen` tidak boleh dikirim dari client; server yang menentukan.
- **Response 201:**

```json
{
  "message": "Absen berhasil dicatat.",
  "data": {
    "idAbsen": 1,
    "idUser": "USR00002",
    "nama": "Assistant",
    "status": "Hadir",
    "deskripsi": "Merapikan lab R.609 dan mengecek alat praktikum",
    "tanggalAbsen": "2026-12-10",
    "waktuAbsen": "2026-12-10T01:15:00.000Z"
  }
}
```

- **Error penting:**
  - `403` token tidak ada/invalid, atau role bukan `AST`.
  - `400` status tidak valid / deskripsi kosong / terlalu panjang.
  - `404` user dari token tidak ditemukan di database.
  - `409` sudah absen pada tanggal WIB yang sama.

### 4.2 GET `/absen/me?bulan=12&tahun=2026` — Rekap bulanan milik sendiri

- **Role:** `AST` saja.
- **Query:**
  - `bulan`: integer 1–12.
  - `tahun`: integer 4 digit, misal 2020–2100.
  - Jika keduanya kosong, gunakan bulan & tahun WIB saat ini. Jika hanya salah satu diisi, balas `400`.
- **Query DB:** `idUser = req.user.idUser` dan `tanggalAbsen >= awal bulan` serta `< awal bulan berikutnya`.
- **Response 200:**

```json
{
  "message": "Rekap absensi berhasil diambil.",
  "periode": { "bulan": 12, "tahun": 2026 },
  "data": [
    {
      "idAbsen": 1,
      "status": "Hadir",
      "deskripsi": "Merapikan lab R.609 dan mengecek alat praktikum",
      "tanggalAbsen": "2026-12-10",
      "waktuAbsen": "2026-12-10T01:15:00.000Z"
    }
  ]
}
```

- Jika tidak ada record, tetap `200` dengan `data: []` (bukan `404`), karena kosong adalah hasil yang valid.
- Urutan: `tanggalAbsen ASC, waktuAbsen ASC`.

### 4.3 GET `/absen?bulan=12&tahun=2026` — Rekap seluruh assistant (Admin)

- **Role:** `ADM` saja.
- **Query:** sama dengan `/absen/me`, default bulan berjalan WIB jika kosong.
- **Perilaku:** ambil semua record absen pada periode tersebut, join `user-table` untuk `nama` dan `nim`.
  Tidak membuat baris rekaan untuk hari/assistant yang tidak absen.
- **Response 200:**

```json
{
  "message": "Rekap absensi seluruh assistant berhasil diambil.",
  "periode": { "bulan": 12, "tahun": 2026 },
  "data": [
    {
      "idAbsen": 1,
      "idUser": "USR00002",
      "nama": "Assistant",
      "nim": "87654321",
      "status": "Tidak Hadir",
      "deskripsi": "Sakit, ada surat keterangan dokter",
      "tanggalAbsen": "2026-12-10",
      "waktuAbsen": "2026-12-10T01:15:00.000Z"
    }
  ]
}
```

- Jika kosong: `200` dengan `data: []`.
- Urutan: `tanggalAbsen ASC, nama ASC`.
- Tanpa pagination: maksimal 31 hari × jumlah assistant, masih wajar untuk rekap bulanan.

## 5. Matriks Hak Akses

| Endpoint | Tanpa token | `AST` | `ADM` |
|---|---|---|---|
| `POST /absen` | `403` | `201` / `400` / `409` | `403` |
| `GET /absen/me` | `403` | `200` | `403` |
| `GET /absen` | `403` | `403` | `200` |

Status `403` untuk auth mengikuti `authMiddleware` yang sudah ada (bukan `401`).

## 6. Aturan Bisnis & Validasi

1. Satu user hanya boleh punya satu record per `tanggalAbsen` (WIB).
2. Pengecekan duplikat dilakukan dua lapis:
   - `findOne` sebelum insert, untuk pesan `409` yang ramah.
   - Unique index + tangkap `SequelizeUniqueConstraintError` untuk request bersamaan.
3. `deskripsi` tidak boleh kosong/whitespace; simpan versi yang sudah `trim()`.
4. Tanggal dan waktu tidak pernah diambil dari body.
5. Status `Tidak Hadir` juga dihitung sebagai absen hari itu; assistant tidak bisa mengubahnya menjadi `Hadir` di hari yang sama (tidak ada edit/delete pada scope ini).
6. Role dibaca dari JWT (`req.user.idRole`), bukan dari body/query.
7. Untuk GET bulanan, awal bulan dihitung dari WIB, lalu dikirim sebagai string `YYYY-MM-DD`; batas atas memakai `< awal bulan berikutnya` agar tidak perlu menghitung jumlah hari per bulan.
8. Kolom `nama` pada response berasal dari join, sehingga tidak ada duplikasi data user.

## 7. File yang Akan Diubah / Ditambah

| File | Aksi |
|---|---|
| `src/migrations/20261210000001-create-absen-table.js` | Baru: buat tabel, unique index, dan `down` yang menghapus index + tabel + tipe ENUM. |
| `src/models/absenModel.js` | Baru: definisi `absenModel`, relasi ke `userModel`. |
| `src/models/userModel.js` | Tambah `hasMany(models.absenModel, { foreignKey: 'idUser' })`. |
| `src/controllers/absenController.js` | Baru: `createAbsen`, `getMyAbsensi`, `getAllAbsensi` + helper tanggal WIB. |
| `src/routes/absenRoutes.js` | Baru: 3 route dengan `verifyToken`. |
| `src/app.js` | Mount `app.use('/absen', absenRoutes)` dan komentar `// ABSENSI`. |
| `api-docs.md` | Tambah section endpoint absensi. |
| `src/seeders/20261210000002-demo-absen.js` | Opsional: data demo untuk `USR00002` pada beberapa tanggal lampau. |
| `docs/plan-absensi.md` | Dokumen plan ini. |

## 8. Langkah Implementasi

1. **Migration**
   - Buat `absen-table` dengan kolom pada bagian 3.
   - Tambah unique index `(idUser, tanggalAbsen)`.
   - `down`: drop index, drop table, lalu `DROP TYPE IF EXISTS "enum_absen-table_statusKehadiran"` (pola sama seperti migration `status_approval`).
2. **Model**
   - Buat `absenModel` dengan `tableName: 'absen-table'`, `timestamps: true`.
   - Tambah asosiasi di `userModel` dan `absenModel`.
3. **Controller**
   - Helper lokal:
     - `getWibDate()` → `YYYY-MM-DD` via `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })`.
     - `parsePeriode(bulan, tahun)` → validasi 1–12 / 4 digit, default bulan berjalan WIB, hasilkan `{ awal, akhirExclusive }`.
   - `createAbsen`: cek role `AST`, validasi body, cek user, cek duplikat, insert, tangkap unique error, response 201.
   - `getMyAbsensi`: cek role `AST`, parse periode, `findAll` filter `idUser` + rentang tanggal, map `nama` dari token/user.
   - `getAllAbsensi`: cek role `ADM`, parse periode, `findAll` join user (`nama`, `nim`), filter rentang tanggal, urutkan.
4. **Routes & App**
   - `POST /`, `GET /me`, `GET /` di `absenRoutes.js`, semua `verifyToken`.
   - Mount di `app.js` setelah route praktikum.
5. **Dokumentasi**
   - Tambah section "Absensi (Attendance) Endpoints" di `api-docs.md` dengan contoh request/response dan role.
6. **Seeder (opsional)**
   - Isi 2–4 record beberapa hari lampau untuk `USR00002`; jangan pakai tanggal hari ini agar tidak menghalangi uji manual.

## 9. Rencana Verifikasi

Prasyarat: database dev sudah ter-migrate dan seeder role berjalan (user demo: admin `12345678`, assistant `87654321`, password `Password12345`).

```bash
cd src && npx sequelize-cli db:migrate
npm run dev
```

Uji manual:

1. Login assistant, lalu `POST /absen` dengan `Hadir` + deskripsi → `201`.
2. `POST /absen` lagi di hari yang sama → `409`.
3. `POST /absen` dengan `status` selain 2 nilai → `400`.
4. `POST /absen` dengan `deskripsi: "   "` → `400`.
5. Login admin, `POST /absen` → `403`.
6. `GET /absen/me?bulan=<bulan>&tahun=<tahun>` sebagai assistant → `200`, hanya record miliknya.
7. `GET /absen?bulan=<bulan>&tahun=<tahun>` sebagai admin → `200`, berisi nama assistant dan status Hadir/Tidak Hadir.
8. `GET /absen` sebagai assistant → `403`; tanpa token → `403`.
9. `GET /absen?bulan=13&tahun=2026` → `400`.
10. Bulan tanpa data → `200` dengan `data: []`.
11. Uji `down` migration di database terpisah/scratch, bukan di DB dev bersama:
    `npx sequelize-cli db:migrate:undo`.

Catatan: jangan memakai `npm run dbtest` untuk verifikasi karena script tersebut menghapus seluruh tabel dev
(`db:migrate:undo:all`) lalu seed ulang.

## 10. Di Luar Scope

- Edit/delete absensi atau koreksi oleh admin.
- Penandaan alpha otomatis untuk hari tanpa record.
- Rekap tahunan, export CSV/PDF, grafik, atau notifikasi.
- Pagination/filter tambahan selain bulan & tahun.
- Perubahan pada endpoint praktikum atau approval.

## 11. Pertanyaan Terbuka (Perlu Konfirmasi Sebelum Implementasi)

1. **Nama kolom**: plan memakai `statusKehadiran` dan join `nama`. Jika tim tetap ingin kolom literal `nama`
   dan `absent`, schema bisa diubah tanpa mengubah kontrak API.
2. **Admin ikut absen?** Plan mengasumsikan tidak; admin hanya melihat rekap. Jika admin juga boleh absen,
   guard `AST` pada `POST /absen` perlu dilonggarkan.
3. **Batas jam absen?** Tidak ada batas jam pada tiket; plan mengizinkan submit kapan saja, tetap 1x/hari.
4. **Hari tanpa record**: plan menganggapnya "tidak ada data", bukan otomatis `Tidak Hadir`.
5. **Path resource**: `/absen` dipilih. Jika API lain memakai istilah `absensi`, path bisa diganti sebelum implementasi.
6. **Isi deskripsi**: hanya divalidasi non-kosong; tidak ada validasi semantik bahwa isinya benar-benar
   kegiatan/alasan, karena tidak bisa dicek secara otomatis.
