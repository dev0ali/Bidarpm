# عناوین حساب‌های ممیزی نقش‌محور — v1.6.9.8 (BDR-169-64 §2)

> رمزها هرگز در این فایل، لاگ، اسکرین‌شات یا گزارش ثبت نمی‌شوند و فقط از متغیرهای
> محیطی `BIDAR_ADMIN_PASSWORD` و `BIDAR_DEMO_PASSWORD` خوانده می‌شوند.

| عنوان | ایمیل | نقش سراسری | نقش پروژه‌ای | خانهٔ مورد انتظار |
|---|---|---|---|---|
| مدیر سامانه | `dev@example.com` | SITE_ADMIN | PROJECT_MANAGER | `/dashboard` |
| مدیر پروژه | `client@example.com` | MEMBER | PROJECT_MANAGER (کمپین مارکتینگ) | `/dashboard` |
| مجری | `reza@bidar.local` | MEMBER | EXECUTOR | `/dashboard` |
| ناظر | `neda@bidar.local` | MEMBER | OBSERVER | `/dashboard` |
| مدیر سامانهٔ غیرعضو | `negar@bidar.local` | SITE_ADMIN | بدون عضویت پروژه | `/dashboard` (حالت خالی) |
| کارفرما / ذی‌نفع | `arash@bidar.local` | MEMBER | STAKEHOLDER (BDR-1001 و BDR-1002) | `/client` |
| حساب تعلیق‌شده | `amir@bidar.local` | MEMBER | تعلیق شده | ورود رد می‌شود |

توجه (BDR-169-67 §3): `client@example.com` (سارا احمدی) «مدیر پروژه/مدیر مارکتینگ» است
و در هیچ مستندی «کارفرما» نامیده نمی‌شود؛ آزمون پنل کارفرما فقط با `arash@bidar.local` اجرا می‌شود.
