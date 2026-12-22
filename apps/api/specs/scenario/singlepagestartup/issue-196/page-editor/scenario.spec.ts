/**
 * BDD Suite: Issue 196, editing a button on a public Host page.
 * Given two pages with separate containers that share a hero.
 * When an admin renames a button, removes its placement and deletes the hero.
 * Then both buttons survive and the shared hero disappears from both pages.
 */
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import type { factory } from "@sps/shared-frontend-server-api";
import { API_SERVICE_URL } from "@sps/shared-utils";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { api as hostModuleLayoutApi } from "@sps/host/models/layout/sdk/server";
import { api as hostModuleWidgetApi } from "@sps/host/models/widget/sdk/server";
import { api as hostModulePagesToLayoutsApi } from "@sps/host/relations/pages-to-layouts/sdk/server";
import { api as hostModulePagesToWidgetsApi } from "@sps/host/relations/pages-to-widgets/sdk/server";
import { api as hostModuleWidgetsToExternalWidgetsApi } from "@sps/host/relations/widgets-to-external-widgets/sdk/server";
import { api as websiteBuilderModuleWidgetApi } from "@sps/website-builder/models/widget/sdk/server";
import { api as websiteBuilderModuleButtonApi } from "@sps/website-builder/models/button/sdk/server";
import { api as websiteBuilderModuleButtonsArrayApi } from "@sps/website-builder/models/buttons-array/sdk/server";
import { api as websiteBuilderModuleWidgetsToButtonsArraysApi } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/server";
import { api as websiteBuilderModuleButtonsArraysToButtonsApi } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/server";
import { api as hostModuleLayoutsToWidgetsApi } from "@sps/host/relations/layouts-to-widgets/sdk/server";
import { api as crmModuleWidgetApi } from "@sps/crm/models/widget/sdk/server";
import { api as crmModuleFormApi } from "@sps/crm/models/form/sdk/server";
import { api as crmModuleStepApi } from "@sps/crm/models/step/sdk/server";
import { api as crmModuleInputApi } from "@sps/crm/models/input/sdk/server";
import { api as crmModuleOptionApi } from "@sps/crm/models/option/sdk/server";
import { api as crmModuleWidgetsToFormsApi } from "@sps/crm/relations/widgets-to-forms/sdk/server";
import { api as crmModuleFormsToStepsApi } from "@sps/crm/relations/forms-to-steps/sdk/server";
import { api as crmModuleStepsToInputsApi } from "@sps/crm/relations/steps-to-inputs/sdk/server";
import { api as crmModuleInputsToOptionsApi } from "@sps/crm/relations/inputs-to-options/sdk/server";
import { getRequiredEnv } from "../../issue-152/test-utils/env";

type RecordApi<T> = Pick<
  ReturnType<typeof factory<T>>,
  "create" | "findById" | "delete"
