"""تحويل الملاحظات الصوتية إلى نص + قراءة لوحة البيانات بلا انتظار — في صفحة «تقييم الأصول».

1) «نص المقطع الصوتي» في بطاقة «الملاحظة الصوتية»:
   - كل مقطع بلا نص يُحوَّل تلقائيًا إلى نص عند فتح الأصل (‎HOST.transcribeVoice‎ ← ‎POST /subprojects/:id/voice-transcribe‎
     بنموذج Gemini على الخادم)، ويُحفظ النص فورًا في تقييم الأصل (‎valuation.x.clipTexts‎) فلا يتكرر التحويل.
   - شريط حالة أسفل الحقل: جارٍ التحويل / تعذّر (مع إعادة المحاولة) / لا كلام في المقطع / «↻ إعادة التحويل».
   - المقاطع المسجّلة أو المرفقة في المتصفح (غير المرفوعة) تُرسل بصوتها نفسه.
2) قراءة لوحة البيانات تبدأ فور تعيين الصورة كلوحة (لا تنتظر حفظ التعيين)، وتمرّر مصدر الصورة المعروضة
   ليجهّز المضيف نسخة مصغّرة منها بدل أن ينزّل الخادم الأصل الكامل. تغيير الصورة أثناء القراءة يبدأ قراءة جديدة.

يُستدعى من build-engine.py بعد report_image_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/voice_plate_patch.py <asset-valuation dir>
النصوص العربية مكتوبة عبر ‎__L(...)‎ مباشرة (ترجمتها في asset-valuation-i18n-en.ts). الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "// ---- تحويل الملاحظات الصوتية إلى نص (voice_plate_patch) ----"

OLD_OCR_START = "function runOcr(force){"
OLD_OCR_END = '$("ocr").onclick='

NEW_RUN_OCR = r'''function runOcr(force){const a=A[cur],me=a;a.ocrFor=a.plate;const key=a.loaded&&a.plate>=0?a.keys[a.plate]:null;
  if(!key){a.ocr="off";renderOcr();return}
  const c=a.media.ocr;if(!force&&c&&c.key===key){a.ocr=ocrRows(c);renderOcr();return}
  a.ocr="loading";renderOcr();if(a.ocrReq===key)return;
  // تبدأ القراءة فورًا (الخادم يقبل أي صورة من صور الأصل)، ومصدر الصورة المعروضة يُغني عن تنزيل الأصل الكامل
  a.ocrReq=key;const src=a.photos&&a.plate>=0?a.photos[a.plate]:undefined;
  const still=()=>me.plate>=0&&me.keys[me.plate]===key,again=()=>{if(me.ocr==="loading"&&A[cur]===me)runOcr()};
  HOST.readPlate(a.id,key,src).then(r=>{if(me.ocrReq===key)me.ocrReq=false;if(__dead)return;
    if(!still()){again();return}
    me.media.ocr=Object.assign({},r,{key});me.ocr=ocrRows(me.media.ocr);me.ocrFor=me.plate;saveMedia(me);if(A[cur]===me)renderOcr()})
   .catch(err=>{if(me.ocrReq===key)me.ocrReq=false;if(__dead)return;if(!still()){again();return}
    me.ocr={err:String(err&&err.message||"")};if(A[cur]===me)renderOcr()})}
'''

RENDER_VOICE_TAIL_OLD = "updPlayer()}renderClips()}"
RENDER_VOICE_TAIL_NEW = "updPlayer()}renderClips();renderTx();autoTx()}"

VOICE_ANCHOR = "// Technical data table"

VOICE_JS = MARKER + r'''
{const st=document.createElement("style");st.textContent=`
.clip-tx{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10px;line-height:1.5;color:var(--muted);margin-top:-1px}
.clip-tx:empty{display:none}
.clip-tx .ocr-ld{color:var(--accent-ink);font-weight:600;gap:6px}
.clip-tx .ocr-ld i{width:10px;height:10px;border-width:2px}
.clip-tx .tx-err{color:var(--c6);font-weight:600}
.clip-tx .tx-ok{color:var(--accent-ink);font-weight:600}
.clip-tx .mini{height:20px;font-size:10px;margin-inline-start:auto}
.clip-tx .mini.armed{border-color:var(--c6);color:var(--c6)}
#clipText.tx-busy{background-image:linear-gradient(90deg,transparent,var(--accent-soft),transparent);background-size:200% 100%;animation:arvtx 1.4s linear infinite}
@keyframes arvtx{from{background-position:200% 0}to{background-position:-200% 0}}`;SR.appendChild(st);
 const fl=$("clipText")&&$("clipText").closest(".fld");if(fl&&!$("clipTx")){const el=document.createElement("div");el.id="clipTx";el.className="clip-tx";el.setAttribute("aria-live","polite");fl.after(el)}}
// حالة التحويل لكل مقطع (بمفتاحه): "loading" | {err} | {empty:true} | {done:true}
const TXS=new Map(),TXQ=new Map();
const canTx=()=>typeof HOST.transcribeVoice==="function";
function renderTx(){const box=$("clipTx");if(!box)return;const a=A[cur],c=clip(),ta=$("clipText");
  if(!a||!c||!c.key||!canTx()){box.innerHTML="";if(ta)ta.classList.remove("tx-busy");return}
  const s=TXS.get(c.key),busy=s==="loading",has=!!String(c.text||"").trim();if(ta)ta.classList.toggle("tx-busy",busy&&!has);
  if(busy){box.innerHTML=__L('<span class="ocr-ld"><i aria-hidden="true"></i>جارٍ تحويل المقطع إلى نص…</span>');return}
  const btn=(label,title)=>`<button type="button" class="mini" data-tx="${has?"redo":"run"}" title="${title}">${label}</button>`;
  if(s&&s.err!=null){box.innerHTML=`<span class="tx-err">${__L("تعذّر تحويل المقطع إلى نص")}${s.err?" · "+esc(String(s.err).slice(0,120)):""}</span>`+btn(__L("↻ إعادة المحاولة"),__L("تحويل المقطع إلى نص مرة أخرى"));return}
  if(s&&s.empty&&!has){box.innerHTML=`<span>${__L("لم يُتعرّف على كلام واضح في هذا المقطع.")}</span>`+btn(__L("↻ إعادة المحاولة"),__L("تحويل المقطع إلى نص مرة أخرى"));return}
  if(!c.src){box.innerHTML="";return}
  box.innerHTML=(s&&s.done&&has?`<span class="tx-ok">${__L("✓ حُوّل المقطع إلى نص بالذكاء الاصطناعي · راجعه قبل الاعتماد.")}</span>`:"")+
   (has?btn(__L("↻ إعادة التحويل"),__L("استبدال النص الحالي بتحويل جديد للمقطع")):btn(__L("تحويل إلى نص"),__L("تحويل المقطع الصوتي إلى نص بالذكاء الاصطناعي")))}
// مقطع محفوظ في ملاحظات الأصل: يُكتب نصه في النسخة المحفوظة (والمسودة إن كان نصها فارغًا) ويُحفظ تقييم الأصل فورًا.
// مقطع محلي (سُجّل أو أُرفق في المتصفح): يُكتب نصه في المسودة ويُحفظ مع الأصل عند «حفظ».
function applyTx(a,key,text,force,local){let hit=false;
  (local?[a.draft]:[a.saved,a.draft]).forEach(x=>x&&(x.clips||[]).forEach(q=>{if(q.key===key&&(force||!String(q.text||"").trim())){q.text=text;hit=true}}));
  if(!hit)return false;
  if(!local&&a.id&&a.saved){a.saved.clipTexts=Object.assign({},a.saved.clipTexts||{},{[key]:text});
    HOST.saveAsset(a.id,{valuation:toHost(a.saved,a).valuation}).then(()=>{writeLocal()}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ نص المقطع")+errMsg(err))})}
  else persist();
  if(A[cur]===a){const c=clip(),ta=$("clipText");if(c&&c.key===key&&ta&&SR.activeElement!==ta)ta.value=c.text||"";renderList()}
  return true}
function runTx(a,c,force){if(!a||!a.id||!c||!c.key||!c.src||!canTx()||TXQ.has(c.key))return;const key=c.key,local=/^(blob:|data:)/.test(String(c.src));
  TXS.set(key,"loading");if(A[cur]===a)renderTx();
  const p=Promise.resolve().then(()=>HOST.transcribeVoice(a.id,{key,src:c.src})).then(r=>{if(__dead)return;const text=String(r&&r.text||"").trim();
      if(!text){TXS.set(key,{empty:true});return}
      if(applyTx(a,key,text,force,local))TXS.set(key,{done:true});else TXS.delete(key)})
    .catch(err=>{if(!__dead)TXS.set(key,{err:String(err&&err.message||"")})})
    .finally(()=>{TXQ.delete(key);if(!__dead&&A[cur]===a)renderTx()});
  TXQ.set(key,p)}
// تحويل تلقائي لكل مقطع بلا نص في الأصل المفتوح (مرة واحدة لكل مقطع في الجلسة)
function autoTx(){const a=A[cur];if(!a||!a.loaded||!canTx())return;
  (d().clips||[]).forEach(c=>{if(c&&c.key&&c.src&&!String(c.text||"").trim()&&!TXS.has(c.key))runTx(a,c,false)})}
on(SR,"click",e=>{const b=e.target.closest&&e.target.closest("[data-tx]");if(!b)return;const a=A[cur],c=clip();if(!a||!c)return;
  if(b.dataset.tx==="redo"){arm(b,()=>runTx(a,c,true));return}runTx(a,c,false)});
$("clipText").addEventListener("input",()=>{const c=clip();if(c&&TXS.get(c.key)&&TXS.get(c.key).done){TXS.delete(c.key);renderTx()}});
'''


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    i = s.index(OLD_OCR_START)
    j = s.index(OLD_OCR_END, i)
    s = s[:i] + NEW_RUN_OCR + s[j:]
    if s.count(RENDER_VOICE_TAIL_OLD) != 1:
        raise SystemExit(f"expected one renderVoice tail, found {s.count(RENDER_VOICE_TAIL_OLD)}")
    s = s.replace(RENDER_VOICE_TAIL_OLD, RENDER_VOICE_TAIL_NEW)
    if s.count(VOICE_ANCHOR) != 1:
        raise SystemExit(f"expected one {VOICE_ANCHOR!r}, found {s.count(VOICE_ANCHOR)}")
    s = s.replace(VOICE_ANCHOR, VOICE_JS + "\n" + VOICE_ANCHOR)
    return s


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
