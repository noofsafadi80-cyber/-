# لَيْلَة (LAYLA)
## التشغيل (يحتاج Node.js 22 أو أحدث)
1. بيانات تجريبية:  node server.js  ثم افتح http://localhost:3000
2. بيانات حقيقية: انسخ .env.example إلى .env وضع المفتاح (API Key v3)، ثم:
   node --env-file=.env server.js
لا تشارك ملف .env. استخدام TMDB المجاني للمشاريع غير التجارية فقط.

## إضافة مصدر مشاهدة مرخّص
أضف في public/sources.json فقط ما تملك حق عرضه. الرقم هو رقم العمل في رابط صفحته.
{
  "movie/123": { "type": "video", "url": "https://example.com/film.mp4", "license": "اسم الترخيص أو صاحب الإذن" }
}
type: "video" لملف MP4/WebM، أو "youtube" (وعندها url هو معرّف الفيديو).
