# Hosting di server CloudPanel (ycs.topstar.id)

Web statis dilayani nginx di server CloudPanel `46.250.239.207` (site user `topstar-ycs`, root `/home/topstar-ycs/htdocs/ycs.topstar.id`).
`/api/*` diteruskan nginx ke server data YCS (Dokploy) — pengganti rewrite `vercel.json`. Vercel tidak dipakai lagi.

## Sekali pasang
1. **SSH key deploy** — CloudPanel → Sites → ycs.topstar.id → SSH/FTP → SSH Keys → tambahkan kunci publik deploy (lihat issue MRKT-90).
2. **Vhost** — tempel isi `nginx-ycs.conf` sesuai petunjuk di kepala file (Bagian A di luar `server {}`, Bagian B di dalam `server {}`; hapus blok bawaan `expires max`).
3. **SSL** — CloudPanel → SSL/TLS: *Actions → New Let's Encrypt Certificate* (atau impor *Cloudflare Origin Certificate*). Cloudflare SSL/TLS mode **Full (strict)**.
4. **DNS Cloudflare** — ubah record `ycs` dari CNAME Vercel menjadi **A `46.250.239.207`**, Proxied (awan oranye).
5. **GitHub** — variabel repo `DEPLOY_SERVER=ya`, `DEPLOY_KNOWN_HOSTS`, secret `DEPLOY_SSH_KEY`. Setelah itu setiap merge ke `main` otomatis ter-deploy (`.github/workflows/deploy-server.yml`).

## Halaman evaluasi `ycs.topstar.id/karakter-ycs` (MRKT-143)
Evaluasi kegiatan + predikat karakter dilayani sebagai folder `/karakter-ycs/` di site yang sama: tidak perlu DNS, SSL, atau site baru.
Cukup pastikan blok `location ^~ /karakter-ycs/` dari `nginx-ycs.conf` ikut tertempel di Vhost (header noindex + no-cache). Tanpa blok itu halaman tetap jalan.
Data peserta diimpor di `/admin/` → tab **Evaluasi & Predikat**.

## Cloudflare Cache Rules (zona topstar.id)
- `/api/*` dan `/admin*` → Bypass cache.
- `/assets/*` → Eligible, Edge TTL: *Use cache-control header*.
- Halaman lain → Eligible, Edge TTL 2 menit.
- Browser Cache TTL: **Respect existing headers**.

## Deploy manual (darurat)
```
rsync -rlz --checksum --delete --exclude-from=deploy/rsync-exclude.txt ./ topstar-ycs@46.250.239.207:htdocs/ycs.topstar.id/
```
