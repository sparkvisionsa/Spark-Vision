"""اسم ملف «تصدير إكسل» = اسم الخيار المختار + اسم المشروع — في صفحة «تقييم الأصول».

مثال: «تصدير بيانات الأصول فقط - مشروع مصنع الألبان.xlsx».
  - اسم الخيار يُقرأ من نص الزر نفسه في القائمة (بلغة الواجهة)، فيطابق ما ضغطه المستخدم دائمًا.
  - اسم المشروع من ‎HOST.projectName‎؛ إن لم يوجد يبقى اسم الخيار وحده.
  - تُستبدل فقط الأحرف غير المسموحة في أسماء الملفات (\\ / : * ? " < > |) بمسافة، وتبقى المسافات والأقواس و«+».

يُستدعى من build-engine.py بعد export_data_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/export_name_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* export_name_patch: اسم الملف = اسم الخيار + اسم المشروع */"

CALL_OLD = "exportXlsx(m).then("
CALL_NEW = 'exportXlsx(m,(b.querySelector("b")||b).textContent).then('
SIG_OLD = "async function exportXlsx(mode){"
SIG_NEW = "async function exportXlsx(mode,label){"
# من حساب الوسم حتى نهاية تنظيف الاسم القديم (مراسٍ برمجية فقط، تصلح قبل الترجمة وبعدها)
FN_START = 'const tag=(cityF==="all"?'
FN_END = '.replace(/[\\\\/:*?"<>|\\s]+/g,"-");'
FN_NEW = (
    MARKER
    + 'const pn=String(HOST.projectName||"").replace(/\\s+/g," ").trim(),lb=String(label||"").replace(/\\s+/g," ").trim()||__L("تصدير إكسل");\n'
    + '  const fn=((pn?lb+" - "+pn:lb).replace(/[\\\\/:*?"<>|\\u0000-\\u001F]+/g," ").replace(/\\s+/g," ").trim().replace(/[. ]+$/,"").slice(0,180)||"export")+".xlsx";'
)


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    s = _rep(s, CALL_OLD, CALL_NEW)
    s = _rep(s, SIG_OLD, SIG_NEW)
    i = s.index(SIG_NEW)
    a = s.index(FN_START, i)
    b = s.index(FN_END, a) + len(FN_END)
    if b - a > 600:
        raise SystemExit("unexpected export file-name block")
    return s[:a] + FN_NEW + s[b:]


def main(folder: str) -> None:
    path = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(path, encoding="utf-8").read()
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
