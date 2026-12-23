"""«تصدير إكسل» (الأصول، والأصول مع المقارنات) يتبع «رأي القيمة» وحزمة «قيمة» — في صفحة «تقييم الأصول».

الأصل بلا أسلوب تقييم محدد، أو بلا قيمة نهائية (سوق بلا مقارن معتمد، تكلفة ناقصة):
  - خانة «رأي قيمة الوحدة» و«رأي القيمة النهائية» فارغتان ولا يدخل في الإجمالي (كان يُحسب بأسلوب السوق ضمنيًا).
  - «حالة التقييم» بجانبها «غير مكتمل» حتى لو حُفظ «مكتمل»، وعدد «مكتمل التقييم» في ملخص المجلدات كذلك.
تصديرات ‎valCols‎ (القيمة النهائية، الأسلوب) كانت تفعل ذلك أصلًا. لا تغيير في الشكل أو الأعمدة.

يُستدعى من build-engine.py بعد final_value_patch (يستخدم ‎__avComplete‎)، ويمكن تشغيله مباشرة:
    python scripts/asset-valuation/export_incomplete_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* export_incomplete_patch: الأصل غير المكتمل بلا قيمة في الإكسل */"

UNIT_OLD = "const unitOf=x=>{const o=opinionFor(x,methodOf(x));if(o==null)return null;"
UNIT_NEW = MARKER + "const unitOf=x=>{if(!mChosen(x))return null;const o=opinionFor(x,methodOf(x));if(o==null)return null;"

STATUS_OLD = 'u,u==null?null:r2(u*q),v.done?__L("مكتمل"):__L("غير مكتمل"),score(x)]};'
STATUS_NEW = 'u,u==null?null:r2(u*q),__avComplete(x)?__L("مكتمل"):__L("غير مكتمل"),score(x)]};'

FOLDER_OLD = "dn=l.filter(a=>(stOf(a).val||{}).done).length"
FOLDER_NEW = "dn=l.filter(a=>__avComplete(stOf(a))).length"


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old[:60]!r}…")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function __avComplete(" not in s:
        raise SystemExit("export_incomplete_patch needs final_value_patch first")
    for old, new in ((UNIT_OLD, UNIT_NEW), (STATUS_OLD, STATUS_NEW), (FOLDER_OLD, FOLDER_NEW)):
        s = _rep(s, old, new)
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
