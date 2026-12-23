"""حفظ تقييم الأصل لا يمسح ما غيّره غير هذه الشاشة (مثل ‎valuation.x.specs‎ من نافذة «قيمة») — في صفحة «تقييم الأصول».

كانت كل عملية حفظ ترسل ‎valuation‎ كاملًا من نسخة الصفحة فتستبدل المخزّن كله.
  - كل أصل يحتفظ بـ ‎a.vbase‎: آخر ‎valuation‎ جاء من الخادم (عند التحميل) أو حُفظ عليه بنجاح.
  - كل حفظ فيه ‎valuation‎ يرسل معه ‎valuationBase‎ = ‎a.vbase‎، والخادم يحفظ الفرق بينهما فقط بمسارات نقطية.
  - بعد نجاح الحفظ تصير النسخة المرسلة هي ‎a.vbase‎.
  - طابور حفظ لكل أصل (‎a.saveQ‎): كل حفظ ينتظر الذي قبله ثم يحسب ‎valuationBase‎ من ‎a.vbase‎ الجديد،
    فلا يُحسب حفظان متتاليان (‎100 ← 200 ← 100‎) على الأساس نفسه فيضيع الأخير.
  - عدّاد ‎a.saving‎ لكل أصل: يزيد عند بدء أي حفظ وينقص عند انتهائه (نجح أو فشل)؛
    دمج تحديث زميل (remote_merge_patch) لا يمس الصفحة ما دام فيه حفظ لم ينتهِ.
لا تغيير في الشكل أو الحساب أو ما يُرسل غير ذلك.

يُستدعى من build-engine.py بعد valuation_year_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/valuation_merge_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER_V1 = "/* valuation_merge_patch: الحفظ يرسل آخر نسخة معروفة ليحفظ الخادم الفرق فقط */"
MARKER_V2 = "/* valuation_merge_patch v2: الحفظ يرسل آخر نسخة معروفة ليحفظ الخادم الفرق فقط، بطابور لكل أصل */"
MARKER = "/* valuation_merge_patch v3: الحفظ يرسل آخر نسخة معروفة ليحفظ الخادم الفرق فقط، بطابور وعدّاد حفظ لكل أصل */"

INIT_OLD = "a.sel=new Set([...Array(Math.min(o.n|0,o.sel|0)).keys()]);a.saved=fromHost(o);return a}"
INIT_NEW = (
    "a.sel=new Set([...Array(Math.min(o.n|0,o.sel|0)).keys()]);a.saved=fromHost(o);"
    'a.vbase=o.valuation&&typeof o.valuation==="object"?structuredClone(o.valuation):null;return a}'
)

HELPER_ANCHOR = "function initHostAsset(a,o){"
# النسخة الأولى (بلا طابور): تُستبدل بالجديدة إن وُجدت في محرّك مولّد سابقًا.
HELPER_V1 = (
    MARKER_V1
    + "function __avSave(a,body){if(!body||!body.valuation)return HOST.saveAsset(a.id,body);"
    + "const sent=structuredClone(body.valuation),out=Object.assign({},body);if(a.vbase)out.valuationBase=a.vbase;"
    + "return HOST.saveAsset(a.id,out).then(r=>{a.vbase=sent;return r})}"
)
HELPER_V2 = (
    MARKER_V2
    + "function __avSave(a,body){if(!body||!body.valuation)return HOST.saveAsset(a.id,body);"
    + "const sent=structuredClone(body.valuation),out=Object.assign({},body,{valuation:sent});"
    + "const run=()=>{const req=a.vbase?Object.assign({},out,{valuationBase:a.vbase}):out;"
    + "return HOST.saveAsset(a.id,req).then(r=>{a.vbase=sent;return r})};"
    + "const p=(a.saveQ||Promise.resolve()).then(run,run);a.saveQ=p.catch(()=>{});return p}"
)
# ‎a.saving‎ يزيد قبل أي طلب حفظ (ولو كان ينتظر دوره في الطابور) وينقص بعد انتهائه، نجح أو فشل.
# ‎done‎ يُسجَّل على الوعد نفسه قبل إعادته، فيسبق ‎.then‎ عند المستدعي؛ والتسجيل بـ ‎then(done,done)‎ لا يترك رفضًا بلا معالجة.
HELPER = (
    MARKER
    + "function __avSave(a,body){a.saving=(a.saving||0)+1;const done=()=>{a.saving=Math.max(0,(a.saving||0)-1)};"
    + "if(!body||!body.valuation){let q;try{q=Promise.resolve(HOST.saveAsset(a.id,body))}catch(e){q=Promise.reject(e)}q.then(done,done);return q}"
    + "const sent=structuredClone(body.valuation),out=Object.assign({},body,{valuation:sent});"
    + "const run=()=>{const req=a.vbase?Object.assign({},out,{valuationBase:a.vbase}):out;"
    + "return HOST.saveAsset(a.id,req).then(r=>{a.vbase=sent;return r})};"
    + "const p=(a.saveQ||Promise.resolve()).then(run,run);a.saveQ=p.catch(()=>{});p.then(done,done);return p}"
)

CALLS = [
    ("HOST.saveAsset(a.id,body)", "__avSave(a,body)"),
    ("HOST.saveAsset(a.id,{valuation:toHost(a.saved,a).valuation}).catch(", "__avSave(a,{valuation:toHost(a.saved,a).valuation}).catch("),
    ("HOST.saveAsset(b.id,{valuation:toHost(b.saved,b).valuation})", "__avSave(b,{valuation:toHost(b.saved,b).valuation})"),
    ("HOST.saveAsset(a.id,{valuation:toHost(a.saved,a).valuation}).then(", "__avSave(a,{valuation:toHost(a.saved,a).valuation}).then("),
]


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if MARKER_V2 in s or MARKER_V1 in s:
        # محرّك مولّد بنسخة سابقة: استبدال الدالة فقط (الاستدعاءات و‎a.vbase‎ كما هي).
        if ".saving" in s:
            raise SystemExit("name a.saving already used in engine")
        if MARKER_V2 in s:
            return _rep(s, HELPER_V2, HELPER)
        if "saveQ" in s:
            raise SystemExit("name saveQ already used in engine")
        return _rep(s, HELPER_V1, HELPER)
    if "__avSave" in s or "vbase" in s or "saveQ" in s or ".saving" in s:
        raise SystemExit("name __avSave/vbase/saveQ/saving already used in engine")
    s = _rep(s, INIT_OLD, INIT_NEW)
    for old, new in CALLS:
        s = _rep(s, old, new)
    nl = "\r\n" if "\r\n" in s else "\n"
    s = _rep(s, HELPER_ANCHOR, HELPER + nl + HELPER_ANCHOR)
    if "HOST.saveAsset(" in s.replace("q=Promise.resolve(HOST.saveAsset(a.id,body))", "").replace("return HOST.saveAsset(a.id,req)", ""):
        raise SystemExit("a valuation save is left without valuationBase")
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
