/**
 * ترتيب صور «تقييم الأصول» في «حسابات القيمة».
 *
 * عند إنشاء صور كل الأصول تُخزَّن بالترتيب المختار («ترتيب الأساليب»): صورة الملخص أولًا، ثم صور الأسلوب
 * الأول لكل الأصول، ثم الثاني. عند إعادة إنشاء أصل أو مجلد تأخذ صور كل أصل مكان صوره القديمة.
 * Word وPowerPoint في الخادم يأخذون الترتيب المخزّن كما هو، وقالب النظام يتبعه للصور التي تحمل
 * ‎assetValuationOrder‎. الصور التي رفعها المستخدم في «إجراءات التقييم» لا يتغير مكانها.
 */
import type { AssetReportMethod } from "./asset-valuation/asset-valuation-engine";
import {
  MV_VALUATION_ACCOUNTING_APPROACHES,
  type MvValuationAccountingImage,
} from "./mv-valuation-accounting-store";

export const ASSET_REPORT_SOURCE_PREFIX = "asset-valuation-";

export const isAssetReportSourceId = (id: string) => id.startsWith(ASSET_REPORT_SOURCE_PREFIX);

/** صورة مولّدة من «تقييم الأصول»، لا صورة رفعها المستخدم بنفسه. */
export const isAssetReportImage = (image: Pick<MvValuationAccountingImage, "id" | "sourceId">) =>
  isAssetReportSourceId(image.sourceId) || image.id.startsWith("avr-") || image.id.startsWith("avrg-");

/** الأصل صاحب الصورة المولّدة (الأول في صورة الملخص). */
export function assetReportImageOwner(image: Pick<MvValuationAccountingImage, "id" | "assetValuationAssetIds">): string | null {
  if (image.assetValuationAssetIds?.length) return image.assetValuationAssetIds[0]!;
  return /^avr-(.+)-(market|cost)-\d+-[a-z0-9]+$/.exec(image.id)?.[1] ?? null;
}

/** أصحاب الصورة المولّدة؛ الصور القديمة بلا ‎assetValuationAssetIds‎ تُعرف ببادئة ‎avr-<assetId>-‎ من ‎candidates‎. */
export function assetReportImageOwners(
  image: Pick<MvValuationAccountingImage, "id" | "assetValuationAssetIds">,
  candidates: string[],
): string[] {
  if (image.assetValuationAssetIds?.length) return image.assetValuationAssetIds;
  const owner = candidates.find((id) => image.id.startsWith(`avr-${id}-`));
  return owner ? [owner] : [];
}

/** أسلوب الصورة المولّدة: صور المقارنات من أسلوب السوق. */
const methodOf = (image: MvValuationAccountingImage): AssetReportMethod => (image.approachId === "cost" ? "cost" : "market");

/**
 * الصور المولّدة بترتيب التقرير: الملخص أولًا، ثم الأسلوب ‎first‎ ثم الآخر، والأصول بترتيب ‎assetIds‎ داخل
 * كل أسلوب، ثم رقم الصفحة. ما يتساوى يبقى بترتيبه.
 */
export function sortAssetReportImages<I extends MvValuationAccountingImage>(
  images: I[],
  first: AssetReportMethod,
  assetIds: string[],
): I[] {
  const rank = new Map(assetIds.map((id, index) => [id, index] as const));
  const keyOf = (image: I) => {
    const owner = assetReportImageOwner(image);
    return [
      image.assetValuationKind === "assets" ? 0 : methodOf(image) === first ? 1 : 2,
      owner != null && rank.has(owner) ? rank.get(owner)! : assetIds.length,
      image.autoPageIndex ?? 0,
    ];
  };
  return images
    .map((image, index) => ({ image, index, key: keyOf(image) }))
    .sort((a, b) => a.key[0]! - b.key[0]! || a.key[1]! - b.key[1]! || a.key[2]! - b.key[2]! || a.index - b.index)
    .map((item) => item.image);
}

/**
 * قائمة الصور بعد إنشاء صور جديدة: كل الصور المولّدة (الجديدة وما بقي من القديمة) كتلة واحدة مرتبة في موضع
 * أول صورة مولّدة قديمة، أو في النهاية إن لم توجد. الصور الأخرى تبقى بترتيبها.
 */
