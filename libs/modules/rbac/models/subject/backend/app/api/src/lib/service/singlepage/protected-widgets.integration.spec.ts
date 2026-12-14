import { randomUUID } from "node:crypto";
import { privatePublicationArticleVariant } from "@sps/blog/models/article/sdk/model";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as Widget } from "@sps/website-builder/models/widget/backend/repository/database";
import { KV_PROVIDER } from "@sps/shared-utils";
import { eq, sql } from "drizzle-orm";
import { createService } from "../../bootstrap";

const doc = JSON.stringify({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "Private notes" }] },
  ],
});

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) {
    kv.client.disconnect();
  }
});

it("finds attached and detached protected Widgets, edits by Widget id, and preserves their visibility and placement", async () => {
  const subject = createService(createAppAssembly());
  const protectedWidgets = subject.protectedWidgets;
  const widgetService = subject.modules.websiteBuilder.widget;
  const placements = subject.modules.blog.articlesToWebsiteBuilderModuleWidgets;
  const database = getDrizzle({});
  const label = randomUUID();
  const rollback = new Error("Rollback protected Widget fixtures");

  await expect(
    withConsistencyTransaction(database, async () => {
      const article = await subject.modules.blog.article.create({
        data: { variant: privatePublicationArticleVariant },
      });
      const attached = await placements.createPrivateTextWidget({
        articleId: article.id,
        orderIndex: 2,
        title: { en: `${label}% author` },
        description: { en: doc },
      });
      const detached = await widgetService.createProtectedText({
        title: { ru: `${label}% detached` },
        description: { en: doc },
      });
      await widgetService.createProtectedText({
        title: { en: `${label} ordinary match` },
        description: { en: doc },
      });
      const publicWidget = await widgetService.create({
        data: { title: { en: `${label}% public` } },
      });
      await consistencyContext
        .getStore()!
        .database!.update(Widget)
        .set({ updatedAt: sql`timestamp '2026-01-02 03:04:05.123456'` })
        .where(eq(Widget.id, attached.widget.id));

      const page = await protectedWidgets.list({
        search: `${label.toUpperCase()}%`,
        limit: 1,
      });
      expect(page.total).toBe(2);
      expect(page.items.map(({ id }) => id)).toEqual([detached.id]);
      expect(
        await protectedWidgets.list({ search: `${label}%`, offset: 2 }),
      ).toEqual({ items: [], total: 2 });
      expect(
        (await protectedWidgets.list({ search: attached.widget.id })).items.map(
          ({ id }) => id,
        ),
      ).toEqual([attached.widget.id]);
      expect(await protectedWidgets.detail(detached.id)).toMatchObject({
        placements: [],
      });
      await expect(protectedWidgets.detail(publicWidget.id)).rejects.toThrow(
        "Not Found error",
      );

      const current = await protectedWidgets.detail(attached.widget.id);
      expect(current.updatedAt).toBe("2026-01-02T03:04:05.123Z");
      expect(current.placements).toEqual([
        { id: attached.placement.id, articleId: article.id, orderIndex: 2 },
      ]);
      await expect(
        protectedWidgets.update(current.id, {
          title: {},
          description: { en: doc },
          expectedUpdatedAt: current.updatedAt,
        }),
      ).rejects.toThrow();
      expect((await protectedWidgets.detail(current.id)).updatedAt).toBe(
        current.updatedAt,
      );

      const writes = await Promise.allSettled(
        ["First", "Second"].map((title) =>
          protectedWidgets.update(current.id, {
            title: { en: title },
            description: { en: doc },
            expectedUpdatedAt: current.updatedAt,
          }),
        ),
      );
      expect(writes.map(({ status }) => status).sort()).toEqual([
        "fulfilled",
        "rejected",
      ]);
      expect(writes.find(({ status }) => status === "rejected")).toMatchObject({
        reason: { message: expect.stringContaining("Conflict error") },
      });
      const saved = await protectedWidgets.detail(current.id);
      expect(saved.updatedAt).not.toBe(current.updatedAt);
      expect(saved.placements).toEqual(current.placements);
      expect(await widgetService.findById({ id: current.id })).toBeUndefined();
      expect(
        await placements.findById({ id: attached.placement.id }),
      ).toBeUndefined();

      await placements.removePrivatePlacements(article.id, [
        attached.placement.id,
      ]);
      expect(await protectedWidgets.detail(current.id)).toMatchObject({
        placements: [],
      });
      const editedDetached = await protectedWidgets.update(current.id, {
        title: { en: "Detached notes" },
        description: { en: doc },
        expectedUpdatedAt: saved.updatedAt,
      });
      expect(editedDetached).toMatchObject({
        id: current.id,
        title: { en: "Detached notes" },
        placements: [],
      });
      throw rollback;
    }),
  ).rejects.toBe(rollback);
});
