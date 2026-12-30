# API Documentation - SI Hardware Management System

## Base URL
`http://localhost:3000`

## Authentication
Most endpoints require a JWT token in the Authorization header:
```
Authorization: Bearer <token>
```

## Role-based Access Control
- `ADM` (Admin): Full access to all endpoints
- `AST` (Assistant): Limited access to specific endpoints

---

## User Endpoints

### Register User
- **POST** `/auth/register`
- **Auth Required**: No
- **Description**: Register a new user
- **Request Body**:
  ```json
  {
    "email": "string (unikom email)",
    "nama": "string (max 30 chars, letters only)",
    "nim": "string (8 digits)",
    "password": "string (min 8 chars, 1 uppercase, 1 number)"
  }
  ```
- **Response**:
  ```json
  {
    "message": "User created successfully.",
    "data": {
      "idUser": "string",
      "idRole": "string",
      "email": "string",
      "nama": "string",
      "nim": "string",
      "status": "PENDING | ACTIVE | REJECTED | DISABLED",
      "rejectedAt": "date | null",
      "rejectedById": "string | null",
      "rejectionReason": "string | null"
    }
  }
  ```

### Login User
- **POST** `/auth/login`
- **Auth Required**: No
- **Description**: Authenticate user and return JWT token
- **Request Body**:
  ```json
  {
    "nim": "string (8 digits)",
    "password": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Login Successfully!",
    "token": "string"
  }
  ```

### Login with Google (UNIKOM Workspace)
- **GET** `/auth/oauth/google`
- **Auth Required**: No
- **Description**: Redirects the browser to Google's consent screen. Only `unikom.ac.id` accounts (including `mahasiswa.`, `dosen.`, and `tendik.` subdomains) are accepted. Open this URL in the browser (window navigation), not via `fetch`.
- **Response**: `302` redirect to Google.

- **GET** `/auth/oauth/google/callback`
- **Auth Required**: No
- **Description**: Google redirects here after consent. New accounts are created with the `AST` (Assistant) role in `PENDING` status and must be approved by an admin (`PUT /auth/changeStatus/:idUser`) or rejected (`PUT /auth/reject/:idUser`) before they can log in; until then the callback returns `#error=account_inactive` (or a `403` JSON error), and rejected accounts return `#error=account_rejected` without creating a new account for the same email. Existing accounts keep their current role; only `ACTIVE` accounts can log in. If `OAUTH_SUCCESS_REDIRECT` is set, the result is redirected to `<OAUTH_SUCCESS_REDIRECT>#token=<jwt>` (or `#error=<code>`); otherwise the token is returned as JSON.
- **Response (no `OAUTH_SUCCESS_REDIRECT`)**:
  ```json
  {
    "message": "Login Successfully!",
    "token": "string"
  }
  ```

### Get All Users
- **GET** `/auth/getAllUser`
- **Auth Required**: Yes (Admin only)
- **Description**: Get all registered users, newest first
- **Response**:
  ```json
  {
    "message": "Successfully get all users",
    "data": [
      {
        "idUser": "string",
        "idRole": "string",
        "email": "string",
        "nama": "string",
        "nim": "string",
        "status": "PENDING | ACTIVE | REJECTED | DISABLED",
        "rejectedAt": "date | null",
        "rejectedById": "string | null",
        "rejectionReason": "string | null"
      }
    ]
  }
  ```

### Get User Profile
- **GET** `/auth/infoProfile`
- **Auth Required**: Yes
- **Description**: Get current user's profile information
- **Response**:
  ```json
  {
    "message": "Successfully get info account",
    "data": {
      "nim": "string",
      "nama": "string",
      "idRole": "string",
      "email": "string"
    }
  }
  ```

### Update User Status (Approve)
- **PUT** `/auth/changeStatus/:idUser`
- **Auth Required**: Yes (Admin only)
- **Description**: Approve a user account (`PENDING` → `ACTIVE`, or re-activate `DISABLED` → `ACTIVE`). Returns `409` if the account is already `ACTIVE` or `REJECTED`.
- **URL Parameters**:
  - `idUser`: User ID to approve
- **Response**:
  ```json
  {
    "message": "User <idUser> successfully updated!",
    "data": { "idUser": "string", "status": "ACTIVE" }
  }
  ```

### Reject User
- **PUT** `/auth/reject/:idUser`
- **Auth Required**: Yes (Admin only)
- **Description**: Reject a pending user account (`PENDING` → `REJECTED`). Uses a conditional update (`WHERE status = 'PENDING'`); returns `409` if the account is already `ACTIVE` or `REJECTED`. Stores `rejectedAt`, `rejectedById`, and optional `rejectionReason`.
- **Request Body** (optional):
  ```json
  {
    "rejectionReason": "string (optional, max 1000 chars)"
  }
  ```
- **Response**:
  ```json
  {
    "message": "User <idUser> successfully rejected!",
    "data": { "idUser": "string", "status": "REJECTED" }
  }
  ```

### Deactivate User
- **PUT** `/auth/deactivate/:idUser`
- **Auth Required**: Yes (Admin only)
- **Description**: Set an active user account to `DISABLED`. Non-active users cannot log in with password or Google.
- **URL Parameters**:
  - `idUser`: User ID to deactivate
- **Response**:
  ```json
  {
    "message": "User <idUser> successfully deactivated!",
    "data": {
      "idUser": "string",
      "status": "DISABLED"
    }
  }
  ```

