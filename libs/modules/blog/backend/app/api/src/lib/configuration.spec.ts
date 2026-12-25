/**
 * BDD Suite: public article widget snapshots.
 * Given public and private article placements
 * When a project imports the snapshots
 * Then each placement references an existing public widget.
 */
import { Configuration as PlacementConfiguration } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { privateArticleWidgetPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { readDump } from "@sps/shared-backend-api";
import { Configuration as WidgetConfiguration } from "@sps/website-builder/models/widget/backend/app/api/src/lib/configuration";
import type { ISelectSchema as IWidget } from "@sps/website-builder/models/widget/backend/repository/database";
import { protectedTextWidgetVariant } from "@sps/website-builder/models/widget/sdk/model";

describe("article widget snapshots", () => {
  it("imports private material without publishing it in the public projection", () => {
    const placement = new PlacementConfiguration().repository;
    const widget = new WidgetConfiguration().repository;
    const closed = { variant: privateArticleWidgetPlacementVariant };
    const protectedText = { variant: protectedTextWidgetVariant };
    expect(placement.seed.include?.(closed) ?? true).toBe(true);
    expect(widget.seed.include?.(protectedText) ?? true).toBe(true);
    expect(placement.dump.include?.(closed)).toBe(false);
    expect(widget.dump.include?.(protectedText)).toBe(false);
    expect(placement.dump.include?.({ variant: "default" })).toBe(true);
    expect(widget.dump.include?.({ variant: "content-rich" })).toBe(true);
  });

  it("keeps Article Widget snapshots public and their Widget endpoints present", async () => {
    const placement = new PlacementConfiguration().repository;
    const widget = new WidgetConfiguration().repository;
    const [placements, widgets] = await Promise.all([
      readDump<IPlacement>(placement.dump.directory),
      readDump<IWidget>(widget.dump.directory),
    ]);
    const widgetIds = new Set(widgets.map(({ id }) => id));

    expect(
      widgets
        .filter(({ variant }) => variant === protectedTextWidgetVariant)
        .map(({ id }) => id),
    ).toEqual([]);
    expect(
      placements
        .filter(
          ({ variant, websiteBuilderModuleWidgetId }) =>
            variant === privateArticleWidgetPlacementVariant ||
            !widgetIds.has(websiteBuilderModuleWidgetId),
        )
        .map(({ id }) => id),
    ).toEqual([]);
  });
});
