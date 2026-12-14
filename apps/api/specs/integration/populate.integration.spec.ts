import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

it("populates ordered article and relation rows for the operator and preserves private widget and file scopes", () => {
  const script = String.raw`
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import QueryString from "qs";
import { app as blog } from "@sps/blog/backend/app/api";
import { app as fileStorage } from "@sps/file-storage/backend/app/api";
import { app as websiteBuilder } from "@sps/website-builder/backend/app/api";
import {
  ExceptionFilter,
  mountApiModules,
  ParseQueryMiddleware,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle, getPostgresClient } from "@sps/shared-backend-database-config";
import { RBAC_SECRET_KEY } from "@sps/shared-utils";
import { Middleware as IsAuthorized } from "./libs/middlewares/src/lib/is-authorized";

const articlesPath = "/api/blog/articles";
const filesPath = "/api/file-storage/files";
const placementsPath = "/api/blog/articles-to-website-builder-module-widgets";
const widgetsPath = "/api/website-builder/widgets";
const operator = { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY };
const forbidden = randomUUID();
const app = new Hono();
const filter = new ExceptionFilter();
app.onError(filter.catch.bind(filter));
// Even when normal GET permission is granted, populate requires the operator.
app.use(new IsAuthorized({
  allowedRoutes: [
    { regexPath: /^\/api\/blog\/(articles|articles-to-website-builder-module-widgets)(\/populate)?$/, methods: ["GET"] },
    { regexPath: /^\/api\/file-storage\/files\/populate$/, methods: ["GET"] },
    { regexPath: /^\/api\/website-builder\/widgets\/populate$/, methods: ["GET"] },
  ],
}).init());
app.use(new ParseQueryMiddleware().init());
mountApiModules(app, { blog, "file-storage": fileStorage, "website-builder": websiteBuilder });

const db = getDrizzle({});
const rollback = new Error("Roll back populate fixtures");
const created = [];
const service = (owner, route) => {
  const entry = owner.apps.apps.find((item) => item.route === route);
  assert(entry, route);
  return entry.app.controller.service;
};
const track = (owner, row) => {
  created.push({ table: owner.repository.Table, id: row.id });
  return row;
};
const create = async (owner, route, data) => {
  const target = service(owner, route);
  return track(target, await target.create({ data }));
};
const get = (path, params, headers) =>
  app.request(path + QueryString.stringify(params, { addQueryPrefix: true }), { headers });
const read = async (path, params, headers) => {
  const response = await get(path, params, headers);
  const body = await response.text();
  assert.equal(response.status, 200, path + " returned " + body);
  assert(!body.includes(forbidden), path + " returned protected content");
  const { data } = JSON.parse(body);
  assert(Array.isArray(data), path + " must return data rows");
  return data;
};
const whereEqual = (column, value) => ({
  filters: { and: [{ column, method: "eq", value }] },
});
const assertRow = (actual, expected) => {
  const fields = Object.fromEntries(Object.keys(expected).map((key) => [key, actual[key]]));
  assert.deepEqual(fields, JSON.parse(JSON.stringify(expected)));
};
const ids = (rows) => rows.map(({ id }) => id);

try {
  await assert.rejects(withConsistencyTransaction(db, async () => {
    const slug = "populate-" + randomUUID();
    const createArticle = (suffix) => create(blog, "/articles", { slug: slug + suffix });
    const first = await createArticle("-a");
    const article = await createArticle("-b");
    const last = await createArticle("-c");
    await createArticle("-bb");
    const widget = await create(websiteBuilder, "/widgets", {
      slug,
      variant: "content-default",
      title: { en: "Featured images" },
    });
    const slider = await create(websiteBuilder, "/sliders", { slug });
    const slide = await create(websiteBuilder, "/slides", { slug });
    const publicFile = await create(fileStorage, "/files", { file: "/" + slug + ".png" });
    const files = service(fileStorage, "/files");
    const privateFile = track(files, await files.createPrivateFile(
      new File(["Protected attachment"], forbidden + ".txt"),
    ));
    const legacyReceipt = await create(fileStorage, "/files", {
      file: "/receipt-" + forbidden + ".pdf",
      adminTitle: "Ecommerce Module | Order " + randomUUID() + " | Receipt",
    });
    const attachFile = (file, orderIndex) => create(websiteBuilder, "/slides-to-file-storage-module-files", {
      slideId: slide.id,
      fileStorageModuleFileId: file.id,
      orderIndex,
    });
    await attachFile(privateFile, 0);
    await attachFile(legacyReceipt, 1);
    const publicAttachment = await attachFile(publicFile, 2);
    const slidePlacement = await create(websiteBuilder, "/sliders-to-slides", {
      sliderId: slider.id,
      slideId: slide.id,
      orderIndex: 5,
    });
    const sliderPlacement = await create(websiteBuilder, "/widgets-to-sliders", {
      widgetId: widget.id,
      sliderId: slider.id,
      orderIndex: 10,
    });
    const placementRoute = "/articles-to-website-builder-module-widgets";
    const placeWidget = (orderIndex, className) => create(blog, placementRoute, {
      articleId: article.id,
      websiteBuilderModuleWidgetId: widget.id,
      orderIndex,
      className,
    });
    const secondPlacement = await placeWidget(40, "second-placement");
    const firstPlacement = await placeWidget(10, "first-placement");
    const placementService = service(blog, placementRoute);
    const secret = await placementService.createPrivateTextWidget({
      articleId: article.id,
      orderIndex: 20,
      title: { en: forbidden },
      description: { en: JSON.stringify({ type: "doc", content: [{
        type: "paragraph", content: [{ type: "text", text: forbidden }],
      }] }) },
    });
    track(service(websiteBuilder, "/widgets"), secret.widget);
    track(placementService, secret.placement);

    const params = {
      filters: { and: [{ column: "id", method: "inArray", value: ids([first, article, last]) }] },
      orderBy: { and: [{ column: "slug", method: "desc" }] },
      offset: 1,
      limit: 1,
    };
    const articlePopulate = articlesPath + "/populate";
    const filePopulate = filesPath + "/populate";
    const placementPopulate = placementsPath + "/populate";
    const widgetPopulate = widgetsPath + "/populate";
    const fileQuery = {
      filters: { and: [{ column: "id", method: "inArray", value: ids([privateFile, legacyReceipt, publicFile]) }] },
    };
    const placementQuery = whereEqual("articleId", article.id);
    const widgetQuery = whereEqual("id", secret.widget.id);

    const assertPlacement = (row, placement) => {
      assertRow(row, placement);
      const child = row.websiteBuilderModuleWidget;
      assertRow(child, widget);
      assert.deepEqual(ids(child.widgetsToSliders), [sliderPlacement.id]);
      const [linkedSlider] = child.widgetsToSliders;
      assertRow(linkedSlider, sliderPlacement);
      assertRow(linkedSlider.slider, slider);
      assert.deepEqual(ids(linkedSlider.slider.slidersToSlides), [slidePlacement.id]);
      const [linkedSlide] = linkedSlider.slider.slidersToSlides;
      assertRow(linkedSlide, slidePlacement);
      assertRow(linkedSlide.slide, slide);
      const attachments = linkedSlide.slide.slidesToFileStorageModuleFiles;
      assert.deepEqual(ids(attachments), [publicAttachment.id]);
      assertRow(attachments[0], publicAttachment);
      assertRow(attachments[0].fileStorageModuleFile, publicFile);
    };

    const directFiles = await read(filePopulate, fileQuery, operator);
    assert.deepEqual(ids(directFiles), [publicFile.id]);
    assertRow(directFiles[0], publicFile);

    const populated = await read(articlePopulate, params, operator);
    assert.deepEqual(ids(populated), [article.id]);
    assertRow(populated[0], article);
    const nestedPlacements = populated[0].articlesToWebsiteBuilderModuleWidgets;
    assert.deepEqual(ids(nestedPlacements), [firstPlacement.id, secondPlacement.id]);
    assertPlacement(nestedPlacements[0], firstPlacement);
    assertPlacement(nestedPlacements[1], secondPlacement);

    const direct = await read(placementPopulate, whereEqual("id", secondPlacement.id), operator);
    assert.deepEqual(ids(direct), [secondPlacement.id]);
    assertPlacement(direct[0], secondPlacement);
    assert.deepEqual(await read(placementPopulate, whereEqual("id", secret.placement.id), operator), []);
    assert.deepEqual(await read(widgetPopulate, widgetQuery, operator), []);

    for (const [path, query] of [
      [articlePopulate, params],
      [filePopulate, fileQuery],
      [placementPopulate, placementQuery],
      [widgetPopulate, widgetQuery],
    ]) {
      for (const headers of [{}, { "X-RBAC-SECRET-KEY": "incorrect-operator" }]) {
        const response = await get(path, query, headers);
        const body = await response.text();
        assert.equal(response.status, 403, path + " returned " + body);
        assert(!body.includes(forbidden));
      }
    }

    const plainArticles = await read(articlesPath, params);
    assert.deepEqual(plainArticles, JSON.parse(JSON.stringify([article])));
    const plainPlacements = await read(placementsPath, {
      ...placementQuery,
      orderBy: { and: [{ column: "orderIndex", method: "asc" }] },
    });
    assert.deepEqual(plainPlacements, JSON.parse(JSON.stringify([firstPlacement, secondPlacement])));
    throw rollback;
  }), (error) => error === rollback);
} finally {
  try {
    for (const { table, id } of created) {
      const rows = await db.select({ id: table.id }).from(table).where(eq(table.id, id));
      assert.deepEqual(rows, [], "Fixture persisted after rollback: " + id);
    }
  } finally {
    await getPostgresClient().end({ timeout: 1 });
  }
}
console.log("Populate fixtures rolled back");
`;

  const result = spawnSync(
    "bun",
    [
      "--tsconfig-override",
      "tsconfig.base.json",
      "--env-file=apps/api/.env",
      "--eval",
      script,
    ],
    {
      cwd: resolve(__dirname, "../../../.."),
      encoding: "utf8",
      timeout: 60000,
      maxBuffer: 1024 * 1024,
      env: {
        ...process.env,
        RBAC_SECRET_KEY: "populate-integration-operator",
        BUG_SERVICE_TELEGRAM_BOT_TOKEN: "",
        BUG_SERVICE_TELEGRAM_CHAT_ID: "",
        BUG_SERVICE_PROJECT: "",
      },
    },
  );
  if (result.status !== 0) {
    throw new Error(
      (result.stderr || result.stdout || String(result.error)).slice(-12000),
    );
  }
  expect(result.stdout).toContain("Populate fixtures rolled back");
}, 65000);