### Reset User Password
- **POST** `/auth/resetPassword`
- **Auth Required**: Yes (Admin only)
- **Description**: Reset a user's password
- **Request Body**:
  ```json
  {
    "nim": "string (8 digits)",
    "newPassword": "string (min 8 chars)"
  }
  ```
- **Response**:
  ```json
  {
    "message": "User dengan nim <nim> successfully updated!"
  }
  ```

---

## Role Endpoints

### Get User Role
- **GET** `/role/getRole`
- **Auth Required**: Yes
- **Description**: Get current user's role
- **Response**:
  ```json
  {
    "message": "Success",
    "data": "string (role)"
  }
  ```

---

## Barang (Item) Endpoints

### Get All Barang
- **GET** `/barang`
- **Auth Required**: No
- **Description**: Get all available items, newest first
- **Response**:
  ```json
  {
    "message": "Successfully get All barang!",
    "data": [
      {
        "idBarang": "string",
        "namaBarang": "string",
        "deskripsiBarang": "string"
      }
    ]
  }
  ```

### Add Barang
- **POST** `/barang/addBarang`
- **Auth Required**: Yes (Admin only)
- **Description**: Add a new item
- **Request Body**:
  ```json
  {
    "namaBarang": "string",
    "deskripsi": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully created barang!",
    "data": {
      "idBarang": "string",
      "namaBarang": "string",
      "deskripsiBarang": "string"
    }
  }
  ```

### Delete Barang
- **DELETE** `/barang/deleteBarang/:id`
- **Auth Required**: Yes (Admin only)
- **Description**: Delete an item
- **URL Parameters**:
  - `id`: Barang ID to delete
- **Response**:
  ```json
  {
    "message": "Barang <id> deleted!"
  }
  ```

---

## Ruang Lab (Lab Room) Endpoints

### Get All Lab Rooms
- **GET** `/ruangLab`
- **Auth Required**: No
- **Description**: Get all available lab rooms, newest first
- **Response**:
  ```json
  {
    "message": "Successfully retrieved all data lab.",
    "data": [
      {
        "idLab": "string",
        "ruanganLab": "string"
      }
    ]
  }
  ```

### Add Lab Room
- **POST** `/ruangLab/addLab`
- **Auth Required**: Yes (Admin only)
- **Description**: Add a new lab room
- **Request Body**:
  ```json
  {
    "ruanganLab": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully added ruanganLab",
    "data": {
      "idLab": "string",
      "ruanganLab": "string"
    }
  }
  ```

### Delete Lab Room
- **DELETE** `/ruangLab/deleteLab/:id`
- **Auth Required**: Yes (Admin only)
- **Description**: Delete a lab room
- **URL Parameters**:
  - `id`: Lab room ID to delete
- **Response**:
  ```json
  {
    "message": "Successfully deleted <id>."
  }
  ```

---

## Data Lab (Lab Inventory) Endpoints

### Get Lab Inventory
- **GET** `/datalab/getDataLab/:idLab`
- **Auth Required**: No
- **Description**: Get inventory for a specific lab, newest first
- **URL Parameters**:
  - `idLab`: Lab ID
- **Response**:
  ```json
  {
    "message": "Get all data successfully!",
    "data": [
      {
        "idBarang": "string",
        "jumlahNormal": "number",
        "jumlahRusak": "number",
        "jumlah": "number (available quantity)",
        "barangModel": {
          "namaBarang": "string"
        }
      }
    ]
  }
  ```

### Add Item to Lab
- **POST** `/datalab/addDataLab`
- **Auth Required**: Yes (Admin only)
- **Description**: Add an item to a lab
- **Request Body**:
  ```json
  {
    "idBarang": "string",
    "idLab": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully add <idBarang> to <idLab>!",
    "data": {
      "idDataLab": "string",
      "idLab": "string",
      "idBarang": "string",
      "jumlahNormal": 0,
      "jumlahRusak": 0
    }
  }
  ```

### Update Lab Inventory
- **PUT** `/datalab/updateDataLab/:idLab`
- **Auth Required**: Yes (Admin only)
- **Description**: Update quantities for items in a lab
- **URL Parameters**:
  - `idLab`: Lab ID
- **Request Body**:
  ```json
  [
    {
      "idBarang": "string",
      "jumlahNormal": "number",
      "jumlahRusak": "number"
    }
  ]
  ```
- **Response**:
  ```json
  {
    "message": "Successfully updated data"
  }
  ```

---

## Praktikum (Activity) Endpoints

### Add Activity Type
- **POST** `/praktikum/addTipePraktikum`
- **Auth Required**: Yes (Admin only)
- **Description**: Add a new activity type
- **Request Body**:
  ```json
  {
    "namaPraktikum": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully created praktikum!",
    "data": {
      "idPraktikum": "string",
      "namaPraktikum": "string",
      "butuhPerangkat": "boolean"
    }
  }
  ```
  Tipe baru dari endpoint ini memakai `butuhPerangkat = true`. Tipe tanpa perangkat (`PRTK00005`) ditambahkan lewat migration.

### Add Activity Data
- **POST** `/praktikum/addPraktikum/:idLab/:idPraktikum`
- **Auth Required**: Yes
- **Description**: Record an activity session. The record is created as `pending`; lab stock (`datalab-table`) is **not** changed here. Stock is applied only when an admin approves the activity (see Change Activity Approval Status). `idKelasDosen` is required and is the only source of the academic period; `idDosen` and `idKelas` are derived from that row and only accepted if they match it.
- **Content-Type**: `multipart/form-data`
- **URL Parameters**:
  - `idLab`: Lab ID
  - `idPraktikum`: Activity type ID
