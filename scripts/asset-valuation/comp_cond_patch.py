"""نسبة الحالة تلقائيًا في جدول «المقارنات والتسويات» بأسلوب السوق — صفحة «تقييم الأصول».

النسبة تُكتب في خانة % لعمود «الحالة» نفسها (‎comp.f.cond.k‎، لا حقل جديد)، فتبقى القيمة بعد التسويات والقيمة
النهائية وحساب الخادم وحزمة «قيمة» متطابقة. الحساب في ‎HOST.conditionAdjustment‎ (‎mv-asset-condition-adjustment.ts‎):
(درجة المقارن − درجة الأصل) × 10، بدرجات جديد 0 … خردة 6، والمطابقة بالاسم بعد التطبيع والمرادفات (والإنجليزية).
  - تغيّر حالة مقارن من قائمة «الحالة» في صفه: تُحسب لهذا المقارن وحده.
  - تغيّر حالة الأصل من أي مكان في الصفحة (قائمة «الحالة» في البيانات الفنية، الكتابة في خانتها، أزرار الحالات،
    واختصار الأرقام 1–9): تُحسب لكل مقارنات الأصل.
  - «+ مقارن»: المقارن يأخذ حالة الأصل (comp_seed_patch) فنسبته 0.
  - لا تُحسب عند فتح الصفحة، فالمشاريع القديمة لا تتغيّر حتى تتغيّر حالة. اختيار الحالة نفسها مرة أخرى ليس تغييرًا.
  - الكتابة اليدوية في الخانة تبقى حتى التغيّر التالي في حالة الأصل أو المقارن.
  - بلا حساب (الخانة كما هي): حالة الأصل أو المقارن فارغة، أو «أخرى» أو حالة مضافة، أو خانة % الحالة مقفولة
    في الفئة (‎nok‎)، أو عمود الحالة غير ظاهر في المقارنات، أو ‎HOST‎ بلا ‎conditionAdjustment‎.
الشكل كما هو: السالب بالأحمر (‎.k.neg‎) والموجب كما هو. لا نصوص جديدة في الواجهة.

يُستدعى من build-engine.py بعد comp_footer_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/comp_cond_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* comp_cond_patch: نسبة الحالة تلقائيًا في جدول المقارنات */"

HELPERS = MARKER + r'''
// خانة % لعمود «الحالة» في المقارن = HOST.conditionAdjustment(حالة الأصل، حالة المقارن). ‎true‎ إن تغيّرت.
const __ccName=i=>i!=null&&CONDS[i]?CONDS[i][0]:"";
const __ccCol=x=>colsOf(x).find(c=>c.kind==="cond"&&!c.nok);
function __ccSet(x,r,c){if(typeof HOST.conditionAdjustment!=="function")return false;
  const v=String(((r.f||{})[c.id]||{}).v||"").trim(),p=HOST.conditionAdjustment(__ccName(x.cond),v);if(p==null||!isFinite(p))return false;
  const f=r.f||(r.f={}),o=f[c.id]||(f[c.id]={}),k=String(p);if(String(o.k??"")===k)return false;o.k=k;return true}
// مقارن واحد (تغيّرت حالته، أو جديد)
function __ccComp(x,r){const c=__ccCol(x);if(c)__ccSet(x,r,c);return r}
// كل مقارنات الأصل بعد تغيّر حالته عن ‎prev‎ (اسم الحالة قبل التغيير)
function __ccAsset(x,prev){if(__ccName(x.cond)===prev)return;const c=__ccCol(x);if(!c)return;let n=0;
  ((x.val||{}).comps||[]).forEach(r=>{if(__ccSet(x,r,c))n++});if(n&&$("mcBox").innerHTML)renderMC(true)}
'''

REPS = [
    ("function renderMC(force){", HELPERS + "function renderMC(force){"),
    # «+ مقارن»
    (
        'rows.push({id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:""});',
        'rows.push(__ccComp(x,{id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:""}));',
    ),
    # قائمة «الحالة»: للمقارن أو للأصل
    (
        'function condPick(k){const name=k>=0&&CONDS[k]?CONDS[k][0]:"";if(condCtx.kind==="comp"){const r=ccRow();'
        'if(r){const f=r.f||(r.f={});(f.cond||(f.cond={})).v=name}renderMC(true);touch()}else{d().cond=k<0?null:k;touch()}}',
        'function condPick(k){const name=k>=0&&CONDS[k]?CONDS[k][0]:"";if(condCtx.kind==="comp"){const r=ccRow();'
        'if(r){const f=r.f||(r.f={}),__p=String((f.cond||{}).v||"");(f.cond||(f.cond={})).v=name;if(name!==__p)__ccComp(d(),r)}renderMC(true);touch()}'
        'else{const x=d(),__p=__ccName(x.cond);x.cond=k<0?null:k;__ccAsset(x,__p);touch()}}',
    ),
    # الكتابة في خانة الحالة في البيانات الفنية
    ("function setCondByName(v){const x=d();", "function setCondByName(v){const x=d(),__p=__ccName(x.cond);"),
    ("x.cond=i;touch()}", "x.cond=i;__ccAsset(x,__p);touch()}"),
    # أزرار الحالات
    (
        "const x=d(),v=+b.dataset.c;x.cond=x.cond===v?null:v;touch()",
        "const x=d(),v=+b.dataset.c,__p=__ccName(x.cond);x.cond=x.cond===v?null:v;__ccAsset(x,__p);touch()",
    ),
    # اختصار الأرقام 1–9
    (
        "{const x=d();x.cond=+e.key-1;touch()}",
        "{const x=d(),__p=__ccName(x.cond);x.cond=+e.key-1;__ccAsset(x,__p);touch()}",
    ),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"comp_cond_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function __ccComp(" in s:
        raise SystemExit("comp_cond_patch: __ccComp already defined in engine")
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
