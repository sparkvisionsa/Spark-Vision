"""Builds the markup + stylesheet modules of «تقييم الأصول» from asset-review-source.

usage: build-assets.py <index.html> <scoped.css> <out-dir>
(scoped.css comes from scope-css.cjs)
"""
import json, sys

html_src, css_src, out_dir = sys.argv[1], sys.argv[2], sys.argv[3]
html = open(html_src, encoding="utf-8").read().replace("\r\n", "\n")


def rep(old, new, count=1):
    global html
    n = html.count(old)
    if n != count:
        raise SystemExit(f"expected {count} match(es), found {n}: {old[:90]!r}")
    html = html.replace(old, new)


html = html[html.index('<div class="app" dir="rtl">'):html.index('<script src="images.js">')].rstrip()
# لا نفرض اعتماد أسلوب واحد للقيمة النهائية: تبويبا السوق والتكلفة
# مستقلان ويمكن تعبئة أحدهما أو كليهما، لذلك تُحذف أزرار الاعتماد وشاراته.
rep('<i class="adot" title="الأسلوب المعتمد"></i>', '', count=2)
rep('<button type="button" class="adopt" data-m="market"></button>', '')
rep('<button type="button" class="adopt" data-m="cost"></button>', '')
# العنوان: الصفحة صارت «تقييم الأصول» داخل المشروع
rep("<h1>مراجعة الأصول بالصور</h1>", "<h1>تقييم الأصول</h1>")
rep("<p>اختر الأصل من القائمة، راجع صوره، وحدّث بياناته في العمود الأيسر</p>",
    "<p>اختر الأصل من القائمة، راجع صوره وبياناته، وحدّث تقييمه</p>")
# إلغاء زر «تنزيل الصور»، وفي مكانه قائمة «إعدادات التقييم» (حفظ قوائم وجداول المشروع كإعدادات المستخدم الافتراضية، أو تطبيقها عليه)
i = html.index('<div class="exp pdl">')
j = html.index('<div class="hgrp" role="group" aria-label="الإنشاء والإضافة">', i)
TPL_MENU = """<div class="exp tplm">
          <button type="button" class="btn-o" id="tplBtn" aria-haspopup="true" aria-expanded="false" title="إعدادات التقييم الافتراضية لحسابك"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/></svg>إعدادات التقييم<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>
          <div class="exp-pop exp-menu" id="tplPop" hidden role="menu">
            <button type="button" class="exp-it" data-tp="save" role="menuitem"><b>حفظ كإعداداتي الافتراضية</b><small>القوائم المنسدلة وأعمدة الجداول وعناوينها وشكلها — بدون قيم الأصول</small></button>
            <button type="button" class="exp-it" data-tp="apply" role="menuitem"><b>تطبيق إعداداتي على هذا المشروع</b><small id="tplApplyN">لا توجد إعدادات محفوظة بعد</small></button>
            <button type="button" class="exp-it" data-tp="open" role="menuitem"><b>فتح صفحة إعدادات التقييم</b><small>تعديل القوائم والأعمدة وشكل الجداول</small></button>
            <p class="exp-n">إعداداتك الافتراضية خاصة بحسابك، وتبدأ بها مشاريعك الجديدة تلقائيًا. قيم الأصول لا تتأثر.</p>
          </div>
        </div>
        """
