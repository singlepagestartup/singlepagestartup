import { createAdministrator } from "../administrator-fixture";
import { randomUUID } from "node:crypto";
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

interface IFixtureRecord {
  id: string;
}

/** An isolated public help placement for exercising the active Widget variant. */
export async function createHelpPage() {
  if (!process.env.RBAC_SECRET_KEY)
    throw Error("Missing local operator credentials");
  const options = {
    cache: "no-store" as const,
    headers: { "X-RBAC-SECRET-KEY": process.env.RBAC_SECRET_KEY },
  };
  const filter = (column: string, value: string) => ({
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
    options,
  });
  const [home] = await hostModulePageApi.find(filter("url", "/"));
  if (!home) throw Error("The local Framework homepage is required");
  const placements = await hostModulePagesToLayoutsApi.find(
    filter("pageId", home.id),
  );
  let layoutId: string | undefined;
  for (const placement of placements) {
    if (placement.variant !== "default") continue;
    const layout = await hostModuleLayoutApi.findById({
      id: placement.layoutId,
      options,
    });
    if (layout?.variant === "default") {
      layoutId = layout.id;
      break;
    }
  }
  if (!layoutId) throw Error("An ordinary Host Layout is required");
  const suffix = `issue-481-${randomUUID()}`;
  const path = `/ru/${suffix}`;
  const cleanups: (() => Promise<void>)[] = [];
  const admin = await createAdministrator();
  cleanups.push(admin.cleanup);
  async function remember<T extends IFixtureRecord>(
    route: string,
    record: T,
    remove: (id: string) => Promise<unknown>,
    read: (id: string) => Promise<IFixtureRecord[]>,
  ) {
    cleanups.unshift(async () => {
      await remove(record.id);
      if ((await read(record.id)).length)
        throw Error(`Fixture was not removed: ${record.id}`);
    });
    await admin.createPublicReadPermission(route, record.id);
    return record;
  }
  async function cleanup() {
    const failures: unknown[] = [];
    for (const remove of cleanups) {
      try {
        await remove();
      } catch (error) {
        failures.push(error);
      }
    }
    if (failures.length)
      throw new AggregateError(failures, "Help Page cleanup failed");
  }
  try {
    const page = await remember(
      hostModulePageRoute,
      await hostModulePageApi.create({
        options,
        data: {
          title: "Issue 481 help",
          url: `/${suffix}`,
          slug: suffix,
          variant: "default",
          metadata: {},
          className: "",
          description: "",
        },
      }),
      (id) => hostModulePageApi.delete({ id, options }),
      (id) => hostModulePageApi.find(filter("id", id)),
    );
    const hostWidget = await remember(
      hostModuleWidgetRoute,
      await hostModuleWidgetApi.create({
        options,
        data: {
          slug: `${suffix}-host`,
          adminTitle: "Issue 481 help host",
          variant: "default",
          title: {},
          subtitle: {},
          description: {},
          className: "",
        },
      }),
      (id) => hostModuleWidgetApi.delete({ id, options }),
      (id) => hostModuleWidgetApi.find(filter("id", id)),
    );
    const help = await remember(
      websiteBuilderModuleWidgetRoute,
      await websiteBuilderModuleWidgetApi.create({
        options,
        data: {
          slug: `${suffix}-help`,
          adminTitle: "Issue 481 help",
          title: { ru: "Тестовая справка", en: "Test help" },
          subtitle: {},
          description: {},
          variant: "content-help-default",
          className: "",
        },
      }),
      (id) => websiteBuilderModuleWidgetApi.delete({ id, options }),
      (id) => websiteBuilderModuleWidgetApi.find(filter("id", id)),
    );
    await remember(
      hostModuleWidgetsToExternalWidgetsRoute,
      await hostModuleWidgetsToExternalWidgetsApi.create({
        options,
        data: {
          widgetId: hostWidget.id,
          externalModule: "website-builder",
          externalWidgetId: help.id,
          variant: "default",
          orderIndex: 0,
        },
      }),
      (id) => hostModuleWidgetsToExternalWidgetsApi.delete({ id, options }),
      (id) => hostModuleWidgetsToExternalWidgetsApi.find(filter("id", id)),
    );
    const primaryPlacement = await remember(
      hostModulePagesToLayoutsRoute,
      await hostModulePagesToLayoutsApi.create({
        options,
        data: { pageId: page.id, layoutId, variant: "default", orderIndex: 0 },
      }),
      (id) => hostModulePagesToLayoutsApi.delete({ id, options }),
      (id) => hostModulePagesToLayoutsApi.find(filter("id", id)),
    );
    await remember(
      hostModulePagesToWidgetsRoute,
      await hostModulePagesToWidgetsApi.create({
        options,
        data: {
          pageId: page.id,
          widgetId: hostWidget.id,
          variant: "default",
          orderIndex: 0,
        },
      }),
      (id) => hostModulePagesToWidgetsApi.delete({ id, options }),
      (id) => hostModulePagesToWidgetsApi.find(filter("id", id)),
    );
    const secondLayout = await remember(
      hostModuleLayoutRoute,
      await hostModuleLayoutApi.create({
        options,
        data: {
          slug: `${suffix}-secondary`,
          adminTitle: "Issue 481 secondary layout",
          variant: "default",
        },
      }),
      (id) => hostModuleLayoutApi.delete({ id, options }),
      (id) => hostModuleLayoutApi.find(filter("id", id)),
    );
    const secondaryPlacement = await remember(
      hostModulePagesToLayoutsRoute,
      await hostModulePagesToLayoutsApi.create({
        options,
        data: {
          pageId: page.id,
          layoutId: secondLayout.id,
          variant: "hidden",
          orderIndex: 1,
        },
      }),
      (id) => hostModulePagesToLayoutsApi.delete({ id, options }),
      (id) => hostModulePagesToLayoutsApi.find(filter("id", id)),
    );

    async function configureLayouts(primary: boolean, secondary: boolean) {
      for (const [placement, visible] of [
        [primaryPlacement, primary],
        [secondaryPlacement, secondary],
      ] as const) {
        const variant = visible ? "default" : "hidden";
        const updated = await hostModulePagesToLayoutsApi.update({
          id: placement.id,
          data: { variant },
          options,
        });
        if (updated.variant !== variant)
          throw Error(`Layout fixture update failed: ${placement.id}`);
      }
    }
    return { path, pageId: page.id, configureLayouts, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
