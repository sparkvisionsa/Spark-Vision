# صفحة «تقييم الأصول» — توليد الملفات من المصدر

الصفحة منقولة من `asset-review-source/` (index.html + styles.css + app.js) كما هي، وتُولَّد ملفاتها في
`src/components/workspace/workspace-sections/machine-valuation/asset-valuation/`.

من مجلد `Spark-Vision`:

```bash
SRC=../asset-review-source/asset-review-source
OUT=src/components/workspace/workspace-sections/machine-valuation/asset-valuation
node scripts/asset-valuation/scope-css.cjs "$SRC/styles.css" /tmp/scoped.css "$PWD"
python scripts/asset-valuation/build-assets.py "$SRC/index.html" /tmp/scoped.css "$OUT"
python scripts/asset-valuation/build-engine.py "$SRC/app.js" "$OUT/asset-valuation-engine.js"
```

`build-engine.py` يشغّل في آخره `i18n-engine.cjs` (الواجهة الإنجليزية واتجاه اليسار لليمين):
- يمرّر كل نص عربي في المحرّك عبر `__L` (= `HOST.tr`)، ويجعل السحب والأسهم ومواضع القوائم تتبع `HOST.dir`.
- يولّد `asset-valuation-vocab.ts`: القيم الافتراضية التي تُحفظ (الحالات، الأعمدة، الفئات، أنواع الأصول) — تبقى عربية في قاعدة البيانات وتُعرض مترجمة.
- الترجمة نفسها يدوية في `asset-valuation-i18n-en.ts`، والمنطق (ترجمة الهيكل والأنماط، عكس الأنماط، تحويل القيم المحفوظة) في `asset-valuation-i18n.ts`.
- بعد تحديث المصدر: `node scripts/asset-valuation/i18n-engine.cjs <engine.js> --report` على محرّك غير معالج يسرد كل نصوصه، والمترجم يحذّر في وضع التطوير من أي نص ناقص.

التكييفات على المصدر موثّقة داخل السكربتات:
- التركيب داخل Shadow DOM، وتصغير المقاسات: العناصر والنصوص 85% والمساحات البيضاء 62% (`scope-css.cjs`).
- ربط البيانات والصور بأصول المشروع في تبويب «الأصول» (التحديد للتقرير، الرئيسية، اللوحة، الحذف، الرفع).
- قراءة لوحة البيانات من صورة اللوحة المعيّنة فقط (`POST /subprojects/:id/nameplate-ocr`).
- «معامل التصفية» و«إزالة الكسر العشري» وعمود «التصفية %» داخل جدول المواصفات (بدل شريط منفصل أسفل المقارنات)، وفاصل واحد بين المعاينة والتقييم.
- عرض الأقسام افتراضيًا: الأصول 20% | الصور 20% | المعاينة والتقييم 60%، وعرض الفواصل المسحوبة يُحفظ كنسبة (`assetReview.layout2`) فلا يتغيّر مع تكبير المتصفح أو طيّ الشريط الجانبي.
- «إعدادات التقييم» لكل مستخدم (`GET/PUT/DELETE /api/mv/valuation-settings`): القوائم والفئات والأعمدة وعناوينها وشكل الجداول بدون قيم الأصول. المشروع الجديد يبدأ بها، وقائمة «إعدادات التقييم» في الصفحة تحفظ إعدادات المشروع كافتراضية أو تطبّقها عليه. القيم الافتراضية وتطبيع الإعدادات في `asset-valuation-defaults.js` المولَّد من المصدر نفسه (يستخدمه محرّر الإعدادات).
- عارض الصور يُفتح في الطبقة العليا للمتصفح (`popover="manual"`) فوق شريط النظام، ومقاساته تتبع مساحة المتصفح.
- الصور كاملة بلا اقتطاع: الصورة في العارض تملأ مساحته (`contain`) بدل أن تتجاوز ارتفاعه، وبطاقات قسم الصور ومصغّرات العارض بـ`contain` بدل `cover` (`build-assets.py`).
- إلغاء زر «تنزيل الصور»، ونقل «حفظ» و«حفظ والتالي» إلى الشريط الثابت مع «تمديد الصفحة».
