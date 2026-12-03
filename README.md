<div align="center">
  <img src="assets/logo-qrsnip.png" alt="QR Snip logo" width="180">
  <h1>QR Snip</h1>
  <p><strong>Scan QR codes from anywhere on your Windows screen.</strong></p>
  <p><a href="releases/latest"><strong>Download the latest release / Unduh rilis terbaru</strong></a></p>
  <p>
    <a href="#english">English</a> ·
    <a href="#bahasa-indonesia">Bahasa Indonesia</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/platform-Windows%2010%2F11-0078D4?logo=windows" alt="Windows 10 and 11">
    <img src="https://img.shields.io/badge/runtime-Electron-47848F?logo=electron" alt="Electron">
    <img src="https://img.shields.io/badge/license-MIT-green.svg" alt="MIT License">
  </p>
</div>

**QR Snip** is a lightweight Windows desktop utility that captures a selected area of your screen, decodes one or more QR codes, and lets you open web links or copy decoded content. It lives in the system tray so scanning is available with a keyboard shortcut.

> **Language / Bahasa:** This README is available in [English](#english) and [Bahasa Indonesia](#bahasa-indonesia).

---

<a id="english"></a>

## English

### Features

- Select a region on any connected display, or scan the full screen.
- Decode multiple QR codes from one selection.
- Improve recognition with image padding and scaling; handle inverted, small, and large codes.
- Open `http://` and `https://` links in the default browser or choose an installed browser.
- Display non-link QR content as text and copy it to the clipboard.
- Keep the app in the system tray and optionally start it when Windows starts.
- Run QR decoding in a worker thread to keep the app responsive.

### Get started

#### Download the portable app

Download `QR-Snip-<version>-portable.exe` from the project's [GitHub Releases](releases/latest) and run it. The portable build does not require a separate installer.

#### Scan a QR code

1. Press **Ctrl + Shift + Q**, click the tray icon, or choose **Scan QR** from the tray menu.
2. Drag to select the area containing the QR code. Include the complete code and its border for best results.
3. Use **Enter** or double-click to scan the entire screen instead.
4. Choose a browser to open a detected web link, or copy the decoded content.

| Action | Control |
| --- | --- |
| Start a scan | `Ctrl + Shift + Q`, tray icon, or tray menu |
| Scan the entire screen | `Enter` or double-click in the selection overlay |
| Cancel selection | `Esc` or right-click |
| Close the results window | `Esc` or **Close** |
| Keep QR Snip running | Close the main window; the app remains in the tray |
| Exit QR Snip completely | Choose **Quit** from the tray menu |

The global shortcut may be unavailable if another application has already registered it. In that case, start scanning from the app window or tray menu.

### Settings

- **Always open in the default browser** skips the browser chooser when a link is detected.
- **Start when Windows starts** launches the packaged app quietly in the tray at sign-in.

Settings are stored in the application's Electron `userData` directory. The auto-start option is applied to packaged builds; it is not configured while running from source.

### Security and privacy

- Screen capture and QR decoding are performed locally by the desktop app. The source contains no upload or analytics flow.
- Only valid `http://` and `https://` URLs are opened. Other QR payloads—including `file:`, `javascript:`, `mailto:`, Wi-Fi configuration, and plain text—are shown as text and are not launched.
- QR payloads are inserted into the results UI as text, not interpreted as HTML.
- The Electron renderer uses context isolation, disables Node.js integration, and exposes a limited API through the preload script.
- Use the same care with QR links as with links from any other source; verify a destination before opening it.

### Requirements

- Windows 10 or Windows 11, 64-bit. Browser discovery reads the Windows registry, and the portable build target is Windows x64.
- Node.js and npm for running from source or building.
- A compatible browser is recommended for opening links. QR Snip can still display and copy decoded content if no browser is detected.

### Run from source

```bash
npm install
npm start
```

The main window can be closed while developing; QR Snip stays in the system tray. Use the tray menu's **Quit** command to exit.

### Run tests

```bash
npm test
```

The test suite covers QR decoding (including multi-code, inverted, noisy, small, and large images), worker-thread decoding, URL classification, and Windows registry-output parsers. Tests generate sample QR images locally.

### Build the portable Windows executable

```bash
npm run dist
```

The build is configured for a portable Windows x64 executable. The output is written to `dist/` and named `QR-Snip-<version>-portable.exe`, where the version comes from `package.json`. The build requires the development dependencies installed by `npm install`.

### Project structure

| Path | Responsibility |
| --- | --- |
| `src/main.js` | Electron app lifecycle, tray menu, global shortcut, display capture, scan flow, settings, and result actions |
| `src/decoder.js` | QR decoding, image variants, and multi-code search |
| `src/decode-async.js` / `src/decode-worker.js` | Run decoding in a worker thread |
| `src/links.js` | Classify decoded content and allow only HTTP(S) links to open |
| `src/browsers.js` | Discover installed browsers and the default HTTPS handler from the Windows registry |
| `src/preload.js` | Expose the limited renderer-to-main-process API |
| `src/web/` | Main window, screen-selection overlay, results window, and their UI assets |
| `assets/` | README logo, app icon, and tray icon |
| `test/decoder.test.js` | Decoder, link-classification, and registry-parser tests |

### Troubleshooting

| Issue | What to try |
| --- | --- |
| Shortcut does not start a scan | Use the main-window button or tray menu; another app may own the shortcut. |
| No QR code is found | Select the whole QR code, including its quiet border. Avoid blurry, obstructed, or very low-contrast images. |
| A link does not open | Confirm that a browser is installed and that Windows has a default app for HTTP/HTTPS links. You can still copy the QR content. |
| The portable executable is flagged by Windows | The build configuration does not sign the executable. Verify that you downloaded it from the project's official release page before running it. |

### License

This project is released under the **MIT License**. See [`LICENSE`](LICENSE) for the full terms.

---

<a id="bahasa-indonesia"></a>

## Bahasa Indonesia

### Fitur

- Pilih area pada layar mana pun yang terhubung, atau pindai seluruh layar.
- Temukan beberapa QR code dalam satu area pilihan.
- Tingkatkan peluang pemindaian melalui padding dan penskalaan gambar; mendukung QR terbalik, kecil, maupun besar.
- Buka tautan `http://` dan `https://` di browser default atau pilih browser yang terpasang.
- Tampilkan isi QR non-tautan sebagai teks dan salin ke clipboard.
- Tetap berjalan di system tray dan dapat dijalankan saat Windows dimulai.
- Proses decoding berjalan di worker thread agar aplikasi tetap responsif.

### Mulai menggunakan

#### Unduh aplikasi portable

Unduh `QR-Snip-<versi>-portable.exe` dari bagian [GitHub Releases](releases/latest) proyek, lalu jalankan. Build portable tidak memerlukan installer terpisah.

#### Pindai QR code

1. Tekan **Ctrl + Shift + Q**, klik ikon tray, atau pilih **Scan QR** dari menu tray.
2. Seret untuk memilih area yang berisi QR code. Sertakan seluruh kode beserta tepinya agar hasil lebih baik.
3. Tekan **Enter** atau klik dua kali untuk memindai seluruh layar.
4. Pilih browser untuk membuka tautan yang ditemukan, atau salin isi QR.

| Aksi | Kontrol |
| --- | --- |
| Memulai pemindaian | `Ctrl + Shift + Q`, ikon tray, atau menu tray |
| Memindai seluruh layar | `Enter` atau klik dua kali pada overlay pemilihan |
| Membatalkan pemilihan | `Esc` atau klik kanan |
| Menutup jendela hasil | `Esc` atau **Tutup** |
| Membiarkan QR Snip berjalan | Tutup jendela utama; aplikasi tetap aktif di tray |
| Keluar sepenuhnya | Pilih **Quit** dari menu tray |

Pintasan global mungkin tidak tersedia jika sudah digunakan aplikasi lain. Jika demikian, mulai pemindaian dari jendela aplikasi atau menu tray.

### Pengaturan

- **Selalu buka di browser default** melewati pilihan browser saat QR berisi tautan.
- **Jalankan saat Windows menyala** menjalankan aplikasi terpaket secara senyap di tray ketika pengguna masuk ke Windows.

Pengaturan disimpan di direktori `userData` milik Electron. Opsi mulai otomatis diterapkan pada build terpaket dan tidak dikonfigurasi saat aplikasi dijalankan dari source.

### Keamanan dan privasi

- Tangkapan layar dan decoding QR dilakukan secara lokal oleh aplikasi desktop. Source code tidak memiliki alur unggah atau analitik.
- Hanya URL valid `http://` dan `https://` yang dapat dibuka. Payload QR lain—termasuk `file:`, `javascript:`, `mailto:`, konfigurasi Wi-Fi, dan teks biasa—ditampilkan sebagai teks dan tidak dijalankan.
- Payload QR dimasukkan ke UI sebagai teks, bukan ditafsirkan sebagai HTML.
- Renderer Electron menggunakan context isolation, menonaktifkan integrasi Node.js, dan menerima API terbatas melalui skrip preload.
- Tetap periksa tujuan tautan QR sebelum membukanya, sebagaimana tautan dari sumber lainnya.

### Persyaratan

- Windows 10 atau Windows 11, 64-bit. Deteksi browser membaca Windows registry dan target build portable adalah Windows x64.
- Node.js dan npm untuk menjalankan source atau membuat build.
- Browser yang kompatibel disarankan untuk membuka tautan. QR Snip tetap dapat menampilkan dan menyalin isi QR jika browser tidak terdeteksi.

### Menjalankan dari source

```bash
npm install
npm start
```

Saat pengembangan, menutup jendela utama tidak menghentikan aplikasi; QR Snip tetap berjalan di system tray. Gunakan perintah **Quit** di menu tray untuk keluar.

### Menjalankan tes

```bash
npm test
```

Test suite mencakup decoding QR (termasuk banyak kode, warna terbalik, gambar ber-noise, ukuran kecil dan besar), decoding melalui worker thread, klasifikasi URL, serta parser keluaran Windows registry. Gambar QR contoh dibuat secara lokal oleh tes.

### Membuat executable Windows portable

```bash
npm run dist
```

Konfigurasi build menghasilkan executable portable Windows x64. Hasilnya disimpan di `dist/` dengan nama `QR-Snip-<versi>-portable.exe`; nomor versi berasal dari `package.json`. Build memerlukan development dependencies yang dipasang melalui `npm install`.

### Struktur proyek

| Path | Tanggung jawab |
| --- | --- |
| `src/main.js` | Siklus hidup Electron, menu tray, pintasan global, tangkapan layar, alur pemindaian, pengaturan, dan aksi hasil |
| `src/decoder.js` | Decoding QR, varian gambar, dan pencarian banyak QR |
| `src/decode-async.js` / `src/decode-worker.js` | Menjalankan decoding di worker thread |
| `src/links.js` | Mengklasifikasikan isi QR dan hanya mengizinkan tautan HTTP(S) dibuka |
| `src/browsers.js` | Mendeteksi browser terpasang dan handler HTTPS default melalui Windows registry |
| `src/preload.js` | Menyediakan API terbatas dari renderer ke proses utama |
| `src/web/` | Jendela utama, overlay pemilihan layar, jendela hasil, dan aset UI |
| `assets/` | Logo README, ikon aplikasi, dan ikon tray |
| `test/decoder.test.js` | Tes decoder, klasifikasi tautan, dan parser registry |

### Pemecahan masalah

| Kendala | Yang dapat dicoba |
| --- | --- |
| Pintasan tidak memulai pemindaian | Gunakan tombol di jendela utama atau menu tray; pintasan mungkin sedang digunakan aplikasi lain. |
| QR code tidak ditemukan | Pilih seluruh QR beserta tepi kosongnya. Hindari gambar buram, tertutup, atau memiliki kontras sangat rendah. |
| Tautan tidak terbuka | Pastikan browser terpasang dan Windows memiliki aplikasi default untuk tautan HTTP/HTTPS. Isi QR tetap dapat disalin. |
| Executable portable ditandai Windows | Konfigurasi build tidak menandatangani executable. Pastikan file diunduh dari halaman rilis resmi proyek sebelum menjalankannya. |

### Lisensi

Proyek ini dirilis dengan **MIT License**. Lihat [`LICENSE`](LICENSE) untuk ketentuan lengkap.

