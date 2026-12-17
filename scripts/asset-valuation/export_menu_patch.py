"""قائمة «تصدير إكسل» في صفحة «تقييم الأصول»: حذف الخيارات القديمة الثلاثة.

تبقى الخيارات الجديدة فقط:
  «تصدير بيانات الأصول فقط» · «تصدير الأصول مع القيمة ونسبة التصفية» ·
  «تصدير الأصول مع الأسلوب (نفس الورقة)» · «تصدير الأصول مع الأسلوب (عدة أوراق)».
وتُحذف: «تصدير الأصول فقط (سوق + تكلفة)» (‎assets‎) و«تصدير الأصول والمقارنات (ورقة واحدة)» (‎one‎)
و«تصدير الأصول والمقارنات (عدة أوراق)» (‎multi‎). كود تصديرها في المحرّك يبقى دون زر يستدعيه.

يُستدعى من build-assets.py بعد method_sheets_patch (الذي يضيف خياره قبل زر ‎assets‎)، ويمكن تشغيله مباشرة:
    python scripts/asset-valuation/export_menu_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

OLD_MODES = ("assets", "one", "multi")


def patch_markup(html: str) -> str:
    for m in OLD_MODES:
        pat = re.compile(r'\s*<button type="button" class="exp-it" data-xm="' + m + r'" role="menuitem">.*?</button>', re.S)
        html, n = pat.subn("", html)
        if n > 1:
            raise SystemExit(f"expected at most one export item {m!r}, found {n}")
    return html


def main(folder: str) -> None:
    markup = os.path.join(folder, "asset-valuation-markup.ts")
    t = io.open(markup, encoding="utf-8").read()
    m = re.search(r'(export const ASSET_VALUATION_MARKUP = )(".*");', t, re.S)
    if not m:
        raise SystemExit("markup constant not found")
    html = json.loads(m.group(2))
    new_html = patch_markup(html)
    if new_html != html:
        t = t[: m.start(2)] + json.dumps(new_html, ensure_ascii=False) + t[m.end(2):]
        io.open(markup, "w", encoding="utf-8", newline="\n").write(t)
        print("markup patched")
    else:
        print("markup already patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
