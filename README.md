# Sistem Informasi Absensi Biometrik, HRIS & Payroll — PT Fastlog Era Mandiri

## 1. Ringkasan Eksekutif (Executive Summary)

### 1.1 Latar Belakang dan Tujuan Produk

**Absensi Fastlog** adalah platform **Human Resource Information System (HRIS), Absensi Biometrik, dan Penggajian (Payroll)** terpadu yang dikembangkan khusus untuk operasional **PT Fastlog Era Mandiri**.

Sistem ini dirancang untuk menggantikan pencatatan kehadiran manual dan perhitungan gaji berbasis spreadsheet menjadi ekosistem digital end-to-end yang mengintegrasikan mesin absensi biometrik **Fingerspot** secara real-time dengan modul penggajian, manajemen izin/lembur, evaluasi kedisiplinan (tindakan HR), serta portal mandiri karyawan (_Employee Self-Service / ESS_).

Produk ini memadukan dua portal utama dalam satu aplikasi Single Page Application (SPA) modern:

1. **Panel Administrasi (HRD, Finance & Manajemen)**: Mengelola perangkat biometrik Fingerspot, memantau kehadiran harian dan koreksi absensi, menyetujui pengajuan izin/cuti/lembur, mengonfigurasi aturan keterlambatan (_late rules_) dan lembur (_overtime rules_), menghitung payroll otomatis beserta cetak slip gaji PDF, mengekspor laporan rekapitulasi PDF/Excel, mengeksekusi tindakan kedisiplinan HR, serta mengatur hak akses berbasis peran (_Role-Based Access Control / RBAC_).
2. **Portal Karyawan (Employee Self-Service / ESS)**: Memungkinkan karyawan memantau ringkasan kehadiran pribadi, mengajukan izin/sakit/cuti/lembur secara daring, melacak riwayat dan status persetujuan pengajuan, menerima notifikasi, serta melihat dan mengunduh slip gaji bulanan dalam format PDF.

### 1.2 Identitas Aplikasi

- **Nama Produk**: Sistem Informasi Absensi Biometrik, HRIS & Payroll PT Fastlog Era Mandiri
- **Kode Repositori**: `absensi-fastlog`
- **Entitas Pemilik**: PT Fastlog Era Mandiri
- **Tahun Pengembangan**: 2026
- **Arsitektur**: Hybrid Laravel 13 REST API + React 19 Single Page Application (SPA)

---

## 2. Tumpukan Teknologi (Technology Stack)

### 2.1 Backend Architecture

- **Bahasa Pemrograman**: PHP 8.3+
- **Framework Utama**: Laravel 13.8
- **Basis Data**: MySQL / MariaDB (mendukung SQLite untuk pengujian lokal)
- **ORM**: Eloquent ORM dengan relasi terstruktur dan migrasi skema database
- **Otentikasi & Otorisasi**: Laravel Session-based Authentication, Bcrypt Password Hashing, Middleware `admin`, serta granular **RBAC Permission Middleware** (`permission:module.action`)
- **Generator Dokumen**: `barryvdh/laravel-dompdf` (ekspor Slip Gaji PDF, Laporan Rekap Absensi PDF, dan Laporan Detail Karyawan PDF) serta `EmployeeReportExcelService` (ekspor Excel)
- **Integrasi Perangkat**: `FingerspotService` & Webhook Real-Time untuk sinkronisasi log kehadiran dan data pengguna dari mesin/cloud Fingerspot
- **Testing & Code Quality**: PHPUnit 12, Laravel Pint, Laravel Pail

### 2.2 Frontend Architecture

