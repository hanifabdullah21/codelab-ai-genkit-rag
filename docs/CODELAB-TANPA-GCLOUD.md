# Membangun fitur AI generatif yang didukung oleh data Anda dengan Genkit (tanpa Google Cloud CLI)

Panduan ini mengikuti codelab resmi [Membangun fitur AI generatif yang didukung oleh data Anda dengan Genkit](https://firebase.google.com/codelabs/ai-genkit-rag?hl=id), dengan satu perbedaan utama: **semua langkah yang di codelab memakai `gcloud` diganti dengan Firebase Console, Google Cloud Console (web), Firebase CLI, dan kredensial service account**.

Anda **tidak perlu** menginstal atau menjalankan **Google Cloud SDK (`gcloud`)**.

| Alat yang tetap dipakai | Alat yang tidak dipakai |
| ----------------------- | ----------------------- |
| Browser, Node.js, editor kode | `gcloud` (Google Cloud CLI) |
| [Firebase CLI](https://firebase.google.com/docs/cli) (`firebase`) | |
| Akun Google + project Firebase (paket Blaze) | |

---

## Daftar isi

1. [Sebelum memulai](#1-sebelum-memulai)
2. [Meninjau aplikasi dan layanan](#2-meninjau-aplikasi-dan-layanan)
3. [Menyiapkan project Firebase](#3-menyiapkan-project-firebase)
4. [Menyiapkan aplikasi web](#4-menyiapkan-aplikasi-web)
5. [Mempelajari AI generatif dengan Genkit](#5-mempelajari-ai-generatif-dengan-genkit)
6. [Pengambilan dengan penelusuran kemiripan vektor](#6-pengambilan-dengan-penelusuran-kemiripan-vektor)
7. [Retrieval-Augmented Generation (RAG)](#7-retrieval-augmented-generation-rag)
8. [Men-deploy dengan Firebase App Hosting](#8-men-deploy-dengan-firebase-app-hosting)
9. [Kesimpulan](#9-kesimpulan)
10. [Referensi cepat: auth tanpa gcloud](#10-referensi-cepat-auth-tanpa-gcloud)

---

## 1. Sebelum memulai

### Prasyarat

- Memahami Firestore, Node.js, dan TypeScript.

### Yang akan Anda pelajari

- Aplikasi lebih cerdas dengan penelusuran kemiripan vektor Firestore.
- Menerapkan AI generatif dengan Genkit.
- Menyiapkan solusi untuk deployment dan integrasi.

### Yang Anda butuhkan

- Browser (misalnya Chrome).
- Editor kode dan terminal.
- Akun Google untuk project Firebase.
- **Billing Blaze** di Firebase (Vertex AI dan Genkit di codelab ini memerlukan paket bayar sesuai penggunaan). Pemula GCP/Firebase mungkin memenuhi syarat [kredit uji coba](https://cloud.google.com/free).

---

## 2. Meninjau aplikasi dan layanan

### Aplikasi web

Anda membangun **Compass** — aplikasi perencanaan liburan. Codelab menambahkan:

- Daftar tujuan yang lebih dinamis (didukung AI).
- Rencana perjalanan otomatis (RAG).

### Layanan

| Layanan | Peran |
| ------- | ----- |
| Genkit | AI generatif di Node.js / Next.js |
| Cloud Firestore | Data + vector search |
| Vertex AI | Gemini dan model embedding |
| Firebase App Hosting (opsional) | Deploy Next.js |

### Verifikasi Node.js

```shell
node -v
```

Gunakan **Node.js 20.0.0 atau lebih baru** (project ini juga mendukung 22 dan 24 sesuai `package.json`).

### Mendapatkan kode

Anda sudah berada di clone repositori codelab ini. Cabang **`end`** berisi solusi lengkap jika ingin membandingkan.

### Struktur folder

| Folder | Deskripsi |
| ------ | --------- |
| `load-firestore-data` | CLI helper untuk mengisi Firestore dari JSON |
| `prompts/` | Dotprompt untuk Genkit |
| `src/` | Aplikasi Next.js + alur Genkit |

### Menginstal Firebase CLI

```shell
firebase --version
```

Perlu versi **13.6+**. Jika belum terpasang atau perlu update:

```shell
npm install -g firebase-tools
# atau
npm update -g firebase-tools
```

### Login ke Firebase

```shell
firebase login
```

Ikuti browser → pilih akun Google → Izinkan.

> **Catatan:** Codelab resmi juga meminta instalasi `gcloud` dan `gcloud auth login`. **Langkah itu dilewati di panduan ini.**

---

## 3. Menyiapkan project Firebase

Semua langkah di bagian ini di **Firebase Console**, kecuali aktivasi API Vertex AI di **Google Cloud Console**.

### Membuat project Firebase

1. Buka [Firebase Console](https://console.firebase.google.com/).
2. Buat project baru (misalnya nama tampilan `Compass Codelab`).
3. Catat **Project ID** (bisa diedit saat pembuatan; tidak bisa diubah setelahnya).
4. Lewati Google Analytics jika hanya untuk codelab.
5. Tunggu provisioning selesai.

### Menambahkan aplikasi web

1. Di Project overview → ikon **Web**.
2. Nickname aplikasi (misalnya `My Compass Codelab App`).
3. Firebase Hosting bisa dilewati untuk sementara.
4. **Register app** → **Continue to console**.

### Upgrade ke paket Blaze

1. Di Firebase Console → **Upgrade** → paket **Blaze**.
2. Tautkan akun Penagihan Cloud (metode pembayaran).

### Menyiapkan Cloud Firestore

1. **Build** → **Firestore Database** → **Create database**.
2. **Standard edition** → ID `(default)`.
3. Pilih region → **Start in test mode** (untuk codelab saja; atur rules sebelum produksi).
4. **Create**.

### Mengaktifkan Vertex AI (pengganti `gcloud services enable`)

Di codelab resmi:

```shell
gcloud services enable aiplatform.googleapis.com
```

**Tanpa gcloud:**

1. Buka [Google Cloud Console](https://console.cloud.google.com/) dengan project yang **sama** dengan Project ID Firebase Anda (pilih project di navbar atas).
2. Menu **APIs & Services** → **Library**.
3. Cari **Vertex AI API**.
4. Klik **Enable**.

Opsional: di halaman yang sama pastikan juga aktif jika diminta nanti:

- **Cloud Firestore API** (biasanya sudah aktif setelah membuat database).

> Perintah `gcloud config set project` dan `gcloud auth application-default set-quota-project` **tidak diperlukan** jika Anda memakai **service account JSON** untuk development lokal (lihat [bagian 4](#kredensial-lokal-tanpa-gcloud)).

---

## 4. Menyiapkan aplikasi web

Ganti `YOUR_PROJECT_ID` dengan Project ID Firebase Anda di semua perintah.

### Mengonfigurasi Firebase CLI

Di root repositori:

```shell
firebase use YOUR_PROJECT_ID
```

### Kredensial lokal (tanpa gcloud)

Codelab resmi meminta:

```shell
gcloud auth application-default login
```

**Tanpa gcloud** — gunakan **Application Default Credentials** dari file service account:

1. Firebase Console → ikon roda gigi → **Project settings** → tab **Service accounts**.
2. **Generate new private key** → unduh JSON.
3. Simpan di luar repo (misalnya `~/secrets/firebase-YOUR_PROJECT_ID.json`). **Jangan commit** file ini ke git.
4. Di terminal (setiap sesi baru), set:

```shell
export GOOGLE_APPLICATION_CREDENTIALS="$HOME/secrets/firebase-YOUR_PROJECT_ID.json"
```

5. Untuk akun service default Firebase, sering sudah cukup untuk Firestore + Vertex di development. Jika impor data atau Genkit gagal dengan error izin, di [Google Cloud Console](https://console.cloud.google.com/) → **IAM & Admin** → **IAM**, edit service account tersebut dan tambahkan peran yang sesuai, misalnya:
   - **Cloud Datastore User** (tulis Firestore untuk skrip impor),
   - **Vertex AI User** (memanggil Gemini / embedding).

Detail singkat ada di [bagian 10](#10-referensi-cepat-auth-tanpa-gcloud).

### Mengimpor data sampel ke Firestore

```shell
cd load-firestore-data
npm ci
node index.js YOUR_PROJECT_ID
cd ..
```

Pastikan `GOOGLE_APPLICATION_CREDENTIALS` sudah di-export di shell yang sama.

Verifikasi di Firebase Console → **Firestore** → koleksi `activities` dan `places` terisi.

### Menghubungkan aplikasi ke project Firebase

1. Firebase Console → **Project settings** → aplikasi web Anda → **Config**.
2. Salin objek `firebaseConfig` (minimal Anda perlu `projectId` dan field lain jika sudah dipakai di kode).
3. Di editor: `src/lib/genkit/genkit.config.ts` — sesuaikan `firebaseConfig` / `projectId` dengan project Anda.
4. Simpan.

### Melihat pratinjau aplikasi

```shell
npm install
npm run dev:next
```

Buka [http://localhost:3000](http://localhost:3000). Coba **Temukan perjalanan impian saya** (data legacy masih hard-coded di beberapa halaman sampai Anda menyelesaikan bagian RAG).

### (Opsional) Menambah atau mengubah data + embedding

Jika Anda ingin memakai dataset sendiri (bukan hanya sampel codelab):

1. Edit atau tambah file di folder **`load-firestore-data/data-origin/`**:
   - `places.json` — field teks untuk RAG: **`knownFor`** (plus metadata tempat lainnya),
   - `activities.json` — teks yang di-embed: **`description`**.

2. Untuk **tempat**, salin dulu ke input embedder (skrip membaca **`load-firestore-data/data/places.json`**):

   ```shell
   cp load-firestore-data/data-origin/places.json load-firestore-data/data/places.json
   ```

3. Dengan **`GOOGLE_APPLICATION_CREDENTIALS`** sudah di-export dan billing/Vertex aktif, jalankan embedding (**`gemini-embedding-001`**, 768 dim → `embedding._values`):

   ```shell
   npm run embed:places -- YOUR_PROJECT_ID
   npm run embed:activities -- YOUR_PROJECT_ID
   ```

   Hasil ada di **`load-firestore-data/data-embedding/`** (`places.json`, `activities.json`). Skrip melewati baris yang sudah punya vektor 768 (bisa dijalankan ulang setelah gagal di tengah).

4. Salin ke folder impor Firestore, lalu impor seperti di atas:

   ```shell
   cp load-firestore-data/data-embedding/places.json load-firestore-data/data/places.json
   cp load-firestore-data/data-embedding/activities.json load-firestore-data/data/activities.json
   cd load-firestore-data && node index.js YOUR_PROJECT_ID
   ```

   Pastikan aktivitas memakai field **`destination`** (slug tempat di `places.ref`) sesuai kode RAG — bukan hanya `destinationRef`, jika JSON Anda masih memakai nama itu.

   **Catatan:** Vektor kosong (`embedding._values: []`) membuat `index.js` gagal dengan *zero length vector*; hanya impor dokumen yang sudah ter-embed atau hapus field `embedding` jika tidak dipakai.

---

## 5. Mempelajari AI generatif dengan Genkit

Genkit menyimpan trace ke Firestore; konfigurasi project sudah di `genkit.config.ts`.

### UI Developer Genkit

Pastikan `GOOGLE_APPLICATION_CREDENTIALS` masih aktif, lalu:

```shell
npm run dev:genkit
```

Buka [http://localhost:4000](http://localhost:4000).

### Berinteraksi dengan Gemini

Coba model / prompt di UI. Contoh: prompt `prompts/1-hello-world`.

### Dotprompt

1. Editor: `prompts/1-hello-world.prompt`
2. UI: `prompts/1-hello-world` → **Run**

### Output terstruktur

1. Periksa `prompts/2-simple-itinerary.prompt`
2. UI: `prompts/2-simple-itinerary` dengan input contoh:

```json
{
  "interests": ["Museums"],
  "place": "Paris"
}
```

### Input multimodal

1. Periksa `prompts/imgDescription.prompt` (`{{media url=this}}`).
2. UI: `prompts/imgDescription` dengan URL gambar, misalnya Menara Eiffel dari Wikipedia (lihat codelab resmi).

---

## 6. Pengambilan dengan penelusuran kemiripan vektor

Data `places` memiliki field `knownFor` dan `embedding` (vektor). Anda perlu **indeks komposit vektor** agar retriever berfungsi.

### Membuat indeks (pengganti `gcloud firestore indexes`)

Codelab resmi memakai perintah panjang `gcloud firestore indexes composite create ...`.

**Tanpa gcloud — opsi A (disarankan): Firebase CLI**

Repo ini sudah berisi definisi indeks di `firestore.indexes.json` (koleksi `places`, field `embedding`, dimensi **768**). Deploy:

```shell
firebase deploy --only firestore:indexes
```

Tunggu indeks selesai dibangun (Firebase Console → Firestore → **Indexes**; status **Enabled**).

**Tanpa gcloud — opsi B: Firebase Console**

1. Firestore → **Indexes** → **Composite** → **Create index**.
2. Collection ID: `places` (collection scope, bukan collection group query global kecuali Anda tahu perbedaannya).
3. Tambahkan field `embedding` dengan tipe **vector**, dimension **768**, konfigurasi flat sesuai dokumentasi Firestore vector search.

### Mengimplementasikan `placesRetriever`

1. UI Genkit: `retrievers/placesRetriever` → **Run** (placeholder).
2. Editor: `src/lib/genkit/placesRetriever.ts` — ganti placeholder `placesRetriever` sesuai TODO di file (blok `defineFirestoreRetriever` yang dikomentari). Pastikan `outputDimensionality: 768` konsisten dengan indeks dan data sampel.

### Menguji retriever

1. UI: `retrievers/placesRetriever`
2. Query contoh:

```json
{
  "content": [{ "text": "UNESCO" }]
}
```

3. Options (opsional):

```json
{
  "limit": 4
}
```

4. **Run** — hasilnya berupa dokumen tempat yang relevan.

---

## 7. Retrieval-Augmented Generation (RAG)

### Perintah dan flow

1. Periksa `prompts/itineraryGen.prompt` (input aktivitas dari retriever).
2. UI / kode: `src/lib/genkit/itineraryFlow.ts`.

### TODO: deskripsi gambar

1. Cari `TODO: 2` di `itineraryFlow.ts`.
2. Ganti placeholder `imgDescription` dengan blok `ai.run('imgDescription', ...)` seperti di komentar di file yang sama.

### Uji `itineraryFlow`

1. UI: `flows/itineraryFlow`
2. Input contoh:

```json
{
  "request": "Sightseeing in Paris",
  "imageUrls": [
    "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4b/La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg/500px-La_Tour_Eiffel_vue_de_la_Tour_Saint-Jacques%2C_Paris_ao%C3%BBt_2014_%282%29.jpg"
  ]
}
```

3. **Run** → periksa output dan **Trace** jika ada error.

### RAG di aplikasi web

```shell
npm run dev
```

- Aplikasi: [http://localhost:3000/gemini](http://localhost:3000/gemini)
- Kode: `src/app/gemini/page.tsx`

---

## 8. Men-deploy dengan Firebase App Hosting

Opsional; memerlukan repositori GitHub.

1. Commit dan push ke GitHub.
2. Firebase Console → **App Hosting** → **Get started** → hubungkan GitHub.
3. Pilih repo, branch `main`, root directory default, backend ID (misalnya `compass`).
4. Pilih aplikasi web Firebase yang sudah didaftarkan.
5. **Finish and deploy** — tunggu build selesai.

### Izin Vertex AI untuk App Hosting (pengganti `gcloud projects add-iam-policy-binding`)

Codelab resmi:

```shell
gcloud projects add-iam-policy-binding YOUR_PROJECT_ID \
  --member "serviceAccount:firebase-app-hosting-compute@YOUR_PROJECT_ID.iam.gserviceaccount.com" \
  --role "roles/aiplatform.user"
```

**Tanpa gcloud:**

1. [Google Cloud Console](https://console.cloud.google.com/) → **IAM & Admin** → **IAM**.
2. **Grant access** (atau edit principal yang ada).
3. **New principals:**  
   `firebase-app-hosting-compute@YOUR_PROJECT_ID.iam.gserviceaccount.com`
4. **Role:** **Vertex AI User**
5. Simpan.

Jika deploy gagal karena izin lain, tambahkan peran yang diminta di log build (mis. akses Firestore) melalui UI yang sama.

### Deploy ulang

Push ke branch yang dikonfigurasi → App Hosting membangun ulang otomatis jika peluncuran otomatis aktif.

---

## 9. Kesimpulan

Anda menyelesaikan alur yang sama dengan codelab resmi — Genkit, Firestore vector search, Vertex AI, dan RAG — **tanpa pernah memasang `gcloud`**.

### Langkah berikutnya

- Eksperimen prompt dan model di Genkit UI.
- [Dokumentasi Genkit](https://firebase.google.com/docs/genkit)
- [Firestore vector search](https://firebase.google.com/docs/firestore/vector-search)
- Codelab asli (dengan langkah `gcloud`): [tautan codelab](https://firebase.google.com/codelabs/ai-genkit-rag?hl=id)

### Deployment alternatif lokal

```shell
npx genkit start
```

(dari folder yang berisi `package.json` aplikasi)

---

## 10. Referensi cepat: auth tanpa gcloud

| Kegiatan | Codelab (gcloud) | Panduan ini |
| -------- | ---------------- | ----------- |
| Login GCP di terminal | `gcloud auth login` | Tidak perlu |
| Project default SDK | `gcloud config set project` | `firebase use YOUR_PROJECT_ID` + `projectId` di config |
| ADC untuk Node lokal | `gcloud auth application-default login` | `export GOOGLE_APPLICATION_CREDENTIALS=.../service-account.json` |
| Kuota ADC | `gcloud auth application-default set-quota-project` | Umumnya tidak perlu dengan service account |
| Aktifkan Vertex AI | `gcloud services enable aiplatform.googleapis.com` | Cloud Console → Enable Vertex AI API |
| Indeks vektor Firestore | `gcloud firestore indexes composite create ...` | `firebase deploy --only firestore:indexes` atau UI Indexes |
| IAM App Hosting | `gcloud projects add-iam-policy-binding ...` | Cloud Console → IAM → Vertex AI User |

### Menjaga shell tetap terautentikasi

Tambahkan ke `~/.zshrc` atau `~/.bashrc` (sesuaikan path):

```shell
export GOOGLE_APPLICATION_CREDENTIALS="$HOME/secrets/firebase-YOUR_PROJECT_ID.json"
```

Buka terminal baru atau `source ~/.zshrc` sebelum `node index.js`, `npm run dev:genkit`, atau `npm run dev`.

### Troubleshooting umum

| Gejala | Kemungkinan penyebab | Tindakan |
| ------ | -------------------- | -------- |
| `Could not load the default credentials` | `GOOGLE_APPLICATION_CREDENTIALS` tidak diset atau path salah | Export ulang variabel; pastikan file JSON ada |
| Permission denied ke Firestore / Vertex | Service account kurang peran | Tambah **Cloud Datastore User** / **Vertex AI User** di IAM |
| Retriever kosong atau error indeks | Indeks vektor belum **Enabled** | Cek Firestore Indexes; jalankan `firebase deploy --only firestore:indexes` |
| Model / quota Vertex | API belum di-enable atau billing | Enable Vertex AI API; pastikan Blaze aktif |
| **429 RESOURCE_EXHAUSTED** pada `gemini-3.5-flash` | Kuota Vertex project **habis** (bukan salah region); retry kode tidak menambah kuota | Tunggu 5–15 menit tanpa Run berulang; atau pakai **API key AI Studio** untuk generate (embedding tetap Vertex), lihat di bawah |

### Jika Vertex selalu 429 (development)

Retry di `itineraryFlow` **sudah jalan** (lihat log `Vertex 429 — waiting … before retry`) tetapi bisa tetap gagal kalau kuota project **0 / penuh**.

1. Buat API key di [Google AI Studio](https://aistudio.google.com/apikey).
2. Di terminal yang sama dengan `npm run dev:genkit`:

```shell
export GEMINI_API_KEY="AIza..."
npm run dev:genkit
```

3. Saat startup harus muncul log: `generation model: googleai/gemini-2.5-flash`. Itinerary memakai kuota **Developer API**, bukan Vertex; **RAG embed** tetap lewat Vertex (`gemini-embedding-001`).

Opsional: paksa model dengan `export GENKIT_GENERATION_MODEL=googleai/gemini-2.5-flash`.

Untuk production/codelab penuh, minta peningkatan kuota di [Cloud Console → Quotas](https://console.cloud.google.com/iam-admin/quotas) (filter **Vertex AI API**, region `asia-southeast1`).

---

*Panduan ini hanya dokumentasi lokal untuk repositori codelab; tidak menggantikan halaman codelab resmi di firebase.google.com.*