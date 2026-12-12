# BKL Association — Production Deployment & Operations Guide

## 1. Overview
The BKL Association web platform pairs a static responsive HTML/CSS/JS frontend (13 public pages + `admin.html`) with a Flask + SQLite backend (`chatbot.py` + `db.py`) supporting all seven financial products, financial calculators, bilingual English/Tamil switching, chatbot advisory, and the protected Admin Dashboard.

---

## 2. Hosting Requirements (Hosting-Agnostic)
- **Runtime:** Python 3.10+ (`C:\Python313\python.exe` verified locally on Python 3.13.7).
- **WSGI Server:** Gunicorn (included in `requirements.txt`, configured via `gunicorn.conf.py`) on Linux/containers, or Waitress/IIS if hosting natively on Windows.
- **Storage:** Persistent filesystem/volume outside ephemeral container storage so SQLite (`BKL_DB_PATH`) survives restarts and redeployments.
- **Reverse Proxy & TLS:** Nginx, Caddy, Apache, or platform-managed HTTPS termination forwarding `/api/*` and `/health` to Flask while serving static `.html`, `.css`, `.js`, and `assets/` files.

---

## 3. Environment Variables (`.env`)
Copy `.env.example` to `.env` (never commit `.env` to Git):

| Variable | Required | Production Guidance |
|---|---|---|
| `FLASK_ENV` | Yes | Set `production` |
| `PORT` | Yes | Listening port (default `5000`) |
| `SECRET_KEY` | Yes | Random 32+ byte secret (`python -c "import secrets; print(secrets.token_hex(32))"`) |
| `BKL_DB_PATH` | Recommended | Persistent path, e.g. `/var/lib/bkl/bkl_enquiries.db` |
| `ALLOWED_ORIGINS` | Yes | Exact live HTTPS origin(s), comma-separated without trailing slashes (e.g. `https://yourdomain.com,https://www.yourdomain.com`) |
| `ADMIN_USERNAME` | Yes (for Admin UI) | Dedicated administrator username |
| `ADMIN_PASSWORD` | Yes (for Admin UI) | Strong password (12+ chars) |
| `ADMIN_TOKEN_TTL_SECONDS` | Optional | Admin session timeout in seconds (`28800` = 8h) |
| `OPENAI_API_KEY` | Optional | Enhances `/api/chat`; bilingual 7-product fallback works offline without it |
| `OPENAI_MODEL` | Optional | Defaults to `gpt-4o-mini` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_USE_TLS`, `NOTIFICATION_EMAIL` | Optional | Enables email alerts only when valid SMTP credentials are provided |

---

## 4. Production Deployment Commands

### A. Install Dependencies
```bash
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### B. Start Backend with Gunicorn (WSGI)
```bash
gunicorn -c gunicorn.conf.py chatbot:app
```
> **Important:** `gunicorn.conf.py` configures `workers = 1` with `threads = 4` (`gthread`) so SQLite WAL writes, IP rate limiting, and in-memory token revocation remain consistent across requests on a single instance.

### C. Reverse Proxy & HTTPS (Nginx Example)
```nginx
server {
    listen 443 ssl http2;
    server_name yourdomain.com www.yourdomain.com;

    root /var/www/bkl;
    index index.html;

    location /api/ {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location = /health {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
    }

    location ^~ /assets/backup/ {
        deny all;
    }
}
```
If the frontend and API run on separate subdomains instead of a single origin reverse proxy, set `ALLOWED_ORIGINS` to your frontend HTTPS origin and define `window.BKL_API_BASE = "https://api.yourdomain.com";` before loading `script.js`, `chatbot.js`, and `admin.js`.

---

## 5. SQLite Persistent Storage, Backup & Restore

### Online Safe Backup (Safe While Flask/Gunicorn Is Running)
Because `db.py` uses SQLite WAL mode, copy backups via Python's built-in SQLite Online Backup API rather than plain file copy:
```bash
python3 -c "
from contextlib import closing
import os, sqlite3, datetime
src = os.environ.get('BKL_DB_PATH', 'bkl_enquiries.db')
os.makedirs('backups', exist_ok=True)
dst = f'backups/bkl_enquiries_{datetime.datetime.utcnow():%Y%m%d_%H%M%S}.db'
with closing(sqlite3.connect(src)) as s, closing(sqlite3.connect(dst)) as d:
    s.backup(d)
print('Backup saved:', dst)
"
```

### Restore Procedure
1. Stop the running Gunicorn/Flask process cleanly so no active writer holds the database lock.
2. Back up any existing corrupted/current `.db`, `.db-wal`, and `.db-shm` files.
3. Copy the verified backup `.db` file to `BKL_DB_PATH` (and remove stale `-wal`/`-shm` files for the replaced DB).
4. Start Gunicorn (`gunicorn -c gunicorn.conf.py chatbot:app`) and verify `GET /api/health` returns `{"database":"connected","status":"healthy"}`.

---

## 6. Domain & SEO Configuration
1. **HTTPS Redirect:** Configure HTTP (`:80`) → HTTPS (`:443`) redirect at your web server or CDN.
2. **Canonical URLs & Open Graph:** Each of the 13 public HTML pages contains relative `<link rel="canonical" ...>` and Open Graph tags; before search indexing, optionally prepend your live `https://yourdomain.com/` origin on `<link rel="canonical">` and `og:image`.
3. **Sitemap (`sitemap.xml`):** Update `<loc>/page.html</loc>` entries in `sitemap.xml` to full `https://yourdomain.com/page.html` URLs before submitting to Google Search Console.
4. **Robots (`robots.txt`):** Update `Sitemap: /sitemap.xml` to `Sitemap: https://yourdomain.com/sitemap.xml`. Private routes (`/api/`, `/admin.html`, `/assets/backup/`) are already disallowed.

---

## 7. Security & Final Launch Checklist
- [ ] `.env`, `*.db`, `*.db-wal`, `*.db-shm`, and `backups/` verified ignored in `.gitignore` and absent from Git commits.
- [ ] Strong `SECRET_KEY`, `ADMIN_USERNAME`, and `ADMIN_PASSWORD` set in `.env`; `FLASK_ENV=production` enabled.
- [ ] `ALLOWED_ORIGINS` restricted strictly to live production domain(s) over HTTPS.
- [ ] `BKL_DB_PATH` stored on persistent disk/volume outside ephemeral deployment directory.
- [ ] HTTPS certificate active with automatic renewal and HTTP→HTTPS redirect.
- [ ] Automated daily cron/task running the SQLite Online Backup command to off-host storage.
- [ ] Post-deploy smoke test: check `/api/health`, submit one test enquiry (verify Reference ID & cleanup), verify `admin.html` login, CSV export, and logout revocation.
