"""شكل الجداول من «إعدادات التقييم» — صفحة «تقييم الأصول».

يقرأ ‎localStorage["assetReview.tableLook"]‎ عند تركيب الصفحة (يكتبه ‎applyValuationLook‎ في نفس توقيت باقي الشكل:
فتح مشروع جديد أو تطبيق الإعدادات على مشروع):
  - ‎rows.sp/mc/cs‎: ارتفاع الصفوف. «عادي» (أو غياب المفتاح) = الشكل الحالي بالضبط؛ «مضغوط» و«مريح» يغيّران
    ارتفاع خانات الإدخال (الخانات بلا حشو، والحقل يملأ الخانة فتبقى كلها قابلة للنقر).
  - ‎mct.zebra‎: تلوين صفوف المقارنات بالتناوب (المقارن الثاني والرابع…) بقاعدة بلا وزن (‎:where‎) فلا تغطي ألوان
    الحالات الموجودة: صف الأصل، المعتمد، القريب من الصفر، النسبة السالبة، الخانات المحسوبة.
  - ‎mct.pin‎: تثبيت عمود «الوصف» (اسم المقارن) عند التمرير الأفقي، بخلفية غير شفافة. بلا عمود «وصف» لا شيء يُثبَّت.
  - ‎mct.two‎: عناوين جدول المقارنات على سطرين (حقول العناوين تصير مربعات نص بسطرين، و«Enter» ينهي التعديل).
جدولا الأصل والتكلفة صف واحد وبلا عمود لاسم الأصل، وعناوين التكلفة على سطرين أصلًا: لا تلوين ولا تثبيت فيهما.
لا أزرار جديدة في الصفحة، ولا أثر على «صورة للتقرير» ولا التصدير (يُبنيان من البيانات لا من شكل الجدول).
«حفظ كإعداداتي الافتراضية» من الصفحة يحمل نفس القيم (فلا يمحوها).

يُستدعى من build-engine.py بعد done_dirty_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/table_look_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* table_look_patch: ارتفاع الصفوف + تلوين وتثبيت وعناوين سطرين في المقارنات */"

BLOCK = MARKER + r'''
// من «إعدادات التقييم» عبر المتصفح: غياب المفتاح أو قيمة غير معروفة = الشكل الحالي بالضبط
function __tlRead(){const rh=v=>v==="c"||v==="r"?v:"n";let o=null;try{o=JSON.parse(localStorage.getItem("assetReview.tableLook")||"null")}catch(e){}
  const r=o&&o.rows&&typeof o.rows==="object"?o.rows:{},m=o&&o.mct&&typeof o.mct==="object"?o.mct:{};
  return {rows:{sp:rh(r.sp),mc:rh(r.mc),cs:rh(r.cs)},mct:{two:m.two===true,zebra:m.zebra===true,pin:m.pin===true}}}
const __TL=__tlRead();
{const st=document.createElement("style");st.textContent=`
.spt.tl-rc td input,.spt.tl-rc td .cc-cell{height:calc(28px*var(--z,1))}
.spt.tl-rr td input,.spt.tl-rr td .cc-cell{height:calc(42px*var(--z,1))}
.mct.tl-rc td input,.mct.tl-rc td select,.mct.tl-rc td .cc-cell{height:22px}
.mct.tl-rr td input,.mct.tl-rr td select,.mct.tl-rr td .cc-cell{height:34px}
.mct.tl-pin .tl-pc{position:sticky;inset-inline-start:0;z-index:3;box-shadow:inset ${RTL?1:-1}px 0 0 var(--line-2)}
:where(.mct.tl-pin td.tl-pc){background-color:var(--surface)}
:where(.mct.tl-zb>tbody>tr:nth-child(2n+3))>td{background-color:color-mix(in srgb,var(--surface-2) 55%,var(--surface))}
.mct.tl-two th{white-space:normal}
.mct textarea.tl-th{display:block;width:auto;min-width:0;max-width:none;height:auto;resize:none;overflow:hidden;font:inherit;font-size:10px;font-weight:700;line-height:1.3;color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:5.1px;padding:1.86px 3.72px;text-align:inherit;outline:0}
.mct textarea.tl-th:focus{border-color:var(--accent)}`;SR.appendChild(st)}
// عرض مربع العنوان بسطرين: نصف الاسم أو أطول كلمة فيه
function __tlCols(ta){const v=ta.value.trim();ta.cols=Math.max(2,Math.max(Math.ceil(v.length/2),...v.split(/\s+/).map(w=>w.length))+1)}
function __tlTwo(t){t.classList.add("tl-two");let n=0;
  t.tHead.querySelectorAll("input.hl-in,input[data-h]").forEach(el=>{if(el.closest(".kh")||el.dataset.hlk==="mc:n")return;
    const ta=document.createElement("textarea");for(const a of [...el.attributes])if(!["size","value","type","inputmode","dir","style"].includes(a.name))ta.setAttribute(a.name,a.value);
    ta.classList.add("tl-th");ta.rows=2;ta.value=el.value;__tlCols(ta);
    // «+ عمود» يركّز خانة عنوان العمود الجديد ويحدّد نصها قبل هذا الاستبدال: ينتقل التركيز والتحديد إلى المربع
    const fo=SR.activeElement===el,ss=el.selectionStart,se=el.selectionEnd,sd=el.selectionDirection;el.replaceWith(ta);
    if(fo){ta.focus({preventScroll:true});try{ta.setSelectionRange(ss??0,se??ss??0,sd||"none")}catch(e){}}n++});
  if(n&&typeof refitSoon==="function")refitSoon("mc")}
function __tlPin(t){const head=t.tHead&&t.tHead.rows[0],th=__TL.mct.pin&&head?head.querySelector('th[data-mk="desc"]'):null;
  t.classList.toggle("tl-pin",!!th);if(!th)return;const i=th.cellIndex,n=head.cells.length;th.classList.add("tl-pc");
  [...t.tBodies].forEach(b=>[...b.rows].forEach(r=>{if(r.cells.length===n&&r.cells[i])r.cells[i].classList.add("tl-pc")}))}
function __tlApply(){if(__dead)return;
  const sb=$("specs"),sp=sb?sb.querySelector(":scope>table.spt"):null,mb=$("mcBox"),mc=mb?mb.querySelector("table.mct"):null,cb=$("cstBox"),cs=cb?cb.querySelector("table.cst"):null;
  const rh=(t,v)=>{if(!t)return;t.classList.toggle("tl-rc",v==="c");t.classList.toggle("tl-rr",v==="r")};
  rh(sp,__TL.rows.sp);rh(mc,__TL.rows.mc);rh(cs,__TL.rows.cs);
  if(mc){mc.classList.toggle("tl-zb",__TL.mct.zebra);__tlPin(mc);if(__TL.mct.two&&!mc.classList.contains("tl-two"))__tlTwo(mc)}}
// الجداول تُبنى من جديد بـ innerHTML: يُعاد التطبيق بعد كل بناء
{const mo=new MutationObserver(()=>{try{__tlApply()}catch(e){}});["specs","mcBox","cstBox"].forEach(id=>{const el=$(id);if(el)mo.observe(el,{childList:true})});try{__tlApply()}catch(e){}
 // مربع العنوان: «Enter» ينهي التعديل، ولا أسطر جديدة عند اللصق (قبل معالجات الصفحة)
 on(SR.host,"keydown",e=>{const t=e.composedPath()[0];if(t&&t.classList&&t.classList.contains("tl-th")&&e.key==="Enter"){e.preventDefault();t.blur()}},true);
 on(SR.host,"input",e=>{const t=e.composedPath()[0];if(!t||!t.classList||!t.classList.contains("tl-th"))return;if(/\n/.test(t.value))t.value=t.value.replace(/\s*\n\s*/g," ");__tlCols(t)},true)}
'''

LOOK_OLD = "const look=()=>({spt:{z:SPT.z,two:!!SPT.two},mcz:MCZ,csz:CZ,fits:Object.assign({},FITS),colw:structuredClone(COLW)});"
LOOK_NEW = "const look=()=>Object.assign({spt:{z:SPT.z,two:!!SPT.two},mcz:MCZ,csz:CZ,fits:Object.assign({},FITS),colw:structuredClone(COLW)},__tlRead());"

DESTROY = "function destroy(){if(__dead)return;__dead=true;"

REPS = [
    (LOOK_OLD, LOOK_NEW),
    (DESTROY, BLOCK + DESTROY),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"table_look_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


# نسخة سابقة من الترقيعة كانت تفقد التركيز عند استبدال خانة العنوان المركّزة («+ عمود»): تُرقّى في مكانها
TWO_OLD = 'ta.classList.add("tl-th");ta.rows=2;ta.value=el.value;__tlCols(ta);el.replaceWith(ta);n++});'
TWO_NEW = ('ta.classList.add("tl-th");ta.rows=2;ta.value=el.value;__tlCols(ta);\n'
           '    // «+ عمود» يركّز خانة عنوان العمود الجديد ويحدّد نصها قبل هذا الاستبدال: ينتقل التركيز والتحديد إلى المربع\n'
           '    const fo=SR.activeElement===el,ss=el.selectionStart,se=el.selectionEnd,sd=el.selectionDirection;el.replaceWith(ta);\n'
           '    if(fo){ta.focus({preventScroll:true});try{ta.setSelectionRange(ss??0,se??ss??0,sd||"none")}catch(e){}}n++});')


def patch_engine(s: str) -> str:
    if MARKER in s:
        if TWO_OLD in s:
            s = _rep(s, TWO_OLD, TWO_NEW, "\r\n" in s)
        return s
    crlf = "\r\n" in s
    for old, new in REPS:
        s = _rep(s, old, new, crlf)
    return s


def main(folder: str) -> None:
    path = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(path, encoding="utf-8", newline="").read()
    out = patch_engine(src)
    if out == src:
        print("already patched:", path)
        return
    io.open(path, "w", encoding="utf-8", newline="").write(out)
    print("patched:", path)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