- **Library UI**: React 19 (`react`, `react-dom`)
- **Routing SPA**: React Router DOM v7 (`react-router-dom`)
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`)
- **Asset Bundler**: Vite v8 (`laravel-vite-plugin`, `@vitejs/plugin-react`)
- **HTTP Client**: Axios v1.19 dengan proteksi CSRF dan interceptors sesi
- **Visualisasi Data**: ApexCharts v6.8 (`apexcharts`, `react-apexcharts`) untuk grafik tren kehadiran dan analitik dashboard
- **Ikon & Notifikasi UI**: Lucide React (`lucide-react`), SweetAlert2 (`sweetalert2`), dan Alpine.js v3
- **Utilitas Keamanan UI**: `antiSpamClick.js` untuk mencegah pengiriman ganda (_double submit_) pada aksi kritikal

### 2.3 Persyaratan Lingkungan Pengembangan

- PHP >= 8.3 (ekstensi: `pdo_mysql`, `mbstring`, `openssl`, `tokenizer`, `xml`, `ctype`, `json`, `bcmath`, `fileinfo`, `gd`)
- Composer >= 2.6
- Node.js >= 20.x dan NPM >= 10.x
- Web Server: Apache (XAMPP) atau Nginx
- Database Server: MySQL >= 8.0 / MariaDB >= 10.4

---

## 3. Arsitektur Perangkat Lunak (Software Architecture)

Aplikasi menerapkan arsitektur **Decoupled Monolith (Laravel API + React SPA)**. Seluruh rute antarmuka web diarahkan ke entry point `view('app')` yang memuat aplikasi React, sementara seluruh transaksi data diproses melalui endpoint JSON di `routes/web.php` yang dilindungi middleware autentikasi dan izin akses.

```
+-------------------------------------------------------------+
|                 Klien Web (Browser / SPA)                   |
|        React 19 + React Router 7 + Tailwind CSS v4          |
|   - Portal Admin (AdminLayout)  - Portal User (UserLayout)  |
+------------------------------+------------------------------+
                               |
                    Axios HTTP / JSON Requests
                               v
+-------------------------------------------------------------+
|              Laravel 13 Routing & Middleware                |
|  - guest / auth / admin                                     |
|  - permission:<modul>.<aksi> (Granular RBAC)                |
|  - Webhook Endpoint (Fingerspot Real-time Push)             |
+------------------------------+------------------------------+
                               |
                               v
+-------------------------------------------------------------+
|                    Controllers & Services                   |
|  Controllers: Attendance, Payroll, MasterPayroll, Device,   |
|    Employee, Permission, Report, Setting, Role, HakAkses,   |
|    MasterTindakan, EmployeeHrAction, Webhook, UserPermission|
|  Services:                                                  |
|    - FingerspotService        - LateCalculationService      |
|    - OvertimeCalculationService                             |
|    - AttendanceTimeWindowService                            |
|    - EmployeeReportExcelService                             |
+------------------------------+------------------------------+
                               |
                      Eloquent ORM / PDO
                               v