- **Form Data**:
  ```json
  {
    "tanggal": "date",
    "idKelasDosen": "number (wajib)",
    "idDosen": "string (opsional, harus cocok dengan idKelasDosen)",
    "idKelas": "string (opsional, harus cocok dengan idKelasDosen)",
    "pertemuan": "number (1-16, wajib)",
    "waktu": "string",
    "tindakLanjut": "string",
    "photoPraktikum": "file (image)",
    "dataAlat": "JSON string (array of objects)"
  }
  ```
  `dataAlat` wajib untuk tipe praktikum dengan `butuhPerangkat = true` (semua tipe lama). Untuk tipe dengan `butuhPerangkat = false` seperti `PRTK00005` (Pertemuan Biasa), `dataAlat` boleh kosong atau tidak dikirim; server tidak membuat baris `historydetail-table`.

  Example for dataAlat:
  ```json
  [
    {
      "idBarang": "string",
      "jumlahAkhir": "number",
      "catatan": "string"
    }
  ]
  ```
- **Response**:
  ```json
  {
    "message": "Successfully added history",
    "history": {
      "idHistory": "string",
      "idUser": "string",
      "idPraktikum": "string",
      "idLab": "string",
      "idDosen": "string",
      "idKelas": "string",
      "idKelasDosen": "number",
      "pertemuan": "number",
      "status_approval": "pending | approved | rejected",
      "approvedBy": "string | null",
      "approvedAt": "date | null",
      "tanggal": "date",
      "waktu": "string",
      "tindakLanjut": "string",
      "ttd": "string (URL to photo)"
    },
    "historyDetail": [
      {
        "idHistory": "string",
        "idDataLab": "string",
        "jumlahAwal": "number",
        "jumlahAkhir": "number",
        "jumlahRusak": "number",
        "isResolved": "boolean",
        "catatan": "string"
      }
    ]
  }
  ```

### Get Approval List
- **GET** `/praktikum/getApprovalList?status=pending`
- **Auth Required**: Yes (role `ADM`)
- **Description**: Get activity records across all activity types for the admin approval screen, newest first. An empty list returns `200` with `data: []`.
- **Query Parameters**:
  - `status` (optional): `pending` | `approved` | `rejected`. Omit to get all.
- **Response**:
  ```json
  {
    "message": "Approval list successfully get!",
    "data": [
      {
        "idHistory": "string",
        "idUser": "string",
        "idPraktikum": "string",
        "idLab": "string",
        "idDosen": "string",
        "idKelas": "string",
        "pertemuan": "number",
        "status_approval": "pending | approved | rejected",
        "rejectionReason": "string | null",
        "tanggal": "date",
        "waktu": "string",
        "tindakLanjut": "string",
        "ttd": "string",
        "userModel": { "nama": "string" },
        "dosenModel": { "namaDosen": "string" },
        "kelasModel": { "namaKelas": "string" },
        "tipePraktikumModel": { "namaPraktikum": "string" }
      }
    ]
  }
  ```
- **Errors**:
  - `400` — `status` is not `pending`/`approved`/`rejected`
  - `403` — caller is not an admin

### Change Activity Approval Status
- **PUT** `/praktikum/changeStatusApproval/:idHistory`
- **Auth Required**: Yes (role `ADM`)
- **Description**: Approve or reject an activity that is still `pending`. A decided activity cannot be changed again. On `approved`, each detail's `jumlahRusak` is added to the matching `datalab-table` row; on `rejected`, stock is left untouched and `rejectionReason` is **required** (max 1000 characters). The reason is stored on the activity and returned by the activity history/approval endpoints so the assistant who created the report can see why it was rejected. Approval also stamps `approvedBy` (admin from the token) and `approvedAt`, clears `rejectionReason`, and creates the BAP entry implicitly: an assistant may only have **one** approved report per kelas-dosen per pertemuan.
- **URL Parameters**:
  - `idHistory`: History record ID
- **Body**:
  ```json
  {
    "status_approval": "rejected",
    "rejectionReason": "Foto ttd tidak terbaca, mohon unggah ulang."
  }
  ```
  Allowed `status_approval` values: `approved`, `rejected`. `rejectionReason` is required when rejecting and ignored when approving.
- **Response**:
  ```json
  {
    "message": "Status approval berhasil diubah.",
    "data": {
      "idHistory": "string",
      "idUser": "string",
      "idPraktikum": "string",
      "idLab": "string",
      "idDosen": "string",
      "idKelas": "string",
      "pertemuan": "number",
      "status_approval": "approved | rejected",
      "rejectionReason": "string | null",
      "tanggal": "date",
      "waktu": "string",
      "tindakLanjut": "string",
      "ttd": "string"
    }
  }
  ```
- **Errors**:
  - `400` — `status_approval` is not `approved`/`rejected`, or `rejectionReason` is missing/blank on reject, or longer than 1000 characters
  - `403` — caller is not an admin
  - `404` — `idHistory` not found
  - `409` — activity already processed, BAP for this pertemuan was already approved for the same assistant, or (on approve) current lab stock is insufficient for the recorded damage

