"""القيمة النهائية للأصل من دالة واحدة — في صفحة «تقييم الأصول».

‎__avFinal(x)‎ = ‎HOST.assetFinalValue‎ (‎mv-asset-final-value.ts‎): ‎Math.trunc(الرأي) × الكمية‎ عند «إزالة الكسر
العشري» (أو الرأي مقرّبًا لهللتين بدونها)، وهي نفس معادلة «رأي القيمة» و«تصدير إكسل» وحزمة «قيمة» على الخادم.
لا قيمة (‎null‎) بلا أسلوب تقييم محدد، أو في أسلوب السوق بلا مقارن معتمد (حتى لو كُتب سعر يدوي)، أو تكلفة ناقصة.
  - بطاقتا «المجلد» و«كل الأصول» وجدول ملخص التقييم تستخدمها (كانت ‎valOf‎: بلا ‎trunc‎ وبالسعر اليدوي).
  - الأصل بلا قيمة نهائية يظهر «غير مكتمل» (زر الحالة، شارة القائمة، «قُيّم X من Y») حتى لو حُفظ «مكتمل»؛
    ولا يُعلَّم «مكتمل» وهو بلا قيمة (رسالة توضح الناقص). لا يتغير ما هو محفوظ.
لا تغيير في الشكل.

يُستدعى من build-engine.py بعد cost_warn_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/final_value_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* final_value_patch: القيمة النهائية للأصل من HOST.assetFinalValue */"

VALOF_OLD = 'function valOf(x){return methodOf(x)==="cost"?costOf(x):mktOf(x)}'
VALOF_NEW = (
    VALOF_OLD
    + "\n"
    + MARKER
    + "function __avFinal(x){if(!x||!mChosen(x))return null;const o=opinionFor(x,methodOf(x));if(o==null)return null;"
    + "const rn=(x.val||{}).rnd!==false,q=num(x.qty)??1;"
    + 'if(typeof HOST.assetFinalValue==="function"){const r=HOST.assetFinalValue({opinion:o,quantity:q,removeDecimals:rn});return r?r.total:null}'
    + "const u=rn?Math.trunc(o+1e-9):Math.round(o*100)/100;return Math.round(u*q*100)/100}\n"
    + "function __avComplete(x){return !!(x&&x.val&&x.val.done)&&__avFinal(x)!=null}"
)

SUM_OLD = "function renderValSum(){const sum=l=>l.reduce((s,a)=>s+(valOf(stOf(a))||0),0),vc=l=>l.filter(a=>valOf(stOf(a))!=null).length;"
SUM_NEW = "function renderValSum(){const sum=l=>l.reduce((s,a)=>s+(__avFinal(stOf(a))||0),0),vc=l=>l.filter(a=>__avFinal(stOf(a))!=null).length;"

ROW_OLD = "v=valOf(x),c=num((x.val||{}).count)??x.qty??1;q+=c;"
ROW_NEW = "v=__avFinal(x),c=num(x.qty)??1;q+=c;"

DONE_BTN_OLD = '{const dn=!!(x.val&&x.val.done),b=$("vDone");'
DONE_BTN_NEW = '{const dn=__avComplete(x),b=$("vDone");'

DONE_CLICK_OLD = "if(!x.val.done&&!mChosen(x)){needPick();return}x.val.done=!x.val.done;"
DONE_CLICK_NEW = (
    "if(!x.val.done&&!mChosen(x)){needPick();return}"
    'if(!x.val.done&&__avFinal(x)==null){toast(__L("لا توجد قيمة نهائية لهذا الأصل")+": "+(methodOf(x)==="cost"?__L("أكمل بيانات أسلوب التكلفة"):__L("اعتمد مقارنًا من جدول المقارنات")+" (✓)"));return}'
    "x.val.done=!x.val.done;"
)

LIST_OLD = "${(a.draft||a.saved).val&&(a.draft||a.saved).val.done?__L(' · <span class=\"vd-ok\">التقييم مكتمل</span>'):''}"
LIST_NEW = "${__avComplete(a.draft||a.saved)?__L(' · <span class=\"vd-ok\">التقييم مكتمل</span>'):''}"

COUNT_OLD = "const n=sc.filter(a=>{const v=stOf(a).val;return !!(v&&v.done)}).length;"
COUNT_NEW = "const n=sc.filter(a=>__avComplete(stOf(a))).length;"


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
    crlf = "\r\n" in s
    for old, new in (
        (VALOF_OLD, VALOF_NEW),
        (SUM_OLD, SUM_NEW),
        (ROW_OLD, ROW_NEW),
        (DONE_BTN_OLD, DONE_BTN_NEW),
        (DONE_CLICK_OLD, DONE_CLICK_NEW),
        (LIST_OLD, LIST_NEW),
        (COUNT_OLD, COUNT_NEW),
    ):
        s = _rep(s, old, new.replace("\n", "\r\n") if crlf else new)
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
