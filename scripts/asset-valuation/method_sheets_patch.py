"""«تصدير الأصول مع الأسلوب (عدة أوراق)» — رابع خيار في قائمة «تصدير إكسل» بصفحة «تقييم الأصول»، وإعادة تسمية الخيارين الثاني والثالث.

النوع الرابع (‎mode="methods"‎) مثل الثالث «تصدير الأصول مع الأسلوب (نفس الورقة)» (method_patch.py) لكن المقارنات في أوراق مستقلة:
  - ورقة لكل فئة: الأصول مع «أسلوب التقييم» وأعمدة القيمة والإجمالي (بلا مقارنات تحتها).
  - بعد ورقة الفئة مباشرة ورقة «مقارنات - <الفئة>» إن كان في الفئة أصل بأسلوب السوق له مقارنات: لكل أصل صف
    «مقارنات رقم الأصل <رقم> · <الاسم>» وجدول مقارناته ومتوسطها (نفس شكل النوع الثالث). بلا تجميد للصف الأول
    ولا تكرار له في الطباعة لأنه عنوان أول جدول لا صف عناوين.
  - ورقة «جداول التكلفة» لكل أصول التكلفة (نفسها في النوع الثالث).
أسماء الخيارات في القائمة (وهي اسم ملف الإكسل أيضًا، export_name_patch.py):
  2) «تصدير الأصول مع القيمة ونسبة التصفية»  3) «تصدير الأصول مع الأسلوب (نفس الورقة)»  4) «تصدير الأصول مع الأسلوب (عدة أوراق)».

يُستدعى من build-engine.py بعد comp_seed_patch ومن build-assets.py بعد method_patch، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/method_sheets_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "// ---- تصدير الأصول مع الأسلوب (عدة أوراق) (method_sheets_patch) ----"

SHEET_JS = MARKER + r'''
// ورقة «مقارنات - <الفئة>»: جداول مقارنات أصول السوق في الفئة، كل جدول تحت عنوان رقم الأصل
function cmpSheet(T,CMP,used){const rows=[],W=[];
  CMP.forEach(([n,a,b],i)=>{if(i)rows.push([]);rows.push([{v:__L("مقارنات رقم الأصل")+" "+n+" · "+a.name,s:4}]);b.forEach(r=>rows.push(r));b.w.forEach((w,j)=>{W[j]=Math.max(W[j]||0,w)})});
  const base=(__L("مقارنات - ")+String(T.name||"")).replace(/[\\\/?*\[\]:]/g," ").trim().slice(0,31);let nm=base,k=2;
  while(used.has(nm.toLowerCase())){const sf=` (${k++})`;nm=base.slice(0,31-sf.length)+sf}used.add(nm.toLowerCase());
  return{name:nm,rows,widths:W,print:__L("المقارنات - ")+T.name,noRep:true}}
'''

ENGINE_REPS = [
    ("function dataRows(withVal,meth){", SHEET_JS + "function dataRows(withVal,meth,sep){"),
    ("  return groups.map(({T,list})=>{const sc=", "  return groups.flatMap(({T,list})=>{const sc="),
    (
        "const CWX=[];if(meth)list.forEach(a=>{const b=compBlock(a);if(!b)return;",
        "const CWX=[],CMP=[];if(meth)list.forEach(a=>{const b=compBlock(a);if(!b)return;if(sep){CMP.push([no(a),a,b]);return}",
    ),
    ("    return{name:nm,rows,widths:cols.map(c=>c[1]).map(", "    const sh={name:nm,rows,widths:cols.map(c=>c[1]).map("),
    ('__L("بيانات الأصول - "))+T.name}})}', '__L("بيانات الأصول - "))+T.name};return CMP.length?[sh,cmpSheet(T,CMP,used)]:sh})}'),
    # جداول التكلفة بعد أوراق الفئات في النوعين الثالث والرابع
    ("function methodSheets(){const out=dataRows(true,true),", "function methodSheets(sep){const out=dataRows(true,true,sep),"),
    ('function exportRows(mode){if(mode==="method")return methodSheets();', 'function exportRows(mode){if(mode==="method"||mode==="methods")return methodSheets(mode==="methods");'),
    # ورقة المقارنات: لا يتكرر صفها الأول في الطباعة
    ("sheets.map((s,i)=>s.print?`<definedName", "sheets.map((s,i)=>s.print&&!s.noRep?`<definedName"),
    ('m==="method"?__L(" مع أسلوب التقييم"):', 'm==="method"||m==="methods"?__L(" مع أسلوب التقييم"):'),
    # صف عنوان من خلية واحدة («مقارنات رقم الأصل …») يمتد فوق الأعمدة ولا يلتف: ارتفاع سطر واحد
    (
        "const n=Math.max(...r.map((c,ci)=>lines(c&&c.v,ws[ci]||10)));",
        "const n=r.length<2?1:Math.max(...r.map((c,ci)=>lines(c&&c.v,ws[ci]||10)));",
    ),
]

PANE = '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'

MARKUP_RENAMES = [
    ("<b>تصدير الأصول مع القيمة النهائية</b>", "<b>تصدير الأصول مع القيمة ونسبة التصفية</b>"),
    ("<b>تصدير الأصول وأسلوب التقييم</b>", "<b>تصدير الأصول مع الأسلوب (نفس الورقة)</b>"),
]
MARKUP_ANCHOR = '<button type="button" class="exp-it" data-xm="assets" role="menuitem">'
MARKUP_ITEM = (
    '<button type="button" class="exp-it" data-xm="methods" role="menuitem"><b>تصدير الأصول مع الأسلوب (عدة أوراق)</b>'
    "<small>المقارنات في أوراق مستقلة · جداول التكلفة في ورقة مستقلة</small></button>\n            "
)


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function methodSheets(" not in s:
        raise SystemExit("method_patch must run first")
    if "function cmpSheet(" in s:
        raise SystemExit("cmpSheet already defined in engine")
    for old, new in ENGINE_REPS:
        s = _rep(s, old, new)
    # ورقة المقارنات: بلا تجميد للصف الأول (داخل dataSheetXml فقط)
    i = s.index("function dataSheetXml(")
    j = s.index(PANE, i)
    if j > s.index("\nfunction ", i + 1):
        raise SystemExit("frozen pane not found in dataSheetXml")
    return s[:j] + '${s.noRep?"":\'' + PANE + "'}" + s[j + len(PANE):]


def patch_markup(html: str) -> str:
    if 'data-xm="methods"' in html:
        return html
    for old, new in MARKUP_RENAMES:
        html = _rep(html, old, new)
    return _rep(html, MARKUP_ANCHOR, MARKUP_ITEM + MARKUP_ANCHOR)


def main(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(engine, encoding="utf-8").read()
    out = patch_engine(src)
    if out != src:
        io.open(engine, "w", encoding="utf-8", newline="").write(out)
        print("engine patched")
    else:
        print("engine already patched")
    markup = os.path.join(folder, "asset-valuation-markup.ts")
    t = io.open(markup, encoding="utf-8").read()
    m = re.search(r'(export const ASSET_VALUATION_MARKUP = )(".*");', t, re.S)
    if not m:
        raise SystemExit("markup constant not found")
    html = json.loads(m.group(2))
    new_html = patch_markup(html)
    if new_html != html:
        t = t[: m.start(2)] + json.dumps(new_html, ensure_ascii=False) + t[m.end(2):]
        io.open(markup, "w", encoding="utf-8", newline="\n").write(t)
        print("markup patched")
    else:
        print("markup already patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
