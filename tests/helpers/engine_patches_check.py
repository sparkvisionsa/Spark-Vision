"""يطبّق كل سكربتات ترقيع «تقييم الأصول» على المحرك والهيكل الحاليين مرة أخرى، ويطبع النتيجة JSON.

المحرك المولَّد يحمل كل الترقيعات: إعادة أي سكربت يجب ألا تغيّر حرفًا (يعيده كما هو أو يرفض بلا كتابة).
لا يكتب أي ملف. يُستدعى من tests/mv-engine-patches.test.ts.
"""
import io
import json
import re
import sys

scripts_dir, engine_path, markup_path = sys.argv[1], sys.argv[2], sys.argv[3]
sys.path.insert(0, scripts_dir)


def modules(build_file: str, fn: str) -> list:
    text = io.open(f"{scripts_dir}/{build_file}", encoding="utf-8").read()
    return re.findall(rf"^from (\w+) import {fn}\b", text, re.M)


def check(names: list, fn: str, value: str) -> dict:
    """لكل سكربت: يعيد النص كما هو (‎same‎)، أو يرفض إعادة التطبيق برسالة (‎refuses‎، لا يكتب شيئًا)،
    أو يغيّره (‎changed‎ = خطأ: الترقيع يتكرر). ومرتان = مرة لكل سكربت يقبل."""
    out = {"modules": names, "same": [], "refuses": [], "changed": [], "twiceDiffers": []}
    for name in names:
        patch = getattr(__import__(name), fn)
        try:
            once = patch(value)
        except SystemExit:
            out["refuses"].append(name)
            continue
        if once != value:
            out["changed"].append(name)
        elif patch(once) != once:
            out["twiceDiffers"].append(name)
        else:
            out["same"].append(name)
    return out


engine = io.open(engine_path, encoding="utf-8", newline="").read()
markup_ts = io.open(markup_path, encoding="utf-8", newline="").read()
match = re.search(r"export const ASSET_VALUATION_MARKUP = (.*);\s*$", markup_ts, re.S)
markup = json.loads(match.group(1))
print(json.dumps({
    "engine": check(modules("build-engine.py", "patch_engine"), "patch_engine", engine),
    "markup": check(modules("build-assets.py", "patch_markup"), "patch_markup", markup),
}))