### Get My Activity Histories
- **GET** `/praktikum/getMyHistories`
- **Auth Required**: Yes
- **Description**: All activity reports created by the caller (from the token), newest first, limited to 200. Used by the assistant "Pelaporan Saya" menu: shows pending, approved, and rejected reports together, including `rejectionReason` for rejected ones.
- **Response**:
  ```json
  {
    "message": "My histories successfully get!",
    "data": [
      {
        "idHistory": "string",
        "idUser": "string",
        "idPraktikum": "string",
        "idLab": "string",
        "idDosen": "string",
        "idKelas": "string",
        "pertemuan": "number",
        "status_approval": "pending | approved | rejected",
        "rejectionReason": "string | null",
        "approvedBy": "string | null",
        "approvedAt": "date | null",
        "tanggal": "date",
        "waktu": "string",
        "tindakLanjut": "string",
        "ttd": "string | null",
        "userModel": { "nama": "string" },
        "dosenModel": { "namaDosen": "string" },
        "kelasModel": { "namaKelas": "string" },
        "tipePraktikumModel": { "namaPraktikum": "string" }
      }
    ]
  }
  ```
- **Errors**:
  - `403` — token missing or invalid
  - `500` — server error

### Get Activity History
- **GET** `/praktikum/getPraktikumHistory/:idPraktikum`
- **Auth Required**: No
- **Description**: Get all activity records for a specific activity type, newest first (limited to 200)
- **URL Parameters**:
  - `idPraktikum`: Activity type ID
- **Response**:
  ```json
  {
    "message": "Histories successfully get!",
    "data": [
      {
        "idHistory": "string",
        "idUser": "string",
        "idPraktikum": "string",
        "idLab": "string",
        "idDosen": "string",
        "idKelas": "string",
        "pertemuan": "number",
        "status_approval": "pending | approved | rejected",
        "rejectionReason": "string | null",
        "tanggal": "date",
        "waktu": "string",
        "tindakLanjut": "string",
        "ttd": "string (URL to photo)",
        "userModel": {
          "nama": "string"
        },
        "dosenModel": {
          "namaDosen": "string"
        },
        "kelasModel": {
          "namaKelas": "string"
        }
      }
    ]
  }
  ```

### Get Activity Detail
- **GET** `/praktikum/getDetailHistory/:idHistory`
- **Auth Required**: No
- **Description**: Get detailed information about a specific activity record
- **URL Parameters**:
  - `idHistory`: History record ID
- **Response**:
  ```json
  {
    "message": "Histories successfully get!",
    "data": [
      {
        "idHistory": "string",
        "jumlahAwal": "number",
        "jumlahAkhir": "number",
        "jumlahRusak": "number",
        "dataLabModel": {
          "idDataLab": "string",
          "barangModel": {
            "namaBarang": "string"
          }
        }
      }
    ],
    "history": {
      "idHistory": "string",
      "status_approval": "pending | approved | rejected",
      "rejectionReason": "string | null",
      "approvedBy": "string | null",
      "approvedAt": "date | null"
    }
  }
  ```
  `history.rejectionReason` berisi alasan dari admin saat laporan ditolak; `null` saat `pending`/`approved`.

### Get Activities by Date Range
- **GET** `/praktikum/viewPraktikum`
- **Auth Required**: No
- **Description**: Get activities within a date range, newest first
- **Query Parameters**:
  - `idPraktikum` (optional): Activity type ID
  - `tanggalMulai`: Start date
  - `tanggalAkhir`: End date
- **Response**:
  ```json
  {
    "message": "Successfully get all praktikum by date!",
    "data": [
      {
        "idHistory": "string",
        "idUser": "string",
        "idPraktikum": "string",
        "idLab": "string",
        "idDosen": "string",
        "idKelas": "string",
        "pertemuan": "number",
        "status_approval": "pending | approved | rejected",
        "rejectionReason": "string | null",
        "tanggal": "date",
        "waktu": "string",
        "tindakLanjut": "string",
        "ttd": "string"
      }
    ]
  }
  ```

### Get Problem Reports
- **GET** `/praktikum/viewProblem`
- **Auth Required**: No
- **Description**: Get all unresolved equipment problems from **approved** activities only (`pending`/`rejected` are excluded), newest first
- **Response**:
  ```json
  {
    "message": "Successfully get all report!",
    "data": [
      {
        "idHistoryDetail": "string",
        "idHistory": "string",
        "idDataLab": "string",
        "jumlahAwal": "number",
        "jumlahAkhir": "number",
        "jumlahRusak": "number",
        "isResolved": "boolean",
        "catatan": "string"
      }
    ]
  }
  ```

---

## Absensi (Attendance) Endpoints

### Isi Absensi
- **POST** `/absen`
- **Auth Required**: Yes (Assistant only)
- **Description**: Mencatat absensi harian. Satu user hanya dapat absen sekali per hari (zona waktu WIB). `deskripsi` wajib diisi: kegiatan jika `Hadir`, alasan jika `Tidak Hadir`.
- **Request Body**:
  ```json
  {
    "status": "Hadir",
    "deskripsi": "Merapikan lab R.609 dan mengecek alat praktikum"
  }
  ```
  Nilai `status` hanya `Hadir` atau `Tidak Hadir`.
- **Response**:
  ```json
  {
    "message": "Absen berhasil dicatat.",
    "data": {
      "idAbsen": "number",
      "idUser": "string",
      "nama": "string",
      "status": "Hadir",
      "deskripsi": "string",
      "tanggalAbsen": "YYYY-MM-DD",
      "waktuAbsen": "ISO-8601"
    }
  }
  ```
