"""«سنة التقييم» الفارغة في أسلوب التكلفة = سنة «تاريخ التقييم» في بيانات التقرير — في صفحة «تقييم الأصول».

كانت الصفحة تأخذ سنة ساعة الجهاز، فتتغير قيم أسلوب التكلفة وحدها مع بداية كل سنة، ولا يدخل تاريخ التقييم في الحساب.
  - إن كتب المستخدم سنة التقييم للأصل: تبقى كما هي.
  - إن كانت فارغة: سنة ‎HOST.valuationYear‎ (من ‎reportData.valuationDate‎، مثل حزمة «قيمة» والقيمة النهائية على الخادم).
  - إن لم يوجد تاريخ تقييم: سنة الجهاز كما كان.
الحساب والعرض (الخانة وتلميحها) والتصدير كلها تقرأ الدالة نفسها، فلا يختلف رقم عن آخر.

يُستدعى من build-engine.py بعد valuation_tools_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/valuation_year_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* valuation_year_patch: سنة التقييم الافتراضية = سنة تاريخ التقييم */"

HELPER_ANCHOR = "function costParts(x){"
HELPER = (
    MARKER
    + "function __avVy(){const y=Number(HOST.valuationYear);"
    + "return Number.isInteger(y)&&y>1800&&y<2200?y:new Date().getFullYear()}"
)

REPLACEMENTS = [
    # الحساب
    ("vy=num(v.vyear)??new Date().getFullYear();", "vy=num(v.vyear)??__avVy();"),
    # خانة سنة التقييم في جدول التكلفة: النص الباهت والقيمة المعروضة
    ('placeholder="${new Date().getFullYear()}"', 'placeholder="${__avVy()}"'),
    ("vyi.value=v.vyear||String(new Date().getFullYear());", "vyi.value=v.vyear||String(__avVy());"),
    # عمود سنة التقييم + التصديرات
    ('case"vyear":return num(v.vyear)??new Date().getFullYear();', 'case"vyear":return num(v.vyear)??__avVy();'),
    ("num(v.vyear)??new Date().getFullYear(),cp?cp.age", "num(v.vyear)??__avVy(),cp?cp.age"),
    ('case"vyear":return{v:num(v.vyear)??new Date().getFullYear(),f:"year"};', 'case"vyear":return{v:num(v.vyear)??__avVy(),f:"year"};'),
]


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "__avVy" in s:
        raise SystemExit("name __avVy already used in engine")
    for old, new in REPLACEMENTS:
        s = _rep(s, old, new)
    nl = "\r\n" if "\r\n" in s else "\n"
    s = _rep(s, HELPER_ANCHOR, HELPER + nl + HELPER_ANCHOR)
    if s.count("new Date().getFullYear()") != 1:
        raise SystemExit("a current-year default is left outside __avVy")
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