>;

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
    const cleanup: Array<() => Promise<void>> = [];

    async function create<T extends { id: string }>(
      api: RecordApi<T>,
      data: Partial<NoInfer<T>>,
    ) {
      const row = await api.create({
        data,
        params: { publicRead: true },
        options: operator(),
      });
      const { id } = row;
      cleanup.push(async () => {
        if (await exists(api, id)) {
          await api.delete({ id, options: operator() });
        }
        expect(await exists(api, id)).toBe(false);
      });
      const visible = await api.findById({ id, options: guest });
      expect(visible).toMatchObject({ id });
      return row;
    }

    try {
      const layout = await create(hostModuleLayoutApi, {
        slug,
        adminTitle: slug,
      });
      const widget = await create(hostModuleWidgetApi, {
        slug,
        adminTitle: slug,
      });
      const hero = await create(websiteBuilderModuleWidgetApi, {
        slug,
        adminTitle: slug,
        variant: "content-hero",
        title: { ru: "Редактор страницы 196", en: "Page editor 196" },
      });
      const external = await create(hostModuleWidgetsToExternalWidgetsApi, {
        widgetId: widget.id,
        externalModule: "website-builder",
        externalWidgetId: hero.id,
      });
      const group = await create(websiteBuilderModuleButtonsArrayApi, {
        slug,
        adminTitle: slug,
        variant: "default",
      });
      const heroButtons = await create(
        websiteBuilderModuleWidgetsToButtonsArraysApi,
        {
          widgetId: hero.id,
          buttonsArrayId: group.id,
        },
      );
      const button = await create(websiteBuilderModuleButtonApi, {
        slug,
        adminTitle: slug,
        variant: "action",
        url,
        title: { ru: "До изменения 196", en: "Before 196" },
      });
      const other = await create(websiteBuilderModuleButtonApi, {
        slug: `${slug}-other`,
        adminTitle: `${slug}-other`,
        variant: "text-action",
        url,
        title: { ru: "Соседняя кнопка", en: "Other button" },
      });
      const link = await create(websiteBuilderModuleButtonsArraysToButtonsApi, {
        buttonsArrayId: group.id,
        buttonId: button.id,
        orderIndex: 0,
      });
      const sibling = await create(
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
        const container = await create(hostModuleWidgetApi, {
          slug: formSlug,
          adminTitle: formSlug,
        });
        const fields = await create(crmModuleWidgetApi, {
          slug,
          adminTitle: slug,
          variant: "form-list-default",
          title: { ru: "Форма 196" },
        });
        const form = await create(crmModuleFormApi, { slug, adminTitle: slug });
        const step = await create(crmModuleStepApi, { slug, adminTitle: slug });
        await create(crmModuleWidgetsToFormsApi, {
          widgetId: fields.id,
          formId: form.id,
        });
        await create(crmModuleFormsToStepsApi, {
          formId: form.id,
          stepId: step.id,
        });
        for (const [orderIndex, [variant, label]] of [
          ["text-default", "Имя 196"],
          ["textarea-default", "Текст 196"],
          ["select-option-default", "Канал 196"],
        ].entries()) {
          const input = await create(crmModuleInputApi, {
            slug: slug + "-" + orderIndex,
            adminTitle: slug,
            variant,
            label: { ru: label, en: label },
          });
          await create(crmModuleStepsToInputsApi, {
            stepId: step.id,
            inputId: input.id,
            orderIndex,
          });
          if (variant === "select-option-default") {
            const option = await create(crmModuleOptionApi, {
              slug,
              adminTitle: slug,
              title: { ru: "Почта", en: "Email" },
            });
            await create(crmModuleInputsToOptionsApi, {
              inputId: input.id,
              optionId: option.id,
            });
          }
        }
        await create(hostModuleWidgetsToExternalWidgetsApi, {
          widgetId: container.id,
          externalModule: "crm",
          externalWidgetId: fields.id,
        });
        await create(hostModuleLayoutsToWidgetsApi, {
          layoutId: layout.id,
          widgetId: container.id,
        });
      }
      async function placeOnPage(slug: string, widgetId: string) {
        const url = "/" + slug;
        const page = await create(hostModulePageApi, {
          slug,
          url,
          title: "Page editor 196",
          adminTitle: slug,
          variant: "noindex",
        });
        await create(hostModulePagesToWidgetsApi, {
          pageId: page.id,
          widgetId,
        });
        await create(hostModulePagesToLayoutsApi, {
          pageId: page.id,
          layoutId: layout.id,
        });
        const resolved = await hostModulePageApi.findByUrl({
          url,
          options: guest,
        });
        expect(resolved?.id).toBe(page.id);
        return page;
      }

      const page = await placeOnPage(slug, widget.id);
      const otherSlug = slug + "-second";
      const container = await create(hostModuleWidgetApi, {
        slug: otherSlug,
        adminTitle: otherSlug,
      });
      const secondExternal = await create(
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
      expect(
        await exists(
          websiteBuilderModuleWidgetsToButtonsArraysApi,
          heroButtons.id,
        ),
      ).toBe(false);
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
