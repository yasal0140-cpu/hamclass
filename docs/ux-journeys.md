# UX journeys and wireframes — course draft

These are lightweight course-project drafts, not externally reviewed product
specifications. Persian (fa) and right-to-left layout are the default.

## Short journeys

- **Guest:** home → search tutors → inspect a public tutor/ad → sign in with the
  intended booking URL retained → request a class.
- **Learner:** register and verify email → search → review an ad → choose a
  Jalali date/time → see the simulated payment summary → review booking status.
- **Tutor:** sign in → edit profile → create a tutoring ad → receive a class
  request → confirm completion so the demo release can be shown.
- **Seller:** sign in → prepare an original/rights-cleared digital resource
  listing → review its demo state. Physical delivery and real sales are not
  implemented.
- **Moderator:** open the moderation work area → inspect a report and its
  public content → record a course-demo decision. The moderation UI is a
  wireframe only.
- **Finance-admin:** inspect simulated payments, commission, refund, and release
  states → compare the mock ledger entries. No real financial operations exist.
- **Super-admin:** review environment and user status → manage course-demo
  access and moderation roles. The admin screen is a wireframe only.

## Mobile-first text wireframes

```text
PUBLIC HOME / SEARCH
+--------------------------------+
| همراه‌درس                 منو |
| [جست‌وجوی درس و مدرس       ]  |
| [دانشگاه       v] [جست‌وجو]   |
| نتیجه: درس / مدرس / تومان     |
| [نمایه مدرس] [درخواست کلاس]   |
+--------------------------------+

DASHBOARD
+--------------------------------+
| نمایه من                      |
| آگهی‌ها | درخواست‌های ارسالی  |
| کلاس‌ها | منابع               |
| خریدها | تراکنش‌ها | تنظیمات  |
| وضعیت فعلی / اقدام بعدی       |
+--------------------------------+

BOOKING / REQUEST CLASS
+--------------------------------+
| نام درس و مدرس                |
| تاریخ شمسی [۱۴۰۵/۰۱/۰۱]       |
| ساعت تهران  [۱۰:۰۰]           |
| پایان       [۱۱:۰۰]           |
| مبلغ / کارمزد / سهم مدرس      |
| سیاست لغو و گزارش اختلاف       |
| [درخواست کلاس]                |
+--------------------------------+

PAYMENT / CHECKOUT (SIMULATED)
+--------------------------------+
| پرداخت آزمایشی                |
| مبلغ کل به تومان              |
| کارمزد و سهم مدرس             |
| وضعیت تأیید پرداخت            |
| [تأیید آزمایشی] [لغو]         |
| هیچ وجه واقعی جابه‌جا نمی‌شود |
+--------------------------------+

RESOURCE DETAIL
+--------------------------------+
| عنوان منبع / درس              |
| توضیح و وضعیت موجودی           |
| اصل یا دارای مجوز             |
| قیمت تومان / وضعیت نمونه      |
| [گزارش محتوا] [خرید آزمایشی]  |
+--------------------------------+

ADMIN
+--------------------------------+
| مدیریت نمونه                  |
| فیلتر وضعیت / نوع صف          |
| گزارش / محتوا / کاربر         |
| خلاصه مورد و سابقه             |
| [پذیرش] [رد با توضیح]         |
| وضعیت تغییر یافته / خطا       |
+--------------------------------+
```

The dashboard, resource detail, and admin screens above are sketches only;
they are not claims that those routes or workflows are implemented.
