/**
 * BDD Suite: Issue 196, editing a button on a public Host page.
 * Given two pages with separate containers that share a hero.
 * When an admin renames a button, removes its placement and deletes the hero.
 * Then both buttons survive and the shared hero disappears from both pages.
 */
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import type { factory } from "@sps/shared-frontend-server-api";
import {
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { Provider as KvProvider } from "@sps/providers-kv";
import { createAdministrator } from "../../../../../../../tools/testing/administrator-fixture";
import { KV_PROVIDER, API_SERVICE_URL } from "@sps/shared-utils";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { route as hostModulePageRoute } from "@sps/host/models/page/sdk/model";
import { api as hostModuleLayoutApi } from "@sps/host/models/layout/sdk/server";
import { route as hostModuleLayoutRoute } from "@sps/host/models/layout/sdk/model";
import { api as hostModuleWidgetApi } from "@sps/host/models/widget/sdk/server";
import { route as hostModuleWidgetRoute } from "@sps/host/models/widget/sdk/model";
import { api as hostModulePagesToLayoutsApi } from "@sps/host/relations/pages-to-layouts/sdk/server";
import { route as hostModulePagesToLayoutsRoute } from "@sps/host/relations/pages-to-layouts/sdk/model";
import { api as hostModulePagesToWidgetsApi } from "@sps/host/relations/pages-to-widgets/sdk/server";
import { route as hostModulePagesToWidgetsRoute } from "@sps/host/relations/pages-to-widgets/sdk/model";
import { api as hostModuleWidgetsToExternalWidgetsApi } from "@sps/host/relations/widgets-to-external-widgets/sdk/server";
import { route as hostModuleWidgetsToExternalWidgetsRoute } from "@sps/host/relations/widgets-to-external-widgets/sdk/model";
import { api as websiteBuilderModuleWidgetApi } from "@sps/website-builder/models/widget/sdk/server";
import { route as websiteBuilderModuleWidgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { api as websiteBuilderModuleButtonApi } from "@sps/website-builder/models/button/sdk/server";
import { route as websiteBuilderModuleButtonRoute } from "@sps/website-builder/models/button/sdk/model";
import { api as websiteBuilderModuleButtonsArrayApi } from "@sps/website-builder/models/buttons-array/sdk/server";
import { route as websiteBuilderModuleButtonsArrayRoute } from "@sps/website-builder/models/buttons-array/sdk/model";
import { api as websiteBuilderModuleWidgetsToButtonsArraysApi } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server";
import { route as websiteBuilderModuleWidgetsToButtonsArraysRoute } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/model";
import { api as websiteBuilderModuleButtonsArraysToButtonsApi } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/server";
import { route as websiteBuilderModuleButtonsArraysToButtonsRoute } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/model";
import { api as hostModuleLayoutsToWidgetsApi } from "@sps/host/relations/layouts-to-widgets/sdk/server";
import { route as hostModuleLayoutsToWidgetsRoute } from "@sps/host/relations/layouts-to-widgets/sdk/model";
import { api as crmModuleWidgetApi } from "@sps/crm/models/widget/sdk/server";
import { route as crmModuleWidgetRoute } from "@sps/crm/models/widget/sdk/model";
import { api as crmModuleFormApi } from "@sps/crm/models/form/sdk/server";
import { route as crmModuleFormRoute } from "@sps/crm/models/form/sdk/model";
import { api as crmModuleStepApi } from "@sps/crm/models/step/sdk/server";
import { route as crmModuleStepRoute } from "@sps/crm/models/step/sdk/model";
import { api as crmModuleInputApi } from "@sps/crm/models/input/sdk/server";
import { route as crmModuleInputRoute } from "@sps/crm/models/input/sdk/model";
import { api as crmModuleOptionApi } from "@sps/crm/models/option/sdk/server";
import { route as crmModuleOptionRoute } from "@sps/crm/models/option/sdk/model";
import { api as crmModuleWidgetsToFormsApi } from "@sps/crm/relations/widgets-to-forms/sdk/server";
import { route as crmModuleWidgetsToFormsRoute } from "@sps/crm/relations/widgets-to-forms/sdk/model";
import { api as crmModuleFormsToStepsApi } from "@sps/crm/relations/forms-to-steps/sdk/server";
import { route as crmModuleFormsToStepsRoute } from "@sps/crm/relations/forms-to-steps/sdk/model";
import { api as crmModuleStepsToInputsApi } from "@sps/crm/relations/steps-to-inputs/sdk/server";
import { route as crmModuleStepsToInputsRoute } from "@sps/crm/relations/steps-to-inputs/sdk/model";
import { api as crmModuleInputsToOptionsApi } from "@sps/crm/relations/inputs-to-options/sdk/server";
import { route as crmModuleInputsToOptionsRoute } from "@sps/crm/relations/inputs-to-options/sdk/model";
import { getRequiredEnv } from "../../issue-152/test-utils/env";

type RecordApi<T> = Pick<
  ReturnType<typeof factory<T>>,
  "create" | "findById" | "delete"
>;

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

const browser = process.env.SPS_196_BROWSER === "1";
const guest = {
  credentials: "omit",
  cache: "no-store",
  redirect: "error",
  headers: { "Cache-Control": "no-store" },
} as const;

function operator() {
  return {
    ...guest,
    headers: {
      ...guest.headers,
      "X-RBAC-SECRET-KEY": getRequiredEnv("RBAC_SECRET_KEY"),
    },
  };
}

async function exists<T>(api: RecordApi<T>, id: string) {
  try {
    const row = await api.findById({ id, options: operator() });
    expect(row).toMatchObject({ id });
    return true;
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      error.status === 404
    ) {
      return false;
    }
    throw error;
  }
}

async function checkpoint(instruction: string, command: string) {
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: false,
  });
  try {
    const answer = await prompt.question(
      `${instruction}\nEnter ${command} to verify, or cancel to clean up.\n`,
      { signal: AbortSignal.timeout(12 * 60_000) },
    );
    if (answer.trim() !== command) {
      throw new Error("Browser check cancelled.");
    }
  } finally {
    prompt.close();
  }
}

