# MarginOS AI | حاشیه‌بان

سامانهٔ فارسی مدیریت کالا، خرید، فروش، موجودی و محاسبهٔ سود تاریخی/جایگزینی. مخزن اولیهٔ GitHub خالی بود؛ این کدبیس از ابتدا ایجاد شده است.

## اجرای توسعه

پیش‌نیاز: Python 3.11+، Node.js 20+ و npm. بدون PostgreSQL، Docker یا کلید AI نیز در حالت توسعه اجرا می‌شود؛ SQLite محلی پایگاه‌دادهٔ پیش‌فرض است.

1. نصب و اجرای Backend در ترمینال اول:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m alembic -c alembic.ini upgrade head
python -m uvicorn app.main:app --reload --port 8000
```

2. اجرای Frontend در ترمینال دوم:

```powershell
cd frontend
npm install
npm run dev
```

برنامه در `http://localhost:5173` و مستندات خودکار API در `http://localhost:8000/docs` در دسترس است. ابتدا در رابط کاربری ثبت‌نام کنید؛ دادهٔ نمایشی/حساب ثابت در برنامه وجود ندارد.

در PowerShell با سیاست محدود اجرای اسکریپت، از `npm.cmd` استفاده کنید.

## تنظیمات

متغیرهای نمونه در `.env.example` و `backend/.env.example` هستند. در حالت توسعه می‌توان تنظیمات را مستقیم در محیط فرایند قرار داد. `SECRET_KEY` پیش‌فرض فقط برای توسعه است و باید برای استفادهٔ واقعی با مقدار تصادفی امن جایگزین شود. فرانت‌اند از `VITE_API_URL` استفاده می‌کند (پیش‌فرض `http://localhost:8000`). PostgreSQL با `DATABASE_URL=postgresql+psycopg://...` قابل تنظیم است.

`APP_ENV=production` راه‌اندازی را بدون `SECRET_KEY` صریح و حداقل ۳۲ نویسه رد می‌کند. `OPENAI_API_KEY` فعلاً مصرف نمی‌شود؛ provider، OCR، Copilot و ارسال فایل پیاده‌سازی نشده‌اند و تنظیم این مقدار به‌تنهایی AI را فعال نمی‌کند.

## تست و ساخت

```powershell
cd backend
python -m pytest -q
```

```powershell
cd frontend
npm run build
npm test
```

UI formatting tests use Vitest; tests run in Node without a DOM emulator.

## قابلیت‌های فعلی

- ثبت‌نام، ورود و توکن امضاشدهٔ Bearer با هش PBKDF2؛ فضای کسب‌وکار مستقل برای هر ثبت‌نام.
- جداسازی tenant در APIهای کالا، خرید، فروش، گردش انبار و مخاطبین.
- ثبت کالای واقعی و حذف نرم، فاکتور خرید با میانگین موزون، فروش با جلوگیری از موجودی منفی و دفتر گردش موجودی.
- موتور مالی Decimal برای تخفیف، سود تاریخی و جایگزینی و قیمت هدف.
- داشبورد، گزارش CSV، جدول‌های جست‌وجو و رابط RTL واکنش‌گرا.

## محدودیت‌های مهم

این نسخهٔ اولیه محصول SaaS آمادهٔ عرضه نیست. پرداخت/دریافت، مطالبات، بدهی، نقش‌های چندکاربره، بازیابی رمز و مدیریت نشست، آپلود/OCR فاکتور، دستیار AI، ثبت‌نام/دعوت عضو، سناریوهای کامل، گزارش PDF/Excel، ایمپورت کالا، rate limiting، سیاست امنیت Production، تست E2E، Nginx و Docker Compose هنوز پیاده‌سازی نشده‌اند. شاخص‌های فاقد داده به‌عنوان «نامشخص» نشان داده می‌شوند؛ نمودار فروش تنها پس از ثبت معاملات واقعی رسم می‌شود.

برای جزئیات معماری و دامنه به `ARCHITECTURE.md` مراجعه کنید.