- **Errors**:
  - `400` status tidak valid atau deskripsi kosong/lebih dari 255 karakter.
  - `403` bukan Assistant.
  - `404` user tidak ditemukan.
  - `409` sudah absen pada hari yang sama.

### Get Rekap Absensi Sendiri
- **GET** `/absen/me?bulan=12&tahun=2026`
- **Auth Required**: Yes (Assistant only)
- **Description**: Mengambil rekap absensi milik sendiri untuk satu bulan, terbaru dulu. Jika `bulan` dan `tahun` tidak diisi, memakai bulan berjalan WIB. Jika hanya salah satu diisi, mengembalikan `400`.
- **Response**:
  ```json
  {
    "message": "Rekap absensi berhasil diambil.",
    "periode": { "bulan": 12, "tahun": 2026 },
    "data": [
      {
        "idAbsen": "number",
        "status": "Hadir",
        "deskripsi": "string",
        "tanggalAbsen": "YYYY-MM-DD",
        "waktuAbsen": "ISO-8601"
      }
    ]
  }
  ```
  Bulan tanpa data tetap mengembalikan `200` dengan `data: []`.

### Get Rekap Absensi Seluruh Assistant
- **GET** `/absen?bulan=12&tahun=2026`
- **Auth Required**: Yes (Admin only)
- **Description**: Mengambil seluruh record absensi assistant pada satu bulan, terbaru dulu. Hanya baris yang ada yang ditampilkan (hari tanpa record tidak dibuat otomatis).
- **Response**:
  ```json
  {
    "message": "Rekap absensi seluruh assistant berhasil diambil.",
    "periode": { "bulan": 12, "tahun": 2026 },
    "data": [
      {
        "idAbsen": "number",
        "idUser": "string",
        "nama": "string",
        "nim": "string",
        "status": "Tidak Hadir",
        "deskripsi": "string",
        "tanggalAbsen": "YYYY-MM-DD",
        "waktuAbsen": "ISO-8601"
      }
    ]
  }
  ```

### Export Rekap Absensi ke Excel (Admin)
- **GET** `/absen/export`
- **Auth Required**: Yes (role `ADM` only)
- **Description**: Mengunduh file Excel (`.xlsx`) rekap absensi seluruh asisten. Mendukung periode **bulanan** (default), **mingguan**, dan **tahunan** lewat query `jenisPeriode`.
- **Query**:
  - `jenisPeriode` (opsional): `bulanan` (default), `mingguan`, atau `tahunan` (case-insensitive).
  - Jika `jenisPeriode=bulanan` (atau `jenisPeriode` tidak dikirim): `bulan` (1–12) & `tahun` (2020–2100). Jika keduanya kosong, default bulan berjalan WIB. Jika hanya salah satu diisi → `400`. Nama file tetap `rekap-absensi-YYYY-MM.xlsx`.
  - Jika `jenisPeriode=mingguan`: `tanggal` (`YYYY-MM-DD`, opsional — tanggal apa saja dalam minggu target; default hari ini WIB). Server menormalkan ke **Senin–Minggu** pada minggu tersebut; hari kerja yang dihitung tetap Senin–Jumat (5 hari), sehingga minggu yang melintasi batas bulan/tahun tetap ditangani benar. Nama file `rekap-absensi-mingguan-YYYY-MM-DD-sd-YYYY-MM-DD.xlsx`.
  - Jika `jenisPeriode=tahunan`: `tahun` (2020–2100, opsional — default tahun berjalan WIB). Nama file `rekap-absensi-tahunan-YYYY.xlsx`.
  - Nilai `jenisPeriode` selain tiga pilihan di atas → `400`.
- **Aturan hitung**:
  - Hari kerja hanya **Senin–Jumat** (zona waktu WIB). Sabtu & Minggu tidak dihitung; hari libur nasional tidak dikecualikan.
  - `Hadir` dan `Tidak Hadir` dihitung dari record dengan status tersebut pada hari kerja.
  - `Tidak Diisi` = hari kerja dalam periode yang tidak memiliki record absen untuk asisten tersebut. Berlaku `Hadir + Tidak Hadir + Tidak Diisi = Total Hari Kerja`.
  - Record absen pada Sabtu/Minggu **tidak** masuk hitungan hari kerja, tetapi tetap muncul di sheet `Data Absen` (kategori `Akhir Pekan`).
  - Populasi baris Ringkasan: user `idRole = 'AST'` dengan `status = 'ACTIVE'`, ditambah user `AST` berstatus lain yang memiliki record absen pada periode tersebut.
