import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { PgTableWithColumns } from "drizzle-orm/pg-core";
import {
  createAppAssembly,
  withConsistencyTransaction,
  type DatabaseRepository,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Table as File } from "@sps/file-storage/models/file/backend/repository/database";
import { privatePublicationFileVariant } from "@sps/file-storage/models/file/sdk/model";
import {
  publicationPrivateMaterialVariant as variant,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { Table as WidgetSlider } from "@sps/website-builder/relations/widgets-to-sliders/backend/repository/database";
import { Table as SliderSlide } from "@sps/website-builder/relations/sliders-to-slides/backend/repository/database";
import { createServices } from "./services";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("stores all material branches, closes generic reads and writes, and replaces only the owned graph", async () => {
  const db = getDrizzle({});
  const services = createServices(createAppAssembly());
  const abort = new Error("Roll back publication material fixtures");
  const fileId = randomUUID();
  const publicFileId = randomUUID();
  await expect(
    withConsistencyTransaction(db, async () => {
      const transaction = services.widget.repository.db;
      await transaction.insert(File).values([
        {
          id: fileId,
          file: `private:${fileId}`,
          slug: fileId,
          variant: privatePublicationFileVariant,
          privateDigest: "a".repeat(64),
        },
        { id: publicFileId, file: `/${publicFileId}.png`, slug: publicFileId },
      ]);
      const button = {
        title: { en: "Private button" },
        url: "/checkout",
        fileStorageModuleFileId: fileId,
      };
      const materials: IPublicationMaterial[] = [
        {
          kind: "slider",
          items: [
            {
              title: { en: "First slide" },
              description: { ru: "Текст слайда" },
              url: "/slides",
              fileStorageModuleFileId: fileId,
              buttons: [button],
            },
            { title: { en: "Second slide" } },
          ],
        },
        {
          kind: "features",
          items: [
            {
              title: { en: "Private feature" },
              description: { en: "Private description" },
              fileStorageModuleFileId: fileId,
              buttons: [button],
            },
          ],
        },
        {
          kind: "buttons",
          items: [button, { title: { en: "Second button" }, url: "#next" }],
        },
        { kind: "media", items: [{ fileStorageModuleFileId: fileId }] },
        {
          kind: "logotype",
          items: [
            {
              title: { en: "Private logo" },
              url: "/brand",
              fileStorageModuleFileId: fileId,
            },
          ],
        },
      ];
      const widgets: string[] = [];
      for (const material of materials) {
        const widget = await services.widget.createProtectedText({
          title: { en: `Protected ${material.kind}` },
        });
        widgets.push(widget.id);
        await services.widget.replacePublicationMaterial(widget.id, material);
        await expect(
          services.widget.publicationMaterial(widget.id),
        ).resolves.toEqual(material);
      }

      const nativeRepositories = Object.entries(services)
        .filter(([name]) => name !== "widget")
        .map(
          ([, service]) =>
            service.repository as DatabaseRepository<PgTableWithColumns<any>>,
        );
      for (const repository of nativeRepositories) {
        const { Table } = repository;
        const created = await transaction
          .select({ id: Table.id })
          .from(Table)
          .where(
            and(
              eq(Table.variant, variant),
              sql`xmin::text = pg_current_xact_id()::text`,
            ),
          );
        expect(created.length).toBeGreaterThan(0);
        const query = {
          params: {
            filters: {
              and: [
                {
                  column: "id",
                  method: "inArray" as const,
                  value: created.map(({ id }) => id),
                },
              ],
            },
          },
        };
        await expect(repository.find(query)).resolves.toEqual([]);
        await expect(repository.count(query)).resolves.toBe(0);
        await expect(
          repository.findFirstByField("id", created[0].id),
        ).resolves.toBeUndefined();
        await expect(
          repository.updateFirstByField("id", created[0].id, {
            variant: "default",
          }),
        ).resolves.toBeUndefined();
        await expect(
          repository.deleteFirstByField("id", created[0].id),
        ).resolves.toBeUndefined();
      }

      const publicWidget = await services.widget.create({
        data: { title: { en: "Public parent" } },
      });
      const publicSlide = await services.slide.create({
        data: { title: { en: "Public slide" } },
      });
      await expect(
        services.slide.findById({ id: publicSlide.id }),
      ).resolves.toMatchObject({ title: { en: "Public slide" } });
      await expect(
        services.slide.create({ data: { variant } }),
      ).rejects.toThrow("Variant is reserved");
      await expect(
        services.slide.update({ id: publicSlide.id, data: { variant } }),
      ).rejects.toThrow("Variant is reserved");
      await expect(
        services.widget.replacePublicationMaterial(
          publicWidget.id,
          materials[0],
        ),
      ).rejects.toThrow("Protected Widget not found");
      await expect(
        services.widget.replacePublicationMaterial(widgets[0], {
          kind: "media",
          items: [{ fileStorageModuleFileId: publicFileId }],
        }),
      ).rejects.toThrow("invalid association");
      await expect(
        services.widget.publicationMaterial(widgets[0]),
      ).resolves.toEqual(materials[0]);

      const [slider] = await transaction
        .select()
        .from(WidgetSlider)
        .where(eq(WidgetSlider.widgetId, widgets[0]));
      await expect(
        services.widgetsToSliders.create({
          data: { widgetId: publicWidget.id, sliderId: slider.sliderId },
        }),
      ).rejects.toThrow("Association endpoint is unavailable");
      const [alias] = await transaction
        .insert(WidgetSlider)
        .values({ widgetId: publicWidget.id, sliderId: slider.sliderId })
        .returning();
      await expect(
        services.widgetsToSliders.findById({ id: alias.id }),
      ).resolves.toBeUndefined();
      await expect(
        services.widget.publicationMaterial(widgets[0]),
      ).rejects.toThrow("invalid association");
      await expect(
        services.widget.replacePublicationMaterial(widgets[0], null),
      ).rejects.toThrow("invalid association");
      await transaction
        .delete(WidgetSlider)
        .where(eq(WidgetSlider.id, alias.id));

      const [foreignLink] = await transaction
        .insert(SliderSlide)
        .values({ variant, sliderId: slider.sliderId, slideId: publicSlide.id })
        .returning();
      await expect(
        services.widget.publicationMaterial(widgets[0]),
      ).rejects.toThrow("invalid association");
      await transaction
        .delete(SliderSlide)
        .where(eq(SliderSlide.id, foreignLink.id));
      await expect(
        services.widget.publicationMaterial(widgets[0]),
      ).resolves.toEqual(materials[0]);

      await services.widget.replacePublicationMaterial(
        widgets[0],
        materials[4],
      );
      await expect(
        services.widget.publicationMaterial(widgets[0]),
      ).resolves.toEqual(materials[4]);
      for (const widgetId of widgets) {
        await services.widget.replacePublicationMaterial(widgetId, null);
        await expect(
          services.widget.publicationMaterial(widgetId),
        ).resolves.toBeUndefined();
      }
      for (const { Table } of nativeRepositories) {
        const remaining = await transaction
          .select({ id: Table.id })
          .from(Table)
          .where(
            and(
              eq(Table.variant, variant),
              sql`xmin::text = pg_current_xact_id()::text`,
            ),
          );
        expect(remaining).toEqual([]);
      }
      const [file] = await transaction
        .select({ id: File.id })
        .from(File)
        .where(eq(File.id, fileId));
      expect(file).toEqual({ id: fileId });
      throw abort;
    }),
  ).rejects.toBe(abort);
  const files = await db
    .select({ id: File.id })
    .from(File)
    .where(eq(File.id, fileId));
  expect(files).toEqual([]);
});
