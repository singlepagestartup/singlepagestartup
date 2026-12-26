/**
 * BDD Suite: article placements in repository JSON.
 * Given an enabled article placement, when the project is imported,
 * then its Widget has a matching record regardless of its variant.
 */
import { Configuration as PlacementConfiguration } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { readDump } from "@sps/shared-backend-api";
import { Configuration as WidgetConfiguration } from "@sps/website-builder/models/widget/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IWidget } from "@sps/website-builder/models/widget/backend/repository/database";

it("resolves every Article Widget placement to an exported widget", async () => {
  const placement = new PlacementConfiguration().repository;
  const widget = new WidgetConfiguration().repository;
  const [placements, widgets] = await Promise.all([
    readDump<IPlacement>(placement.dump.directory),
    readDump<IWidget>(widget.dump.directory),
  ]);
  const widgetIds = new Set(widgets.map(({ id }) => id));

  expect(
    placements.filter(
      (row) => !widgetIds.has(row.websiteBuilderModuleWidgetId),
    ),
  ).toEqual([]);
});
