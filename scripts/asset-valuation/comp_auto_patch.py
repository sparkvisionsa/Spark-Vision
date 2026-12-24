"""ثلاثة مقارنات تلقائية ببيانات الأصل في جدول «المقارنات والتسويات» — صفحة «تقييم الأصول».

  - عند ظهور تبويب «أسلوب السوق» لأصل بلا مقارنات تُضاف 3 صفوف كما يضيفها «+ مقارن» (‎compSeed‎ + ‎__ccComp‎،
    فنسبة الحالة 0)، بعلامة داخلية ‎__auto‎.
  - ما دامت العلامة: لا تُعدّ تغييرًا غير محفوظ (‎dirtySig‎)، ولا تُرسل للحفظ (‎toHost‎)، ولا تدخل «تصدير إكسل»
    ولا «جداول التقييم للتقرير».
  - أول تعديل في أي منها (أي خانة، المصدر، الرابط، السعر/السوم المعتمد، «معتمد»، «+ مقارن»، أو حذف مقارن واحد)
    يزيل العلامة عن الثلاثة فتصير مقارنات عادية تُحفظ (مع الصف الجديد، أو بدون المحذوف). «حذف كل المقارنات»
    وتحديثها من بيانات الأصل لا يزيلانها.
  - إن لم تُعدَّل تُنشأ من جديد في المرة القادمة من البيانات الحالية. «حذف كل المقارنات» (أو حذف آخر صف)
    يبقي الجدول فارغًا حتى الانتقال إلى أصل أو تبويب آخر.
  - صفحة للعرض فقط (‎HOST.canEdit()‎ = ‎false‎): لا تُنشأ.

يحتاج method_view_patch و comp_cond_patch. يُستدعى من build-engine.py بعد method_view_patch، ويمكن تشغيله مباشرة
على الملف المولّد الحالي:
    python scripts/asset-valuation/comp_auto_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* comp_auto_patch: ثلاثة مقارنات تلقائية ببيانات الأصل */"

HELPERS = MARKER + r'''
// صفوف ‎__auto‎ لا تُحفظ ولا تُعدّ تغييرًا ولا تُصدَّر حتى أول تعديل في أي منها
function __acReal(v){return Array.isArray(v)&&v.some(r=>r&&r.__auto)?v.filter(r=>!(r&&r.__auto)):v}
let __acSkip=false;
function __acCan(){try{return typeof HOST.canEdit!=="function"||HOST.canEdit()!==false}catch(e){return false}}
function __acMake(a,x){if(!a||!x||__acSkip||vTab!=="market"||!__acCan())return false;const rows=compsOf(x);if(rows.length)return false;
  for(let i=0;i<3;i++)rows.push(__ccComp(x,{id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:"",__auto:1}));return true}
// أول تعديل في مقارن تلقائي: الثلاثة مقارنات عادية
function __acKeep(x){((x&&x.val&&x.val.comps)||[]).forEach(r=>{if(r&&r.__auto)delete r.__auto})}
'''

REPS = [
    ("function renderVal(){", HELPERS + "function renderVal(){"),
    ("__vtShown(a,x);", "__vtShown(a,x);__acMake(a,x);"),
    ("function __vtOnShow(a,x){", "function __vtOnShow(a,x){__acSkip=false;"),
    # لا تُعدّ تغييرًا ولا تُحفظ
    (
        'const dirtySig=x=>JSON.stringify(x,(k,v)=>(k==="comps"&&Array.isArray(v)&&!v.length)||',
        'const dirtySig=x=>JSON.stringify(x,(k,v)=>(k==="comps"&&Array.isArray(v)&&!(v=__acReal(v)).length)||',
    ),
    (
        "const b=structuredClone(x);delete b.clips;delete b.desc;delete b.notes;delete b.cond;b.clipTexts=ct;",
        "const b=structuredClone(x);delete b.clips;delete b.desc;delete b.notes;delete b.cond;b.clipTexts=ct;"
        "if(b.val&&Array.isArray(b.val.comps))b.val.comps=__acReal(b.val.comps);",
    ),
    # «تصدير إكسل» و«جداول التقييم للتقرير»
    (
        'function compBlock(a){const x=stOf(a),v=x.val||{};if(v.method!=="market")return null;const cl=colsOf(x),rows=v.comps||[];',
        'function compBlock(a){const x=stOf(a),v=x.val||{};if(v.method!=="market")return null;const cl=colsOf(x),rows=__acReal(v.comps||[]);',
    ),
    (
        "const cBlock=a=>{const x=stOf(a),cl=colsOf(x),rows=((x.val||{}).comps)||[];",
        "const cBlock=a=>{const x=stOf(a),cl=colsOf(x),rows=__acReal(((x.val||{}).comps)||[]);",
    ),
    ("const cl=colsOf(x),rows=v.comps||[],cp=costParts(x),ar=adoptedRow(x),", "const cl=colsOf(x),rows=__acReal(v.comps||[]),cp=costParts(x),ar=adoptedRow(x),"),
    # أول تعديل: الكتابة في أي خانة أو المصدر أو الرابط (ومنها Ctrl+D)
    ("const r=compsOf(x)[+el.dataset.r];if(!r)return;", "const r=compsOf(x)[+el.dataset.r];if(!r)return;if(r.__auto)__acKeep(x);"),
    # السعر/السوم المعتمد في التسويات، و«معتمد»
    ("if(b.dataset.bs){const r=rows[+b.dataset.r];if(!r)return;", "if(b.dataset.bs){const r=rows[+b.dataset.r];if(!r)return;if(r.__auto)__acKeep(x);"),
    (
        "if(b.dataset.adp!==undefined){const r=rows[+b.dataset.adp];if(!r)return;",
        "if(b.dataset.adp!==undefined){const r=rows[+b.dataset.adp];if(!r)return;if(r.__auto)__acKeep(x);",
    ),
    # قائمة «الحالة» وقائمة «نوع الأصل» في صف المقارن
    ("const r=ccRow();if(r){const f=r.f||(r.f={}),__p=", "const r=ccRow();if(r){if(r.__auto)__acKeep(d());const f=r.f||(r.f={}),__p="),
    ("const r=atRow();if(r){const f=r.f||(r.f={});(f.atype||(f.atype={})).v=v}", "const r=atRow();if(r){if(r.__auto)__acKeep(x);const f=r.f||(r.f={});(f.atype||(f.atype={})).v=v}"),
    # «+ مقارن»: المقارنات التلقائية تصير عادية وتُحفظ مع الصف الجديد
    ('if(b.id==="mcAddR"){rows.push(__ccComp(x,', 'if(b.id==="mcAddR"){__acKeep(x);rows.push(__ccComp(x,'),
    # «حذف كل المقارنات» وحذف آخر صف: الجدول يبقى فارغًا حتى ظهور أصل أو تبويب آخر
    ("rows.splice(0,rows.length);x.val.adoptId=null;renderMC(true);", "rows.splice(0,rows.length);x.val.adoptId=null;__acSkip=true;renderMC(true);"),
    # حذف مقارن واحد: الباقي من التلقائية يصير عاديًا ويُحفظ
    ("rows.splice(+b.dataset.rmr,1);renderMC(true);", "rows.splice(+b.dataset.rmr,1);__acKeep(x);if(!rows.length)__acSkip=true;renderMC(true);"),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"comp_auto_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    for need in ("/* method_view_patch:", "/* comp_cond_patch:"):
        if need not in s:
            raise SystemExit(f"comp_auto_patch: needs {need}")
    for name in ("function __acReal(", "function __acMake(", "function __acKeep(", "__acSkip"):
        if name in s:
            raise SystemExit(f"comp_auto_patch: {name} already defined in engine")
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
