"use client";

import { api as placementApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/client";
import * as Placement from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import * as Widget from "@sps/website-builder/models/widget/sdk/model";
import { readStatus, useLinks, useRecords } from "./queries";
import { usePublicationMaterials } from "./material";

interface IArticleWidgetContentProps {
  articleId: string;
  subjectId: string;
}

export function blogArticleWidgetContent({
  articleId,
  subjectId,
}: IArticleWidgetContentProps) {
  const placements = useLinks<Placement.IModel>(
    subjectId,
    Placement,
    placementApi,
    "articleId",
    [articleId],
  );
  const sections = placements.links.filter(
    (row) => row.variant === Placement.privateArticleWidgetPlacementVariant,
  );
  const widgets = useRecords<Widget.IModel>(
    subjectId,
    Widget,
    sections.map(
      ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
    ),
  );
  const materials = usePublicationMaterials(subjectId, [
    ...widgets.records.keys(),
  ]);
  return {
    blocks: sections.flatMap((placement) => {
      const row = widgets.records.get(placement.websiteBuilderModuleWidgetId);
      if (!row) return [];
      const widget = { ...row, material: materials.records.get(row.id) };
      return [{ placement, widget }];
    }),
    ...readStatus([
      ...placements.queries,
      ...widgets.queries,
      ...materials.queries,
    ]),
  };
}
