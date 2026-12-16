"""مقارن جديد يبدأ ببيانات الأصل — جدول «المقارنات والتسويات» بأسلوب السوق في صفحة «تقييم الأصول».

عند الضغط على «+ مقارن» تُملأ خلايا الصف الجديد في كل عمود مشترك بين الأصل وجدول المقارنات
(الموديل، العلامة التجارية، الحالة، سنة الصنع، نوع الأصل… أي عمود من أعمدة الفئة الظاهرة في المقارنات)
بنفس قيمة الأصل الظاهرة في صف «الأصل محل التقييم»، ثم يعدّل المستخدم ما يختلف في المقارن.
  - الأعمدة الخاصة بالمقارنات فقط («+ عمود» في جدول المقارنات) لا قيمة لها في الأصل فتبقى فارغة.
  - الحالة تُنسخ باسمها من قائمة الحالات (نفس قيم زر «اختر الحالة» في المقارن).
  - نسب التسوية (%) لا تُنسخ؛ تبقى فارغة.
  - الخلايا الفارغة في الأصل تبقى فارغة في المقارن، والمقارنات الموجودة لا تتغيّر.

يُستدعى من build-engine.py بعد method_patch، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/comp_seed_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "// ---- مقارن جديد ببيانات الأصل (comp_seed_patch) ----"

SEED_JS = MARKER + r'''
// قيم الأصل في الأعمدة المشتركة مع جدول المقارنات (نفس ما يعرضه صف «الأصل محل التقييم»)
function compSeed(x){const f={};colsOf(x).forEach(c=>{if(c.mco||c.kind==="atype")return;
  const v=c.kind==="cond"?(x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:""):String((x.specs||{})[c.id]??"").trim();if(v)f[c.id]={v}});return f}
'''

REPS = [
    ("function renderMC(force){", SEED_JS + "function renderMC(force){"),
    (
        'if(b.id==="mcAddR"){rows.push({id:uid(),desc:"",price:"",bid:"",f:{},src:"",url:""});',
        'if(b.id==="mcAddR"){rows.push({id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:""});',
    ),
]


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function compSeed(" in s:
        raise SystemExit("compSeed already defined in engine")
    for old, new in REPS:
        s = _rep(s, old, new)
    return s


def main(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(engine, encoding="utf-8").read()
    out = patch_engine(src)
    if out != src:
        io.open(engine, "w", encoding="utf-8", newline="").write(out)
        print("engine patched")
    else:
        print("engine already patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
