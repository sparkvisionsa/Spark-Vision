import assert from "node:assert/strict";
import { readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build } from "esbuild";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = path.join(
  repoRoot,
  "src/components/workspace/workspace-sections/machine-valuation/mv-asset-report-image-render.ts",
);

test("combined report images are table-focused, configurable, and paginate market/cost details", async () => {
  const bundle = path.join(os.tmpdir(), `spark-vision-report-image-${process.pid}-${Date.now()}.js`);
  await build({
    entryPoints: [entry],
    outfile: bundle,
    bundle: true,
    format: "iife",
    globalName: "ReportRender",
    platform: "browser",
    target: "es2022",
  });

  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.setContent("<!doctype html><html><body></body></html>");
    // tsx adds this harmless function-name helper to serialized evaluate callbacks.
    await page.addScriptTag({ content: "globalThis.__name = (fn) => fn;" });
    await page.addScriptTag({ path: bundle });
    const result = await page.evaluate(async () => {
      const api = (window as unknown as { ReportRender: typeof import("../src/components/workspace/workspace-sections/machine-valuation/mv-asset-report-image-render") }).ReportRender;
      const makeAsset = (id: string, name: string, comparisons: number) => ({
        id,
        name,
        folder: `مجلد ${id}`,
        category: "معدات",
        atype: "آلة صناعية",
        desc: `وصف ${name}`,
        notes: `ملاحظات ${name}`,
        method: "market" as const,
        done: true,
        complete: true,
        dirty: false,
        useF: false,
        round: true,
        spec: [
          { id: "model", label: "الموديل", kind: "text", value: `M-${id}` },
          { id: "year", label: "السنة", kind: "year", value: "2024" },
        ],
        market: {
          cols: [{ id: "condition", label: "الحالة", pct: true, pctLabel: "تعديل الحالة" }],
          subject: { condition: "جيدة" },
          rows: Array.from({ length: comparisons }, (_, index) => ({
            n: index + 1,
            adopted: index === 0,
            desc: `مقارنة ${index + 1} لـ ${name}`,
            price: 100_000 + index * 10_000,
            bid: 95_000 + index * 10_000,
            basis: "price" as const,
            f: { condition: { v: "جيدة", k: index % 2 === 0 ? 5 : -5 } },
            sum: 0,
            after: 100_000 + index * 10_000,
            src: "مصدر اختباري",
            url: "https://example.com",
          })),
          avg: 105_000,
          adopted: 100_000,
          opinion: { base: 100_000, factor: null, unit: 100_000, qty: 2, total: 200_000 },
        },
        cost: {
          has: false,
          cols: [],
          opinion: { base: null, factor: null, unit: null, qty: 2, total: null },
        },
      });
      const costAsset = {
        ...makeAsset("C", "الأصل الثالث", 0),
        method: "cost" as const,
        cost: {
          has: true,
          cols: Array.from({ length: 240 }, (_, index) => ({
            id: `cost-${index}`,
            label: `بند التكلفة ${index + 1}`,
            v: 10_000 + index,
            f: "money" as const,
            group: index % 5 === 0 ? "مجموعة" : null,
            manual: false,
            lock: false,
          })),
          opinion: { base: 500_000, factor: null, unit: 500_000, qty: 1, total: 500_000 },
        },
      };
      const assets = [makeAsset("A", "الأصل الأول", 40), makeAsset("B", "الأصل الثاني", 1), costAsset];
      const model = {
        assets,
        currency: "ريال",
        headers: {
          n: "#",
          adopt: "معتمد",
          desc: "الوصف",
          price: "السعر المطلوب",
          bid: "السوم",
          sum: "مجموع المعاملات",
          after: "القيمة بعد التسويات",
          src: "المصدر",
          url: "الرابط",
          f: "التصفية %",
          opr: "رأي قيمة الوحدة",
          tot: "رأي القيمة النهائية",
        },
        show: { desc: true, price: true, bid: true, src: true, url: false, opr: true, tot: true },
      };
      const options = api.defaultReportImageOptions(model);
      const defaultPageLayout = [options.orientation, options.textSize];
      options.mode = "combined";
      options.orientation = "landscape";
      const host = api.createMeasureHost();
      const images = api.buildAggregateReportImages(
        assets,
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial", words: (value: number) => String(value) },
        options,
        host,
      );
      const assetImage = images.find((image) => image.kind === "assets")!;
      const marketImages = images.filter((image) => image.kind === "comparisons");
      const firstAssetMarketImages = marketImages.filter((image) => image.assetIds.includes("A"));
      const costImages = images.filter((image) => image.kind === "cost");
      const summaryHeaders = Array.from(assetImage.el.querySelectorAll("table.all th")).map((node) => node.textContent);
      const optional = { ...options, show: { ...options.show, photo: true, folder: true, category: true, assetType: true, table: false } };
      const optionalHost = api.createMeasureHost();
      const photo = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='10'%3E%3Crect width='10' height='10' fill='navy'/%3E%3C/svg%3E";
      const optionalSummary = api.buildAggregateReportImages(
        assets,
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial" },
        optional,
        optionalHost,
        { A: photo, B: photo, C: photo },
      )
        .find((image) => image.kind === "assets")!;
      const optionalHeaders = Array.from(optionalSummary.el.querySelectorAll("table.all th")).map((node) => node.textContent);
      const hiddenRowsOptions = {
        ...options,
        blackAdjustments: true,
        show: { ...options.show, assetReference: false, subjectRow: false, adoptedMark: true },
      };
      const hiddenRowsHost = api.createMeasureHost();
      const hiddenRowsImages = api.buildAggregateReportImages(
        [assets[1]!],
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial" },
        hiddenRowsOptions,
        hiddenRowsHost,
      );
      const hiddenRowsComparison = hiddenRowsImages.find((image) => image.kind === "comparisons")!;
      const controlledHost = api.createMeasureHost();
      const controlledSummary = api.buildAggregateReportImages(
        [assets[1]!],
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial" },
        { ...options, tableScale: 70, tableWidthPercent: 80, columnSizing: "content", containCellValues: true, show: { ...options.show, table: false } },
        controlledHost,
      ).find((image) => image.kind === "assets")!;
      const wideSpecAsset = {
        ...assets[1]!,
        spec: Array.from({ length: 14 }, (_, index) => ({
          id: `spec-${index}`,
          label: `مواصفة ${index + 1}`,
          kind: "text" as const,
          value: `قيمة ${index + 1}`,
        })),
      };
      const wideSpecOptions = {
        ...options,
        columnSizing: "balanced" as const,
        show: { ...options.show, table: false, spec: true, assetReference: true },
      };
      const wideSpecHost = api.createMeasureHost();
      const wideSpecPages = api.buildAssetPages(
        wideSpecAsset,
        "market",
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial" },
        wideSpecOptions,
        wideSpecHost,
      );
      const wideSpecPage = wideSpecPages[0]!.el;
      const perAssetOptions = api.defaultReportImageOptions(model);
      perAssetOptions.mode = "perAsset";
      perAssetOptions.orientation = "landscape";
      const perAssetHost = api.createMeasureHost();
      const perAssetPages = api.buildAssetPages(
        assets[0]!,
        "market",
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial", words: (value: number) => String(value) },
        perAssetOptions,
        perAssetHost,
      );
      const firstPerAsset = perAssetPages[0]!.el;
      const opinion = firstPerAsset.querySelector(".opinion-top")!;
      const table = firstPerAsset.querySelector("table.cmp")!;
      const wordsHost = api.createMeasureHost();
      const wordsPages = api.buildAssetPages(
        assets[0]!,
        "market",
        { model, dir: "rtl", L: (ar: string) => ar, fontFamily: "Arial", words: () => "مائتا ألف ريال" },
        { ...perAssetOptions, show: { ...perAssetOptions.show, words: true, table: false, spec: false } },
        wordsHost,
      );
      const blobs = await Promise.all(images.map((image) => api.pageToPngBlob(image.el, null, 1)));
      const output = {
        imageCount: images.length,
        defaultPageLayout,
        defaultBlackAdjustments: options.blackAdjustments,
        defaultAdoptedMark: options.show.adoptedMark,
        defaultWords: options.show.words,
        tableControls: [options.containCellValues, options.columnSizing, options.tableScale, options.tableWidthPercent],
        appliedTableControls: {
          scale: controlledSummary.el.style.getPropertyValue("--rp-table-scale"),
          width: controlledSummary.el.style.getPropertyValue("--rp-table-width"),
          contentColumns: controlledSummary.el.classList.contains("columns-content"),
          contained: controlledSummary.el.classList.contains("contain-values"),
        },
        defaultFlags: [options.show.photo, options.show.folder, options.show.category, options.show.assetType],
        assetRows: assetImage.el.querySelectorAll("table.all tbody tr").length,
        assetPhotos: assetImage.el.querySelectorAll("img").length,
        summaryHeaders,
        optionalHeaders,
        optionalPhotos: optionalSummary.el.querySelectorAll("img.aph").length,
        marketPageCount: firstAssetMarketImages.length,
        marketDeclaredCounts: firstAssetMarketImages.map((image) => image.count),
        costPageCount: costImages.length,
        costDeclaredCounts: costImages.map((image) => image.count),
        comparisonRows: marketImages.reduce((sum, image) => sum + image.el.querySelectorAll("table.cmp tbody tr:not(.sub)").length, 0),
        subjectRows: marketImages.reduce((sum, image) => sum + image.el.querySelectorAll("table.cmp tbody tr.sub").length, 0),
        assetDataTables: marketImages.reduce((sum, image) => sum + image.el.querySelectorAll("table.band").length, 0),
        assetDataHeaders: Array.from(firstAssetMarketImages[0]!.el.querySelectorAll("table.band:first-of-type thead th")).map((node) => node.textContent),
        assetDataValues: Array.from(firstAssetMarketImages[0]!.el.querySelectorAll("table.band:first-of-type tbody td")).map((node) => node.textContent),
        adjustmentColors: marketImages.flatMap((image) =>
          Array.from(image.el.querySelectorAll<HTMLElement>(".cmp .k")).map((node) => getComputedStyle(node).color),
        ),
        blackAdjustmentColors: Array.from(hiddenRowsComparison.el.querySelectorAll<HTMLElement>(".cmp .k")).map(
          (node) => getComputedStyle(node).color,
        ),
        defaultAdoptedMarks: marketImages.reduce((sum, image) => sum + image.el.querySelectorAll(".cmp .ok,.cmp tr.adp").length, 0),
        summaryHeadings: Array.from(assetImage.el.querySelectorAll("h2")).map((node) => node.textContent),
        summaryChrome: assetImage.el.querySelectorAll(".hd,.ft,.kick,.chips,.asset-ref,.op,.wd,.nt,.sm").length,
        detailHeadings: images
          .filter((image) => image.kind !== "assets")
          .flatMap((image) => Array.from(image.el.querySelectorAll("h2")).map((node) => node.textContent)),
        detailChrome: images
          .filter((image) => image.kind !== "assets")
          .reduce((sum, image) => sum + image.el.querySelectorAll(".hd,.ft,.kick,.chips,.op,.wd,.nt,.sm").length, 0),
        hiddenRows: {
          assetReferences: hiddenRowsComparison.el.querySelectorAll("table.band").length,
          subjectRows: hiddenRowsComparison.el.querySelectorAll("table.cmp tbody tr.sub").length,
          comparisonRows: hiddenRowsComparison.el.querySelectorAll("table.cmp tbody tr:not(.sub)").length,
          adoptedChecks: hiddenRowsComparison.el.querySelectorAll(".cmp .ok").length,
          adoptedRows: hiddenRowsComparison.el.querySelectorAll(".cmp tr.adp").length,
        },
        wideLandscapeSpec: {
          tables: wideSpecPage.querySelectorAll("table.spec-data.landscape-single").length,
          headerCells: wideSpecPage.querySelectorAll("table.spec-data thead th").length,
          valueCells: wideSpecPage.querySelectorAll("table.spec-data tbody td").length,
          fontSizes: Array.from(wideSpecPage.querySelectorAll<HTMLElement>("table.spec-data th,table.spec-data td")).map(
            (node) => getComputedStyle(node).fontSize,
          ),
        },
        heights: images.map((image) => image.el.offsetHeight),
        widths: images.map((image) => image.el.offsetWidth),
        orientations: images.map((image) => image.orientation),
        blobSizes: blobs.map((blob) => blob.size),
        horizontalOverflows: images.map((image) => Math.max(0, image.el.scrollWidth - image.el.clientWidth)),
        perAsset: {
          pages: perAssetPages.length,
          summaryCards: perAssetHost.querySelectorAll(".sm").length,
          firstOpinionCards: opinion.querySelectorAll(".ob").length,
          laterOpinionCards: perAssetPages.slice(1).reduce((sum, item) => sum + item.el.querySelectorAll(".opinion-top").length, 0),
          opinionBeforeTable: Boolean(opinion.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING),
          opinionHeadingDisplay: getComputedStyle(opinion.querySelector("h2")!).display,
          paddingTop: getComputedStyle(firstPerAsset).paddingTop,
          pagePadding: perAssetOptions.pagePadding,
          text: opinion.textContent,
          wordRows: firstPerAsset.querySelectorAll(".wd").length,
          assetDataHeaders: Array.from(firstPerAsset.querySelectorAll("table.spec-data:first-of-type th")).map(
            (node) => node.textContent,
          ),
          assetDataValues: Array.from(firstPerAsset.querySelectorAll("table.spec-data:first-of-type td")).map(
            (node) => node.textContent,
          ),
          optionalWordsText: wordsPages[0]!.el.querySelector(".wd")?.textContent,
        },
      };
      optionalHost.remove();
      hiddenRowsHost.remove();
      controlledHost.remove();
      wideSpecHost.remove();
      perAssetHost.remove();
      wordsHost.remove();
      host.remove();
      return output;
    });

    assert.ok(result.imageCount > 4);
    assert.deepEqual(result.defaultPageLayout, ["landscape", "large"]);
    assert.equal(result.defaultBlackAdjustments, false);
    assert.equal(result.defaultAdoptedMark, false);
    assert.equal(result.defaultWords, false);
    assert.deepEqual(result.tableControls, [true, "smart", 100, 100]);
    assert.deepEqual(result.appliedTableControls, { scale: "0.7", width: "80%", contentColumns: true, contained: true });
    assert.deepEqual(result.defaultFlags, [false, false, false, false]);
    assert.equal(result.assetRows, 3);
    assert.equal(result.assetPhotos, 0);
    assert.ok(!result.summaryHeaders.some((label) => ["الصورة", "المجلد", "الفئة", "نوع الأصل"].includes(label ?? "")));
    assert.ok(!result.summaryHeaders.includes("القيمة كتابةً"));
    assert.ok(["الصورة", "المجلد", "الفئة", "نوع الأصل"].every((label) => result.optionalHeaders.includes(label)));
    assert.equal(result.optionalPhotos, 3);
    assert.ok(result.marketPageCount > 1);
    assert.ok(result.marketDeclaredCounts.every((count) => count === result.marketPageCount));
    assert.ok(result.costPageCount > 1);
    assert.ok(result.costDeclaredCounts.every((count) => count === result.costPageCount));
    assert.equal(result.comparisonRows, 41);
    assert.equal(result.subjectRows, result.marketPageCount + 1);
    assert.equal(result.assetDataTables, 2);
    assert.deepEqual(result.assetDataHeaders, ["رقم الأصل", "اسم الأصل", "الموديل", "السنة"]);
    assert.deepEqual(result.assetDataValues, ["1", "الأصل الأول", "M-A", "2024"]);
    assert.ok(result.adjustmentColors.length > 0);
    assert.deepEqual([...new Set(result.adjustmentColors)], ["rgb(22, 101, 52)", "rgb(153, 27, 27)"]);
    assert.deepEqual([...new Set(result.blackAdjustmentColors)], ["rgb(0, 0, 0)"]);
    assert.equal(result.defaultAdoptedMarks, 0);
    assert.deepEqual(result.summaryHeadings, ["بيانات الأصول والنتائج المعتمدة"]);
    assert.equal(result.summaryChrome, 0);
    assert.ok(result.detailHeadings.every((label) => ["بيانات الأصل", "جدول المقارنات والتسويات", "جدول أسلوب التكلفة"].includes(label ?? "")));
    assert.equal(result.detailChrome, 0);
    assert.deepEqual(result.hiddenRows, { assetReferences: 0, subjectRows: 0, comparisonRows: 1, adoptedChecks: 1, adoptedRows: 1 });
    assert.equal(result.wideLandscapeSpec.tables, 1);
    assert.equal(result.wideLandscapeSpec.headerCells, 16);
    assert.equal(result.wideLandscapeSpec.valueCells, 16);
    assert.deepEqual([...new Set(result.wideLandscapeSpec.fontSizes)], ["8px"]);
    assert.ok(result.heights.slice(1).every((height, index) => height <= Math.round(result.widths[index + 1]! * 0.72) + 2));
    assert.ok(result.orientations.every((orientation) => orientation === "landscape"));
    assert.ok(result.blobSizes.every((size) => size > 1_000));
    assert.ok(result.horizontalOverflows.every((overflow) => overflow <= 1));
    assert.ok(result.perAsset.pages > 1);
    assert.equal(result.perAsset.summaryCards, 0);
    assert.equal(result.perAsset.firstOpinionCards, 4);
    assert.equal(result.perAsset.laterOpinionCards, 0);
    assert.equal(result.perAsset.opinionBeforeTable, true);
    assert.equal(result.perAsset.opinionHeadingDisplay, "none");
    assert.equal(result.perAsset.paddingTop, `${Math.round(result.perAsset.pagePadding * 0.875)}px`);
    assert.equal(result.perAsset.wordRows, 0);
    assert.equal(result.perAsset.assetDataHeaders[0], "رقم الأصل");
    assert.equal(result.perAsset.assetDataValues[0], "1");
    assert.equal(result.perAsset.optionalWordsText, "مائتا ألف ريال");
    assert.ok(["المقارن المعتمد بعد التسويات", "رأي قيمة الوحدة", "الكمية", "رأي القيمة النهائية"].every((label) => result.perAsset.text?.includes(label)));
  } finally {
    await browser.close();
    await rm(bundle, { force: true });
  }
});

