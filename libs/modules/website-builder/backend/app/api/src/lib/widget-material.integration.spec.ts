/**
 * BDD Suite: Widget material replacement.
 * Given: an article widget with linked material records and placements.
 * When: the author replaces the material.
 * Then: each owned record and link gets an access path, and shared material blocks replacement.
 */
import { randomUUID } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { PgTableWithColumns } from "drizzle-orm/pg-core";
import {
  configureRecordAccess,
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

import { route as widgetsToFilesRoute } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import type { IWidgetMaterial } from "@sps/website-builder/models/widget/sdk/model";
import { Table as WidgetSlider } from "@sps/website-builder/relations/widgets-to-sliders/backend/repository/database";
import { Table as SliderSlide } from "@sps/website-builder/relations/sliders-to-slides/backend/repository/database";
import { createServices } from "./services";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
});

it("lists every material record and relation for exact access and replaces only the owned graph", async () => {
  const assembly = createAppAssembly();
  configureRecordAccess(
    {
      visibility: async () => () => undefined,
    },
    assembly,
  );
  const db = getDrizzle({});
  const services = createServices(assembly);
  const abort = new Error("Roll back widget material fixtures");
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
          variant: "publication-protected",
          privateDigest: "a".repeat(64),
        },
        { id: publicFileId, file: `/${publicFileId}.png`, slug: publicFileId },
      ]);
      const button = {
        title: { en: "Private button" },
        url: "/checkout",
        fileStorageModuleFileId: fileId,
      };
      const materials: IWidgetMaterial[] = [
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
        {
          kind: "media",
          items: [
            {
              fileStorageModuleFileId: fileId,
              description: { en: "First photo" },
            },
          ],
        },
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
      const paths: string[] = [];
      const expected: string[] = [];
      for (const material of materials) {
        const widget = await services.widget.createArticleWidget({
          title: { en: `Protected ${material.kind}` },
        });
        widgets.push(widget.id);
        await expect(
          services.widget.findById({ id: widget.id }),
        ).resolves.toMatchObject({
          id: widget.id,
          title: widget.title,
        });
        await services.widget.replaceWidgetMaterial(widget.id, material);
        const saved = await services.widget.widgetMaterial(widget.id);
        const widgetPaths = await services.widget.widgetRecordPaths(widget.id);
        if (material.kind === "media") {
          const relationId = saved?.items[0].relationId;
          expect(widgetPaths).toContain(widgetsToFilesRoute + "/" + relationId);
          expect(saved).toEqual({
            kind: "media",
            items: [{ ...material.items[0], relationId }],
          });
        } else {
          expect(saved).toEqual(material);
        }
        expect(widgetPaths.length).toBeGreaterThan(0);
        paths.push(...widgetPaths);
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
              eq(Table.variant, "publication-private"),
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
        await expect(repository.find(query)).resolves.toHaveLength(
          created.length,
        );
        await expect(repository.count(query)).resolves.toBe(created.length);
        await expect(
          repository.findFirstByField("id", created[0].id),
        ).resolves.toMatchObject({ id: created[0].id });
        for (const { id } of created) {
          expected.push(
            `${repository.configuration.repository.recordRoute}/${id}`,
          );
        }
      }
      expect(paths.sort()).toEqual(expected.sort());
      expect(new Set(paths).size).toBe(paths.length);
      expect(paths.some((path) => path.endsWith(fileId))).toBe(false);

      const publicWidget = await services.widget.create({
        data: { title: { en: "Public parent" } },
      });
      const publicSlide = await services.slide.create({
        data: { title: { en: "Public slide" } },
      });
      await expect(
        services.slide.findById({ id: publicSlide.id }),
      ).resolves.toMatchObject({ title: { en: "Public slide" } });
      await services.widget.update({
        id: widgets[0],
        data: { variant: "default" },
      });
      await expect(services.widget.widgetMaterial(widgets[0])).resolves.toEqual(
        materials[0],
      );
      await expect(
        services.widget.replaceWidgetMaterial(widgets[0], {
          kind: "media",
          items: [{ fileStorageModuleFileId: publicFileId }],
        }),
      ).rejects.toThrow("invalid association");
      await expect(services.widget.widgetMaterial(widgets[0])).resolves.toEqual(
        materials[0],
      );

      const [feature] = await services.widgetsToFeatures.find({
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widgets[1] }],
          },
        },
      });
      const sharedFeature = await services.widgetsToFeatures.create({
        data: { widgetId: publicWidget.id, featureId: feature.featureId },
      });
      await expect(
        services.widget.widgetRecordPaths(widgets[1]),
      ).rejects.toThrow("invalid association");
      const hidden = await services.widgetsToFeatures.delete({
        id: sharedFeature.id,
      });
      await expect(
        services.widget.replaceWidgetMaterial(widgets[1], null),
      ).rejects.toThrow("invalid association");
      await services.widgetsToFeatures.destroy({
        id: sharedFeature.id,
        deletedAt: hidden.deletedAt!.toISOString(),
        confirm: true,
      });

      const [slider] = await transaction
        .select()
        .from(WidgetSlider)
        .where(eq(WidgetSlider.widgetId, widgets[0]));
      const alias = await services.widgetsToSliders.create({
        data: { widgetId: publicWidget.id, sliderId: slider.sliderId },
      });
      await expect(
        services.widgetsToSliders.findById({ id: alias.id }),
      ).resolves.toMatchObject({ id: alias.id });
      await expect(services.widget.widgetMaterial(widgets[0])).rejects.toThrow(
        "invalid association",
      );
      await expect(
        services.widget.replaceWidgetMaterial(widgets[0], null),
      ).rejects.toThrow("invalid association");
      await transaction
        .delete(WidgetSlider)
        .where(eq(WidgetSlider.id, alias.id));

      const [foreignLink] = await transaction
        .insert(SliderSlide)
        .values({
          variant: "publication-private",
          sliderId: slider.sliderId,
          slideId: publicSlide.id,
        })
        .returning();
      await expect(services.widget.widgetMaterial(widgets[0])).rejects.toThrow(
        "invalid association",
      );
      await transaction
        .delete(SliderSlide)
        .where(eq(SliderSlide.id, foreignLink.id));
      await expect(services.widget.widgetMaterial(widgets[0])).resolves.toEqual(
        materials[0],
      );

      await services.widget.replaceWidgetMaterial(widgets[0], materials[4]);
      await expect(services.widget.widgetMaterial(widgets[0])).resolves.toEqual(
        materials[4],
      );
      const replacement = await services.widget.widgetRecordPaths(widgets[0]);
      expect(replacement).toHaveLength(3);
      expect(replacement.some((path) => paths.includes(path))).toBe(false);
      for (const widgetId of widgets) {
        await services.widget.replaceWidgetMaterial(widgetId, null);
        await expect(
          services.widget.widgetRecordPaths(widgetId),
        ).resolves.toEqual([]);
        await expect(
          services.widget.widgetMaterial(widgetId),
        ).resolves.toBeUndefined();
      }
      for (const { Table } of nativeRepositories) {
        const remaining = await transaction
          .select({ id: Table.id })
          .from(Table)
          .where(
            and(
              isNull(Table.deletedAt),
              eq(Table.variant, "publication-private"),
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