html = html[:i] + TPL_MENU + html[j:]
# زر «صورة للتقرير» بجانب «تصدير إكسل» (report_image_patch.py)
from report_image_patch import patch_markup as _rpt_markup
html = _rpt_markup(html)
# «تصدير بيانات الأصول فقط» أول خيار في قائمة «تصدير إكسل» (export_data_patch.py)
from export_data_patch import patch_markup as _export_data_markup
html = _export_data_markup(html)
# «تصدير الأصول مع القيمة النهائية» ثاني خيار في القائمة (export_value_patch.py)
from export_value_patch import patch_markup as _export_value_markup
html = _export_value_markup(html)
# «تصدير الأصول وأسلوب التقييم» ثالث خيار في القائمة (method_patch.py)
from method_patch import patch_markup as _method_markup
html = _method_markup(html)
# «تصدير الأصول مع الأسلوب (عدة أوراق)» رابع خيار + تسمية الثاني والثالث (method_sheets_patch.py)
from method_sheets_patch import patch_markup as _method_sheets_markup
html = _method_sheets_markup(html)
# حذف خيارات التصدير القديمة الثلاثة من القائمة (export_menu_patch.py)
from export_menu_patch import patch_markup as _export_menu_markup
html = _export_menu_markup(html)
# وصف خيارات التصدير: «أسلوب التكلفة في ورقة مستقلة» (valuation_ux_patch.py)
from valuation_ux_patch import patch_markup as _ux_markup
html = _ux_markup(html)
# خانة الكمية تقبل الكسور: لوحة مفاتيح الجوال بفاصلة عشرية (localized_number_patch.py)
from localized_number_patch import patch_markup as _localized_number_markup
html = _localized_number_markup(html)
rep("<span>البيانات تُحفظ تلقائيًا في هذا المتصفح</span>", "<span>البيانات والصور مرتبطة بتبويب «الأصول» · احفظ بـ <kbd>Ctrl</kbd>+<kbd>S</kbd></span>")
# بطاقة لوحة البيانات: صورة اللوحة المعيّنة أيقونة مصغّرة بجانب اسمها، والبيانات المقروءة تملأ البطاقة
rep('<div class="pl-st" id="plateSt"></div>', '<div class="pl-row"><div class="pl-img-w" id="plateImgW"></div><div class="pl-st" id="plateSt"></div></div>')
assert "pdlBtn" not in html
# أزرار طريقة عرض الصور: تلميح بالاسم حين تظهر أيقونات فقط
rep('<button id="vGrid" aria-pressed="true">', '<button id="vGrid" aria-pressed="true" title="شبكة">')
rep('<button id="vReview" aria-pressed="false">', '<button id="vReview" aria-pressed="false" title="صورة كبيرة">')
# قائمة الأصول: الدليل السريع سطر واحد يُفتح عند الحاجة بدل ثلاثة أسطر ثابتة أسفل القائمة
rep('<div class="legend"><span>الدائرة', '<details class="legend"><summary>دليل سريع</summary><div class="lg-b"><span>الدائرة')
rep('احفظ بـ <kbd>Ctrl</kbd>+<kbd>S</kbd></span></div>', 'احفظ بـ <kbd>Ctrl</kbd>+<kbd>S</kbd></span></div></details>')
# «معامل التصفية» و«إزالة الكسر العشري» في مكانهما الأصلي: أدوات جدول المواصفات (بدل شريط منفصل أسفل جدول المقارنات)
rep('<div class="mini-acts sp-tools">', '<div class="mini-acts sp-tools"><span class="opt-grp" id="spOptGrp" title="خيارات رأي القيمة"><label class="sp-fchk"><input type="checkbox" id="spUseF"> معامل التصفية</label><label class="sp-fchk"><input type="checkbox" id="spRnd"> إزالة الكسر العشري</label></span>')
# العارض يُعرض في الطبقة العليا للمتصفح (Popover API) فلا يغطيه شريط النظام العلوي ولا أي عنصر ثابت آخر
rep('<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="عرض الصورة" hidden>',
    '<div class="lb" id="lb" role="dialog" aria-modal="true" aria-label="عرض الصورة" popover="manual" hidden>')

ICON = 'width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'
# أيقونات عائمة على الصفحة نفسها — بنفس منطق وشكل أيقونات صفحة «بيانات التقرير»
RAIL = f'''
<div class="arv-fab" role="toolbar" aria-label="أدوات الصفحة" aria-orientation="vertical">
  <button type="button" class="fab" id="railExpand" aria-pressed="false" title="تمديد الصفحة" aria-label="تمديد الصفحة"><svg class="ic-max" {ICON}><path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"/></svg><svg class="ic-min" {ICON}><path d="M14 10l7-7M14 4v6h6M10 14l-7 7M10 20v-6H4"/></svg></button>
  <button type="button" class="fab dark" id="railSave" title="حفظ (Ctrl+S)" aria-label="حفظ"><svg {ICON}><path d="M15.2 3a2 2 0 011.4.6l3.8 3.8a2 2 0 01.6 1.4V19a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z"/><path d="M17 21v-7a1 1 0 00-1-1H8a1 1 0 00-1 1v7M7 3v4a1 1 0 001 1h7"/></svg><i class="rail-dot"></i></button>
  <button type="button" class="fab" id="railNext" title="حفظ والتالي (Ctrl+Enter)" aria-label="حفظ والتالي"><svg {ICON}><path d="M19 12H5M12 19l-7-7 7-7"/></svg></button>
</div>'''

