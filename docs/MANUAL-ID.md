# Manual Pengguna: Site Permissions Auditor (Web Part SPFx)

Versi dokumen: 1.0.0 (sesuai `package.json` 1.0.0 dan paket solusi 1.0.0.0)

Manual ini menjelaskan cara membangun, memasang, dan memakai web part **Site Permissions Auditor** di SharePoint Online, cara membaca temuan risikonya, dan cara mengekspor hasil audit.

---

## Daftar isi

1. [Apa itu Site Permissions Auditor](#1-apa-itu-site-permissions-auditor)
2. [Persyaratan](#2-persyaratan)
3. [Instalasi dan build](#3-instalasi-dan-build)
4. [Deploy ke App Catalog](#4-deploy-ke-app-catalog)
5. [Menambahkan web part ke halaman](#5-menambahkan-web-part-ke-halaman)
6. [Pengaturan web part](#6-pengaturan-web-part)
7. [Cara pakai langkah demi langkah](#7-cara-pakai-langkah-demi-langkah)
8. [Membaca temuan risiko](#8-membaca-temuan-risiko)
9. [Ekspor CSV dan JSON](#9-ekspor-csv-dan-json)
10. [Batasan yang perlu diketahui](#10-batasan-yang-perlu-diketahui)
11. [FAQ dan pemecahan masalah](#11-faq-dan-pemecahan-masalah)
12. [Keamanan dan privasi](#12-keamanan-dan-privasi)

---

## 1. Apa itu Site Permissions Auditor

Site Permissions Auditor adalah web part SharePoint Framework (SPFx) yang menampilkan siapa saja yang punya akses ke sebuah situs SharePoint Online. Web part ini juga menandai pembagian akses yang berisiko dan memberi daftar perbaikan, dari yang paling mendesak.

Web part ini **hanya membaca**. Ia hanya mengirim permintaan GET ke situs tempat ia dipasang, dengan hak akses pengguna yang sedang login. Ia tidak meminta izin API tambahan (misalnya Microsoft Graph), jadi admin tidak perlu menyetujui apa pun di halaman "API access".

**Yang diperiksa:**

- Pemilik (owners), anggota (members), pengunjung (visitors), dan admin koleksi situs
- Pengguna tamu (guest/eksternal)
- Grup SharePoint dan jumlah anggotanya
- Semua *role assignment* di tingkat situs dan di list atau library yang izinnya tidak diwarisi
- Tautan berbagi "Anyone" (siapa saja) dan "People in your organization" (seluruh organisasi)
- List, library, dan item dengan izin unik (*broken inheritance*)

**Untuk siapa:** pemilik situs yang harus meninjau akses secara berkala, admin Microsoft 365 atau SharePoint, dan konsultan atau auditor yang butuh ekspor akses yang konsisten.

---

## 2. Persyaratan

| Kebutuhan | Keterangan |
|---|---|
| SharePoint | SharePoint Online (Microsoft 365). SharePoint Server on-premises **tidak didukung** |
| Versi SPFx | 1.21.1 (toolchain Gulp) |
| Node.js | 22.14.0 atau rilis 22.x yang lebih baru. Versi lain (18, 20, 24) tidak didukung SPFx 1.21.1 |
| npm | Versi bawaan Node 22 (10.x) |
| Hak untuk deploy | Admin SharePoint (App Catalog tenant) atau admin koleksi situs (App Catalog situs) |
| Hak untuk audit live | Hak **Enumerate Permissions** di situs. Pemilik situs (Full Control) dan admin koleksi situs memilikinya; anggota (Edit) dan pengunjung (Read) tidak |

---

## 3. Instalasi dan build

Jika Anda hanya ingin memasang paket jadi, lewati bagian ini dan ambil file `.sppkg` dari GitHub Actions (bagian 3.3).

### 3.1 Siapkan Node.js 22

```bash
nvm install 22.14.0
nvm use 22.14.0
node --version   # harus v22.x, minimal v22.14.0
```

Di Windows, gunakan **nvm-windows** atau installer resmi Node 22 LTS.

### 3.2 Unduh kode, install, uji, dan build

```bash
git clone https://github.com/opzsi/spfx-site-permissions-auditor.git
cd spfx-site-permissions-auditor

npm ci                     # pasang dependensi persis sesuai package-lock.json
npm run check:version      # cek versi package.json = package-solution.json
npm run lint               # pemeriksaan kode (ESLint aturan SPFx)
npm test                   # 48 unit test
npm run demo               # audit data demo sintetis dan cek hasilnya

npx gulp bundle --ship             # bundle produksi
npx gulp package-solution --ship   # buat paket .sppkg
```

Hasilnya ada di `sharepoint/solution/spfx-site-permissions-auditor.sppkg`.

Perintah ringkas `npm run package` menjalankan clean, bundle, dan package sekaligus.

### 3.3 Ambil paket dari GitHub Actions

Workflow **"Build and package SPFx solution"** berjalan setiap ada push ke `main`, setiap pull request, dan setiap kali dijalankan manual. Workflow ini memasang Node 22.14.0, lalu menjalankan instalasi, lint, test, build, dan package, kemudian mengunggah paketnya.

1. Buka repositori di GitHub dan pilih tab **Actions**.
2. Pilih workflow **Build and package SPFx solution**, lalu buka run terbaru yang berstatus hijau (sukses) di branch `main`. Untuk membuat build baru, klik **Run workflow**.
3. Di bagian **Artifacts**, unduh **`spfx-site-permissions-auditor-sppkg`**. File ini berupa zip yang berisi `spfx-site-permissions-auditor.sppkg`. Artifact disimpan selama 30 hari.

Dengan GitHub CLI:

```bash
gh run download --repo opzsi/spfx-site-permissions-auditor --name spfx-site-permissions-auditor-sppkg
```

---

## 4. Deploy ke App Catalog

1. **Buka App Catalog.**
   - App Catalog tenant: SharePoint admin center > **More features** > **Apps** > **Open**, lalu **Manage apps**.
   - Atau App Catalog koleksi situs, bila tersedia.
2. Klik **Upload**, lalu pilih file `spfx-site-permissions-auditor.sppkg`.
3. Pada dialog yang muncul, klik **Enable app**.
   - Paket ini mendukung penerapan ke semua situs (`skipFeatureDeployment: true`). Centang **"Make this app available to all sites"** agar web part langsung tersedia di semua situs.
   - Jika tidak dicentang, tambahkan aplikasi per situs: **Site contents** > **New** > **App** > pilih *spfx-site-permissions-auditor-client-side-solution*.
4. **API access: tidak ada yang perlu disetujui.** Paket ini tidak meminta izin API.
5. Saat memperbarui versi, unggah paket baru dengan nama yang sama dan pilih **Replace**. Versi paket harus dinaikkan (lihat FAQ).

---

## 5. Menambahkan web part ke halaman

1. Buka situs yang ingin diaudit, lalu buat halaman baru atau edit halaman yang ada.
   **Saran:** gunakan halaman khusus pemilik situs, misalnya "Audit Akses", dan batasi siapa yang bisa melihatnya.
2. Klik tanda **+**, lalu cari **Site Permissions Auditor** (kategori *Advanced*).
3. Web part langsung memulai audit dalam mode **Live**.
4. Klik **Republish** untuk menerbitkan halaman.

Pengguna yang tidak punya hak Enumerate Permissions akan melihat pesan "You cannot audit this site." Mereka tidak akan melihat data izin.

---

## 6. Pengaturan web part

Untuk membuka panel pengaturan, edit halaman, pilih web part, lalu klik ikon pensil (**Edit web part**). Perubahan baru berlaku setelah Anda menekan **Apply**, karena setiap perubahan menjalankan audit ulang.

| Pengaturan | Bawaan | Penjelasan |
|---|---|---|
| Data source | Live | **Live** membaca situs ini. **Demo** menampilkan data contoh sintetis dengan label DEMO DATA |
| Web part title | Site Permissions Auditor | Judul yang tampil di atas web part |
| Read permissions of lists with unique permissions | On | Membaca role assignment hingga 50 list yang izinnya unik |
| Scan items for unique permissions | Off | Memeriksa setiap item di setiap list. Lambat pada library besar |
| Max items scanned per list | 5000 | Rentang 500 sampai 20000. Jika jumlah item melebihi batas, muncul peringatan |
| Flag when more accounts than this have Full Control | 5 | Ambang batas aturan "Too many Full Control" (1 sampai 25) |
| Report broken inheritance | On | Menampilkan temuan izin unik |
| Report users with direct site permissions | On | Menampilkan pengguna yang diberi izin langsung, bukan lewat grup |
| Default severity filter | All severities | Nilai awal filter tingkat keparahan |

---

## 7. Cara pakai langkah demi langkah

1. **Buka halaman** yang berisi web part. Selama audit berjalan, muncul indikator "Reading permissions: …" yang menunjukkan tahap yang sedang dibaca.
2. **Lihat kartu ringkasan** di bagian atas:
   - **Risk score** (0 sampai 100)
   - Jumlah temuan **Critical**, **High**, **Medium**, dan **Low**
   - **People and groups**: jumlah orang dan grup unik
   - **Guests**: jumlah tamu
   - **Everyone links**: jumlah tautan "Anyone" atau organisasi
   - **Unique permissions**: jumlah list dan item dengan izin unik
3. **Periksa panel kuning "Partial or qualified results"** bila muncul. Panel ini memberi tahu bagian yang tidak terbaca atau terpotong batas, misalnya keanggotaan grup yang tersembunyi.
4. **Tab Findings:** daftar temuan dari yang paling parah. Gunakan:
   - kotak **Search findings** untuk mencari kata (misalnya nama file atau email)
   - **Severity** untuk menampilkan tingkat tertentu ke atas
   - **Rule** untuk memilih satu atau beberapa jenis aturan
5. **Tab What to fix:** daftar tindakan perbaikan tanpa duplikat, berurutan dari yang paling mendesak. Daftar ini cocok untuk dijadikan daftar tugas.
6. **Tab Role assignments:** tabel siapa memegang izin apa dan di mana (situs atau list). Anda bisa mencari, memfilter per cakupan, mencentang **External only**, dan mengurutkan dengan klik judul kolom.
7. **Tab People:** daftar pemilik, anggota, pengunjung, dan tamu.
8. **Tab Groups:** grup SharePoint yang punya izin di situs beserta jumlah anggotanya.
9. **Tab Unique permissions:** list atau item yang tidak mewarisi izin dari situs.
10. **Tab Sharing links:** tautan "Anyone" dan organisasi.
11. Klik **Refresh** untuk menjalankan audit ulang setelah Anda melakukan perbaikan.
12. Klik **Export** untuk mengunduh hasil (lihat bagian 9).

---

## 8. Membaca temuan risiko

Setiap temuan berisi: **label keparahan** (CRITICAL/HIGH/MEDIUM/LOW, dalam teks dan warna), **judul**, **penjelasan**, **Fix** (cara memperbaiki), dan nama **Rule**.

### 8.1 Arti tingkat keparahan

| Tingkat | Arti | Saran waktu tindak lanjut |
|---|---|---|
| **Critical** | Data bisa diubah atau diakses tanpa kontrol, misalnya tautan anonim yang bisa mengedit | Segera, hari ini |
| **High** | Akses luas atau tamu yang bisa mengubah konten | Dalam minggu ini |
| **Medium** | Akses lebih luas dari yang perlu, atau risiko kepemilikan | Pada tinjauan berikutnya |
| **Low** | Kebersihan izin: izin unik, izin langsung | Saat ada waktu atau saat tinjauan berkala |

### 8.2 Penjelasan tiap aturan

| Aturan (Rule) | Yang terjadi | Cara memperbaiki |
|---|---|---|
| **Guest with edit rights** | Akun eksternal punya izin Contribute, Edit, Design, atau Full Control | Ubah tamu menjadi Read, atau hapus tamu bila akses tidak lagi diperlukan |
| **Anyone / organization link** | Tautan berbagi bisa dipakai siapa saja atau oleh seluruh organisasi | Hapus tautan (menu **Manage access** pada file), lalu bagikan ke orang atau grup tertentu |
| **Everyone claim granted** | "Everyone" atau "Everyone except external users" diberi izin di situs atau list | Hapus klaim tersebut dari izin situs atau list, lalu berikan akses ke grup bernama |
| **Ownership** | Tidak ada pemilik aktif, hanya satu pemilik, atau pemilik yang sudah tidak aktif masih tercantum | Tetapkan minimal dua pemilik aktif dan hapus pemilik yang tidak aktif |
| **Too many Full Control** | Akun dengan Full Control lebih banyak dari ambang yang diatur | Kurangi pemilik; pindahkan sisanya ke grup members (Edit) |
| **Broken inheritance** | List atau item tidak mewarisi izin dari situs | Tinjau izinnya; pulihkan pewarisan (*Delete unique permissions*) bila tidak diperlukan |
| **Direct user permission** | Pengguna diberi izin langsung di situs, tidak lewat grup | Masukkan pengguna ke grup yang sesuai lalu hapus izin langsungnya |

### 8.3 Risk score

Setiap temuan menambah bobot: Critical 40, High 20, Medium 8, Low 2. Totalnya dibatasi maksimal 100. Gunakan skor ini untuk **membandingkan dan mengurutkan situs**, bukan sebagai nilai kepatuhan. Situs besar yang dikelola dengan baik pun bisa mencapai 100 karena banyak temuan Low. Karena itu, baca juga jumlah per tingkat.

### 8.4 Contoh membaca temuan

> **CRITICAL** Anyone with the link can edit "Shared Documents/Budget-2025.xlsx"
> Anyone with the link has Edit access through a sharing link. The link never expires.
> **Fix:** Delete the anonymous link on "Shared Documents/Budget-2025.xlsx" and share with named people or a group instead.

Artinya, siapa pun yang memegang tautan tersebut, termasuk orang di luar organisasi, bisa mengedit file anggaran itu tanpa login. Buka library, pilih file, lalu pilih **Manage access**. Hapus tautan "Anyone", kemudian bagikan ulang ke orang tertentu.

(Contoh di atas berasal dari **data demo sintetis**, bukan dari tenant nyata.)

---

## 9. Ekspor CSV dan JSON

Klik **Export**, lalu pilih:

| Pilihan | Isi | Catatan |
|---|---|---|
| **Findings (CSV)** | Temuan yang **sedang tampil** (mengikuti filter): Source, Site, Severity, Rule, Title, Detail, Fix, Subject | Bisa dibuka di Excel; huruf non-ASCII aman karena file memakai UTF-8 BOM |
| **Role assignments (CSV)** | Role assignment yang sedang tampil: cakupan, principal, email, login, tipe, eksternal, level izin | Cocok untuk lampiran tinjauan akses |
| **Full report (JSON)** | Seluruh snapshot, ringkasan, temuan, daftar perbaikan, peringatan, versi alat, waktu audit dan waktu ekspor | Cocok untuk arsip atau diproses alat lain |

Nama file berbentuk `site-permissions-{nama-situs}-{jenis}-{live|demo}-{yyyymmdd-hhmm}.{csv|json}`. Waktunya memakai UTC.

**Penting:**

- Data demo selalu diberi label. Kolom *Source* pada CSV berisi `DEMO (synthetic)`, dan JSON berisi `"source": "demo"` beserta keterangan *DEMO DATA*.
- Sel yang diawali `=`, `+`, `-`, atau `@` diberi awalan apostrof (`'`). Ini perlindungan agar Excel tidak menjalankan rumus berbahaya (*CSV injection*).
- File dibuat di browser Anda dan tidak diunggah ke mana pun. Simpan dengan aman karena berisi nama, email, dan detail akses.

---

## 10. Batasan yang perlu diketahui

- **Belum diuji di tenant nyata.** Layanan live diuji dengan unit test terhadap SharePoint tiruan, dan build produksi berhasil di CI. Uji dulu di situs percobaan.
- **Hanya situs saat ini.** Web part tidak memeriksa subsitus, situs lain, OneDrive, situs saluran privat atau bersama Teams, maupun pengaturan berbagi tingkat tenant.
- **Grup keamanan dan grup Microsoft 365 tidak diuraikan.** Grup Entra ID dihitung sebagai satu principal, jadi tamu di dalamnya tidak terlihat. Akan muncul peringatan jika grup seperti ini ada.
- **Status akun tidak diketahui dalam mode live.** REST SharePoint tidak memberi tahu apakah akun sudah nonaktif atau dihapus, sehingga semua akun dianggap aktif. Aturan "pemilik tidak aktif" hanya muncul pada data demo, atau jika situs sama sekali tidak punya pemilik.
- **Deteksi tamu memakai pola login** (`#ext#`, `urn:spo:guest`). Tamu dari tenant yang diatur sebagai internal (misalnya organisasi multi-tenant) tampak seperti pengguna internal.
- **Tautan berbagi dibaca dari grup tersembunyi `SharingLinks.*`.** Tanggal kedaluwarsanya tidak terbaca ("expiry unknown"), dan orang penerima tautan "Specific people" tidak dibaca. Tautan pada folder atau item list tampil sebagai "Item {id}".
- **Izin unik tingkat item** hanya ditemukan jika *Scan items* diaktifkan, dan hanya sampai batas per list.
- **Throttling:** setiap permintaan dicoba ulang maksimal 4 kali (jeda maksimal 30 detik per percobaan). Jika masih gagal, pesan kesalahan ditampilkan.
- **Antarmuka dalam bahasa Inggris.** Manual ini menjelaskan setiap layar dalam Bahasa Indonesia.

---

## 11. FAQ dan pemecahan masalah

**T: Muncul pesan "You cannot audit this site."**
J: Akun Anda tidak punya hak Enumerate Permissions. Minta pemilik situs atau admin koleksi situs menjalankan audit, atau minta dimasukkan ke grup Owners.

**T: Muncul "SharePoint asked us to slow down… retrying in N s".**
J: SharePoint sedang membatasi permintaan (HTTP 429 atau 503). Tunggu, karena web part akan mencoba lagi sendiri. Jika sering terjadi, matikan *Scan items* atau jalankan audit di luar jam sibuk.

**T: Ada peringatan "Members of group … are hidden from you".**
J: Grup itu hanya mengizinkan anggotanya melihat daftar anggota. Pemilik grup bisa mengubah pengaturan "Who can view the membership of the group" menjadi *Everyone*.

**T: Web part tidak ada di daftar saat menambah web part.**
J: Pastikan paket sudah di-*Enable* di App Catalog. Jika tidak dipasang ke semua situs, tambahkan aplikasinya lewat **Site contents > New > App**.

**T: Kenapa ada tulisan DEMO DATA?**
J: Pengaturan *Data source* bernilai *Demo*. Ubah menjadi *Live*, lalu klik **Apply**. Data demo seluruhnya fiktif (domain `example.com`).

**T: Saya sudah memperbaiki izin, tetapi temuannya masih ada.**
J: Klik **Refresh**. Perubahan izin di SharePoint biasanya langsung terlihat, tetapi perubahan keanggotaan grup Entra ID bisa butuh waktu.

**T: Risk score 100 padahal situs saya terasa aman.**
J: Skor dibatasi maksimal 100 dan dihitung dari jumlah temuan. Lihat jumlah per tingkat. Jika hanya ada temuan Low, situs Anda dalam kondisi wajar.

**T: Apakah web part ini mengubah izin?**
J: Tidak. Web part hanya membaca (GET). Semua perbaikan dilakukan manual oleh Anda lewat pengaturan SharePoint.

**T: Bagaimana memperbarui ke versi baru?**
J: Naikkan `version` di `package.json` (misalnya 1.0.1) dan `solution.version` serta `features[].version` di `config/package-solution.json` (1.0.1.0). Jalankan `npm run check:version`, build ulang, lalu unggah dan pilih **Replace** di App Catalog.

**T: `npm ci` gagal karena versi Node.**
J: Gunakan Node 22.14 atau rilis 22.x yang lebih baru (`nvm use 22.14.0`). Node 18, 20, dan 24 tidak didukung SPFx 1.21.1.

**T: `gulp serve` menampilkan peringatan sertifikat.**
J: Jalankan `npx gulp trust-dev-cert` sekali. Lalu set variabel lingkungan `SPFX_SERVE_TENANT_DOMAIN=namatenant.sharepoint.com` dan jalankan `npm run serve`. Workbench yang dipakai adalah workbench di tenant (hosted workbench).

**T: Di Excel ada tanda `'` di awal sel.**
J: Itu perlindungan dari CSV injection. Nilai aslinya diawali `=`, `+`, `-`, atau `@`.

**T: Apakah perlu persetujuan "API access" di SharePoint admin center?**
J: Tidak. Paket ini tidak meminta izin API apa pun.

---

## 12. Keamanan dan privasi

- Web part memakai `SPHttpClient` SPFx dengan hak pengguna yang sedang login (*least privilege*) dan hanya mengirim permintaan GET.
- Tidak ada telemetri, layanan eksternal, atau penyimpanan data. Ekspor dibuat di browser.
- Hasil ekspor berisi data pribadi (nama dan email). Perlakukan file ini sebagai dokumen rahasia tinjauan akses.
- ID item dari nama grup divalidasi sebagai GUID sebelum dimasukkan ke URL REST, dan isi CSV di-*escape* sesuai RFC 4180 dengan perlindungan rumus.
- Repositori tidak menyimpan rahasia (*secret*). File `.env*`, sertifikat, dan hasil build diabaikan oleh `.gitignore`.
