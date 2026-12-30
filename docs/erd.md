# ERD — backend-si-hardware

Sumber: `src/models/*.js` (Sequelize). Nama entity di diagram = nama tabel fisik (`tableName`), relasi mengikuti `static associate()`.

```mermaid
erDiagram
    ROLE_TABLE ||--o{ USER_TABLE : "dimiliki oleh"
    USER_TABLE ||--o{ ABSEN_TABLE : "mencatat"
    USER_TABLE ||--o{ JADWALASISTEN_TABLE : "mengupload"
    USER_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "membuat"
    TIPEPRAKTIKUM_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "jenis"
    RUANGLAB_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "dilaksanakan di"
    DOSEN_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "mengampu"
    KELAS_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "kelas"
    KELASDOSEN_TABLE ||--o{ HISTORYKEGIATAN_TABLE : "periode"
    HISTORYKEGIATAN_TABLE ||--o{ HISTORYDETAIL_TABLE : "memiliki detail"
    DATALAB_TABLE ||--o{ HISTORYDETAIL_TABLE : "dirujuk"
    BARANG_TABLE ||--o{ DATALAB_TABLE : "jenis barang"
    RUANGLAB_TABLE ||--o{ DATALAB_TABLE : "berada di"
    DOSEN_TABLE ||--o{ KELASDOSEN_TABLE : "mengajar"
    KELAS_TABLE ||--o{ KELASDOSEN_TABLE : "diikuti"

    ROLE_TABLE {
        string idRole PK
        string roleName
        date createdAt
        date updatedAt
    }

    USER_TABLE {
        string idUser PK
        string idRole FK
        string email UK
        string nama
        string nim UK
        string password
        string authProvider
        string googleSub UK
        enum status "PENDING | ACTIVE | REJECTED | DISABLED"
        date rejectedAt
        string rejectedById FK
        text rejectionReason
        date createdAt
        date updatedAt
    }

    ABSEN_TABLE {
        int idAbsen PK
        string idUser FK
        enum statusKehadiran "Hadir | Tidak Hadir"
        string deskripsi
        dateonly tanggalAbsen
        date waktuAbsen
        date createdAt
        date updatedAt
    }

    HISTORYKEGIATAN_TABLE {
        uuid idHistory PK
        string idUser FK
        string idPraktikum FK
        string idLab FK
        string idDosen FK
        string idKelas FK
        int idKelasDosen FK "nullable: data arsip"
        int pertemuan "1..16"
        enum status_approval "pending | approved | rejected"
        string approvedBy FK
        date approvedAt
        text rejectionReason "wajib saat rejected"
        dateonly tanggal
        time waktu
        string tindakLanjut
        string ttd
        date createdAt
        date updatedAt
    }

    HISTORYDETAIL_TABLE {
        int idHistoryDetail PK
        uuid idHistory FK
        string idDataLab FK
        int jumlahAwal
        int jumlahAkhir
        int jumlahRusak
        boolean isResolved
        string catatan
        date createdAt
        date updatedAt
    }

    DATALAB_TABLE {
        string idDataLab PK
        string idLab FK
        string idBarang FK
        int jumlahNormal
        int jumlahRusak
        date createdAt
        date updatedAt
    }

    BARANG_TABLE {
        string idBarang PK
        string namaBarang UK
        string deskripsiBarang
        date createdAt
        date updatedAt
    }

    RUANGLAB_TABLE {
        string idLab PK
        string ruanganLab
        date createdAt
        date updatedAt
    }

    DOSEN_TABLE {
        string idDosen PK
        string namaDosen
        date createdAt
        date updatedAt
    }

    KELAS_TABLE {
        string idKelas PK
        string namaKelas
        date createdAt
        date updatedAt
    }

    KELASDOSEN_TABLE {
        int idKelasDosen PK
        string idDosen FK
        string idKelas FK
        int tahunAjar
        int tahunSelesai
        enum semester "Ganjil | Genap"
        date createdAt
        date updatedAt
    }

    TIPEPRAKTIKUM_TABLE {
        string idPraktikum PK
        string namaPraktikum
        date createdAt
        date updatedAt
    }

    JADWALASISTEN_TABLE {
        int idJadwal PK
        string gambarPath
        string uploadedBy FK "nullable"
        date createdAt
        date updatedAt
    }
```

## Pemetaan model → tabel

| Model (`src/models`) | Tabel | Primary key |
| --- | --- | --- |
| `roleModel` | `role-table` | `idRole` (STRING) |
| `userModel` | `user-table` | `idUser` (STRING) |
| `absenModel` | `absen-table` | `idAbsen` (INTEGER, auto increment) |
| `historyKegiatanModel` | `historykegiatan-table` | `idHistory` (UUID v4) |
| `historyDetailModel` | `historydetail-table` | `idHistoryDetail` (INTEGER, auto increment) |
| `dataLabModel` | `datalab-table` | `idDataLab` (STRING) |
| `barangModel` | `barang-table` | `idBarang` (STRING) |
| `ruangLabModel` | `ruanglab-table` | `idLab` (STRING) |
| `dosenModel` | `dosen-table` | `idDosen` (STRING) |
| `kelasModel` | `kelas-table` | `idKelas` (STRING) |
| `kelasDosenModel` | `kelasdosen-table` | `idKelasDosen` (INTEGER, auto increment) |
| `tipePraktikumModel` | `tipepraktikum-table` | `idPraktikum` (STRING) |
| `jadwalAsistenModel` | `jadwal-asisten-table` | `idJadwal` (INTEGER, auto increment) |

## Catatan relasi

- Sebagian besar foreign key memakai `onDelete: CASCADE` dan `onUpdate: CASCADE`; pengecualian ada pada kolom baru `historykegiatan-table` (lihat catatan di bawah).
- `datalab-table` adalah penghubung many-to-many antara `ruanglab-table` dan `barang-table` (dengan atribut stok `jumlahNormal`/`jumlahRusak`).
- `kelasdosen-table` adalah penghubung many-to-many antara `dosen-table` dan `kelas-table` (dengan atribut periode/semester).
- `historydetail-table` menyimpan snapshot stok per barang pada satu kegiatan: `jumlahAwal`, `jumlahAkhir`, `jumlahRusak`.
- Relasi `HISTORYKEGIATAN_TABLE` → `USER_TABLE`, `TIPEPRAKTIKUM_TABLE`, `RUANGLAB_TABLE`, `DOSEN_TABLE`, `KELAS_TABLE` semuanya `NOT NULL` (satu kegiatan wajib lengkap).
- `historykegiatan-table.idKelasDosen` nullable: baris lama (arsip) tidak punya periode. FK memakai `ON DELETE RESTRICT` agar riwayat BAP tidak ikut terhapus saat assignment kelas-dosen dihapus.
- `historykegiatan-table.approvedBy` → `user-table` dengan `ON DELETE SET NULL`; diisi server saat approve.
- `userModel.nim` dan `googleSub` nullable, tetapi unik; `password` nullable untuk user hasil login Google (`authProvider`).
- `jadwal-asisten-table` menyimpan riwayat upload gambar jadwal asisten tanpa relasi ke periode/jadwal akademik. Jadwal aktif adalah baris terbaru (`createdAt`/`idJadwal` terbesar); `uploadedBy` memakai `ON DELETE SET NULL`. File gambar disimpan di `public/uploads/jadwal/` dan dilayani lewat `express.static`.