- **Response** (`200 OK`):
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="..."`
  - Isi workbook:
    - **Bulanan / Mingguan** (3 sheet):
      1. `Ringkasan` — tabel per asisten (`Hadir`, `Tidak Hadir`, `Tidak Diisi`, `% Hadir`, `Absen Akhir Pekan`, `Status Ringkas`) + baris `TOTAL`.
      2. `Matriks Harian` — kode `H` (Hadir), `TH` (Tidak Hadir), `-` (Tidak Diisi) per tanggal kerja + total per orang.
      3. `Data Absen` — seluruh record absen yang benar-benar ada pada periode (termasuk akhir pekan).
    - **Tahunan** (14 sheet, tanpa matriks 261 kolom tanggal):
      1. `Ringkasan` — kolom `Jan`–`Des` berisi **jumlah Hadir per bulan** ditambah total `Total Hari Kerja`, `Hadir`, `Tidak Hadir`, `Tidak Diisi`, `% Hadir`, `Absen Akhir Pekan`, dan baris `TOTAL`.
      2. 12 tab bulan `Jan`–`Des` — matriks harian `H`/`TH`/`-` per tanggal kerja untuk masing-masing bulan (total di kolom kanan juga per bulan tersebut).
      3. `Data Absen` — seluruh record absen setahun.
- **Errors**:
  - `400` — parameter periode tidak valid.
  - `403` — tanpa token / token invalid, atau role bukan `ADM`.
  - `500` — error saat query database atau generate workbook.
- **Catatan frontend**: karena membutuhkan header `Authorization: Bearer <token>`, unduh memakai `fetch`/`axios` dengan `responseType: 'blob'`, lalu simpan lewat `URL.createObjectURL(blob)`. Jangan mengirim token lewat URL.

### Detail Checklist Absensi 1 Asisten per Bulan
- **GET** `/absen/detail/:idUser?bulan=12&tahun=2026`
- **Auth Required**: Yes
- **Role & akses**:
  - `ADM` dapat memilih asisten siapa saja lewat `:idUser`.
  - `AST` **hanya boleh** mengakses `:idUser` miliknya sendiri (sama dengan `req.user.idUser` dari token); jika meminta milik asisten lain → `403`. (`GET /absen/me` lama tetap tersedia seperti sebelumnya.)
- **Query**: `bulan` & `tahun` (aturan sama dengan rekap bulanan; default bulan berjalan WIB jika keduanya kosong).
- **Aturan**: `hari` berisi **semua tanggal kalender dalam bulan** (1 sampai 28/30/31) lengkap dengan simbol ceklis, sehingga mudah divisualkan sebagai checklist oleh frontend. Hitungan `ringkasan` tetap hanya dari hari kerja Senin–Jumat (`adalahHariKerja: true`).
- **Response** (`200`):
  ```json
  {
    "message": "Detail absensi asisten berhasil diambil.",
    "data": {
      "asisten": { "idUser": "USR00002", "nama": "Assistant", "nim": "87654321" },
      "periode": { "bulan": 12, "tahun": 2026, "awal": "2026-12-01", "akhirExclusive": "2027-01-01" },
      "ringkasan": {
        "totalHariKerja": 23,
        "jumlahHadir": 8,
        "jumlahTidakHadir": 1,
        "jumlahTidakDiisi": 14,
        "jumlahAkhirPekan": 1,
        "persentaseHadir": 0.34782608695652173
      },
      "hari": [
        {
          "tanggal": "2026-12-13",
          "hari": "Minggu",
          "adalahHariKerja": false,
          "status": "Akhir Pekan",
          "simbol": "✓",
          "kode": "-",
          "jamAbsenWib": "09:12",
          "keterangan": "Akhir pekan (tidak dihitung) • Hadir: Piket lab",
          "absen": { "status": "Hadir", "deskripsi": "Piket lab", "waktuAbsen": "2026-12-13T02:12:00.000Z" }
        },
        {
          "tanggal": "2026-12-14",
          "hari": "Senin",
          "adalahHariKerja": true,
          "status": "Hadir",
          "simbol": "✓",
          "kode": "H",
          "jamAbsenWib": "08:05",
          "keterangan": "Merapikan lab R.609",
          "absen": { "status": "Hadir", "deskripsi": "Merapikan lab R.609", "waktuAbsen": "2026-12-14T01:05:00.000Z" }
        }
      ]
    }
  }
  ```
  - `simbol`: `✓` (Hadir), `✗` (Tidak Hadir), `-` (Tidak Diisi / akhir pekan tanpa record). Pada akhir pekan dengan record, `simbol` mengikuti status record dan `status` tetap `"Akhir Pekan"` agar jelas tidak dihitung ke ringkasan.
  - `kode`: `H` / `TH` / `-` (praktis untuk pewarnaan matriks frontend).
- **Errors**:
  - `400` — `bulan`/`tahun` tidak valid, atau `idUser` yang dipilih adalah user non-asisten (`User yang dipilih bukan Assistant!`).
  - `403` — tanpa token / token invalid, atau `AST` mengakses `:idUser` milik orang lain.
  - `404` — `idUser` tidak ditemukan di database.

### Export Checklist Absensi 1 Asisten per Bulan ke Excel
- **GET** `/absen/export/:idUser?bulan=12&tahun=2026`
- **Auth Required**: Yes
- **Role & akses**: sama persis dengan `GET /absen/detail/:idUser` (`ADM` bebas memilih asisten; `AST` hanya boleh `:idUser` milik sendiri, selain itu `403`).
- **Response** (`200 OK`):
  - `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`
  - `Content-Disposition: attachment; filename="detail-absensi-<idUser>-<YYYY>-<MM>.xlsx"`
  - Workbook 1 sheet `Checklist Bulanan` (siap cetak 1 halaman **A4 portrait**):
    - Blok identitas (Nama Asisten, NIM, Periode + jumlah hari kerja).
    - Strip ringkasan berwarna (`Hadir`, `Tidak Hadir`, `Tidak Diisi`) dan `% Hadir` hari kerja.
    - Tabel seluruh tanggal 1 sampai akhir bulan dengan kolom `Tanggal`, `Hari`, `Ceklis` (`✓` hijau / `✗` merah muda / `-` kuning), `Status`, `Jam Absen (WIB)`, dan `Keterangan / Deskripsi`. Baris Sabtu/Minggu diberi latar abu-abu.
- **Errors**: sama dengan `GET /absen/detail/:idUser` (`400`, `403`, `404`).

---

## BAP (Payroll Report) Endpoints

BAP uses approved activity reports as its only source: a report with `status_approval = 'approved'` and a non-null `idKelasDosen` counts as one BAP. Legacy approved reports without `idKelasDosen` are treated as archives and never counted. All endpoints require a valid token: role `ADM` sees every assistant, role `AST` only sees their own rows.

### Get BAP Periods
- **GET** `/bap/periode`
- **Auth Required**: Yes (role `ADM` or `AST`)
- **Description**: Distinct academic periods from `kelasdosen-table` for the period filter, newest year first.
- **Response**:
  ```json
  {
    "message": "Daftar periode berhasil diambil.",
    "data": [
      { "tahunAjar": 2026, "tahunSelesai": 2027, "semester": "Ganjil" }
    ]
  }
  ```

### Get BAP Recap
- **GET** `/bap/rekap?tahunAjar=2026&semester=Ganjil&pertemuan=3`
- **Auth Required**: Yes (role `ADM` or `AST`)
- **Description**: Number of BAPs per assistant for one period. `ADM` sees all assistants; `AST` receives only their own row. `pertemuan` narrows the recap to a single meeting; omit it for the whole period.
- **Query Parameters**:
  - `tahunAjar` (required): 4-digit year.
  - `semester` (required): `Ganjil` | `Genap`.
  - `pertemuan` (optional): integer 1-16.
- **Response**:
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
          }
        ]
      }
    ]
  }
  ```