test("asset valuation does not require adopting one valuation approach", async () => {
  const base = path.join(
    repoRoot,
    "src/components/workspace/workspace-sections/machine-valuation/asset-valuation",
  );
  const [markup, engine, buildAssets, buildEngine] = await Promise.all([
    readFile(path.join(base, "asset-valuation-markup.ts"), "utf8"),
    readFile(path.join(base, "asset-valuation-engine.js"), "utf8"),
    readFile(path.join(repoRoot, "scripts/asset-valuation/build-assets.py"), "utf8"),
    readFile(path.join(repoRoot, "scripts/asset-valuation/build-engine.py"), "utf8"),
  ]);

  assert.ok(!markup.includes('class=\\"adopt\\"'));
  assert.ok(!markup.includes('class=\\"adot\\"'));
  assert.ok(!engine.includes('querySelectorAll(".adopt")'));
  assert.ok(!engine.includes("اعتماد هذا الأسلوب للقيمة النهائية"));
  assert.ok(buildAssets.includes("لا نفرض اعتماد أسلوب واحد للقيمة النهائية"));
  assert.ok(buildEngine.includes("أزرار «اعتماد هذا الأسلوب للقيمة النهائية» أزيلت من الواجهة"));
});

test("combined report images: approach order, «رقم الأصل» from the summary, and the one-row cost table", async () => {
  const bundle = path.join(os.tmpdir(), `spark-vision-report-image-order-${process.pid}-${Date.now()}.js`);
  await build({ entryPoints: [entry], outfile: bundle, bundle: true, format: "iife", globalName: "ReportRender", platform: "browser", target: "es2022" });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
    await page.setContent("<!doctype html><html><body></body></html>");
    await page.addScriptTag({ content: "globalThis.__name = (fn) => fn;" });
    await page.addScriptTag({ path: bundle });
    const result = await page.evaluate(() => {
      const api = (window as unknown as { ReportRender: typeof import("../src/components/workspace/workspace-sections/machine-valuation/mv-asset-report-image-render") }).ReportRender;
      const base = (id: string, name: string) => ({
        id,
        name,
        folder: "",
        category: "",
        atype: "",
        desc: "",
        notes: "",
        done: true,
        complete: true,
        dirty: false,
        useF: false,
        round: true,
        spec: [{ id: "model", label: "الموديل", kind: "text", value: `M-${id}` }],
      });
      const market = (id: string, name: string, rows: number) => ({
        ...base(id, name),
        method: "market" as const,
        market: {
          cols: [{ id: "condition", label: "الحالة", pct: true, pctLabel: "تعديل الحالة" }],
          subject: { condition: "جيدة" },
          rows: Array.from({ length: rows }, (_, index) => ({
            n: index + 1,
            adopted: index === 0,
            desc: `مقارنة ${index + 1}`,
            price: 100_000,
            bid: 95_000,
            basis: "price" as const,
            f: { condition: { v: "جيدة", k: 5 } },
            sum: 0,
            after: 100_000,
            src: "مصدر",
            url: "",
          })),
          avg: 100_000,
          adopted: 100_000,
          opinion: { base: 100_000, factor: null, unit: 100_000, qty: 1, total: 100_000 },
        },
        cost: { has: false, cols: [], opinion: { base: null, factor: null, unit: null, qty: 1, total: null } },
      });
      const cost = (id: string, name: string, columns: number) => ({
        ...market(id, name, 0),
        method: "cost" as const,
        cost: {
          has: true,
          cols: Array.from({ length: columns }, (_, index) => ({
            id: `cost-${index}`,
            label: `بند ${index + 1}`,
            v: 10_000 + index,
            f: "money" as const,
            group: null,
            manual: false,
            lock: false,
          })),
          opinion: { base: 50_000, factor: null, unit: 50_000, qty: 1, total: 50_000 },
        },
      });
      // ترتيب الملخص: 1 سوق، 2 تكلفة قصيرة (كانت تنقسم)، 3 تكلفة طويلة جدًا
      const assets = [market("A", "أصل السوق", 3), cost("B", "أصل التكلفة", 10), cost("W", "أصل التكلفة الطويل", 120)];
      const model = {
        assets,
        currency: "ريال",
        headers: { n: "#", adopt: "معتمد", desc: "الوصف", price: "السعر", bid: "السوم", sum: "مجموع", after: "بعد التسويات", src: "المصدر", url: "الرابط", f: "التصفية %", opr: "رأي قيمة الوحدة", tot: "رأي القيمة النهائية" },
        show: { desc: true, price: true, bid: true, src: true, url: false, opr: true, tot: true },
      };
      const ctx = { model, dir: "rtl" as const, L: (ar: string) => ar, fontFamily: "Arial" };
      const defaults = api.defaultReportImageOptions(model);
      const options = { ...defaults, mode: "combined" as const, orientation: "landscape" as const };
      const texts = (root: Element, selector: string) => Array.from(root.querySelectorAll(selector)).map((node) => node.textContent);
      const run = (o: typeof options) => {
        const host = api.createMeasureHost();
        const images = api.buildAggregateReportImages(assets, ctx, o, host);
        host.remove();
        return images;
      };
      const costFirst = run(options);
      const marketFirst = run({ ...options, approachOrder: "marketFirst" });
      const summary = costFirst.find((image) => image.kind === "assets")!.el;
      const summaryNumber = Object.fromEntries(
        Array.from(summary.querySelectorAll("table.all tbody tr")).map((row) => [row.children[1]!.textContent, row.children[0]!.textContent]),
      );
      const comparison = costFirst.find((image) => image.kind === "comparisons")!.el;
      const ownerPage = (images: typeof costFirst, id: string) => images.find((image) => image.kind === "cost" && image.assetIds.includes(id))!.el;
      const shortCost = ownerPage(costFirst, "B");
      const longCost = ownerPage(costFirst, "W");
      const withData = ownerPage(run({ ...options, show: { ...options.show, costAssetData: true } }), "B");
      const free = ownerPage(run({ ...options, containCellValues: false }), "B");
      const smaller = ownerPage(run({ ...options, tableScale: 70 }), "B");
      const perAssetHost = api.createMeasureHost();
      const perAsset = api.buildAssetPages(assets[1]!, "cost", ctx, { ...defaults, mode: "perAsset", orientation: "landscape" }, perAssetHost)[0]!.el;
      perAssetHost.remove();
      return {
        defaults: [defaults.approachOrder, defaults.show.costAssetData],
        costFirstKinds: costFirst.map((image) => `${image.kind}:${image.assetIds.join(",")}`),
        marketFirstKinds: marketFirst.map((image) => `${image.kind}:${image.assetIds.join(",")}`),
        summaryHeaders: texts(summary, "table.all thead th").slice(0, 2),
        summaryNumber,
        comparison: {
          firstHeader: comparison.querySelector("table.cmp thead th")?.textContent,
          number: comparison.querySelector("table.cmp td.ano")?.textContent,
          numberCells: comparison.querySelectorAll("table.cmp td.ano").length,
          rowSpan: comparison.querySelector<HTMLTableCellElement>("table.cmp td.ano")?.rowSpan,
          rows: comparison.querySelectorAll("table.cmp tbody tr").length,
        },
        shortCost: {
          single: shortCost.querySelectorAll("table.cost-single").length,
          headers: texts(shortCost, "table.cost-single thead th"),
          firstValue: shortCost.querySelector("table.cost-single tbody td")?.textContent,
          font: Number(shortCost.querySelector<HTMLElement>("table.cost-single")?.dataset.font),
          assetData: shortCost.querySelectorAll("table.spec-data").length,
          overflow: Math.max(0, shortCost.scrollWidth - shortCost.clientWidth),
        },
        longCost: {
          single: longCost.querySelectorAll("table.cost-single").length,
          bands: longCost.querySelectorAll("table.cost-data").length,
          side: texts(longCost, ".ano-col .ano-h, .ano-col .ano-v"),
        },
        withData: {
          headers: texts(withData, "table.spec-data thead th").slice(0, 2),
          values: texts(withData, "table.spec-data tbody td").slice(0, 2),
        },
        free: {
          single: free.querySelectorAll("table.cost-single").length,
          side: texts(free, ".ano-col .ano-h, .ano-col .ano-v"),
          bands: free.querySelectorAll("table.cost-data").length,
        },
        smaller: {
          single: smaller.querySelectorAll("table.cost-single").length,
          font: Number(smaller.querySelector<HTMLElement>("table.cost-single")?.dataset.font),
        },
        perAsset: {
          numberCells: perAsset.querySelectorAll(".ano,.ano-col").length,
          costHeaders: texts(perAsset, "table.cost-data thead th"),
        },
      };
    });

    assert.deepEqual(result.defaults, ["costFirst", false]);
    // الملخص أولًا، ثم كل صور الأسلوب الأول لكل الأصول، ثم الثاني
    assert.equal(result.costFirstKinds[0], "assets:A,B,W");
    const order = (kinds: string[]) => [...new Set(kinds.slice(1).map((kind) => kind.split(":")[0]))];
    assert.deepEqual(order(result.costFirstKinds), ["cost", "comparisons"]);
    assert.deepEqual(order(result.marketFirstKinds), ["comparisons", "cost"]);
    assert.ok(result.costFirstKinds.findIndex((kind) => kind === "cost:B") < result.costFirstKinds.findIndex((kind) => kind === "cost:W"));
    assert.deepEqual(result.summaryHeaders, ["رقم الأصل", "اسم الأصل"]);
    assert.deepEqual(result.summaryNumber, { "أصل السوق": "1", "أصل التكلفة": "2", "أصل التكلفة الطويل": "3" });
    // المقارنات: أول عمود «رقم الأصل» بخلية واحدة مدمجة على كل الصفوف، ورقمها من الملخص
    assert.equal(result.comparison.firstHeader, "رقم الأصل");
    assert.equal(result.comparison.number, result.summaryNumber["أصل السوق"]);
    assert.equal(result.comparison.numberCells, 1);
    assert.equal(result.comparison.rowSpan, result.comparison.rows);
    // التكلفة مع «احتواء»: صف واحد مقروء، أوله «رقم الأصل»، وبلا بيانات أصل افتراضيًا
    assert.equal(result.shortCost.single, 1);
    assert.equal(result.shortCost.headers.length, 11);
    assert.equal(result.shortCost.headers[0], "رقم الأصل");
    assert.equal(result.shortCost.firstValue, result.summaryNumber["أصل التكلفة"]);
    assert.ok(result.shortCost.font >= 11, `font ${result.shortCost.font}`);
    assert.equal(result.shortCost.assetData, 0);
    assert.ok(result.shortCost.overflow <= 1);
    // جدول لا يصح في صف واحد: الشرائح المعتادة ورقم الأصل في عمود جانبي واحد
    assert.equal(result.longCost.single, 0);
    assert.ok(result.longCost.bands > 1);
    assert.deepEqual(result.longCost.side, ["رقم الأصل", result.summaryNumber["أصل التكلفة الطويل"]]);
    // «بيانات الأصل فوق جدول التكلفة»: رقم الأصل قبل اسم الأصل
    assert.deepEqual(result.withData.headers, ["رقم الأصل", "اسم الأصل"]);
    assert.deepEqual(result.withData.values, [result.summaryNumber["أصل التكلفة"], "أصل التكلفة"]);
    // بدون «احتواء»: الانقسام الحالي كما هو، والرقم في عمود جانبي بطول الشرائح
    assert.equal(result.free.single, 0);
    assert.ok(result.free.bands > 1);
    assert.deepEqual(result.free.side, ["رقم الأصل", result.summaryNumber["أصل التكلفة"]]);
    // «حجم الجداول» 70% مع «احتواء»: الحد نسبي للحجم، فيبقى صفًا واحدًا (خط 14 × 0.7)
    assert.equal(result.smaller.single, 1);
    assert.ok(result.smaller.font < 11 && result.smaller.font >= 11 * 0.7, `font ${result.smaller.font}`);
    // كل أصل وحده: بلا عمود «رقم الأصل» في جدول التكلفة
    assert.equal(result.perAsset.numberCells, 0);
    assert.ok(!result.perAsset.costHeaders.includes("رقم الأصل"));
  } finally {
    await browser.close();
    await rm(bundle, { force: true });
  }
});
