"""«تصدير بيانات الأصول فقط» — أول خيار في قائمة «تصدير إكسل» بصفحة «تقييم الأصول».

بيانات الأصول كما أدخلها المستخدم، بلا أي عمود تقييم (لا سوق ولا تكلفة ولا رأي قيمة):
  - ورقة لكل فئة (بترتيب الفئات في الصفحة)، تحوي أصول تلك الفئة فقط ضمن المجلد المحدد في القائمة.
  - الأعمدة: رقم الأصل · المجلد · اسم الأصل · أعمدة الفئة الظاهرة بترتيبها في جدول الأصل
    (نوع الأصل، العلامة التجارية، الموديل، … الحالة، الكمية …) · المواصفات · الملاحظات.
  - رقم الأصل ترتيبه في قائمة الأصول (01، 02، …) فيبقى ثابتًا مهما تغيّر المجلد المحدد.
  - السنة والكمية والعدادات أرقام حقيقية في إكسل (العدادات بفاصل الآلاف)، وبقية القيم نص كما كُتبت.
  - رأس أخضر مثبّت، حدود لكل الخلايا، ارتفاع صفوف يتسع للنص الملتف، وإعداد طباعة عرضي بعرض صفحة واحدة
    مع عنوان «بيانات الأصول - <الفئة>» وترقيم «صفحة X من Y» وتكرار صف العناوين في كل صفحة.

يُستدعى من build-engine.py (المحرّك) وbuild-assets.py (الهيكل)، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/export_data_patch.py <asset-valuation dir>
النصوص العربية في المحرّك مكتوبة عبر ‎__L(...)‎، وفي الهيكل تُترجم عند التركيب (الترجمة في asset-valuation-i18n-en.ts).
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "// ---- تصدير بيانات الأصول فقط (export_data_patch) ----"

ROWS_ANCHOR = "function exportRows(mode){"
TAG_OLD = '({assets:"",one:'
TAG_NEW = '({data:__L("-بيانات-الأصول-حسب-الفئة"),assets:"",one:'
TOAST_OLD = 'm==="assets"?"":'
TOAST_NEW = 'm==="assets"?"":m==="data"?__L(" (بيانات فقط)"):'
SHEET_OLD = "sheetXml(s.rows,s.widths)]"
SHEET_NEW = "(s.print?dataSheetXml(s):sheetXml(s.rows,s.widths))]"
WB_OLD = "</sheets></workbook>`]"
WB_NEW = "</sheets>${printTitles(sheets)}</workbook>`]"
NUMFMT_OLD = '<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>'
NUMFMT_NEW = '<numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/></numFmts>'
XF_COUNT_OLD = '<cellXfs count="7">'
XF_COUNT_NEW = '<cellXfs count="11">'
XF_END = "</cellXfs>"
# 7: عدد بفاصل الآلاف في الوسط · 8: نص ملتف في المنتصف عموديًا · 9: نص في الوسط · 10: عدد صحيح بلا فاصل في الوسط
XF_NEW = (
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>'
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>'
    '<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>'
)

DATA_JS = MARKER + r'''
// ورقة لكل فئة: بيانات الأصل كما أدخلها المستخدم بلا أعمدة التقييم
function dataRows(){const list=A.filter(inScope),pad=Math.max(2,String(A.length).length),NUMK={odo:1,hrs:1};
  const no=a=>String(A.indexOf(a)+1).padStart(pad,"0");
  const groups=[];list.forEach(a=>{const T=typeOf(stOf(a));let g=groups.find(q=>q.T===T);if(!g)groups.push(g={T,list:[]});g.list.push(a)});
  groups.sort((p,q)=>TYPES.indexOf(p.T)-TYPES.indexOf(q.T));
  if(!groups.length)return[{name:__L("بيانات الأصول"),rows:[[{v:__L("لا توجد أصول للتصدير"),s:1}]],widths:[40],print:__L("بيانات الأصول")}];
  const used=new Set();
  return groups.map(({T,list})=>{const sc=T.cols.filter(c=>!c.hidden&&!c.mco);
    const wOf=c=>c.kind==="qty"?8:c.kind==="cond"||c.id==="year"?10:NUMK[c.id]?12:c.id==="atype"?14:16;
    const sOf=c=>c.kind==="qty"||c.id==="year"?10:NUMK[c.id]?7:c.kind==="cond"?9:8;
    const cols=[[__L("رقم الأصل"),8,9],[__L("المجلد"),16,8],[__L("اسم الأصل"),24,8],...sc.map(c=>[c.label,wOf(c),sOf(c)]),[__L("المواصفات"),42,8],[__L("الملاحظات"),28,8]];
    const val=(x,c)=>{if(c.kind==="cond")return x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:"";if(c.kind==="qty")return num(x.qty);
      const v=String(x.specs[c.id]??"").trim();if(v&&(c.id==="year"||NUMK[c.id])&&/^[\d.,\s]+$/.test(v)){const n=Number(v.replace(/[,\s]/g,""));if(isFinite(n))return n}return v};
    const rows=[cols.map(c=>({v:c[0],s:1}))];
    list.forEach(a=>{const x=stOf(a);rows.push([no(a),a.city,a.name,...sc.map(c=>val(x,c)),x.desc||"",x.notes||""].map((v,i)=>({v:v===""?null:v,s:cols[i][2]})))});
    const base=String(T.name||"").replace(/[\\\/?*\[\]:]/g," ").trim().slice(0,31)||__L("فئة");let nm=base,k=2;
    while(used.has(nm.toLowerCase())){const sf=` (${k++})`;nm=base.slice(0,31-sf.length)+sf}used.add(nm.toLowerCase());
    return{name:nm,rows,widths:cols.map(c=>c[1]),print:__L("بيانات الأصول - ")+T.name}})}
// ورقة بيانات: ارتفاع الصفوف يتسع للنص الملتف، وإعداد طباعة عرضي بعرض صفحة واحدة مع عنوان وترقيم
function dataSheetXml(s){const ws=s.widths;
  const lines=(v,w)=>v==null||v===""?1:String(v).split("\n").reduce((n,p)=>n+Math.max(1,Math.ceil(p.length/Math.max(1,w*1.2))),0);
  const cell=(o,r,ci)=>{const ref=colL(ci)+r,sa=o.s?` s="${o.s}"`:"";
    if(o.v==null||o.v===""||(typeof o.v==="number"&&!isFinite(o.v)))return `<c r="${ref}"${sa}/>`;
    return typeof o.v==="number"?`<c r="${ref}"${sa}><v>${o.v}</v></c>`:`<c r="${ref}" t="inlineStr"${sa}><is><t xml:space="preserve">${xesc(o.v)}</t></is></c>`};
  const body=s.rows.map((r,ri)=>{const n=Math.max(...r.map((c,ci)=>lines(c&&c.v,ws[ci]||10)));const h=ri===0?Math.max(32,n*15+6):Math.max(24,n*15+8);
    return `<row r="${ri+1}" ht="${h}" customHeight="1">${r.map((c,ci)=>cell(c,ri+1,ci)).join("")}</row>`}).join("");
  const hf=`<headerFooter><oddHeader>&amp;C&amp;"-,Bold"&amp;12${xesc(s.print)}</oddHeader><oddFooter>&amp;C${xesc(__L("صفحة"))} &amp;P ${xesc(__L("من"))} &amp;N</oddFooter></headerFooter>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="${RTL?1:0}" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${ws.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData><printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.7" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>${hf}</worksheet>`}
// تكرار صف العناوين في كل صفحة مطبوعة لأوراق البيانات
function printTitles(sheets){const d=sheets.map((s,i)=>s.print?`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xesc(s.name.replace(/'/g,"''"))}'!$1:$1</definedName>`:"").join("");return d?`<definedNames>${d}</definedNames>`:""}
'''

MARKUP_ANCHOR = '<button type="button" class="exp-it" data-xm="assets" role="menuitem">'
MARKUP_ITEM = (
    '<button type="button" class="exp-it" data-xm="data" role="menuitem"><b>تصدير بيانات الأصول فقط</b>'
    "<small>بدون أعمدة التقييم · ورقة لكل فئة</small></button>\n            "
)


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    s = _rep(s, ROWS_ANCHOR, DATA_JS + ROWS_ANCHOR + 'if(mode==="data")return dataRows();')
    s = _rep(s, TAG_OLD, TAG_NEW)
    s = _rep(s, TOAST_OLD, TOAST_NEW)
    s = _rep(s, SHEET_OLD, SHEET_NEW)
    s = _rep(s, WB_OLD, WB_NEW)
    s = _rep(s, NUMFMT_OLD, NUMFMT_NEW)
    s = _rep(s, XF_COUNT_OLD, XF_COUNT_NEW)
    i = s.index(XF_COUNT_NEW)
    j = s.index(XF_END, i)
    s = s[:j] + XF_NEW + s[j:]
    return s


def patch_markup(html: str) -> str:
    if 'data-xm="data"' in html:
        return html
    return _rep(html, MARKUP_ANCHOR, MARKUP_ITEM + MARKUP_ANCHOR)


def main(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(engine, encoding="utf-8").read()
    out = patch_engine(src)
    if out != src:
        io.open(engine, "w", encoding="utf-8", newline="").write(out)
        print("engine patched")
    else:
        print("engine already patched")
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