+-------------------------------------------------------------+
|                   Database MySQL / MariaDB                  |
|  users, roles, app_permissions, employees, devices,         |
|  attendance_logs, attendances, permissions, overtime_logs,  |
|  payrolls, salary_grades, salary_components, late_rules,    |
|  overtime_rule_categories, operational_schedules, holidays, |
|  master_tindakan, employee_hr_actions, system_settings      |
+-------------------------------------------------------------+
```

### 3.1 Domain Service Layer

Logika bisnis inti dipisahkan ke dalam `app/Services/` agar modular, mudah diuji, dan konsisten di seluruh controller:

1. **`FingerspotService`**: Menangani komunikasi API dengan cloud/perangkat Fingerspot (ping status mesin, tarik log kehadiran, sinkronisasi daftar pengguna/PIN).
2. **`AttendanceTimeWindowService`**: Menentukan jendela waktu validasi jam masuk (_check-in_), jam pulang (_check-out_), jadwal operasional harian, serta penanganan hari libur nasional.
3. **`LateCalculationService`**: Menghitung durasi keterlambatan karyawan dan mencocokkannya dengan kategori aturan keterlambatan bertingkat (_late rule tiers_) serta pengecualian (_exemption_).
4. **`OvertimeCalculationService`**: Menghitung durasi dan nominal lembur berdasarkan kategori lembur (_overtime rule categories_), tipe hari (hari kerja/libur), dan penguncian aturan.
5. **`EmployeeReportExcelService`**: Menyusun dan mengekspor laporan kehadiran detail per karyawan ke dalam format spreadsheet Excel.

---

## 4. Arsitektur Basis Data (ERD & Entitas Inti)

### 4.1 Diagram Hubungan Antar Entitas (Ringkasan)

```mermaid
erDiagram
    ROLES ||--o{ USERS : "memiliki peran"
    ROLES }o--o{ APP_PERMISSIONS : "hak akses role"
    USERS ||--o| EMPLOYEES : "terhubung akun"
    SALARY_GRADES ||--o{ EMPLOYEES : "golongan gaji"
    LATE_RULE_CATEGORIES ||--o{ LATE_RULE_TIERS : "tingkatan denda"
    LATE_RULE_CATEGORIES ||--o{ EMPLOYEES : "aturan terlambat"
    DEVICES ||--o{ ATTENDANCE_LOGS : "merekam scan"
    EMPLOYEES ||--o{ ATTENDANCE_LOGS : "log mentah"
    EMPLOYEES ||--o{ ATTENDANCES : "rekap harian"
    EMPLOYEES ||--o{ PERMISSIONS : "pengajuan izin/lembur"
    EMPLOYEES ||--o{ OVERTIME_LOGS : "catatan lembur"
    EMPLOYEES ||--o{ PAYROLLS : "slip gaji bulanan"
    EMPLOYEES ||--o{ EMPLOYEE_SALARY_COMPONENTS : "komponen khusus"
    SALARY_COMPONENTS ||--o{ EMPLOYEE_SALARY_COMPONENTS : "referensi komponen"
    MASTER_TINDAKAN ||--o{ EMPLOYEE_HR_ACTIONS : "jenis sanksi/tindakan"
    EMPLOYEES ||--o{ EMPLOYEE_HR_ACTIONS : "riwayat tindakan HR"
```

### 4.2 Daftar Entitas Utama

| Kelompok Modul                 | Tabel / Model                                                                                                             | Fungsi Utama                                                                                                                                            |
| :----------------------------- | :------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Autentikasi & RBAC**         | `users`, `roles`, `app_permissions`                                                                                       | Manajemen akun login, peran pengguna, matriks hak akses per role dan override per user.                                                                 |
| **Karyawan & Perangkat**       | `employees`, `devices`, `fingerspot_sync_logs`, `t_log`                                                                   | Master data karyawan (PIN mesin, jabatan, golongan gaji, status exemption), konfigurasi mesin Fingerspot, dan log sinkronisasi.                         |
| **Kehadiran & Jadwal**         | `attendance_logs`, `attendances`, `operational_schedules`, `holidays`                                                     | Penyimpanan log scan mentah (berindeks `scan_at`), rekap absensi harian, jadwal jam operasional, dan kalender hari libur.                               |
| **Izin & Lembur**              | `permissions`, `overtime_logs`, `overtime_rule_categories`                                                                | Pengajuan izin/sakit/cuti/lembur karyawan, persetujuan lembur, dan kategori tarif perhitungan lembur.                                                   |
| **Master & Transaksi Payroll** | `salary_grades`, `salary_components`, `employee_salary_components`, `payrolls`, `late_rule_categories`, `late_rule_tiers` | Golongan gaji pokok, komponen tunjangan/potongan, penyesuaian gaji per karyawan, aturan potongan keterlambatan bertingkat, dan data penggajian bulanan. |
| **Tindakan HR & Pengaturan**   | `master_tindakan`, `employee_hr_actions`, `notifications`, `system_settings`                                              | Master jenis tindakan kedisiplinan (SP1, teguran, dll.), riwayat eksekusi tindakan HR, notifikasi sistem, dan konfigurasi global aplikasi.              |

---

## 5. Rincian Fitur dan Modul Produk

### 5.1 Modul Portal Karyawan (Employee Self-Service / ESS)

- **Beranda Karyawan (`/user/home`)**: Menampilkan ringkasan status kehadiran pribadi, statistik bulan berjalan, dan pintasan cepat pengajuan.
- **Form Pengajuan (`/user/pengajuan`)**: Pengajuan izin, sakit, cuti, atau lembur lengkap dengan pemilihan tanggal, tipe lembur, keterangan, serta unggah bukti pendukung.
- **Riwayat Pengajuan (`/user/riwayat`)**: Daftar seluruh pengajuan karyawan beserta status persetujuan (_Pending_, _Approved_, _Rejected_) dan opsi pembatalan pengajuan yang masih menunggu.
- **Slip Gaji (`/user/slip-gaji` & detail)**: Melihat rincian komponen gaji pokok, tunjangan, lembur, dan potongan bulanan, serta pratinjau langsung (stream PDF) atau unduh berkas Slip Gaji PDF.
- **Notifikasi Real-Time**: Pusat notifikasi untuk status persetujuan izin, penerbitan slip gaji, dan informasi HR.

### 5.2 Modul Panel Administrasi (HRD, Finance & Manajemen)

1. **Dashboard Eksekutif & Tindakan HR**:
    - Ringkasan KPI kehadiran harian, tren absensi berbasis grafik ApexCharts, daftar pengajuan menunggu persetujuan, serta deteksi karyawan yang memerlukan tindak lanjut HR.
    - **Eksekusi Tindakan HR**: Fitur menerbitkan tindakan kedisiplinan/pembinaan secara individu maupun massal (_batch_) berdasarkan master tindakan (`ModalEksekusiTindakan`, `ModalKelolaTindakan`).
2. **Manajemen Kehadiran (Attendance)**:
    - Pemantauan rekap absensi harian karyawan secara real-time.
    - Tarik data manual dari mesin (`fetch`), input absensi manual (`ModalTambah`), koreksi jam masuk/pulang (`ModalKoreksi`), dan penghapusan koreksi.
3. **Manajemen Perangkat Biometrik (Devices)**:
    - Pengelolaan daftar mesin absensi Fingerspot, pengecekan konektivitas (`ping`), sinkronisasi log absensi (`sync-logs`), sinkronisasi data pengguna ke/dari mesin (`sync-users`), serta dukungan penerima **Webhook Real-Time**.
4. **Manajemen Karyawan (Employees)**:
    - CRUD data karyawan lengkap, pemetaan PIN mesin absensi, penetapan golongan gaji, pengaturan pengecualian denda keterlambatan (_late exemption_), dan sinkronisasi data karyawan dari cloud Fingerspot (`sync-cloud`).
5. **Manajemen Pengajuan Izin & Lembur (Permissions & Overtime Logs)**:
    - Verifikasi, persetujuan (_approve_), penolakan (_reject_), penyuntingan, pratinjau dokumen bukti (`ModalPreview`), serta pembuatan pengajuan oleh admin (`ModalCreatePermission`).
    - Pengelolaan dan verifikasi log lembur karyawan (`overtime-logs`).
6. **Master Payroll & Aturan Keterlambatan (Master Payroll)**:
    - **Golongan Gaji**: Pengelolaan tingkatan/grade gaji pokok (`ModalGolongan`).
    - **Komponen Gaji**: Pengelolaan master tunjangan dan potongan (`ModalKomponen`).
    - **Panel Atur Gaji Karyawan**: Penyesuaian nominal gaji pokok dan komponen khusus per karyawan, lengkap dengan fitur reset ke standar golongan (`PanelAturGaji`).
    - **Kategori Terlambat (Late Rules)**: Pengaturan kategori dan tingkatan (_tier_) potongan keterlambatan berdasarkan menit keterlambatan (`TabKategoriTerlambat`, `ModalKategoriTerlambat`).
7. **Penggajian (Payroll)**:
    - Perhitungan otomatis gaji bulanan berdasarkan kehadiran, lembur, potongan keterlambatan, tunjangan, dan komponen khusus.
    - Fitur **Recalculate** (hitung ulang), **Dispense** (dispensasi potongan), **Mark Paid** (tandai sudah dibayar), rincian potongan/tunjangan interaktif (`AllowancePopover`, `DeductionPopover`), pratinjau slip (`ModalSlip`), serta stream & unduh Slip Gaji PDF.
8. **Laporan & Ekspor (Reports)**:
    - Pratinjau dan ekspor **Laporan Rekapitulasi Kehadiran (PDF)**.
    - Pratinjau dan ekspor **Laporan Detail Kehadiran per Karyawan** dalam format **PDF** dan **Excel**.
9. **Pengaturan Sistem (Settings)**:
    - Konfigurasi jam operasional kerja (`operational_schedules`), manajemen kalender hari libur nasional/perusahaan (`holidays`), serta pengaturan **Kategori Aturan Lembur** (`ModalKategoriLembur`).
10. **Manajemen Role, Hak Akses Matrix & Master Akun (RBAC)**:
    - **Master Role**: CRUD peran pengguna (Admin, HRD, Finance, Karyawan, dsb.).
    - **Matriks Hak Akses**: Pengaturan izin granular per modul dan aksi (`view`, `create`, `update`, `delete`, `approve`, `export`, dll.) baik di level Role maupun override khusus per User.
    - **Master Akun**: Pengelolaan akun login pengguna sistem beserta pemetaannya ke data karyawan.

---

## 6. Alur Kerja Sistem (System Workflows)

### 6.1 Alur Absensi Biometrik Real-Time

```
[Karyawan Tap di Mesin Fingerspot]
              |
              v
[Fingerspot Cloud / Device Push Webhook]
   --> POST /api/webhook/fingerspot (atau /api/attendance/tap)
              |
              v
[WebhookController / AttendanceApiController]
   1. Simpan log mentah ke tabel `attendance_logs`
   2. Validasi jendela waktu via `AttendanceTimeWindowService`
   3. Hitung keterlambatan via `LateCalculationService`
   4. Deteksi & catat lembur via `OvertimeCalculationService`
   5. Perbarui rekap harian pada tabel `attendances`
              |
              v
[Data Tampil Real-Time di Dashboard Admin & Portal Karyawan]
```

### 6.2 Alur Perhitungan & Penerbitan Payroll

```
[HR / Finance Membuka Modul Payroll]
              |
              v
[Pilih Periode Bulan & Jalankan Recalculate]
   1. Agregasi data `attendances`, `permissions`, `overtime_logs`
   2. Ambil gaji pokok (`salary_grades` / custom) & `employee_salary_components`
   3. Hitung potongan keterlambatan (`late_rule_tiers`, cek exemption & dispensasi)
   4. Hitung insentif lembur (`overtime_rule_categories`)
   5. Simpan hasil kalkulasi ke tabel `payrolls`
              |
              v
[Review Detail, Dispensasi (Opsional), & Mark Paid]
              |
              v
[Slip Gaji PDF Tersedia untuk Admin & Karyawan (ESS)]
```

---

## 7. Ringkasan Endpoint API Utama

### 7.1 Webhook & Autentikasi

| Metode            | Endpoint                              | Keterangan                                           |
| :---------------- | :------------------------------------ | :--------------------------------------------------- |
| `GET/POST`        | `/api/webhook/fingerspot`             | Penerima push data absensi real-time dari Fingerspot |
| `POST`            | `/api/attendance/tap`                 | Endpoint pencatatan tap kehadiran                    |
| `POST`            | `/login`, `/logout`                   | Autentikasi masuk dan keluar sesi                    |
| `POST`            | `/forgot-password`, `/reset-password` | Alur pemulihan kata sandi                            |
| `GET`             | `/api/user`                           | Profil pengguna aktif beserta daftar permission RBAC |
| `GET/POST/DELETE` | `/api/notifications/*`                | Daftar, tandai dibaca, dan hapus notifikasi          |

### 7.2 API Portal Karyawan (`/api/user/*` — Middleware `auth`)

| Metode            | Endpoint                                   | Keterangan                                            |
| :---------------- | :----------------------------------------- | :---------------------------------------------------- |
| `GET`             | `/api/user/dashboard`                      | Ringkasan kehadiran & statistik pribadi karyawan      |
| `GET/POST/DELETE` | `/api/user/permissions`                    | Daftar, buat, dan batalkan pengajuan izin/cuti/lembur |
| `GET`             | `/api/user/payroll`                        | Daftar riwayat slip gaji karyawan                     |
| `GET`             | `/api/user/payroll/{id}/detail`            | Rincian komponen slip gaji                            |
| `GET`             | `/api/user/payroll/{id}/pdf` & `/download` | Pratinjau stream PDF & unduh slip gaji                |

### 7.3 API Panel Admin (`/api/admin/*` — Middleware `auth`, `admin`, `permission:*`)

| Modul                     | Prefix Endpoint                                                | Aksi Utama                                                            |
| :------------------------ | :------------------------------------------------------------- | :-------------------------------------------------------------------- |
| **Kehadiran**             | `/api/admin/attendance`                                        | Rekap harian, fetch mesin, input manual, koreksi                      |
| **Perangkat**             | `/api/admin/devices`                                           | Daftar mesin, update, ping, sync log, sync user                       |
| **Karyawan**              | `/api/admin/employees`                                         | CRUD karyawan, sync dari cloud Fingerspot                             |
| **Izin & Lembur**         | `/api/admin/permissions`, `/api/admin/overtime-logs`           | CRUD, approve, reject pengajuan & log lembur                          |
| **Master Payroll**        | `/api/admin/master-payroll/*`                                  | CRUD golongan, komponen, atur & reset gaji karyawan                   |
| **Aturan Denda & Lembur** | `/api/admin/late-rules`, `/api/admin/overtime-rules`           | CRUD kategori/tier denda terlambat, toggle exemption, kategori lembur |
| **Penggajian**            | `/api/admin/payroll/*`                                         | List, detail, recalculate, dispense, mark paid, ekspor PDF            |
| **Laporan**               | `/api/admin/reports/*`                                         | Rekap PDF, detail karyawan, ekspor PDF & Excel                        |
| **Tindakan HR**           | `/api/admin/master-tindakan`, `/api/admin/employee-hr-actions` | Master tindakan kedisiplinan & eksekusi individu/batch                |
| **Pengaturan**            | `/api/admin/settings/*`                                        | Pengaturan global, jadwal operasional, hari libur                     |
| **RBAC & Akun**           | `/api/admin/roles`, `/api/admin/hak-akses`, `/api/admin/akun`  | Manajemen role, matriks permission role/user, master akun             |

---

## 8. Struktur Direktori Proyek

```
absensi-fastlog/
├── app/
│   ├── Http/
│   │   └── Controllers/
│   │       ├── Admin/          # Controller modul backoffice (Attendance, Payroll, Device, RBAC, dll.)
│   │       ├── Api/            # WebhookController & AttendanceApiController
│   │       ├── Auth/           # AuthController (login, logout, reset password)
│   │       └── User/           # UserPermissionController (portal ESS karyawan)
│   ├── Models/                 # 23 Eloquent Models (Employee, Attendance, Payroll, Role, dll.)
│   └── Services/               # Domain Services (Fingerspot, Late, Overtime, TimeWindow, Excel)
├── database/
│   ├── migrations/             # Skema DDL tabel sistem HRIS, Payroll, Fingerspot, dan RBAC
│   └── seeders/                # Seeder data awal (Admin, MasterPayroll, MasterTindakan, Access/RBAC)
├── resources/
│   └── js/
│       ├── Components/         # Komponen global React (LogoutModal, PengajuanModal)
│       ├── Contexts/           # AuthContext untuk state user & permission frontend
│       ├── Layouts/            # AdminLayout & UserLayout
│       ├── Pages/
│       │   ├── Admin/          # Halaman SPA Admin (Dashboard, Attendance, Payroll, Reports, RBAC, dll.)
│       │   ├── Auth/           # Login, ForgotPassword, ResetPassword
│       │   └── User/           # Halaman SPA Karyawan (Home, FormPengajuan, Riwayat, SlipGaji)
│       └── lib/                # Helper Axios API, SweetAlert2, antiSpamClick
├── routes/
│   ├── web.php                 # Seluruh definisi rute API, Webhook, dan fallback SPA
│   └── console.php             # Definisi command & scheduler artisan
├── tests/                      # Automated testing suite (PHPUnit)
├── composer.json               # Dependensi PHP & skrip setup/dev/test
├── package.json                # Dependensi React, Vite, Tailwind, ApexCharts
└── vite.config.js              # Konfigurasi bundler Vite + React + Tailwind
```

---

## 9. Panduan Instalasi dan Menjalankan Proyek

### 9.1 Langkah Instalasi Lokal

1. **Masuk ke direktori proyek**:

    ```bash
    cd c:\xampp\htdocs\absensi-fastlog
    ```

2. **Instal dependensi PHP dan Frontend**:

    ```bash
    composer install
    npm install
    ```

3. **Konfigurasi file lingkungan (`.env`)**:

    ```bash
    copy .env.example .env
    php artisan key:generate
    ```

    Sesuaikan konfigurasi database MySQL pada `.env` (contoh: `DB_CONNECTION=mysql`, `DB_DATABASE=absensi_fastlog`, `DB_USERNAME=root`, `DB_PASSWORD=`).

4. **Jalankan migrasi dan seeder data awal**:

    ```bash
    php artisan migrate:fresh --seed
    ```

5. **Buat symlink storage (untuk akses file bukti izin & aset)**:
    ```bash
    php artisan storage:link
    ```

### 9.2 Menjalankan Aplikasi

- **Menjalankan seluruh layanan sekaligus (Server, Queue, Logs, Vite)**:
    ```bash
    composer run dev
    ```
- **Atau jalankan secara terpisah pada 2 terminal**:
    ```bash
    php artisan serve
    npm run dev
    ```
- **Build produksi frontend**:
    ```bash
    npm run build
    ```

---

## 10. Kredensial Default & Pengujian

### 10.1 Akun Administrator Default (Hasil Seeder)

| Peran              | Email                    | Kata Sandi |
| :----------------- | :----------------------- | :--------- |
| **Admin Utama**    | `admin@fastlogem.co.id`  | `password` |
| **Admin (BizDev)** | `bizdev@fastlogem.co.id` | `password` |

> **Catatan Keamanan**: Segera ubah kata sandi default sebelum aplikasi digunakan pada lingkungan produksi.

### 10.2 Menjalankan Pengujian Otomatis

```bash
composer test
```

atau:

```bash
php artisan test
```