it(
  "distinguishes removing a button placement from deleting the shared widget",
  async () => {
    if (
      !["127.0.0.1", "localhost", "[::1]"].includes(
        new URL(API_SERVICE_URL).hostname,
      )
    ) {
      throw new Error("Run the page editor scenario against the local API.");
    }
    const slug = `issue-196-${randomUUID()}`;
    const url = `/${slug}`;
    const updatedTitle = "Изменено 196";
    const admin = await createAdministrator();
    const cleanup: Array<() => Promise<void>> = [admin.cleanup];

    async function create<T extends { id: string }>(
      route: string,
      api: RecordApi<T>,
      data: Partial<NoInfer<T>>,
    ) {
      const row = await api.create({
        data,
        options: operator(),
      });
      const { id } = row;
      cleanup.push(async () => {
        if (await exists(api, id)) {
          await api.delete({ id, options: operator() });
        }
        expect(await exists(api, id)).toBe(false);
      });
      await admin.createPublicReadPermission(route, id);
      const visible = await api.findById({ id, options: guest });
      expect(visible).toMatchObject({ id });
      return row;
    }

    try {
      const layout = await create(hostModuleLayoutRoute, hostModuleLayoutApi, {
        slug,
        adminTitle: slug,
      });
      const widget = await create(hostModuleWidgetRoute, hostModuleWidgetApi, {
        slug,
        adminTitle: slug,
      });
      const hero = await create(
        websiteBuilderModuleWidgetRoute,
        websiteBuilderModuleWidgetApi,
        {
          slug,
          adminTitle: slug,
          variant: "content-hero",
          title: { ru: "Редактор страницы 196", en: "Page editor 196" },
        },
      );
      const external = await create(
        hostModuleWidgetsToExternalWidgetsRoute,
        hostModuleWidgetsToExternalWidgetsApi,
        {
          widgetId: widget.id,
          externalModule: "website-builder",
          externalWidgetId: hero.id,
        },
      );
      const group = await create(
        websiteBuilderModuleButtonsArrayRoute,
        websiteBuilderModuleButtonsArrayApi,
        {
          slug,
          adminTitle: slug,
          variant: "default",
        },
      );
      const heroButtons = await create(
        websiteBuilderModuleWidgetsToButtonsArraysRoute,
        websiteBuilderModuleWidgetsToButtonsArraysApi,
        {
          widgetId: hero.id,
          buttonsArrayId: group.id,
        },
      );
      const button = await create(
        websiteBuilderModuleButtonRoute,
        websiteBuilderModuleButtonApi,
        {
          slug,
          adminTitle: slug,
          variant: "action",
          url,
          title: { ru: "До изменения 196", en: "Before 196" },
        },
      );
      const other = await create(
        websiteBuilderModuleButtonRoute,
        websiteBuilderModuleButtonApi,
        {
          slug: `${slug}-other`,
          adminTitle: `${slug}-other`,
          variant: "text-action",
          url,
          title: { ru: "Соседняя кнопка", en: "Other button" },
        },
      );
      const link = await create(
        websiteBuilderModuleButtonsArraysToButtonsRoute,
        websiteBuilderModuleButtonsArraysToButtonsApi,
        {
          buttonsArrayId: group.id,
          buttonId: button.id,
          orderIndex: 0,
        },
      );
      const sibling = await create(
        websiteBuilderModuleButtonsArraysToButtonsRoute,
        websiteBuilderModuleButtonsArraysToButtonsApi,
        {
          buttonsArrayId: group.id,
          buttonId: other.id,
          orderIndex: 1,
        },
      );
      // The interactive check also exercises the layout branch and all three CRM inputs.
      if (browser) {
        const formSlug = slug + "-form";
        const container = await create(
          hostModuleWidgetRoute,
          hostModuleWidgetApi,
          {
            slug: formSlug,
            adminTitle: formSlug,
          },
        );
        const fields = await create(crmModuleWidgetRoute, crmModuleWidgetApi, {
          slug,
          adminTitle: slug,
          variant: "form-list-default",
          title: { ru: "Форма 196" },
        });
        const form = await create(crmModuleFormRoute, crmModuleFormApi, {
          slug,
          adminTitle: slug,
        });
        const step = await create(crmModuleStepRoute, crmModuleStepApi, {
          slug,
          adminTitle: slug,
        });
        await create(crmModuleWidgetsToFormsRoute, crmModuleWidgetsToFormsApi, {
          widgetId: fields.id,
          formId: form.id,
        });
        await create(crmModuleFormsToStepsRoute, crmModuleFormsToStepsApi, {
          formId: form.id,
          stepId: step.id,
        });
        for (const [orderIndex, [variant, label]] of [
          ["text-default", "Имя 196"],
          ["textarea-default", "Текст 196"],
          ["select-option-default", "Канал 196"],
        ].entries()) {
          const input = await create(crmModuleInputRoute, crmModuleInputApi, {
            slug: slug + "-" + orderIndex,
            adminTitle: slug,
            variant,
            label: { ru: label, en: label },
          });
          await create(crmModuleStepsToInputsRoute, crmModuleStepsToInputsApi, {
            stepId: step.id,
            inputId: input.id,
            orderIndex,
          });
          if (variant === "select-option-default") {
            const option = await create(
              crmModuleOptionRoute,
              crmModuleOptionApi,
              {
                slug,
                adminTitle: slug,
                title: { ru: "Почта", en: "Email" },
              },
            );
            await create(
              crmModuleInputsToOptionsRoute,
              crmModuleInputsToOptionsApi,
              {
                inputId: input.id,
                optionId: option.id,
              },
            );
          }
        }
        await create(
          hostModuleWidgetsToExternalWidgetsRoute,
          hostModuleWidgetsToExternalWidgetsApi,
          {
            widgetId: container.id,
            externalModule: "crm",
            externalWidgetId: fields.id,
          },
        );
        await create(
          hostModuleLayoutsToWidgetsRoute,
          hostModuleLayoutsToWidgetsApi,
          {
            layoutId: layout.id,
            widgetId: container.id,
          },
        );
      }
      async function placeOnPage(slug: string, widgetId: string) {
        const url = "/" + slug;
        const page = await create(hostModulePageRoute, hostModulePageApi, {
          slug,
          url,
          title: "Page editor 196",
          adminTitle: slug,
          variant: "noindex",
        });
        await create(
          hostModulePagesToWidgetsRoute,
          hostModulePagesToWidgetsApi,
          {
            pageId: page.id,
            widgetId,
          },
        );
        await create(
          hostModulePagesToLayoutsRoute,
          hostModulePagesToLayoutsApi,
          {
            pageId: page.id,
            layoutId: layout.id,
          },
        );
        const resolved = await hostModulePageApi.findByUrl({
          url,
          options: guest,
        });
        expect(resolved?.id).toBe(page.id);
        return page;
      }

      const page = await placeOnPage(slug, widget.id);
      const otherSlug = slug + "-second";
      const container = await create(
        hostModuleWidgetRoute,
        hostModuleWidgetApi,
        {
          slug: otherSlug,
          adminTitle: otherSlug,
        },
      );
      const secondExternal = await create(
        hostModuleWidgetsToExternalWidgetsRoute,
        hostModuleWidgetsToExternalWidgetsApi,
        {
          widgetId: container.id,
          externalModule: "website-builder",
          externalWidgetId: hero.id,
        },
      );
      await placeOnPage(otherSlug, container.id);

      const placements = () =>
        websiteBuilderModuleButtonsArraysToButtonsApi.find({
          params: {
            filters: {
              and: [
                { column: "buttonsArrayId", method: "eq", value: group.id },
              ],
            },
          },
          options: guest,
        });
      const readButton = () =>
        websiteBuilderModuleButtonApi.findById({
          id: button.id,
          options: guest,
        });
      const edited = {
        id: button.id,
        title: { ru: updatedTitle, en: "Before 196" },
      };
      if (browser) {
        process.stdout.write(
          JSON.stringify({
            path: `/ru${url}`,
            secondPath: "/ru/" + otherSlug,
            sharedHeroId: hero.id,
            pageId: page.id,
            externalLinkId: external.id,
            buttonId: button.id,
            buttonsArrayId: group.id,
            buttonsArraysToButtonsId: link.id,
          }) + "\n",
        );
        await checkpoint(
          `Edit “До изменения 196”. Save “${updatedTitle}” in Title → Russian.`,
          "saved",
        );
      } else {
        await websiteBuilderModuleButtonApi.update({
          id: button.id,
          data: { title: edited.title },
          options: operator(),
        });
      }
      expect(await readButton()).toMatchObject(edited);
      const before = await placements();
      expect(before?.map(({ id }) => id).sort()).toEqual(
        [link.id, sibling.id].sort(),
      );

      if (browser) {
        await checkpoint(
          `Delete only buttons-arrays-to-buttons ${link.id}. Check the page before continuing.`,
          "deleted",
        );
      } else {
        await websiteBuilderModuleButtonsArraysToButtonsApi.delete({
          id: link.id,
          options: operator(),
        });
      }
      expect(
        await exists(websiteBuilderModuleButtonsArraysToButtonsApi, link.id),
      ).toBe(false);
      expect(await placements()).toMatchObject([
        { id: sibling.id, buttonId: other.id },
      ]);
      if (browser) {
        await checkpoint(
          `Delete only the shared Website Builder Widget ${hero.id}. Check both pages.`,
          "removed",
        );
      } else {
        await websiteBuilderModuleWidgetApi.delete({
          id: hero.id,
          options: operator(),
        });
      }
      expect(await exists(websiteBuilderModuleWidgetApi, hero.id)).toBe(false);
      await expect(
        websiteBuilderModuleWidgetApi.findById({ id: hero.id, options: guest }),
      ).rejects.toMatchObject({ status: 404 });
      // Ordinary deletion archives the widget alone. The placement survives for restore.
      expect(
        await websiteBuilderModuleWidgetsToButtonsArraysApi.findById({
          id: heroButtons.id,
          options: operator(),
        }),
      ).toMatchObject({
        id: heroButtons.id,
        widgetId: hero.id,
        buttonsArrayId: group.id,
      });
      // The Host link stores its external target as text. It has no cascade to the widget.
      for (const placement of [external, secondExternal]) {
        expect(
          await hostModuleWidgetsToExternalWidgetsApi.findById({
            id: placement.id,
            options: guest,
          }),
        ).toMatchObject({
          widgetId: placement.widgetId,
          externalWidgetId: hero.id,
        });
      }
      expect(await readButton()).toMatchObject(edited);
      expect(
        await websiteBuilderModuleButtonApi.findById({
          id: other.id,
          options: guest,
        }),
      ).toMatchObject({ id: other.id, title: other.title });
      expect(
        await websiteBuilderModuleButtonsArrayApi.findById({
          id: group.id,
          options: guest,
        }),
      ).toMatchObject({ id: group.id });
    } finally {
      const failures: unknown[] = [];
      for (const remove of cleanup.reverse()) {
        try {
          await remove();
        } catch (error) {
          failures.push(error);
        }
      }
      if (failures.length) {
        throw new AggregateError(failures, `Could not clean up ${slug}`);
      }
    }
  },
  browser ? 30 * 60_000 : 120_000,
);
