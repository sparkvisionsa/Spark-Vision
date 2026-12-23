"""تحديث زميل يُدمج في صفحة «تقييم الأصول» دون هدمها وإعادة بنائها.

كانت الصفحة تُهدم وتُبنى من جديد مع كل تحديث لحظي (يضيع التمرير والأصل المفتوح والصور المحمّلة).
  - يضيف ‎HOST.applyRemote(assets, folders, changedMedia)‎: يحدّث مصفوفة الأصول ‎A‎ في مكانها
    بالترتيب القادم من الخادم، ويُبقي الأصل المفتوح وصوره المحمّلة وتحديد صور التقرير.
  - أصل لم يتغيّر شيء مما يُعرض منه: لا يُلمس (يبقى كائنه كما هو).
  - أصل تغيّرت صوره أو ملاحظاته الصوتية (‎changedMedia‎ أو ‎valuation.media‎): تُعاد صوره للتحميل.
  - أصل جديد يُضاف، وأصل محذوف يُزال؛ إن حُذف الأصل المفتوح يُفتح أول أصل في المجلد الحالي.
  - إن كان في الصفحة تعديل غير محفوظ أو تحديد صور ينتظر الحفظ أو تحميل صور جارٍ،
    أو حفظ لم ينتهِ بعد (‎a.saving‎ من valuation_merge_patch، أو حفظ إعدادات الصور ‎mediaPending‎): ترجع ‎false‎.
    التحديث القادم في هذه الحالة قد يكون أقدم من الحفظ، فلو دُمج لرجعت الشاشة و‎a.vbase‎ إلى ما قبل الحفظ.
لا تغيير في الشكل أو الحساب أو ما يُحفظ.

يُستدعى من build-engine.py بعد valuation_merge_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/remote_merge_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER_V1 = "/* remote_merge_patch: تحديث زميل يُدمج في الصفحة دون هدمها */"
MARKER = "/* remote_merge_patch v2: تحديث زميل يُدمج في الصفحة دون هدمها، ولا يُدمج وفيه حفظ لم ينتهِ */"

BUSY_V1 = "if(A.some(a=>isDirty(a)||a.selT||a.detailReq))return false;"
BUSY = "if(A.some(a=>isDirty(a)||a.selT||a.detailReq||(a.saving|0)>0||(a.mediaPending|0)>0))return false;"

ANCHOR = "function restore(){"

HELPER = (
    MARKER
    + "function __avApplyRemote(list,folders,changed){"
    + "if(__dead||!Array.isArray(list)||!list.length)return false;"
    + BUSY
    + "const ch=changed instanceof Set?changed:new Set(changed||[]),curId=A[cur]&&A[cur].id,byId=new Map(A.map(a=>[a.id,a]));let curTouched=false;"
    + "const fix=x=>{if(!x)return;if(x.specs){const v=String(x.specs.atype||\"\").trim(),T=atl(typeOf(x));if(v&&!T.includes(v))T.push(v)}"
    + "if(x.val&&x.val.cScrap===undefined&&String(x.val.res??\"\").trim()!==\"\")x.val.cScrap=true;if(!x.specs)return;"
    + "Object.keys(x.specs).forEach(k=>{if(/^\\s*\\[[^\\]]*\\]\\s*$/.test(String(x.specs[k]||\"\")))x.specs[k]=\"\"});if(x.specs.year!=null)x.specs.year=yClean(x.specs.year);"
    + "if(CST&&x.val&&x.val.method===\"cost\")cstApply(x)};"
    + "const next=list.map(o=>{const b=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);fix(b.saved);const a=byId.get(o.id);if(!a)return b;"
    + "const mediaNew=ch.has(o.id)||JSON.stringify(b.media)!==JSON.stringify(a.media);"
    + "if(a.loaded&&!mediaNew){const ct=Object.assign({},b.saved.clipTexts||{});(b.saved.clips||[]).forEach(c=>{if(c.key)ct[c.key]=c.text||\"\"});"
    + "b.saved.clips=(a.saved.clips||[]).map(c=>c.key?Object.assign({},c,{text:ct[c.key]||\"\"}):Object.assign({},c))}"
    + "a.vbase=b.vbase;if(a.name===b.name&&a.city===b.city&&!mediaNew&&dirtySig(a.saved)===dirtySig(b.saved))return a;"
    + "if(a.id===curId)curTouched=true;a.name=b.name;a.city=b.city;a.saved=b.saved;a.draft=null;"
    + "if(mediaNew||!a.loaded){a.media=b.media;a.keys=b.keys;a.photos=null;a.names=undefined;a.n=b.n;a.serverSel=b.serverSel;a.sel=b.sel;a.loaded=false;a.main=0;a.cap=0;a.plate=-1;a.ocr=null;a.ocrFor=undefined}"
    + "return a});"
    + "A.splice(0,A.length,...next);"
    + "if(Array.isArray(folders))CITIES.splice(0,CITIES.length,...folders);if(!CITIES.length)A.forEach(a=>{if(!CITIES.includes(a.city))CITIES.push(a.city)});"
    + "if(cityF!==\"all\"&&!CITIES.includes(cityF))cityF=\"all\";mInferAll();"
    + "const ni=curId?A.findIndex(a=>a.id===curId):-1;if(ni<0){select(Math.max(0,A.findIndex(inScope)));return true}"
    + "cur=ni;renderList();if(curTouched){renderPhotos();renderData()}if(!A[cur].loaded)loadDetail(A[cur]);return true}"
    + "HOST.applyRemote=__avApplyRemote;"
)

NEEDED = [
    "function initHostAsset(a,o){",
    "a.vbase=",
    "const isDirty=a=>",
    "const dirtySig=",
    "function mInferAll(){",
    "function loadDetail(a,force){",
    "function select(i){",
    "function renderList(){",
    "function renderPhotos(",
    "function renderData(",
    "const inScope=a=>",
    "function cstApply(",
    "__dead",
    # عدّاد الحفظ من valuation_merge_patch v3 (يُطبَّق قبله في build-engine.py)
    "a.saving=(a.saving||0)+1",
    "a.mediaPending=(a.mediaPending||0)+1",
]


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if MARKER_V1 in s:
        # محرّك مولّد بالنسخة الأولى: تُضاف شروط الحفظ الجاري فقط.
        missing = [name for name in NEEDED if name not in s]
        if missing:
            raise SystemExit(f"engine is missing {missing}")
        s = _rep(s, MARKER_V1 + "function __avApplyRemote(", MARKER + "function __avApplyRemote(")
        return _rep(s, BUSY_V1, BUSY)
    if "__avApplyRemote" in s or "applyRemote" in s:
        raise SystemExit("name __avApplyRemote/applyRemote already used in engine")
    missing = [name for name in NEEDED if name not in s]
    if missing:
        raise SystemExit(f"engine is missing {missing}")
    nl = "\r\n" if "\r\n" in s else "\n"
    return _rep(s, ANCHOR, HELPER + nl + ANCHOR)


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