export function placeAssetReportImages(
  current: MvValuationAccountingImage[],
  uploaded: MvValuationAccountingImage[],
  options: { replaced: (image: MvValuationAccountingImage) => boolean; first: AssetReportMethod; assetIds: string[] },
): MvValuationAccountingImage[] {
  const kept = current.filter((image) => isAssetReportImage(image) && !options.replaced(image));
  const block = sortAssetReportImages([...kept, ...uploaded], options.first, options.assetIds).map((image) => ({
    ...image,
    assetValuationOrder: options.first,
  }));
  const at = current.findIndex(isAssetReportImage);
  if (at < 0) return [...current, ...block];
  const others = (list: MvValuationAccountingImage[]) => list.filter((image) => !isAssetReportImage(image));
  return [...others(current.slice(0, at)), ...block, ...others(current.slice(at))];
}

/**
 * إعادة إنشاء أصل أو مجلد («تفصيل كل أصل»)، أو إزالة صور أصول: صور كل أصل الجديدة تأخذ مكان صوره القديمة،
 * وأصل بلا صور سابقة تُضاف صوره في النهاية. مع ‎first‎ تحمل الصور الجديدة ‎assetValuationOrder‎ فيبقى قالب
 * النظام على الترتيب المخزّن. الصور الأخرى تبقى بترتيبها.
 */
export function placeAssetReportImagesByAsset(
  current: MvValuationAccountingImage[],
  uploaded: MvValuationAccountingImage[],
  options: { replaced: (image: MvValuationAccountingImage) => boolean; replaceAssetIds: string[]; first?: AssetReportMethod },
): MvValuationAccountingImage[] {
  const marked = options.first ? uploaded.map((image) => ({ ...image, assetValuationOrder: options.first })) : uploaded;
  const byAsset = new Map<string, MvValuationAccountingImage[]>();
  for (const image of marked) {
    const owner = assetReportImageOwners(image, options.replaceAssetIds)[0];
    if (!owner) continue;
    byAsset.set(owner, [...(byAsset.get(owner) ?? []), image]);
  }
  const images: MvValuationAccountingImage[] = [];
  const placed = new Set<string>();
  for (const image of current) {
    if (!options.replaced(image)) {
      images.push(image);
      continue;
    }
    const owner = assetReportImageOwners(image, options.replaceAssetIds)[0];
    if (owner && !placed.has(owner)) {
      placed.add(owner);
      images.push(...(byAsset.get(owner) ?? []));
    }
  }
  for (const id of options.replaceAssetIds) {
    if (!placed.has(id)) images.push(...(byAsset.get(id) ?? []));
  }
  return images;
}

type ValuationSheet<I> = { approach: (typeof MV_VALUATION_ACCOUNTING_APPROACHES)[number]; image: I };

/**
 * صفحات «حسابات القيمة» في قالب النظام: مجمّعة حسب الأسلوب بالترتيب الثابت كما كانت، إلا أن الصور المولّدة
 * بالترتيب المختار (‎assetValuationOrder‎) تأخذ أماكن الصور المولّدة بترتيبها المخزّن. صور المستخدم في أماكنها،
 * والصور المولّدة قبل هذا الاختيار تبقى بالترتيب الثابت حتى تُنشأ من جديد.
 */
export function valuationSheetsInReportOrder<I extends MvValuationAccountingImage>(images: I[]): Array<ValuationSheet<I>> {
  const fixed = MV_VALUATION_ACCOUNTING_APPROACHES.flatMap((approach) =>
    images.filter((image) => image.approachId === approach.id).map((image) => ({ approach, image })),
  );
  const generated = new Map(fixed.filter((sheet) => isAssetReportImage(sheet.image)).map((sheet) => [sheet.image, sheet] as const));
  if (!generated.size || [...generated.keys()].some((image) => !image.assetValuationOrder)) return fixed;
  const stored = images.map((image) => generated.get(image)).filter((sheet): sheet is ValuationSheet<I> => sheet != null);
  let next = 0;
  return fixed.map((sheet) => (generated.has(sheet.image) ? stored[next++]! : sheet));
}
