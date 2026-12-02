// =====================================================================
// KUIS HARIAN TKA — pemilihan soal & riwayat ID soal (fungsi murni)
// ---------------------------------------------------------------------
// Satu-satunya implementasi algoritma Kuis Harian: dipakai app.js di browser
// (window.KuisHarian) dan diuji di Node (require) oleh alat/uji-kuis-harian.js.
// Tidak membaca/menulis localStorage dan tidak menyentuh DOM; acak memakai rng
// yang diinjeksi (default Math.random) agar hasil tes bisa deterministik.
//
// Aturan pemilihan (keputusan audit L-3 varian C, diperbaiki N-1 opsi 1):
//  1. Tepat 15 soal: 3 mudah, 6 sedang, 6 sulit; tanpa ID ganda.
//  2. Bentuk soal: sepertiga PGK (5 = 3 pilih-banyak + 2 kategori). Sebaran PGK
//     per tingkat diambil dari stok yang belum pernah dipakai bila stok itu masih
//     cukup untuk 5 PGK; bila tidak, dari seluruh stok (PGK lama dipakai ulang
//     sehingga PGK tetap terwakili).
//  3. Kompetensi: kuota per elemen kisi-kisi sebanding jumlah indikatornya;
//     kuota boleh terlampaui 1 soal. Satu indikator paling banyak
//     MAKS_PER_INDIKATOR soal per sesi.
//  4. Urutan prioritas tiap slot (tingkat selalu tepat):
//       bentuk sesuai slot → elemen dalam toleransi → indikator di bawah batas →
//       belum pernah dipakai → elemen masih kurang → indikator baru →
//       jenis PGK masih kurang → acak.
//     Fallback terdokumentasi (hanya bila tidak ada kandidat yang lebih baik):
//     bentuk lain di tingkat yang sama → elemen melewati toleransi → indikator
//     melewati batas → soal yang pernah dipakai. Soal tanpa indikator selalu
//     menjadi cadangan terakhir pada urutan elemen.
// =====================================================================
(function (akar) {
  "use strict";

  const URUTAN = ["mudah", "sedang", "sulit"];
  const KOMPOSISI = Object.freeze({ mudah: 3, sedang: 6, sulit: 6 });
  const JUMLAH = 15;
  const PORSI_PGK = 1 / 3;
  const PORSI_PGK_PILIH_BANYAK = 0.6;
  const TOLERANSI_ELEMEN = 1;
  const MAKS_PER_INDIKATOR = 2;

  const bentuk = (q) => (q.type === "pg" ? "PG" : "PGK");

  function acak(daftar, rng = Math.random) {
    const hasil = daftar.slice();
    for (let i = hasil.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [hasil[i], hasil[j]] = [hasil[j], hasil[i]];
    }
    return hasil;
  }

  // Target bentuk per tingkat (sel "tingkat|PG" / "tingkat|PGK"); PGK dibagi sebanding target
  // tingkat dan dibatasi stok PGK tiap tingkat (sisa pembagian terbesar).
  function targetBentuk(pool, perTingkat = KOMPOSISI) {
    const jumlah = URUTAN.reduce((t, k) => t + perTingkat[k], 0);
    const totalPGK = Math.round(jumlah * PORSI_PGK);
    const stokPGK = {};
    URUTAN.forEach((t) => { stokPGK[t] = pool.filter((q) => q.difficulty === t && bentuk(q) === "PGK").length; });
    const batas = (t) => Math.min(stokPGK[t], perTingkat[t]);

    const pgk = { mudah: 0, sedang: 0, sulit: 0 };
    let sisa = totalPGK;
    for (let putaran = 0; putaran < 5 && sisa > 0; putaran++) {
      const bisa = URUTAN.filter((t) => pgk[t] < batas(t));
      const bobot = bisa.reduce((t, k) => t + perTingkat[k], 0);
      if (!bobot) break;
      const jatah = bisa.map((t) => {
        const ideal = (sisa * perTingkat[t]) / bobot;
        return { t, bulat: Math.floor(ideal), pecahan: ideal - Math.floor(ideal) };
      });
      let terbagi = 0;
      jatah.forEach((j) => { const tambah = Math.min(j.bulat, batas(j.t) - pgk[j.t]); pgk[j.t] += tambah; terbagi += tambah; });
      jatah.sort((a, b) => b.pecahan - a.pecahan).forEach((j) => {
        if (terbagi < sisa && pgk[j.t] < batas(j.t)) { pgk[j.t]++; terbagi++; }
      });
      sisa -= terbagi;
      if (!terbagi) break;
    }

    const sel = {};
    URUTAN.forEach((t) => { sel[t + "|PGK"] = pgk[t]; sel[t + "|PG"] = perTingkat[t] - pgk[t]; });
    const totalAkhir = pgk.mudah + pgk.sedang + pgk.sulit;
    const pilihBanyak = Math.round(totalAkhir * PORSI_PGK_PILIH_BANYAK);
    return { sel, jenisPGK: { pgk: pilihBanyak, pgk_kategori: totalAkhir - pilihBanyak } };
  }

  // Kuota soal per elemen kisi-kisi, sebanding jumlah indikator tiap elemen
  // (sisa pembagian terbesar; seri diundi dengan rng). null bila kisi-kisi tidak tersedia.
  function kuotaElemen(kisiMapel, jumlah = JUMLAH, rng = Math.random) {
    const elemen = kisiMapel && Array.isArray(kisiMapel.elemen) ? kisiMapel.elemen : null;
    if (!elemen || !elemen.length) return null;
    const total = elemen.reduce((t, e) => t + (Array.isArray(e.nomor) ? e.nomor.length : 0), 0);
    if (!total) return null;
    const mentah = elemen.map((e, i) => ({ i, v: (jumlah * e.nomor.length) / total, undi: rng() }));
    const kuota = mentah.map((m) => Math.floor(m.v));
    const kurang = jumlah - kuota.reduce((t, k) => t + k, 0);
    mentah
      .sort((a, b) => (b.v - Math.floor(b.v)) - (a.v - Math.floor(a.v)) || a.undi - b.undi)
      .slice(0, kurang)
      .forEach((m) => { kuota[m.i]++; });
    return kuota;
  }

  // Daftar ID yang pernah dipakai untuk satu mapel; tahan terhadap data rusak/versi lama.
  function bacaRiwayat(tersimpan, mapel) {
    if (!tersimpan || typeof tersimpan !== "object" || Array.isArray(tersimpan)) return [];
    const daftar = tersimpan[mapel];
    return Array.isArray(daftar) ? [...new Set(daftar.filter((id) => typeof id === "string" && id))] : [];
  }

  // Objek riwayat baru (tidak mengubah masukan): ID lama + ID sesi ini, tanpa duplikat.
  // Mapel lain dipertahankan bila datanya berbentuk daftar.
  function catatRiwayat(tersimpan, mapel, soal) {
    const dasar = tersimpan && typeof tersimpan === "object" && !Array.isArray(tersimpan) ? tersimpan : {};
    const hasil = {};
    Object.keys(dasar).forEach((k) => { if (Array.isArray(dasar[k])) hasil[k] = bacaRiwayat(dasar, k); });
    const baru = (Array.isArray(soal) ? soal : []).map((q) => q && q.id).filter((id) => typeof id === "string" && id);
    hasil[mapel] = [...new Set([...bacaRiwayat(dasar, mapel), ...baru])];
    return hasil;
  }

  // Pilih soal satu sesi.
  // opsi: { dipakai: ID yang pernah dipakai, kisiMapel: kisiKisiTKA[mapel],
  //         indikator: q => nomor indikator | null, rng: () => [0,1) }
  // Hasil: { soal: [15 soal teracak], kekurangan: null | { tingkat, dibutuhkan, tersedia }, kuota }
  function pilihSoal(pool, opsi = {}) {
    const rng = typeof opsi.rng === "function" ? opsi.rng : Math.random;
    const indikator = typeof opsi.indikator === "function" ? opsi.indikator : (q) => q.indikator ?? null;
    const kisiMapel = opsi.kisiMapel || null;
    const dipakai = new Set([...(opsi.dipakai || [])].filter((id) => typeof id === "string"));

    const terlihat = new Set();
    const valid = (Array.isArray(pool) ? pool : []).filter((q) => {
      if (!q || typeof q.id !== "string" || !Object.prototype.hasOwnProperty.call(KOMPOSISI, q.difficulty)) return false;
      if (terlihat.has(q.id)) return false;
      terlihat.add(q.id);
      return true;
    });

    for (const t of URUTAN) {
      const tersedia = valid.filter((q) => q.difficulty === t).length;
      if (tersedia < KOMPOSISI[t]) return { soal: [], kekurangan: { tingkat: t, dibutuhkan: KOMPOSISI[t], tersedia }, kuota: null };
    }

    const kuota = kuotaElemen(kisiMapel, JUMLAH, rng);
    const elemenDari = (n) => (kisiMapel && kuota ? kisiMapel.elemen.findIndex((e) => e.nomor.includes(n)) : -1);
    const info = new Map(valid.map((q) => {
      const n = indikator(q);
      // Tanpa kisi-kisi: nomor indikator mentah tetap dipakai untuk menyebar soal antarindikator
      const sah = n == null ? null : kisiMapel ? (kisiMapel.indikator && kisiMapel.indikator[n] ? n : null) : n;
      return [q.id, { n: sah, e: sah == null ? -1 : elemenDari(sah), bentuk: bentuk(q), segar: !dipakai.has(q.id) }];
    }));

    const segar = valid.filter((q) => info.get(q.id).segar);
    const cukupSegar = URUTAN.every((t) => segar.filter((q) => q.difficulty === t).length >= KOMPOSISI[t]);
    // Sebaran PGK dari stok segar hanya bila stok segar masih memenuhi jumlah PGK yang
    // bisa dicapai seluruh stok; bila tidak, pakai seluruh stok agar PGK tetap terwakili.
    const jumlahPGK = (t) => URUTAN.reduce((a, k) => a + t.sel[k + "|PGK"], 0);
    const targetSemua = targetBentuk(valid, KOMPOSISI);
    // Alokasikan slot PGK dari stok segar terlebih dahulu, tanpa mensyaratkan
    // stok segar PG/total per tingkat masih memenuhi seluruh kuota 3/6/6.
    // Jika PGK segar kurang dari lima, isi kekurangannya dari stok lama yang
    // tersedia; pilih tingkat dengan stok PGK lama terbanyak agar tidak
    // mengunci satu slot PGK mudah setiap sesi.
    const targetSegar = targetBentuk(segar, KOMPOSISI);
    const target = {
      sel: { ...targetSegar.sel },
      jenisPGK: { pgk: 0, pgk_kategori: 0 }
    };
    let sisaPGK = Math.max(0, jumlahPGK(targetSemua) - jumlahPGK(target));
    const stokPGKLama = (t) => valid.filter((q) =>
      q.difficulty === t && info.get(q.id).bentuk === "PGK" && !info.get(q.id).segar
    ).length;
    const tingkatCadangan = URUTAN.slice().sort((a, b) =>
      stokPGKLama(b) - stokPGKLama(a) ||
      (targetSemua.sel[b + "|PGK"] - target.sel[b + "|PGK"]) -
      (targetSemua.sel[a + "|PGK"] - target.sel[a + "|PGK"]) ||
      URUTAN.indexOf(b) - URUTAN.indexOf(a)
    );
    for (const t of tingkatCadangan) {
      const kapasitas = KOMPOSISI[t] - target.sel[t + "|PGK"];
      const tambah = Math.min(sisaPGK, kapasitas, stokPGKLama(t));
      target.sel[t + "|PGK"] += tambah;
      target.sel[t + "|PG"] -= tambah;
      sisaPGK -= tambah;
      if (!sisaPGK) break;
    }
    const totalPGKTarget = jumlahPGK(target);
    const pilihBanyak = Math.round(totalPGKTarget * PORSI_PGK_PILIH_BANYAK);
    target.jenisPGK = { pgk: pilihBanyak, pgk_kategori: totalPGKTarget - pilihBanyak };

    // Slot: sel dengan stok segar paling sedikit per slot diisi lebih dulu
    const urutanSel = Object.keys(target.sel)
      .filter((sel) => target.sel[sel] > 0)
      .map((sel) => {
        const [t, b] = sel.split("|");
        const stok = segar.filter((q) => q.difficulty === t && info.get(q.id).bentuk === b).length;
        return { sel, langka: stok / target.sel[sel], undi: rng() };
      })
      .sort((a, b) => a.langka - b.langka || a.undi - b.undi);

    const terpilih = [];
    const idTerpilih = new Set();
    const perElemen = {};
    const perIndikator = {};
    const perJenis = { pgk: 0, pgk_kategori: 0 };

    const kunci = (q, bentukSlot) => {
      const m = info.get(q.id);
      const isi = perElemen[m.e] || 0;
      const adaKuota = kuota && m.e >= 0;
      const isiIndikator = m.n == null ? 0 : perIndikator[m.n] || 0;
      return [
        // Batas pemerataan elemen adalah pagar utama: jangan memilih soal
        // yang melampaui kuota+toleransi bila masih ada kandidat di bawahnya.
        kuota ? (adaKuota ? (isi < kuota[m.e] + TOLERANSI_ELEMEN ? 1 : 0) : 1) : 1,
        m.bentuk === bentukSlot ? 1 : 0,
        // Batas indikator lebih kuat daripada preferensi kebaruan:
        // soal baru hanya menang di antara kandidat yang masih memenuhi
        // batas maksimal indikator. Soal tanpa indikator tetap netral.
        isiIndikator < MAKS_PER_INDIKATOR ? 1 : 0,
        m.segar ? 1 : 0,
        kuota ? (adaKuota ? (isi < kuota[m.e] ? 1 : 0) : -1) : 0,
        m.n != null && isiIndikator === 0 ? 1 : 0,
        m.bentuk === "PGK" && (target.jenisPGK[q.type] || 0) > (perJenis[q.type] || 0) ? 1 : 0
      ];
    };

    for (const { sel } of urutanSel) {
      const [tingkat, bentukSlot] = sel.split("|");
      for (let k = 0; k < target.sel[sel]; k++) {
        let terbaik = [];
        let kunciTerbaik = null;
        for (const q of valid) {
          if (q.difficulty !== tingkat || idTerpilih.has(q.id)) continue;
          const kq = kunci(q, bentukSlot);
          const beda = kunciTerbaik ? kq.findIndex((v, i) => v !== kunciTerbaik[i]) : 0;
          if (!kunciTerbaik || (beda >= 0 && kq[beda] > kunciTerbaik[beda])) { kunciTerbaik = kq; terbaik = [q]; }
          else if (beda < 0) terbaik.push(q);
        }
        const q = terbaik[Math.floor(rng() * terbaik.length)];
        const m = info.get(q.id);
        terpilih.push(q);
        idTerpilih.add(q.id);
        if (m.e >= 0) perElemen[m.e] = (perElemen[m.e] || 0) + 1;
        if (m.n != null) perIndikator[m.n] = (perIndikator[m.n] || 0) + 1;
        if (m.bentuk === "PGK" && Object.prototype.hasOwnProperty.call(perJenis, q.type)) perJenis[q.type]++;
      }
    }

    return { soal: acak(terpilih, rng), kekurangan: null, kuota };
  }

  const api = Object.freeze({
    URUTAN, KOMPOSISI, JUMLAH, PORSI_PGK, PORSI_PGK_PILIH_BANYAK, TOLERANSI_ELEMEN, MAKS_PER_INDIKATOR,
    acak, targetBentuk, kuotaElemen, bacaRiwayat, catatRiwayat, pilihSoal
  });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (akar && typeof akar === "object") akar.KuisHarian = api;
})(typeof window !== "undefined" ? window : null);
