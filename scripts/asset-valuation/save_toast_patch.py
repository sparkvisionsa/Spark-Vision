"""«تم حفظ بيانات …» تظهر بعد نجاح الحفظ على الخادم، لا قبله — في صفحة «تقييم الأصول».

كانت الرسالة تظهر فور الضغط على «حفظ» قبل رد الخادم، فإن فشل الحفظ رأى المستخدم «تم الحفظ» ثم «تعذّر حفظ».
  - ‎pushSave‎ يرجع ‎true‎ عند النجاح و‎false‎ عند الفشل (رسالة الفشل كما هي).
  - ‎save()‎: إن كان هناك ما يُرسل تنتظر الرسالة نجاح الحفظ؛ وإن لم يتغيّر شيء تظهر فورًا كما كانت.
لا تغيير في الشكل أو الحساب أو ما يُحفظ.

يُستدعى من build-engine.py بعد remote_merge_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/save_toast_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* save_toast_patch: رسالة الحفظ بعد نجاحه على الخادم */"

PUSH_OLD = (
    "return __avSave(a,body).then(()=>{writeLocal()}).catch(err=>{if(__dead)return;if(!a.draft||!isDirty(a))a.draft=nx;a.saved=prev;\n"
    "    toast(__L(\"تعذّر حفظ \")+a.name+errMsg(err));renderList();if(A[cur]===a)renderData()})}"
)
PUSH_NEW = (
    "return __avSave(a,body).then(()=>{writeLocal();return true}).catch(err=>{if(__dead)return false;if(!a.draft||!isDirty(a))a.draft=nx;a.saved=prev;\n"
    "    toast(__L(\"تعذّر حفظ \")+a.name+errMsg(err));renderList();if(A[cur]===a)renderData();return false})}"
)

SAVE_OLD = (
    "function save(){const a=A[cur];if(a.draft){const prev=a.saved;if(isDirty(a)){a.saved=structuredClone(a.draft);a.draft=null;pushSave(a,prev,a.saved)}else a.draft=null}"
    "toast(__L(\"تم حفظ بيانات \")+a.name);renderList();renderData()}"
)
SAVE_NEW = (
    MARKER
    + "function save(){const a=A[cur];let sent=null;if(a.draft){const prev=a.saved;if(isDirty(a)){a.saved=structuredClone(a.draft);a.draft=null;sent=pushSave(a,prev,a.saved)}else a.draft=null}"
    + "const done=()=>toast(__L(\"تم حفظ بيانات \")+a.name);if(sent)sent.then(ok=>{if(ok&&!__dead)done()});else done();renderList();renderData()}"
)


def _rep(s: str, old: str, new: str) -> str:
    variants = list(dict.fromkeys([old, old.replace("\n", "\r\n")]))
    hits = [v for v in variants if s.count(v) == 1]
    if len(hits) != 1:
        raise SystemExit(f"expected one {old[:60]!r}…")
    found = hits[0]
    return s.replace(found, new.replace("\n", "\r\n") if found != old else new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    s = _rep(s, PUSH_OLD, PUSH_NEW)
    s = _rep(s, SAVE_OLD, SAVE_NEW)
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