- Empty period returns `200` with `data: []` and `ringkasan` of zero.
- **Errors**:
  - `400` — missing/invalid `tahunAjar`, `semester`, or `pertemuan`
  - `403` — caller is not authenticated

### Get BAP Detail
- **GET** `/bap/detail?idUser=USR00002&tahunAjar=2026&semester=Ganjil&pertemuan=3`
- **Auth Required**: Yes (role `ADM` or `AST`)
- **Description**: Per-report proof behind the recap, for auditing before payment, newest first. Role `AST` is always scoped to their own `idUser`; a supplied `idUser` query is ignored.
- **Query Parameters**:
  - `tahunAjar` (required): 4-digit year.
  - `semester` (required): `Ganjil` | `Genap`.
  - `idUser` (optional, `ADM` only): restrict to one assistant.
  - `pertemuan` (optional): integer 1-16.
- **Response**:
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
        "approvedBy": "USR00001",
        "approvedByName": "Administrator"
      }
    ]
  }
  ```
- **Errors**:
  - `400` — missing/invalid `tahunAjar`, `semester`, or `pertemuan`
  - `403` — caller is not authenticated

## Dosen (Lecturer) Endpoints

### Get All Lecturers
- **GET** `/dosen`
- **Auth Required**: No
- **Description**: Get all registered lecturers, newest first
- **Response**:
  ```json
  {
    "message": "Successfully get All Dosen",
    "data": [
      {
        "idDosen": "string",
        "namaDosen": "string"
      }
    ]
  }
  ```

### Add Lecturer
- **POST** `/dosen/addDosen`
- **Auth Required**: Yes (Admin only)
- **Description**: Add a new lecturer
- **Request Body**:
  ```json
  {
    "namaDosen": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully created dosen",
    "data": {
      "idDosen": "string",
      "namaDosen": "string"
    }
  }
  ```

### Delete Lecturer
- **DELETE** `/dosen/deleteDosen/:idDosen`
- **Auth Required**: Yes (Admin only)
- **Description**: Delete a lecturer
- **URL Parameters**:
  - `idDosen`: Lecturer ID to delete
- **Response**:
  ```json
  {
    "message": "Successfully deleted dosen!",
    "data": "number (rows affected)"
  }
  ```

---

## Kelas (Class) Endpoints

### Get All Classes
- **GET** `/kelas`
- **Auth Required**: Yes (Admin only)
- **Description**: Get all registered classes, newest first
- **Response**:
  ```json
  {
    "message": "Successfully get All Dosen",
    "data": [
      {
        "idKelas": "string",
        "namaKelas": "string"
      }
    ]
  }
  ```

### Add Class
- **POST** `/kelas/addKelas`
- **Auth Required**: Yes (Admin only)
- **Description**: Add a new class
- **Request Body**:
  ```json
  {
    "namaKelas": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Successfully created kelas!",
    "data": {
      "idKelas": "string",
      "namaKelas": "string"
    }
  }
  ```

### Bulk Add Classes from CSV
- **POST** `/kelas/bulkAdd`
- **Auth Required**: Yes (Admin only)
- **Description**: Add multiple classes from a CSV file
- **Content-Type**: `multipart/form-data`
- **Form Data**:
  ```json
  {
    "file": "CSV file with namaKelas column"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Import data selesai diproses.",
    "total": "number",
    "ok": "number",
    "fail": "number",
    "errors": [
      {
        "line": "number",
        "name": "string",
        "message": "string",
        "error": "string"
      }
    ]
  }
  ```

### Delete Class
- **DELETE** `/kelas/deleteKelas/:idKelas`
- **Auth Required**: Yes (Admin only)
- **Description**: Delete a class
- **URL Parameters**:
  - `idKelas`: Class ID to delete
- **Response**:
  ```json
  {
    "message": "Successfully deleted dosen!",
    "data": "number (rows affected)"
  }
  ```

---

## Kelas Dosen (Lecturer-Class Assignment) Endpoints

### Get All Lecturer-Class Assignments
- **GET** `/dosenKelas`
- **Auth Required**: Yes (Admin only)
- **Description**: Get all lecturer-class assignments, newest first
- **Response**:
  ```json
  {
    "message": "Get all data kelas successfully!",
    "data": [
      {
        "idKelasDosen": "string",
        "idDosen": "string",
        "idKelas": "string",
        "tahunAjar": "number",
        "tahunSelesai": "number",
        "semester": "string"
      }
    ]
  }
  ```

### Get Classes for a Lecturer
- **GET** `/dosenKelas/getKelas`
- **Auth Required**: No
- **Description**: Get classes assigned to a specific lecturer, newest first
- **Query Parameters**:
  - `namaDosen`: Lecturer name
  - `tahunAjar`: Academic year
  - `semester`: Semester
- **Response**:
  ```json
  {
    "message": "Get kelas by dosen successfully!",
    "data": [
      {
        "idKelasDosen": "number",
        "idKelas": "string",
        "namaKelas": "string"
      }
    ]
  }
  ```
- `idKelasDosen` identifies the class-dosen row for the academic period and is required when creating an activity report.

### Assign Lecturer to Class
- **POST** `/dosenKelas/addKelasDosen`
- **Auth Required**: Yes (Admin only)
- **Description**: Assign a lecturer to a class
- **Request Body**:
  ```json
  {
    "idDosen": "string",
    "idKelas": "string",
    "tahunAjar": "number",
    "semester": "string"
  }
  ```
- **Response**:
  ```json
  {
    "message": "Kelas dosen added successfully",
    "data": {
      "idDosen": "string",
      "idKelas": "string",
      "tahunAjar": "number",
      "tahunSelesai": "number",
      "semester": "string"
    }
  }
  ```

### Delete Lecturer-Class Assignment
- **DELETE** `/dosenKelas/deleteKelasDosen/:id`
- **Auth Required**: Yes (Admin only)
- **Description**: Remove a lecturer-class assignment
- **URL Parameters**:
  - `id`: Assignment ID to delete
- **Response**:
  ```json
  {
    "message": "Kelas deleted successfully",
    "data": "number (rows affected)"
  }
  ```

---

## Jadwal Asisten Endpoints

### Get Active Assistant Schedule Image
- **GET** `/jadwalAsisten`
- **Auth Required**: Yes (`AST` and `ADM`)
- **Description**: Get the latest uploaded assistant schedule image. Returns `data: null` (HTTP `200`) if no schedule has been uploaded yet so the FE can show an empty state. The image file itself is served statically from `/uploads/jadwal/...` (no auth header needed by `<img>`), and each upload generates a unique filename so the URL changes when the schedule is replaced.
- **Response (has schedule)**:
  ```json
  {
    "message": "Jadwal asisten berhasil diambil",
    "data": {
      "idJadwal": 1,
      "gambar": "uploads/jadwal/uuid-file.png",
      "imageUrl": "http://localhost:3000/uploads/jadwal/uuid-file.png",
      "uploadedAt": "date",
      "uploader": {
        "idUser": "string",
        "nama": "string"
      }
    }
  }
  ```
  `uploader` can be `null` if the uploading user account has been deleted.
- **Response (no schedule yet)**:
  ```json
  {
    "message": "Jadwal asisten belum tersedia",
    "data": null
  }
  ```

### Upload Assistant Schedule Image
- **POST** `/jadwalAsisten`
- **Auth Required**: Yes (Admin only — `ADM`)
- **Description**: Upload a new schedule image. Creates a new row in `jadwal-asisten-table`; the newest row becomes the active schedule returned by `GET /jadwalAsisten`. Older rows/files are kept (no `isActive` flag needed). Token and role checks run before multer, so unauthorized requests never write files to disk.
- **Content-Type**: `multipart/form-data`
- **Form Data**:
  ```json
  {
    "gambar": "file (image: JPG, PNG, or WEBP; max 5 MB)"
  }
  ```
- **Response**: `201 Created` — same `data` structure as `GET /jadwalAsisten` (the newly created schedule).
  ```json
  {
    "message": "Jadwal asisten berhasil diupload",
    "data": {
      "idJadwal": 2,
      "gambar": "uploads/jadwal/uuid-file-baru.jpg",
      "imageUrl": "http://localhost:3000/uploads/jadwal/uuid-file-baru.jpg",
      "uploadedAt": "date",
      "uploader": {
        "idUser": "string",
        "nama": "string"
      }
    }
  }
  ```
- **Error Responses**:
  - `400 Bad Request`: Missing `gambar` field, non-image mimetype (only JPG/PNG/WEBP allowed), file > 5 MB, or more than 1 file.
  - `403 Forbidden`: Missing/invalid token, or non-`ADM` role.

---

## Health Check Endpoint

### Health Check
- **GET** `/health`
- **Auth Required**: No
- **Description**: Check if the server is running
- **Response**:
  ```json
  {
    "status": "OK",
    "timestamp": "number",
    "uptime": "number"
  }
  ```

---

## Home Endpoint

### Home
- **GET** `/`
- **Auth Required**: No
- **Description**: Home page
- **Response**: `Hello World!`

---

## Error Responses

Common error responses:
- `400 Bad Request`: Invalid input data
- `401 Unauthorized`: Invalid credentials
- `403 Forbidden`: Insufficient permissions
- `404 Not Found`: Resource not found
- `409 Conflict`: Duplicate resource
- `500 Internal Server Error`: Server error