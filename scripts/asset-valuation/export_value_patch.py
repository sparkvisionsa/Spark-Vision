"""«تصدير الأصول مع القيمة النهائية» — ثاني خيار في قائمة «تصدير إكسل» بصفحة «تقييم الأصول».

نفس «تصدير بيانات الأصول فقط» (export_data_patch.py: ورقة لكل فئة بنفس الأعمدة والشكل والطباعة)، مضافًا إليه
في آخر كل صف أعمدة القيمة كما يعرضها جدول الأصل، وتظهر دائمًا حتى لو كانت فارغة:
  - «التصفية %»: معامل التصفية إن كان مفعّلًا للأصل.
  - «رأي قيمة الوحدة»: بعد التسويات والتصفية، بحسب خيار «إزالة الكسر العشري» (نفس حساب الصفحة ‎opinionFor‎).
  - «رأي القيمة النهائية»: رأي قيمة الوحدة × الكمية.
  - صف «الإجمالي» في آخر كل ورقة: مجموع الكمية ومجموع رأي القيمة النهائية.
عناوين الأعمدة الثلاثة تتبع العناوين المخصّصة في الصفحة (‎hlv‎)، وعنوان الطباعة «الأصول والقيمة النهائية - <الفئة>».

يُستدعى من build-engine.py وbuild-assets.py بعد export_data_patch، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/export_value_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "// ---- تصدير الأصول مع القيمة النهائية (export_value_patch) ----"

VAL_JS = MARKER + r'''
// أعمدة القيمة لأصل (‎valCols‎ وليس ‎valOf‎ — ذلك اسم دالة قيمة الأصل في المحرّك): [التصفية %، رأي قيمة الوحدة، رأي القيمة النهائية] — نفس حساب جدول الأصل
function valCols(x){const v=x.val||{},o=opinionFor(x,methodOf(x)),u=o==null?null:(v.rnd!==false?Math.trunc(o+1e-9):r2(o)),q=num(x.qty)??1;
  return[v.useF?pct(v.factor):null,u,u==null?null:r2(u*q)]}
'''

REPS = [
    ("function dataRows(){", VAL_JS + "function dataRows(withVal){"),
    ('if(mode==="data")return dataRows();', 'if(mode==="data"||mode==="dataval")return dataRows(mode==="dataval");'),
    (
        '[__L("الملاحظات"),28,8]];',
        '[__L("الملاحظات"),28,8],...(withVal?[[hlv("sp:f",__L("التصفية %")),10,12],[hlv("sp:opr",__L("رأي قيمة الوحدة")),16,11],[hlv("sp:tot",__L("رأي القيمة النهائية")),18,11]]:[])];',
    ),
    ('x.desc||"",x.notes||""]', 'x.desc||"",x.notes||"",...(withVal?valCols(x):[])]'),
    (
        ".map((v,i)=>({v:v===\"\"?null:v,s:cols[i][2]})))});",
        ".map((v,i)=>({v:v===\"\"?null:v,s:cols[i][2]})))});\n"
        '    if(withVal){const t=cols.map(()=>({v:null,s:4})),qi=sc.findIndex(c=>c.kind==="qty");let tq=0,tv=0;'
        "list.forEach(a=>{const x=stOf(a),r=valCols(x);tq+=num(x.qty)||0;if(r[2]!=null)tv+=r[2]});"
        't[2].v=__L("الإجمالي");if(qi>=0)t[3+qi]={v:tq,s:4};t[cols.length-1]={v:r2(tv),s:5};rows.push(t)}',
    ),
    (
        'print:__L("بيانات الأصول - ")+T.name',
        'print:(withVal?__L("الأصول والقيمة النهائية - "):__L("بيانات الأصول - "))+T.name',
    ),
    ('m==="data"?__L(" (بيانات فقط)"):', 'm==="data"?__L(" (بيانات فقط)"):m==="dataval"?__L(" مع القيمة النهائية"):'),
    ('<cellXfs count="11">', '<cellXfs count="13">'),
]
# 11: مبلغ #,##0.00 في الوسط · 12: عدد عام في الوسط (التصفية %)
XF_NEW = (
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
)

MARKUP_ANCHOR = '<button type="button" class="exp-it" data-xm="assets" role="menuitem">'
MARKUP_ITEM = (
    '<button type="button" class="exp-it" data-xm="dataval" role="menuitem"><b>تصدير الأصول مع القيمة النهائية</b>'
    "<small>مع التصفية % ورأي القيمة · ورقة لكل فئة</small></button>\n            "
)


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function dataRows(" not in s:
        raise SystemExit("export_data_patch must run first")
    for old, new in REPS:
        s = _rep(s, old, new)
    i = s.index('<cellXfs count="13">')
    j = s.index("</cellXfs>", i)
    return s[:j] + XF_NEW + s[j:]


def patch_markup(html: str) -> str:
    if 'data-xm="dataval"' in html:
        return html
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
