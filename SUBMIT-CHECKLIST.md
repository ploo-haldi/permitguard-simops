# Submit checklist — PermitGuard SIMOPS (Codegeist 2026)

Status saat checklist ini dibuat: **belum deploy, belum submit**. Build lokal
terverifikasi; satu-satunya blocker untuk mulai deploy adalah nilai scoped
Forge API token yang belum disalin pemilik akun. Jangan kirim token lewat chat.

Deadline: **23 Des 2026 03:00 WIB**. Kategori: **Apps for Specialized
Industries**. Bonus: **Best Agents (Rovo)** + **Best app with Atlassian MCP**.

## A. Sudah beres tanpa token

- [x] Rule engine + parser + UI Kit board/panel + Rovo agent + MCP actions.
- [x] Demo plant satu klik, idempotent, tanggal relatif terhadap waktu seed.
- [x] Narasi demo terkunci: **25 / 75 / 75 / 100**.
- [x] `npm run check` lolos (46/46 tes + lint).
- [x] JSX ter-parse; `manifest.yml` YAML valid.
- [x] Draft Devpost di `SUBMISSION.md`; skrip/storyboard di `DEMO.md`.
- [x] Tidak ada panggilan Forge LLM (tidak ada biaya LLM).

## B. Token (pemilik akun, jalur aman)

- [ ] Salin nilai token scoped Forge yang sudah dibuat dari dialog browser
      sebelum dialog ditutup; Atlassian tidak bisa memulihkannya sesudah itu.
      Bila dialog sudah tertutup, buat token scoped Forge baru.
- [ ] Simpan hanya di Secure Vault / password manager. **Jangan** tempel di
      chat, repo, `manifest.yml`, atau file proyek.
- [ ] `forge login` memakai email Atlassian pemilik + token tersebut.
- [ ] Verifikasi login berhasil sebelum lanjut; bila gagal, berhenti dan
      perbaiki token/scope — jangan ganti akun.

## C. App ID, deploy, install demo site

- [ ] Node 22.23.4+ atau 24.22.1+ dan `@forge/cli` terpasang.
- [ ] `forge create` sekali untuk mengalokasikan app ID asli.
- [ ] Ganti `REPLACE_WITH_FORGE_APP_ID` di `manifest.yml` dengan app ID asli;
      jangan ubah modul/scope lain pada langkah ini.
- [ ] `forge site provision` untuk demo site gratis dengan Rovo, atau pakai
      developer site yang sudah ada.
- [ ] `forge deploy` lalu `forge install --demo-site`.
- [ ] Bila deploy menolak manifest/scope: catat error persisnya, perbaiki
      seperlunya, jalankan lagi `npm run check`, baru deploy ulang.

## D. Verifikasi di site nyata (gerbang sebelum video/submit)

- [ ] Buka project Jira → **PermitGuard SIMOPS** → **Load demo plant**.
- [ ] Board persis: confined-space **NOT READY 25**; hot-work dan
      fuel-transfer **NOT READY 75**; pump inspection
      **READY FOR HUMAN APPROVAL 100**.
- [ ] Klik **Load demo plant** sekali lagi: tidak ada duplikat demo.
- [ ] Issue panel permit demo menampilkan verdict/bukti/fix yang sama;
      tombol **Refresh** bekerja.
- [ ] Rovo agent menjawab "Which permits in this project conflict?" dan
      "Explain the blockers on this permit." dengan bukti, tanpa pernah
      menyatakan pekerjaan diizinkan/aman dimulai.
- [ ] Tiga MCP tools terdaftar: `check-permit`, `find-conflicts`,
      `explain-blockers`; output terstruktur (summary/checks/nextAction).
- [ ] Bila angka demo bukan 25/75/75/100: **jangan rekam, jangan submit** —
      diagnosis dulu sampai narasi pulih.

## E. Production + installation link juri

- [ ] `forge deploy -e production`.
- [ ] Di Developer Console, aktifkan **Sharing** pada distribution controls.
- [ ] Salin installation link; uji link itu di sesi bersih sampai halaman
      instalasi tampil benar.
- [ ] Tempel link ke placeholder di `SUBMISSION.md` dan formulir Devpost.

## F. Video demo (<5 menit)

- [ ] Rekam mengikuti storyboard `DEMO.md` (target ±4:40, inti <3 menit).
- [ ] Tampilkan app asli di demo site; jangan klaim otorisasi otomatis.
- [ ] Narasi/caption bahasa Inggris; cek tidak ada token/email pribadi tampil.
- [ ] Upload YouTube **publik**, judul + deskripsi dari `DEMO.md`.
- [ ] Tonton ulang hasil upload: suara/caption jelas, board 25/75/75/100
      terbaca, durasi <5:00.
- [ ] Tempel URL YouTube ke placeholder di `SUBMISSION.md` dan Devpost.

## G. Devpost final

- [ ] Kategori **Apps for Specialized Industries**; bonus Rovo + MCP dipilih.
- [ ] Tagline, Inspiration, What it does, How we built it, Challenges,
      Accomplishments, What we learned, What's next dari `SUBMISSION.md`.
- [ ] Built with: Atlassian Forge, UI Kit, Jira REST API, Rovo agent,
      Atlassian MCP (`rovo:mcp`).
- [ ] Try it out: installation link + instruksi judge testing 2 menit.
- [ ] Video YouTube publik <5 menit terpasang dan bisa diputar.
- [ ] Semua materi bahasa Inggris; tidak ada placeholder `[...]` tersisa.
- [ ] Preview submission sekali penuh, baru submit sebelum
      **23 Des 2026 03:00 WIB**; simpan bukti/URL submission.
