// Login Google (MRKT-105): verifikasi ID token Google Identity Services tanpa dependensi.
// Token (JWT RS256) diperiksa dengan kunci publik Google (JWKS, disimpan di memori sesuai Cache-Control).
// Env: GOOGLE_CLIENT_ID (opsional; bawaan = Client ID YCS di bawah; "off" = tombol Google tidak tampil).
const crypto = require('node:crypto');

const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
// Client ID OAuth web YCS (publik, tampil di halaman). Env GOOGLE_CLIENT_ID menimpanya; GOOGLE_CLIENT_ID=off mematikan fitur.
const CLIENT_ID_BAWAAN = '337931747803-deiashop498s469vhfs4ifc537vl4pho.apps.googleusercontent.com';
const PENERBIT = ['accounts.google.com', 'https://accounts.google.com'];

const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));

// ambilJwks() → {keys:[...], maxAge?}; uji memberi tiruan.
function buatGoogle(o = {}) {
  const clientId = () => { const v = String(o.clientId !== undefined ? o.clientId : process.env.GOOGLE_CLIENT_ID || CLIENT_ID_BAWAAN).trim(); return v === 'off' ? '' : v; };
  const now = o.now || Date.now;
  const ambilJwks = o.ambilJwks || (async () => {
    const r = await fetch(JWKS_URL, {signal: AbortSignal.timeout(5000)});
    if (!r.ok) throw new Error('jwks ' + r.status);
    const m = /max-age=(\d+)/.exec(r.headers.get('cache-control') || '');
    return {keys: (await r.json()).keys, maxAge: m ? Number(m[1]) : 3600};
  });
  let simpan = {sampai: 0, kunci: new Map()}, jalan = null;
  async function kunci(kid, paksa) {
    if (!paksa && simpan.sampai > now() && simpan.kunci.has(kid)) return simpan.kunci.get(kid);
    if (!jalan) jalan = ambilJwks().then((d) => {
      const m = new Map();
      (d.keys || []).forEach((k) => { if (k.kid && k.kty === 'RSA') m.set(k.kid, crypto.createPublicKey({key: k, format: 'jwk'})); });
      simpan = {sampai: now() + Math.min(Math.max(Number(d.maxAge) || 3600, 60), 86400) * 1000, kunci: m};
    }).finally(() => { jalan = null; });
    await jalan;
    return simpan.kunci.get(kid) || null;
  }

  // → {ok:true, email, nama, foto} | {ok:false, error}
  async function verifikasi(token) {
    const aud = clientId();
    if (!aud) return {ok: false, error: 'google_mati'};
    if (typeof token !== 'string' || token.length > 4096) return {ok: false, error: 'validation'};
    const bagian = token.split('.');
    if (bagian.length !== 3) return {ok: false, error: 'google_tidak_sah'};
    let head, isi;
    try { head = b64json(bagian[0]); isi = b64json(bagian[1]); } catch (e) { return {ok: false, error: 'google_tidak_sah'}; }
    if (head.alg !== 'RS256' || typeof head.kid !== 'string') return {ok: false, error: 'google_tidak_sah'};
    let pub;
    try { pub = (await kunci(head.kid)) || (await kunci(head.kid, true)); } catch (e) { return {ok: false, error: 'connection'}; }
    if (!pub) return {ok: false, error: 'google_tidak_sah'};
    const sah = crypto.verify('RSA-SHA256', Buffer.from(bagian[0] + '.' + bagian[1]), pub, Buffer.from(bagian[2], 'base64url'));
    if (!sah) return {ok: false, error: 'google_tidak_sah'};
    const t = Math.floor(now() / 1000);
    const audOk = Array.isArray(isi.aud) ? isi.aud.includes(aud) : isi.aud === aud;
    if (!audOk || !PENERBIT.includes(isi.iss) || !(Number(isi.exp) > t - 60) || (isi.iat && Number(isi.iat) > t + 300)) return {ok: false, error: 'google_tidak_sah'};
    const email = String(isi.email || '').trim().toLowerCase();
    if (!email || (isi.email_verified !== true && isi.email_verified !== 'true')) return {ok: false, error: 'google_email_belum_verifikasi'};
    return {ok: true, email, nama: String(isi.name || isi.given_name || '').trim().slice(0, 60), foto: /^https:\/\//.test(isi.picture || '') ? String(isi.picture).slice(0, 500) : ''};
  }
  return {clientId, verifikasi};
}

module.exports = {buatGoogle};
