#!/usr/bin/env node
// Memperbarui query versi CSS/JavaScript lokal yang dirujuk halaman HTML.
// Nilai versi adalah hash konten agar cache browser terbarui saat berkas berubah.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const AKAR = path.resolve(__dirname, "..");
const HALAMAN = ["index.html", "latihan.html"];
const periksaSaja = process.argv.includes("--periksa");
const hashBerkas = (lokasi) => crypto.createHash("sha256").update(fs.readFileSync(lokasi)).digest("hex").slice(0, 16);

function versiUrl(nilai, halaman) {
  const cocok = nilai.match(/^([^?#]*)(\?[^#]*)?(#.*)?$/);
  const jalurUrl = cocok[1];
  if (!jalurUrl || /^[a-z][a-z\d+.-]*:/i.test(jalurUrl) || jalurUrl.startsWith("//")) return nilai;

  const jalurRelatif = decodeURIComponent(jalurUrl).replace(/^\/+/, "");
  const lokasi = path.resolve(AKAR, jalurRelatif);
  if (!lokasi.startsWith(AKAR + path.sep)) {
    throw new Error(`${halaman}: jalur aset keluar dari repository: ${nilai}`);
  }
  if (!fs.existsSync(lokasi) || !fs.statSync(lokasi).isFile()) {
    throw new Error(`${halaman}: berkas aset tidak ditemukan: ${nilai}`);
  }

  const parameter = new URLSearchParams((cocok[2] || "").slice(1));
  parameter.delete("v");
  parameter.set("v", hashBerkas(lokasi));
  return `${jalurUrl}?${parameter.toString()}${cocok[3] || ""}`;
}

function prosesHalaman(halaman) {
  const lokasiHalaman = path.join(AKAR, halaman);
  const asli = fs.readFileSync(lokasiHalaman, "utf8");
  const hasil = asli.replace(/<(script|link)\b[^>]*>/gi, (tag) => {
    const namaTag = tag.match(/^<([a-z]+)/i)[1].toLowerCase();
    return tag.replace(/\b(src|href)\s*=\s*(["'])(.*?)\2/gi, (atribut, nama, kutip, nilai) => {
      const properti = nama.toLowerCase();
      const sasaran = (namaTag === "script" && properti === "src")
        || (namaTag === "link" && properti === "href" && /\brel\s*=\s*(["'])stylesheet\1/i.test(tag));
      if (!sasaran) return atribut;
      const baru = versiUrl(nilai, halaman);
      return `${nama}=${kutip}${baru}${kutip}`;
    });
  });

  if (hasil === asli) return false;
  if (periksaSaja) {
    console.error(`✗ ${halaman}: versi CSS/JavaScript belum cocok dengan isi berkas.`);
    return true;
  }
  fs.writeFileSync(lokasiHalaman, hasil);
  console.log(`✓ Versi aset diperbarui: ${halaman}`);
  return true;
}

let perluDiperbarui = false;
try {
  for (const halaman of HALAMAN) perluDiperbarui = prosesHalaman(halaman) || perluDiperbarui;
} catch (e) {
  console.error(`✗ ${e.message}`);
  process.exit(1);
}

if (periksaSaja && perluDiperbarui) {
  console.error("Jalankan: npm run versions:update");
  process.exit(1);
}
if (!perluDiperbarui) console.log("✓ Semua versi CSS/JavaScript cocok dengan isi berkas.");
