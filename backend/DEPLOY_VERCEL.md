# Backend'ni Vercel'ga deploy qilish (Render o'rniga)

Backend (Django + Channels) alohida Vercel loyihasi bo'lib, `backend/` papkasidan
deploy qilinadi. Frontend loyihasi (`aem-one`) o'zgarmaydi.

## 1. Baza: Supabase Postgres

1. Supabase → loyihangiz → **Connect** tugmasi.
2. Ikki xil manzilni nusxalang:
   - **Transaction pooler** (port `6543`) → Vercel'dagi `DATABASE_URL` uchun.
   - **Session pooler** (port `5432`) → 2-qadamda schema yaratish uchun.

## 2. Jadvallarni yaratish (bir marta, o'z kompyuteringizdan)

```powershell
cd D:\Projects\EMW\backend
$env:DATABASE_URL = "<Session pooler manzili>"
.venv\Scripts\python.exe manage.py bootstrap_schema
Remove-Item Env:DATABASE_URL
```

`AEM schema synchronized successfully.` chiqishi kerak. Komanda takroriy ishga
tushirilsa ham xavfsiz (`IF NOT EXISTS`).

Kod yangi ustun yoki jadval talab qilsa (masalan `users.email_verified_at`,
`users.auth_version`, `email_codes`, `auth_rate_limits`), shu komandani **yangi
kodni deploy qilishdan oldin** ishga tushiring: eski kod yangi ustunlar bilan
ham ishlayveradi.

Eski Render bazasidan backup bo'lsa, ma'lumotlarni shu bosqichdan keyin
`psql`/`pg_restore` bilan Supabase'ga yuklang.

## 3. Vercel loyihasini yaratish

1. Vercel → **Add New → Project** → GitHub'dagi `AEM` reposini tanlang.
2. **Root Directory**: `backend`
3. **Framework Preset**: Django (avtomatik aniqlanadi).
4. **Environment Variables** (Production):

| Kalit | Qiymat |
|---|---|
| `DJANGO_SECRET_KEY` | uzun tasodifiy satr |
| `DATABASE_URL` | Supabase **Transaction pooler** manzili (6543) |
| `DJANGO_ALLOWED_HOSTS` | `api.eventajou.uz` |
| `AEM_CORS_ALLOWED_ORIGINS` | `https://eventajou.uz,https://www.eventajou.uz,https://aem-one.vercel.app` |
| `AEM_CSRF_TRUSTED_ORIGINS` | yuqoridagi bilan bir xil |
| `AEM_GOOGLE_CLIENT_IDS` | Google OAuth client ID |
| `AEM_OWNER_EMAILS` | admin email(lar) |
| `CRON_SECRET` | kamida 16 belgili tasodifiy satr |
| `AEM_EMAIL_HOST`, `AEM_EMAIL_HOST_USER`, `AEM_EMAIL_HOST_PASSWORD`, `AEM_DEFAULT_FROM_EMAIL` | email serveri (`.env.example` ga qarang). **Parol bilan ro'yxatdan o'tish va parolni tiklash shusiz ishlamaydi**: ikkalasi ham emailga kod yuboradi |
| `AEM_AUTH_EMAILS_PER_IP_PER_HOUR` | ixtiyoriy, bitta tarmoqdan bir soatda so'raladigan kodlar soni (standart: 100) |
| `AEM_WRONG_PASSWORDS_PER_IP` | ixtiyoriy, bitta tarmoqdan 15 daqiqada kiritiladigan xato parollar soni (standart: 200) |
| `REDIS_URL` | ixtiyoriy, Upstash Redis (real-time WebSocket uchun) |

Vercel avtomatik `VERCEL=1` qo'yadi: shu bilan `DEBUG=False`, xavfsiz cookie'lar,
SSL va serverless uchun baza ulanish sozlamalari yoqiladi.

5. **Deploy**. Keyin tekshiring: `https://<loyiha>.vercel.app/api/health/` →
   `{"status": "ok"}`.

## 4. Domenni ko'chirish

1. Vercel loyihasi → **Settings → Domains** → `api.eventajou.uz` qo'shing.
2. DNS boshqaruv panelida `api` yozuvini Vercel ko'rsatgan qiymatga o'zgartiring
   (hozir u `aem-backend-i4ky.onrender.com` ga CNAME).
3. Render'dagi custom domain'ni o'chiring.

Frontend'da hech narsa o'zgarmaydi: `VITE_API_BASE_URL=https://api.eventajou.uz`
qoladi.

## 5. Rejalashtirilgan vazifalar (Vercel Schedules)

`backend/vercel.json` ikkita jadvalni e'lon qiladi:

| Nomi | Qachon | Nima qiladi |
|---|---|---|
| `event-reminders` | har soatda | 24 soat ichida boshlanadigan tadbirlar uchun eslatma |
| `scheduled-broadcasts` | har 15 daqiqada | vaqti kelgan admin xabarlarini yuborish |

Ikkalasi ham `CRON_SECRET` bilan himoyalangan. Agar tarifingiz bunday tez-tez
ishga tushirishga ruxsat bermasa, Vercel deploy paytida xato beradi: unda
`schedule` qiymatini kamroq qiling (masalan `0 8 * * *`).

## 6. Real-time bildirishnomalar

Frontend bildirishnomalarni har 60 soniyada so'rab turadi, shuning uchun ular
Redis'siz ham keladi. WebSocket orqali darhol kelishi uchun `REDIS_URL`
(Upstash, Vercel Marketplace) qo'shing.

## 7. Render'ni o'chirish

Hammasi ishlagach, Render'dagi `aem-backend` servisini va `render.yaml` faylini
o'chirsa bo'ladi.
