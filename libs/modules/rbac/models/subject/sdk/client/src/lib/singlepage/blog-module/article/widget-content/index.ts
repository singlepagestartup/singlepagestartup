"use client";

import { api as articleFilesApi } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/client";
import { api as fileApi } from "@sps/file-storage/models/file/sdk/client";
import { api as placementApi } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/client";
import * as Placement from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import * as Widget from "@sps/website-builder/models/widget/sdk/model";
import { api as widgetApi } from "@sps/website-builder/models/widget/sdk/client";
import { articleAccessTopics } from "@sps/rbac/models/subject/sdk/model";
import {
  scopedReadStatus,
  useScopedLinks,
  useScopedRecords,
} from "@sps/shared-frontend-client-api";

interface IArticleWidgetContentProps {
  articleId: string;
  renderedIds?: string[];
  subjectId: string;
}

export function blogArticleWidgetContent({
  articleId,
  renderedIds,
  subjectId,
}: IArticleWidgetContentProps) {
  const context = { principalId: subjectId, topics: articleAccessTopics };
  const placements = useScopedLinks(
    context,
    placementApi,
    "articleId",
    [articleId],
    renderedIds,
  );
  const filePlacements = useScopedLinks(context, articleFilesApi, "articleId", [
    articleId,
  ]);
  const attachments = filePlacements.links.filter(
    (row) => row.variant === "private",
  );
  const metadata = useScopedRecords(
    context,
    fileApi,
    attachments.map(({ fileStorageModuleFileId }) => fileStorageModuleFileId),
  );
  const sections = placements.links.filter(
    (row) =>
      row.variant === "default" ||
      row.variant === Placement.privateArticleWidgetPlacementVariant,
  );
  const widgets = useScopedRecords(
    context,
    widgetApi,
    sections.map(
      ({ websiteBuilderModuleWidgetId }) => websiteBuilderModuleWidgetId,
    ),
  );
  const materials = widgetApi.publicationMaterials(
    context,
    [...widgets.records.values()]
      .filter((record) => record.variant === Widget.protectedTextWidgetVariant)
      .map((record) => record.id),
  );
  return {
    files: attachments.flatMap((data) => {
      const file = metadata.records.get(data.fileStorageModuleFileId);
      return file ? [{ data, metadata: file }] : [];
    }),
    blocks: sections.flatMap((placement) => {
      const row = widgets.records.get(placement.websiteBuilderModuleWidgetId);
      if (!row || row.variant === "hidden") return [];
      const widget = { ...row, material: materials.records.get(row.id) };
      return [{ placement, widget }];
    }),
    ...scopedReadStatus([
      ...placements.queries,
      ...filePlacements.queries,
      ...metadata.queries,
      ...widgets.queries,
      ...materials.queries,
    ]),
  };
}
