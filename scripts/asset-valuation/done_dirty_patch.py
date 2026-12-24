"""«مكتمل» ثم إلغاؤه لا يترك الأصل «غير محفوظ» — صفحة «تقييم الأصول».

إلغاء «مكتمل» (أو رجوعه تلقائيًا عند اعتماد أسلوب بلا قيمة) يكتب ‎x.val.done = false‎، والنسخة المحفوظة لأصل لم
يُعلَّم مكتملًا قط ليس فيها المفتاح، فكان ‎dirtySig‎ يعدّ الفرق تعديلًا. هنا ‎done: false‎ في توقيع التعديل = غيابه.
الحفظ نفسه لا يتغيّر (يرسل ما في المسودة كما كان)، و«مكتمل» المحفوظ ثم إلغاؤه يبقى تعديلًا (‎true‎ ≠ ‎false‎).

يُستدعى من build-engine.py بعد comp_sync_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/done_dirty_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* done_dirty_patch: «مكتمل» ثم إلغاؤه ليس تعديلًا غير محفوظ */"

ANCHOR = "const dirtySig=x=>JSON.stringify(x,(k,v)=>"

REPS = [
    (ANCHOR, MARKER + "\n" + ANCHOR + '(k==="done"&&v===false)||'),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"done_dirty_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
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
