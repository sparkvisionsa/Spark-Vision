"""جدول «المقارنات والتسويات» بأسلوب السوق في صفحة «تقييم الأصول»: حذف نتيجتين.

  - صف «متوسط السعر والسوم معًا» في تذييل الجدول (‎mcAvg‎، الصف ‎class="all"‎) ونمطه ‎.mct tr.all td.avg‎.
  - زر «استخدام كقيمة سوقية» (‎#mcUse‎ بجانب «+ مقارن» و«+ عمود») ومعالجه، وتعطيله في ‎mcCalc‎.
يبقى صف «المتوسط» وتعليم الصف الأقرب للصفر، و«متوسط القيم بعد التسويات» في «تصدير إكسل»، و‎cavg‎ حيث يُستخدم.
ترجمات النصوص المحذوفة حُذفت يدويًا من asset-valuation-i18n-en.ts.

يُستدعى من build-engine.py (‎patch_engine‎) بعد export_incomplete_patch، ومن build-assets.py (‎patch_css‎) قبل كتابة
الأنماط، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/comp_footer_patch.py <asset-valuation dir>
الأنماط تُرقَّع داخل asset-valuation-styles.ts نفسه (النمط المحذوف بلا علامات تنصيص فيبقى نصه كما هو في JSON).
النصوص المطابقة تقبل الشكلين: قبل ‎__L(...)‎ (المصدر داخل build-engine.py) وبعده (المحرك المولَّد).
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import re
import sys

MARKER = "/* comp_footer_patch: بلا «متوسط السعر والسوم معًا» ولا «استخدام كقيمة سوقية» */"
CSS_MARKER = "/* comp_footer_patch: no price+bid average row */"

# (الوصف، النمط، البديل، عدد المطابقات المتوقع)
ENGINE_REPS = [
    (
        "footer row «متوسط السعر والسوم معًا»",
        r'if\(iP>=0&&iB>=0\)\{const a=Math\.min\(iP,iB\);h\+=row\([^;]*?"all"\)\}',
        MARKER,
    ),
    ("unused price+bid list", r",AL=P\.concat\(B\)", ""),
    ("#mcUse button", r'<button type="button" class="mini ai" id="mcUse">[^<]*</button>', ""),
    # سطر المعالج كاملًا مع نهايته (‎\r\n‎ في المحرك المولَّد)
    ("#mcUse handler", r'[ \t]*if\(b\.id==="mcUse"\)\{const av=cavg\(x\);if\(av==null\)return;[^\n]*?;return\}\r?\n', ""),
    ("#mcUse disabled state", r';const ub=\$\("mcUse"\);if\(ub\)ub\.disabled=av==null', ""),
]

CSS_RULE = r"\.mct tr\.all td\.avg\{[^}]*\}"


def _sub(s: str, what: str, pattern: str, new: str) -> str:
    found = re.findall(pattern, s)
    if len(found) != 1:
        raise SystemExit(f"comp_footer_patch: expected one {what}, found {len(found)}")
    return re.sub(pattern, lambda _m: new, s, count=1)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    for what, pattern, new in ENGINE_REPS:
        s = _sub(s, what, pattern, new)
    if "mcUse" in s:
        raise SystemExit("comp_footer_patch: mcUse still referenced")
    return s


def patch_css(s: str) -> str:
    """يحذف نمط صف «متوسط السعر والسوم معًا» (من CSS المصدر أو من asset-valuation-styles.ts)."""
    if CSS_MARKER in s:
        return s
    return _sub(s, ".mct tr.all td.avg rule", CSS_RULE, CSS_MARKER)


def _patch_file(path: str, fn) -> None:
    src = io.open(path, encoding="utf-8", newline="").read()
    out = fn(src)
    if out == src:
        print("already patched:", path)
        return
    io.open(path, "w", encoding="utf-8", newline="").write(out)
    print("patched:", path)


def main(folder: str) -> None:
    _patch_file(os.path.join(folder, "asset-valuation-engine.js"), patch_engine)
    _patch_file(os.path.join(folder, "asset-valuation-styles.ts"), patch_css)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
