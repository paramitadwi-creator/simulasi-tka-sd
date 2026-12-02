#!/usr/bin/env node
// Uji algoritma Kuis Harian (js/kuis-harian.js) tanpa browser, memakai bank soal asli.
//   node alat/uji-kuis-harian.js            jalankan semua uji (3.000 sesi per mapel)
//   node alat/uji-kuis-harian.js --ringkas  juga cetak distribusi per mapel
// Modul yang diuji adalah berkas yang sama dengan yang dimuat index.html (window.KuisHarian).
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const AKAR = path.resolve(__dirname, "..");
const KH = require(path.join(AKAR, "js/kuis-harian.js"));
const SESI = 3000;
const ringkas = process.argv.includes("--ringkas");

// ---------- Muat bank soal & kisi-kisi persis urutan index.html (seperti validasi-bank-utama.js) ----------
const LEWATI = new Set(["js/dashboard.js", "js/riwayat.js", "js/hasil.js", "js/antarmuka.js", "js/aset.js"]);
const html = fs.readFileSync(path.join(AKAR, "index.html"), "utf8");
const skrip = [...html.matchAll(/<script\s+src="([^"?]+)(?:\?[^"]*)?"/g)].map((m) => m[1]);
assert.ok(skrip.indexOf("js/kuis-harian.js") >= 0 && skrip.indexOf("js/kuis-harian.js") < skrip.indexOf("js/app.js"),
  "index.html harus memuat js/kuis-harian.js sebelum js/app.js");
const w = { console: { log() {}, warn() {}, error() {} } };
w.window = w;
vm.createContext(w);
for (const rel of skrip) {
  if (LEWATI.has(rel)) continue;
  let kode = fs.readFileSync(path.join(AKAR, rel), "utf8");
  if (rel === "js/app.js") kode = kode.slice(0, kode.indexOf("\nconst namaMapel")) + "\nglobalThis.bankSoal = bankSoal;";
  vm.runInContext(kode, w, { filename: rel });
}
assert.ok(w.KuisHarian && typeof w.KuisHarian.pilihSoal === "function", "browser (vm) harus mendapat window.KuisHarian");

const kisi = w.kisiKisiTKA;
const indikatorSoal = (q) => q.indikator ?? (kisi.indikatorSoal || {})[q.id] ?? (kisi.indikatorKode || {})[q.kodeKompetensi] ?? null;
const unik = (daftar) => daftar.filter((q, i, s) => s.findIndex((x) => x.id === q.id) === i);
const POOL = {
  matematika: unik([...w.bankSoal.matematika, ...w.soalAdaptifMatematika, ...w.soalKisiMatematika]),
  bahasa: unik([...w.bankSoal.bahasa, ...w.soalAdaptifBahasa, ...w.soalKisiBahasa]),
  ipas: unik([...w.bankSoal.ipas, ...w.soalAdaptifIPAS, ...w.soalKisiIPAS])
};