markup = '<div class="arv-body">\n' + html + RAIL + "\n</div>\n"

css = open(css_src, encoding="utf-8").read()
css += r"""
/* ===== تكييف داخل نظام تقييم الآلات ===== */
:host{display:block;width:100%;height:100%;min-height:0;direction:ltr}
/* كما في المصدر: الصفحة نفسها ‎.app[dir=rtl]‎، أما العارض والقوائم المنبثقة والتنبيه فخارجها باتجاه المستند (يسار ← يمين) */
.arv-body{position:relative;direction:ltr}
/* توزيع افتراضي يُظهر كل الأقسام: الأصول | الصور | معلومات المعاينة فوق التقييم */
/* معلومات المعاينة ≈ نصف الارتفاع افتراضيًا، والفاصل بينها وبين التقييم يغيّر النسبة */
/* العرض: الأصول 20% | الصور 20% | معلومات المعاينة والتقييم 60% (بحد أدنى للقسمين الأولين وحد أقصى على الشاشات العريضة جدًا) */
.cols{--w1:clamp(140px,calc((100% - 20.4px)*.2),440px);--w2:clamp(190px,calc((100% - 20.4px)*.2),440px);--h1:clamp(230px,calc((100% - 10px)*.5),600px)}
/* المحتوى حتى أطراف الصفحة: هوامش خارجية رفيعة */
.app{padding:6px!important;gap:6px!important}
.tplm .exp-it:disabled{opacity:.5;cursor:not-allowed}.tplm .exp-it.armed{outline:2px solid var(--c6,#c84d25);outline-offset:-2px}.tplm .exp-n{white-space:normal;overflow:visible;text-overflow:clip}
.data-col .voice-card{overflow:auto!important}
.data-col .voice-card .voice-row{flex-wrap:wrap!important}.data-col .voice-card .voice-row .player,.data-col .voice-card .voice-row .empty-clip{flex:1 1 170px!important;min-width:0}.data-col .voice-card .wave{flex:1 1 0;min-width:24px;overflow:hidden}.data-col .voice-card .voice-row h3{flex:none}
/* معلومات المعاينة: البطاقات تملأ ارتفاع اللوحة ويتمرّر محتوى كل بطاقة داخلها (بدل تمرير اللوحة كاملة) */
/* العتبة = 700px في المصدر × 0.85 (مقياس التصغير) — تحتها يتحول المصدر إلى عمودين بارتفاع المحتوى */
@container (min-width:596px){
  #pAudit{flex:1 1 auto;min-height:0;display:flex;flex-direction:column}
  .data-col .data-body{flex:1 1 auto;height:100%;min-height:0!important}
  .data-col .data-body>.sec{min-height:0}
  .data-col .data-head{overflow:auto}
  /* البطاقات تتبع ارتفاع اللوحة دائمًا؛ ارتفاع ثابت قديم (‎--toph‎) كان يجعل سحب الفاصل بلا أثر */
  .data-col .data-head,.data-col .plate-card{height:auto!important}
}
/* فاصل داخلي ثانٍ أسفل البطاقات كان يُلتبس بالفاصل بين المعاينة والتقييم — يبقى فاصل واحد واضح */
#dg3{display:none!important}
/* الفاصل بين «معلومات المعاينة» و«التقييم»: منطقة إمساك أوسع ومقبض أوضح */
#g3::before{content:"";position:absolute;left:0;right:0;top:-5px;bottom:-5px}
#g3 i{width:56px;height:4px}
#g3:hover i,#g3.on i{background:var(--accent)}
/* رؤوس الأقسام أقل ارتفاعًا */
.dtop,.val-top{min-height:0!important}
.data-col>.dtop{padding-block:5px!important}
/* حقول المعاينة: ارتفاعات دنيا أصغر وهوامش أضيق */
.data-col .data-body{gap:5px!important;padding-top:5px!important;padding-bottom:5px!important;padding-right:6px!important}
.data-col .data-body>.sec{padding:5px 7px!important;gap:4px!important}
.data-col .data-head .name-in{min-height:34px!important;padding:4px 7px!important;line-height:1.55}
.data-col .fld textarea{min-height:30px!important;padding:4px 7px!important;line-height:1.55!important}
.data-col .voice-card>.fld textarea{min-height:24px!important}
/* الحفظ انتقل إلى الشريط الثابت */
.gsave{display:none!important}

/* ---- أيقونات عائمة (مثل صفحة بيانات التقرير): لا تحجز عرضًا، المحتوى يأخذ عرض الشاشة كاملًا ---- */
.arv-fab{position:fixed;left:8px;top:144px;z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:6px;pointer-events:none}
.expanded .arv-fab{top:96px}
.fab{pointer-events:auto;position:relative;width:38px;height:38px;flex:none;display:grid;place-items:center;padding:0;border-radius:10px;border:1px solid rgba(203,213,225,.9);background:#fff;color:#334155;box-shadow:0 8px 20px -10px rgba(15,23,42,.45);transition:transform .15s,background .15s,border-color .15s,color .15s}
.fab:hover{transform:translateY(-2px);border-color:#94a3b8;background:#f8fafc;color:#0f172a}
.fab:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.fab.dark{border-color:#0f172a;background:#0f172a;color:#fff;box-shadow:0 10px 24px -10px rgba(15,23,42,.7)}
.fab.dark:hover{background:#1e293b;border-color:#1e293b;color:#fff}
#railExpand .ic-min{display:none}
#railExpand[aria-pressed="true"] .ic-max{display:none}
#railExpand[aria-pressed="true"] .ic-min{display:block}
#railExpand[aria-pressed="true"]{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-ink)}
.rail-dot{position:absolute;top:-4px;right:-4px;width:11px;height:11px;border-radius:50%;background:#f59e0b;box-shadow:0 0 0 2px #fff;display:none}
.is-dirty .rail-dot{display:block}
.is-dirty #railSave{box-shadow:0 0 0 2px #fff,0 0 0 4px #f59e0b,0 10px 24px -10px rgba(15,23,42,.7)}
.arv-body:has(.lb:not([hidden])) .arv-fab{display:none}
/* المساحة التي تطفو فوقها الأيقونات لا تحتوي أزرارًا: هامش يسير في لوحة المعاينة (أو رأس التقييم عند طيّها) */
.cols>.data-col .data-body{padding-left:46px!important}
.cols.c-data>.val-col .val-top{padding-left:54px!important}
@media (max-width:640px){.cols>.data-col .data-body{padding-left:6px!important}.cols.c-data>.val-col .val-top{padding-left:10px!important}}
/* الجوال: الأيقونات العائمة صف واحد أسفل الشاشة، مع مساحة أسفل المحتوى حتى لا تغطي آخره */
@media (max-width:640px){.arv-fab{top:auto;bottom:10px;left:8px;flex-direction:row;align-items:center}.app{padding-bottom:58px!important}}
/* رؤوس الأقسام لا تنضغط أبدًا تحت محتوى أطول من القسم */
.data-col>.dtop,.val-col>.val-top,.photos-head,.assets-head{flex-shrink:0}
/* عمودا رأي القيمة في جدول الأصل يُخفيان ويُظهران مثل بقية الأعمدة */
#specs.xh-opr .spR,#specs.xh-tot th.spTot,#specs.xh-tot td.sptot{display:none}
/* أدوات جدول المواصفات تلتف لسطر جديد بدل الخروج عن البطاقة */
.spec-card>.sec-h{flex-wrap:wrap;row-gap:5px}
.spec-card .sp-tools{flex-wrap:wrap;row-gap:4px}

/* ---- بطاقة لوحة البيانات: صورة اللوحة وقراءتها ---- */
.plate-card{display:flex;flex-direction:column}
.data-col .plate-card{overflow:hidden!important}
/* صورة اللوحة أيقونة مصغّرة بجانب اسمها؛ التركيز على البيانات المقروءة التي تملأ بقية البطاقة */
.pl-row{display:flex;align-items:stretch;gap:6px;flex:none;min-width:0}
.pl-row .pl-st{flex:1 1 auto;min-width:0}
.pl-img-w{display:flex;flex:none;width:44px;height:44px}
.pl-img-w .plate-img.thumb-pl{flex:none;width:44px;height:44px;min-height:0;border-radius:7px;transition:box-shadow .15s,border-color .15s}
.pl-img-w .plate-img.thumb-pl img{object-fit:cover}
.pl-img-w .plate-img.thumb-pl:hover,.pl-img-w .plate-img.thumb-pl:focus-visible{border-color:var(--accent);box-shadow:0 0 0 2px var(--accent-soft)}
.pl-img-w .plate-img.thumb-pl.none{display:grid;place-items:center;color:var(--muted)}
.pl-img-w .plate-img.thumb-pl .zm{position:absolute;right:2px;bottom:2px;width:15px;height:15px;border-radius:4px;background:rgba(15,23,42,.72);color:#fff;display:grid;place-items:center}
/* لم تُقرأ بيانات بعد: مساحة البيانات ظاهرة بتلميح بدل فراغ أو صورة كبيرة */
.plate-card:has(#ocr[hidden])::after{content:"ستظهر هنا البيانات المقروءة من صورة لوحة البيانات";flex:1 1 auto;min-height:44px;display:grid;place-items:center;text-align:center;padding:8px;border:1px dashed var(--line-2);border-radius:7px;color:var(--muted);font-size:10.5px;line-height:1.6}
.plate-card .ocr{flex:1 1 auto;min-height:0;overflow:auto!important}
.plate-card .ocr-h{position:sticky;top:0;z-index:1}
.pl-img-w .plate-img{width:100%;margin:0;font:inherit}
.ocr-ld{display:inline-flex;align-items:center;gap:8px}
.ocr-ld i{width:13px;height:13px;border-radius:50%;border:2px solid var(--accent-line);border-top-color:var(--accent);animation:arvspin .8s linear infinite}
@keyframes arvspin{to{transform:rotate(360deg)}}
.ocr-x{border-top:1px solid var(--line);font-size:12px}
.ocr-x summary{cursor:pointer;padding:5px 8px;color:var(--muted);font-weight:600}
.ocr-x summary:hover{color:var(--fg)}
.ocr-t{margin:0;padding:6px 8px 8px;white-space:pre-wrap;word-break:break-word;font:inherit;font-size:11.5px;line-height:1.6;color:var(--fg);max-height:180px;overflow:auto;background:var(--surface-2)}
.ocr-f{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:2px 8px 6px}
.ocr-f .ocr-n{padding:0}

/* ---- قسم الأصول: أضيق وأكثر إحكامًا، فتتسع المعاينة والتقييم ---- */
.assets-head{padding:6px!important;gap:5px!important}
.fold>.nv-fold{min-height:28px;width:28px;border-radius:7px}
.fold-btn{height:30px!important;padding:0 7px;gap:5px;border-radius:8px!important;font-size:12px!important}
.fold-btn small{font-size:10px}
.fold-btn svg{width:14px;height:14px;flex:none}
.search{height:28px!important;padding:0 7px;gap:5px;border-radius:7px!important}
.search svg{width:13px;height:13px;flex:none}
.search input{font-size:12px}
.filters{padding:2px!important;border-radius:8px!important;gap:2px!important}
.filters button{height:22px!important;font-size:10.5px!important;border-radius:6px!important;padding:0 2px}
.asset-list{padding:4px!important;gap:1px}
.asset{padding:5px 7px!important;gap:6px!important;border-radius:7px!important}
.asset>span:first-child{min-width:0;flex:1 1 auto}
.asset .nm{font-size:12px!important;line-height:1.3;display:flex!important;gap:4px;align-items:baseline;min-width:0}
.asset .nm .sn{flex:none;font-size:10px;font-weight:600;color:var(--muted);font-variant-numeric:tabular-nums}
.asset .nm .nt{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.asset .ct{font-size:10px!important;line-height:1.35;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* لوحة الأصول الضيقة: اسم المجلد أولى من عدد المجلدات (العدد ظاهر داخل قائمة المجلدات) */
nav.col{container-type:inline-size;container-name:navc}
/* قائمة المجلدات لا تنحصر في عرض اللوحة الضيق: تُفتح بعرض مريح فوق لوحة الصور */
nav.col:has(#foldPop:not([hidden])){overflow:visible;z-index:6}
.fold-pop{inset-inline-end:auto!important;width:max(100%,230px)}
@container navc (max-width:200px){.fold-btn small{display:none}.fold-btn>svg:first-child{display:none}.filters button{font-size:10px!important}}
.asset .ring{width:20px;height:20px}
.asset .ring::after{width:14px;height:14px}
.asset .ring.full::after{width:14px;height:14px;background-size:10px}
.add-asset{font-size:11.5px}
/* الدليل السريع: سطر واحد قابل للفتح */
details.legend{padding:0!important;gap:0!important;display:block!important}
details.legend>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:5px;padding:5px 8px;font-size:10.5px;font-weight:600;color:var(--muted);user-select:none}
details.legend>summary::-webkit-details-marker{display:none}
details.legend>summary::before{content:"i";width:13px;height:13px;border-radius:50%;border:1px solid currentColor;display:grid;place-items:center;font:700 9px/1 serif;flex:none}
details.legend>summary::after{content:"";margin-inline-start:auto;width:6px;height:6px;border-inline-end:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(-135deg);transition:transform .15s}
details.legend[open]>summary::after{transform:rotate(45deg)}
details.legend>summary:hover{color:var(--fg)}
details.legend .lg-b{display:flex;flex-direction:column;gap:3px;padding:0 8px 6px;font-size:10px;line-height:1.5}

/* ---- قسم الصور: رأس منظم من سطرين + بطاقات صور مدمجة ---- */
.photos-col{container-type:inline-size;container-name:pcol}
/* السطر الأول: اسم الأصل ومجلده وخياراته … طريقة العرض */
.photos-head{flex-direction:column;flex-wrap:nowrap;align-items:stretch;justify-content:flex-start;gap:6px;padding:6px 8px;min-height:0}
.photos-head .ph-left{flex-wrap:nowrap;justify-content:space-between;gap:6px;min-width:0}
.photos-head .ph-left>div:first-child{flex:1 1 auto;min-width:0}
.photos-head .ph-t{gap:5px;min-width:0}
.photos-head #phName{font-size:14px;line-height:1.3;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.photos-head .city-tag{flex:none;font-size:10px;padding:0 6px}
.photos-head .ph-fold,.photos-head .as-btn{width:24px;height:24px;border-radius:7px;flex:none}
.photos-head .as-wrap{flex:none}
.ph-left .seg{flex:none;padding:2px;border-radius:8px}
.ph-left .seg button{height:24px;padding:0 7px;font-size:11px;gap:4px;border-radius:6px}
.ph-left .seg button svg{width:13px;height:13px}
/* اسم الأصل أولًا: المجلد يُختصر، وطريقة العرض أيقونات فقط حين يضيق القسم، ثم سطر مستقل حين يضيق أكثر */
.photos-head .ph-t>h2{flex:1 1 auto;min-width:40px}
.photos-head .city-tag{flex:0 1 auto;min-width:0;max-width:42%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@container pcol (max-width:430px){.ph-left .seg button{font-size:0;gap:0;padding:0 7px}}
@container pcol (max-width:260px){.photos-head .ph-left{flex-wrap:wrap;row-gap:5px}.photos-head .ph-left>div:first-child{flex-basis:100%}.ph-left .seg{margin-inline-start:auto}}
/* السطر الثاني: شريط «تحديد صور التقرير» — العنوان والإجمالي، ثم عدد الصور وأدوات التحديد */
.photos-head .ph-tools{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:5px 8px;padding:5px 7px;border:1px solid var(--line);border-radius:9px;background:var(--surface-2)}
.ph-tools .ph-sel-t{grid-column:1;grid-row:1;flex-basis:auto;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ph-tools #picTot{grid-column:2;grid-row:1;justify-self:end;height:22px;padding:0 7px;border-radius:6px;font-size:10.5px;background:var(--surface)}
.ph-tools #picTot b{font-size:11.5px}
.ph-tools .cnt{grid-column:1;grid-row:2;gap:6px;font-size:11.5px}
.ph-tools .ico-grp{grid-column:2;grid-row:2;justify-self:end;border-radius:7px;background:var(--surface)}
.ph-tools .stepper{border-radius:7px}
.ph-tools .stepper button{width:24px;height:24px;font-size:15px}
.ph-tools .stepper input{width:32px;height:24px;font-size:12px}
.ph-tools .ico{width:28px;height:24px}
.ph-tools .ico svg{width:15px;height:15px}
@container pcol (min-width:520px){
  .photos-head .ph-tools{grid-template-columns:auto auto minmax(0,1fr) auto auto}
  .ph-tools .ph-sel-t,.ph-tools #picTot,.ph-tools .cnt,.ph-tools .ico-grp{grid-row:1}
  .ph-tools .cnt{grid-column:4}.ph-tools .ico-grp{grid-column:5}
}
/* عمود صور متوسط: العنوان ثم الإجمالي في سطرين كاملين، ثم عدد الصور مع الأيقونات — فلا ينقص عداد الصور */
@container pcol (max-width:360px){
  .ph-tools .ph-sel-t{grid-column:1/-1;grid-row:1}
  .ph-tools #picTot{grid-column:1/-1;grid-row:2;justify-self:stretch;justify-content:center;text-align:center}
  .ph-tools .cnt{grid-column:1;grid-row:3}.ph-tools .ico-grp{grid-column:2;grid-row:3}
}
/* عمود صور ضيق (حصته 20% على الشاشات الصغيرة): العنوان، ثم الإجمالي، ثم عدد الصور، ثم الأيقونات — كل منها في سطر فلا يُقصّ ولا يتداخل */
@container pcol (max-width:250px){
  .photos-head .ph-tools{grid-template-columns:minmax(0,1fr)}
  .ph-tools .ph-sel-t{grid-column:1;grid-row:1}
  .ph-tools #picTot{grid-column:1;grid-row:2;justify-self:stretch;justify-content:center;text-align:center}
  .ph-tools .cnt{grid-column:1;grid-row:3;justify-content:space-between}
  .ph-tools .ico-grp{grid-column:1;grid-row:4;justify-self:stretch;justify-content:space-around}
}
/* بطاقات الصور */
.photos-body{padding:6px 8px}
/* افتراضيًا بطاقة واحدة في الصف بعرض قسم الصور (20%)؛ إذا وُسِّع القسم بالسحب لأكثر من ~460px تظهر بطاقتان */
.grid{grid-template-columns:repeat(auto-fill,minmax(min(220px,100%),1fr));gap:6px}
.card{border-radius:8px;container-type:inline-size}
.thumb{aspect-ratio:4/3}
/* الصورة كاملة بلا اقتطاع (المصدر يقصّها بـ cover): الطولية والعريضة تظهر بكامل مساحتها داخل البطاقة */
.thumb img,.strip img,.lb-th img{object-fit:contain}
.thumb .icon-btn{top:4px;width:24px;height:24px;border-radius:6px}
.thumb .icon-btn svg{width:14px;height:14px}
.thumb .icon-btn.eye{left:4px}.thumb .icon-btn.chk{right:4px}.thumb .icon-btn.del{left:31px}
.thumb .star{left:4px;bottom:4px;height:20px;padding:0 4px;border-radius:5px}
.thumb .star svg{width:12px;height:12px}
.thumb .plate{right:4px;bottom:4px;font-size:10px;padding:1px 5px;border-radius:5px}
.card figcaption{padding:3px 6px;font-size:10px;line-height:1.4;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* البطاقات الضيقة: النجمة الذهبية وحدها تكفي للدلالة على الرئيسية فلا تتزاحم مع زر اللوحة */
@container (max-width:150px){.thumb .star.is{font-size:0;gap:0}}
@container (max-width:104px){.thumb .plate.is{font-size:0}.thumb .plate.is::after{content:"اللوحة";font-size:10px}}
.add-tile{border-radius:8px;font-size:11px;min-height:72px;gap:2px}
.add-tile small{font-size:10px}
.add-tile svg{width:18px;height:18px}

/* ---- عارض الصور بملء الشاشة ---- */
/* فوق كل عناصر النظام: الطبقة العليا عند دعمها، وإلا ترتيب أعلى من شريط النظام (z-50) وزر القائمة (z-40) */
.lb{z-index:2147483000}
.lb[popover]{inset:0;width:auto;height:auto;max-width:none;max-height:none;margin:0;border:0;overflow:hidden}
.lb[popover]::backdrop{background:transparent}
.lb .toast{z-index:5}
/* الصورة بكامل مساحة العارض بلا اقتطاع: النسب المئوية للارتفاع داخل صف grid تلقائي لا تقيّد الصورة، فكانت الصور
   الكبيرة (الطولية خاصة) تتجاوز ارتفاع العارض ويُقصّ أعلاها وأسفلها. التكبير والسحب على الحاوية فلا يتأثران */
.lb-img img{position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;object-fit:contain}
/* المقاسات تتبع مساحة المتصفح: شريط المصغّرات لا يأكل مساحة الصورة */
.lb-title{min-width:0}
.lb-title b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.lb-title span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.lb.top .lb-strip{height:min(var(--sh),24dvh)}
@media (min-width:701px){.lb:not(.top) .lb-strip{width:min(var(--sw),30vw)}}
@media (max-width:700px){
  .lb .lb-strip,.lb.top .lb-strip{height:min(var(--sh),22dvh)}
  .lb-top{padding:6px 8px;gap:6px}
  .lb-title{flex:1 1 100%}
  .lb-title b{flex:0 1 auto}
  .lb-title span{flex:1 1 0}
  /* زر الإغلاق ثابت في زاوية العنوان دائمًا، وبقية الأدوات تلتف تحت العنوان بلا تمرير أفقي */
  .lb-top{position:relative}
  .lb-title{padding-right:40px}
  #lbClose{position:absolute;top:6px;right:8px}
  .lb-sep:has(+#lbClose){display:none}
  .lb-tools{flex:1 1 100%;justify-content:flex-start}
  .lb-tools>*{flex:none}
  .lb-body{padding:0 8px;gap:8px}
  .lb-nav{width:36px;height:36px}
  .lb-nav.prev{right:8px}.lb-nav.next{left:8px}
}
@media (max-width:420px){.lb-sep{display:none}.lb-z{min-width:48px}.lb-b{padding:0 8px}}
@media (max-height:560px){.lb-hint{display:none}.lb-top{padding-block:4px}.lb.top .lb-strip{height:min(var(--sh),20dvh)}}
@media (max-width:700px) and (max-height:560px){.lb .lb-strip{height:min(var(--sh),20dvh)}}
"""

# نمط صف «متوسط السعر والسوم معًا» المحذوف من تذييل جدول المقارنات (comp_footer_patch.py)
from comp_footer_patch import patch_css as _comp_footer_css
css = _comp_footer_css(css)


def ts_module(name, value, doc):
    return f"// Generated from asset-review-source — do not edit by hand.\n/** {doc} */\nexport const {name} = {json.dumps(value, ensure_ascii=False)};\n"


open(f"{out_dir}/asset-valuation-markup.ts", "w", encoding="utf-8", newline="\n").write(
    ts_module("ASSET_VALUATION_MARKUP", markup, "هيكل صفحة «تقييم الأصول» كما في المصدر (بدون زر تنزيل الصور) مع الشريط الثابت."))
open(f"{out_dir}/asset-valuation-styles.ts", "w", encoding="utf-8", newline="\n").write(
    ts_module("ASSET_VALUATION_CSS", css, "أنماط الصفحة كما في المصدر، مُعاد تجذيرها داخل Shadow DOM ومصغّرة."))
print("ok", len(markup), len(css))