// RNG deterministik (mulberry32)
function rngBenih(benih) {
  let a = benih >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const opsi = (mapel, rng, dipakai = []) => ({ dipakai, kisiMapel: kisi[mapel], indikator: indikatorSoal, rng });
const elemenSoal = (mapel, q) => {
  const n = indikatorSoal(q);
  return n && kisi[mapel].indikator[n] ? kisi[mapel].elemen.findIndex((e) => e.nomor.includes(n)) : -1;
};
const hitung = (soal, f) => soal.reduce((a, q) => { const k = f(q); a[k] = (a[k] || 0) + 1; return a; }, {});

let lolos = 0;
function uji(nama, fn) {
  try { fn(); lolos++; console.log("  ✓ " + nama); }
  catch (e) { console.error("  ✗ " + nama + "\n    " + e.message); process.exitCode = 1; }
}
function periksaSesi(hasil, pesan) {
  assert.strictEqual(hasil.kekurangan, null, pesan + ": tidak boleh kekurangan");
  const s = hasil.soal;
  assert.strictEqual(s.length, 15, pesan + ": harus 15 soal");
  assert.deepStrictEqual(hitung(s, (q) => q.difficulty), { mudah: 3, sedang: 6, sulit: 6 }, pesan + ": komposisi 3/6/6");
  assert.strictEqual(new Set(s.map((q) => q.id)).size, 15, pesan + ": ID ganda");
}

console.log("Uji Kuis Harian (js/kuis-harian.js)");
const ringkasan = {};

// ---------- 1. Kuota elemen sesuai rancangan (sebanding jumlah indikator) ----------
uji("Kuota elemen: Matematika 6/7/2, Bahasa 4/7/4, IPAS 5/4–5/4/1–2 (total 15)", () => {
  for (let i = 0; i < 200; i++) {
    const r = rngBenih(i);
    // Array.from: kisi berasal dari konteks vm lain, jadi prototipe Array-nya berbeda
    assert.deepStrictEqual(Array.from(KH.kuotaElemen(kisi.matematika, 15, r)), [6, 7, 2]);
    assert.deepStrictEqual(Array.from(KH.kuotaElemen(kisi.bahasa, 15, r)), [4, 7, 4]);
    const ip = Array.from(KH.kuotaElemen(kisi.ipas, 15, r));
    assert.strictEqual(ip.reduce((a, b) => a + b, 0), 15);
    assert.ok([[5, 5, 4, 1], [5, 4, 4, 2]].some((k) => k.join() === ip.join()), "IPAS: " + ip.join("/"));
  }
  assert.strictEqual(KH.kuotaElemen(null), null);
  assert.strictEqual(KH.kuotaElemen({ elemen: [] }), null);
});

// ---------- 2. 3.000 sesi baru per mapel: komposisi, ID unik, PG/PGK, pemerataan kompetensi ----------
for (const mapel of Object.keys(POOL)) {
  uji(`${mapel}: ${SESI} sesi — 3/6/6, tanpa ID ganda, PGK 5 (3+2), elemen sesuai kuota, kompetensi tersebar`, () => {
    const pool = POOL[mapel];
    const nEl = kisi[mapel].elemen.length;
    const jumlahEl = Array(nEl).fill(0);
    const jumlahKuota = Array(nEl).fill(0);
    const nInd = Object.keys(kisi[mapel].indikator).length;
    let pgkTotal = 0, maxKode = 0, maxInd = 0, indBeda = 0, lebihKuota = 0;
    for (let i = 0; i < SESI; i++) {
      const hasil = KH.pilihSoal(pool, opsi(mapel, rngBenih(1000 + i)));
      periksaSesi(hasil, `${mapel} sesi ${i}`);
      const s = hasil.soal;
      const pgk = s.filter((q) => q.type !== "pg");
      assert.strictEqual(pgk.length, 5, `${mapel} sesi ${i}: PGK harus 5`);
      assert.deepStrictEqual(hitung(pgk, (q) => q.type), { pgk: 3, pgk_kategori: 2 }, `${mapel} sesi ${i}: jenis PGK 3+2`);
      const el = Array(nEl).fill(0);
      s.forEach((q) => { const e = elemenSoal(mapel, q); if (e >= 0) el[e]++; });
      el.forEach((v, e) => {
        jumlahEl[e] += v;
        jumlahKuota[e] += hasil.kuota[e];
        assert.ok(v <= hasil.kuota[e] + KH.TOLERANSI_ELEMEN, `${mapel} sesi ${i}: elemen ${e} = ${v} > kuota ${hasil.kuota[e]} + toleransi`);
        if (v !== hasil.kuota[e]) lebihKuota++;
      });
      maxKode = Math.max(maxKode, ...Object.values(hitung(s, (q) => q.kodeKompetensi || q.topic)));
      const perInd = hitung(s.filter((q) => indikatorSoal(q)), indikatorSoal);
      maxInd = Math.max(maxInd, ...Object.values(perInd));
      indBeda += Object.keys(perInd).length;
      pgkTotal += pgk.length;
    }
    // Rata-rata isi tiap elemen harus mengikuti rata-rata kuotanya (kuota = sebanding jumlah indikator)
    const ideal = kisi[mapel].elemen.map((e) => (15 * e.nomor.length) / nInd);
    jumlahEl.forEach((v, e) => assert.ok(Math.abs(v - jumlahKuota[e]) / SESI <= 0.25,
      `${mapel}: rata-rata elemen ${e} = ${(v / SESI).toFixed(2)}, rata-rata kuota ${(jumlahKuota[e] / SESI).toFixed(2)}`));
    assert.ok(maxKode <= 5, `${mapel}: satu kompetensi mendominasi (${maxKode} soal)`);
    assert.ok(indBeda / SESI >= 13, `${mapel}: rata-rata indikator berbeda ${indBeda / SESI} < 13`);
    ringkasan[mapel] = {
      elemen: kisi[mapel].elemen.map((e, i) => `${e.nama}: ${(jumlahEl[i] / SESI).toFixed(2)} (kuota ${(jumlahKuota[i] / SESI).toFixed(2)}, sebanding indikator ${ideal[i].toFixed(2)})`),
      sesiDiLuarKuotaTepat: lebihKuota, pgkRataRata: pgkTotal / SESI, maksSoalPerKompetensi: maxKode,
      maksSoalPerIndikator: maxInd, rataRataIndikatorBerbeda: +(indBeda / SESI).toFixed(2)
    };
  });
}

// ---------- 3. Prioritas soal yang belum pernah dipakai ----------
uji("Separuh bank sudah dipakai: 500 sesi tidak memilih soal lama sama sekali", () => {
  for (const mapel of Object.keys(POOL)) {
    const pool = POOL[mapel];
    for (let i = 0; i < 500; i++) {
      const r = rngBenih(5000 + i);
      const dipakai = pool.filter(() => r() < 0.5).map((q) => q.id);
      const lama = new Set(dipakai);
      const hasil = KH.pilihSoal(pool, opsi(mapel, r, dipakai));
      periksaSesi(hasil, mapel);
      assert.strictEqual(hasil.soal.filter((q) => lama.has(q.id)).length, 0, `${mapel} sesi ${i}: memilih soal lama`);
    }
  }
});

uji("Sesi berurutan (riwayat disimpan & dimuat ulang lewat JSON): tidak berulang sebelum batas terukur", () => {
  // Sesi pertama yang boleh berisi soal lama: minimum terukur dari 300 rangkaian. PGK lama dan
  // batas per indikator (N-1 opsi 1) memperpendek siklus; median Mat/BI/IPAS = 16/10/9 sesi.
  const BATAS = { matematika: 12, bahasa: 7, ipas: 7 };
  for (const mapel of Object.keys(POOL)) {
    for (let k = 0; k < 20; k++) {
      const r = rngBenih(9000 + k);
      let tersimpan = null;
      const terlihat = new Set();
      for (let sesi = 1; sesi < BATAS[mapel]; sesi++) {
        const dipakai = KH.bacaRiwayat(JSON.parse(JSON.stringify(tersimpan)), mapel); // simulasi refresh
        assert.strictEqual(dipakai.length, terlihat.size, `${mapel}: riwayat hilang setelah dimuat ulang`);
        const hasil = KH.pilihSoal(POOL[mapel], opsi(mapel, r, dipakai));
        periksaSesi(hasil, `${mapel} sesi ${sesi}`);
        assert.ok(hasil.soal.every((q) => !terlihat.has(q.id)), `${mapel} rangkaian ${k}: soal berulang di sesi ${sesi}`);
        hasil.soal.forEach((q) => terlihat.add(q.id));
        tersimpan = KH.catatRiwayat(tersimpan, mapel, hasil.soal);
      }
    }
  }
});

// ---------- 4. Stok soal unik habis & stok kurang ----------
uji("Semua soal sudah pernah dipakai: tetap 15 soal 3/6/6, tanpa ID ganda, PGK 5", () => {
  for (const mapel of Object.keys(POOL)) {
    const semua = POOL[mapel].map((q) => q.id);
    for (let i = 0; i < SESI; i++) {
      const hasil = KH.pilihSoal(POOL[mapel], opsi(mapel, rngBenih(7000 + i), semua));
      periksaSesi(hasil, mapel);
      assert.strictEqual(hasil.soal.filter((q) => q.type !== "pg").length, 5, `${mapel} sesi ${i}: PGK`);
    }
  }
});

// ---------- 4b. Beberapa siklus pemakaian (N-1): awal, pertengahan, dan akhir siklus ----------
uji("40 rangkaian × 75 sesi per mapel (±3–5 siklus): setiap sesi 3/6/6, ID unik, PGK 5, ≤2 soal/indikator, elemen ≤ kuota+1", () => {
  for (const mapel of Object.keys(POOL)) {
    const pool = POOL[mapel];
    const nEl = kisi[mapel].elemen.length;
    let lama = 0;
    for (let k = 0; k < 40; k++) {
      const r = rngBenih(500000 + k);
      let tersimpan = null;
      for (let sesi = 1; sesi <= 75; sesi++) {
        const dipakai = KH.bacaRiwayat(JSON.parse(JSON.stringify(tersimpan)), mapel);
        const hasil = KH.pilihSoal(pool, opsi(mapel, r, dipakai));
        const label = `${mapel} rangkaian ${k} sesi ${sesi}`;
        periksaSesi(hasil, label);
        const s = hasil.soal;
        assert.strictEqual(s.filter((q) => q.type !== "pg").length, 5, label + ": PGK harus 5");
        const perInd = hitung(s.filter((q) => indikatorSoal(q)), indikatorSoal);
        assert.ok(Math.max(...Object.values(perInd)) <= KH.MAKS_PER_INDIKATOR, label + ": indikator mendominasi");
        const el = Array(nEl).fill(0);
        s.forEach((q) => { const e = elemenSoal(mapel, q); if (e >= 0) el[e]++; });
        el.forEach((v, e) => assert.ok(v <= hasil.kuota[e] + KH.TOLERANSI_ELEMEN, `${label}: elemen ${e} = ${v}`));
        const dipakaiSet = new Set(dipakai);
        lama += s.filter((q) => dipakaiSet.has(q.id)).length;
        tersimpan = KH.catatRiwayat(tersimpan, mapel, s);
      }
    }
    assert.ok(lama > 0, `${mapel}: simulasi harus melewati batas stok baru`);
  }
});

// ---------- 4b. Keadaan tunak & jaminan 5 PGK (audit PR #6: H-1, M-1) ----------
uji("Keadaan tunak (semua soal pernah dipakai, 100 sesi per mapel): sebaran PGK per tingkat = target seluruh stok, tiap tingkat berstok PGK tetap terpilih", () => {
  for (const mapel of Object.keys(POOL)) {
    const pool = POOL[mapel];
    const target = KH.targetBentuk(pool).sel;
    const semua = pool.map((q) => q.id);
    const nEl = kisi[mapel].elemen.length;
    const terpilih = { mudah: 0, sedang: 0, sulit: 0 };
    const r = rngBenih(800000);
    for (let sesi = 1; sesi <= 100; sesi++) {
      const hasil = KH.pilihSoal(pool, opsi(mapel, r, semua));
      const label = `${mapel} tunak sesi ${sesi}`;
      periksaSesi(hasil, label);
      const pgk = hasil.soal.filter((q) => q.type !== "pg");
      assert.strictEqual(pgk.length, 5, label + ": PGK harus 5");
      for (const t of KH.URUTAN) {
        const n = pgk.filter((q) => q.difficulty === t).length;
        assert.strictEqual(n, target[t + "|PGK"], `${label}: PGK ${t} ${n}, target ${target[t + "|PGK"]}`);
        terpilih[t] += n;
      }
      const perInd = hitung(hasil.soal.filter((q) => indikatorSoal(q)), indikatorSoal);
      assert.ok(Math.max(...Object.values(perInd)) <= KH.MAKS_PER_INDIKATOR, label + ": indikator mendominasi");
      const el = Array(nEl).fill(0);
      hasil.soal.forEach((q) => { const e = elemenSoal(mapel, q); if (e >= 0) el[e]++; });
      el.forEach((v, e) => assert.ok(v <= hasil.kuota[e] + KH.TOLERANSI_ELEMEN, `${label}: elemen ${e} = ${v}`));
    }
    for (const t of KH.URUTAN) {
      const stok = pool.filter((q) => q.difficulty === t && q.type !== "pg").length;
      if (stok) assert.ok(terpilih[t] > 0, `${mapel}: PGK ${t} (stok ${stok}) tidak pernah terpilih dalam keadaan tunak`);
    }
    ringkasan[mapel + "_pgk_tunak"] = KH.URUTAN.map((t) => terpilih[t]).join("/");
  }
});

uji("Bank buatan: semua PGK di elemen berkuota kecil tetap menghasilkan 5 PGK", () => {
  const indikator = {};
  for (let i = 1; i <= 10; i++) indikator[i] = "Indikator " + i;
  const kisiBuatan = { indikator, elemen: [{ nomor: [1] }, { nomor: [2, 3, 4, 5, 6, 7, 8, 9, 10] }] };
  const soal = (id, difficulty, type, n) => ({ id, difficulty, type, indikator: n });
  const pool = [];
  for (let i = 0; i < 5; i++) pool.push(soal("BM" + i, "mudah", "pg", 2 + (i % 9)));
  for (let i = 0; i < 10; i++) pool.push(soal("BS" + i, "sedang", "pg", 2 + (i % 9)));
  for (let i = 0; i < 10; i++) pool.push(soal("BH" + i, "sulit", "pg", 2 + (i % 9)));
  for (let i = 0; i < 10; i++) pool.push(soal("BK" + i, "sulit", i % 2 ? "pgk" : "pgk_kategori", 1));
  const semua = pool.map((q) => q.id);
  for (let i = 0; i < 200; i++) {
    for (const dipakai of [[], semua]) {
      const hasil = KH.pilihSoal(pool, { kisiMapel: kisiBuatan, rng: rngBenih(600000 + i), dipakai });
      periksaSesi(hasil, `bank buatan ${i}`);
      assert.strictEqual(hasil.soal.filter((q) => q.type !== "pg").length, 5, `bank buatan ${i}: PGK harus 5 walau elemen berkuota kecil terlampaui`);
    }
  }
});

uji("Stok tingkat kurang: kekurangan dilaporkan, tidak ada soal", () => {
  const pool = POOL.ipas.filter((q) => q.difficulty !== "sulit").concat(POOL.ipas.filter((q) => q.difficulty === "sulit").slice(0, 4));
  const hasil = KH.pilihSoal(pool, opsi("ipas", rngBenih(1)));
  assert.deepStrictEqual(hasil.soal, []);
  assert.deepStrictEqual(hasil.kekurangan, { tingkat: "sulit", dibutuhkan: 6, tersedia: 4 });
  assert.deepStrictEqual(KH.pilihSoal([], {}).kekurangan, { tingkat: "mudah", dibutuhkan: 3, tersedia: 0 });
});

// ---------- 5. Riwayat kosong, rusak, dan versi lama ----------
uji("bacaRiwayat/catatRiwayat tahan data kosong, rusak, dan versi lama", () => {
  const rusak = [undefined, null, "x", 42, true, [], ["MT01"], { matematika: "x" }, { matematika: 123 }, { matematika: null }, { matematika: { a: 1 } }];
  rusak.forEach((v) => assert.deepStrictEqual(KH.bacaRiwayat(v, "matematika"), [], JSON.stringify(v)));
  assert.deepStrictEqual(KH.bacaRiwayat({ matematika: ["A", 1, null, "", {}, "B", "A"] }, "matematika"), ["A", "B"]);
  const soal = [{ id: "X1" }, { id: "X2" }, null, { id: 5 }];
  rusak.forEach((v) => assert.deepStrictEqual(KH.catatRiwayat(v, "ipas", soal).ipas, ["X1", "X2"], JSON.stringify(v)));
  const lama = { matematika: ["M1"], bahasa: ["B1", "B1"], ipas: "rusak" };
  const baru = KH.catatRiwayat(lama, "matematika", [{ id: "M2" }, { id: "M1" }]);
  assert.deepStrictEqual(baru, { matematika: ["M1", "M2"], bahasa: ["B1"] });
  assert.deepStrictEqual(lama, { matematika: ["M1"], bahasa: ["B1", "B1"], ipas: "rusak" }, "masukan tidak boleh diubah");
  for (const v of rusak) {
    const hasil = KH.pilihSoal(POOL.bahasa, opsi("bahasa", rngBenih(3), KH.bacaRiwayat(v, "bahasa")));
    periksaSesi(hasil, "riwayat " + JSON.stringify(v));
  }
  periksaSesi(KH.pilihSoal(POOL.bahasa, opsi("bahasa", rngBenih(4), [null, 7, "", "ID-TIDAK-ADA"])), "dipakai berisi nilai asing");
});

// ---------- 6. Ketahanan lain ----------
uji("Tanpa kisi-kisi (cache lama): tetap 3/6/6 tanpa ID ganda", () => {
  for (const mapel of Object.keys(POOL)) {
    const hasil = KH.pilihSoal(POOL[mapel], { indikator: indikatorSoal, rng: rngBenih(11) });
    periksaSesi(hasil, mapel);
    assert.strictEqual(hasil.kuota, null);
  }
});

uji("Pool berisi duplikat dan entri tidak sah: tidak ada ID ganda", () => {
  const kotor = [...POOL.matematika, ...POOL.matematika.slice(0, 80), null, { id: "Z", difficulty: "super" }, { difficulty: "mudah" }];
  for (let i = 0; i < 200; i++) periksaSesi(KH.pilihSoal(kotor, opsi("matematika", rngBenih(200 + i))), "pool kotor");
});

uji("Deterministik dengan benih sama dan tidak mengubah masukan", () => {
  const pool = POOL.ipas.slice();
  const sebelum = JSON.stringify(pool.map((q) => q.id));
  const dipakai = POOL.ipas.slice(0, 20).map((q) => q.id);
  const a = KH.pilihSoal(pool, opsi("ipas", rngBenih(77), dipakai)).soal.map((q) => q.id);
  const b = KH.pilihSoal(pool, opsi("ipas", rngBenih(77), dipakai)).soal.map((q) => q.id);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(JSON.stringify(pool.map((q) => q.id)), sebelum);
  assert.strictEqual(dipakai.length, 20);
});

console.log(`\n${process.exitCode ? "✗" : "✓"} ${lolos} uji lolos.`);
if (ringkas) console.log(JSON.stringify(ringkasan, null, 2));
