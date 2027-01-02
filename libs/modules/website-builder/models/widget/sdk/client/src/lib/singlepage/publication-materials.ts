"use client";

import { api as buttonApi } from "@sps/website-builder/models/button/sdk/client";
import { api as buttonsArrayApi } from "@sps/website-builder/models/buttons-array/sdk/client";
import { api as featureApi } from "@sps/website-builder/models/feature/sdk/client";
import { api as logotypeApi } from "@sps/website-builder/models/logotype/sdk/client";
import { api as slideApi } from "@sps/website-builder/models/slide/sdk/client";
import { api as sliderApi } from "@sps/website-builder/models/slider/sdk/client";
import { api as buttonsArraysToButtonsApi } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/client";
import { api as buttonsToFileStorageModuleFilesApi } from "@sps/website-builder/relations/buttons-to-file-storage-module-files/sdk/client";
import { api as featuresToButtonsArraysApi } from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/client";
import { api as featuresToFileStorageModuleFilesApi } from "@sps/website-builder/relations/features-to-file-storage-module-files/sdk/client";
import { api as logotypesToFileStorageModuleFilesApi } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/client";
import { api as slidersToSlidesApi } from "@sps/website-builder/relations/sliders-to-slides/sdk/client";
import { api as slidesToButtonsArraysApi } from "@sps/website-builder/relations/slides-to-buttons-arrays/sdk/client";
import { api as slidesToFileStorageModuleFilesApi } from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/client";
import { api as widgetsToButtonsArraysApi } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/client";
import { api as widgetsToFeaturesApi } from "@sps/website-builder/relations/widgets-to-features/sdk/client";
import { api as widgetsToFileStorageModuleFilesApi } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/client";
import { api as widgetsToLogotypesApi } from "@sps/website-builder/relations/widgets-to-logotypes/sdk/client";
import { api as widgetsToSlidersApi } from "@sps/website-builder/relations/widgets-to-sliders/sdk/client";
import type {
  IPublicationMaterial,
  IPublicationMaterialButton,
  IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";

import {
  useScopedLinks,
  useScopedRecords,
  type IScopedRead,
} from "@sps/shared-frontend-client-api";

interface IItem {
  id: string;
  title?: IPublicationMaterialItem["title"] | null;
  description?: IPublicationMaterialItem["description"] | null;
  url?: string | null;
}

function item(
  relationId: string,
  row: IItem,
  fileId?: string,
  buttons?: IPublicationMaterialButton[],
): IPublicationMaterialItem {
  return {
    relationId,
    ...(row.title && { title: row.title }),
    ...(row.description && { description: row.description }),
    ...(row.url && { url: row.url }),
    ...(fileId && { fileStorageModuleFileId: fileId }),
    ...(buttons?.length && { buttons }),
  };
}

/** Descend only through granted links and granted endpoints. File bytes use the Subject media reader. */
export function usePublicationMaterials(
  read: IScopedRead,
  widgetIds: string[],
) {
  const context = { ...read, variant: "publication-private" };
  const widgetSliders = useScopedLinks(
    context,
    widgetsToSlidersApi,
    "widgetId",
    widgetIds,
  );
  const widgetFeatures = useScopedLinks(
    context,
    widgetsToFeaturesApi,
    "widgetId",
    widgetIds,
  );
  const widgetArrays = useScopedLinks(
    context,
    widgetsToButtonsArraysApi,
    "widgetId",
    widgetIds,
  );
  const widgetFiles = useScopedLinks(
    context,
    widgetsToFileStorageModuleFilesApi,
    "widgetId",
    widgetIds,
  );
  const widgetLogotypes = useScopedLinks(
    context,
    widgetsToLogotypesApi,
    "widgetId",
    widgetIds,
  );

  const sliders = useScopedRecords(
    context,
    sliderApi,
    widgetSliders.links.map((link) => link.sliderId),
  );
  const features = useScopedRecords(
    context,
    featureApi,
    widgetFeatures.links.map((link) => link.featureId),
  );
  const logotypes = useScopedRecords(
    context,
    logotypeApi,
    widgetLogotypes.links.map((link) => link.logotypeId),
  );
  const sliderSlides = useScopedLinks(context, slidersToSlidesApi, "sliderId", [
    ...sliders.records.keys(),
  ]);
  const slides = useScopedRecords(
    context,
    slideApi,
    sliderSlides.links.map((link) => link.slideId),
  );

  const slideIds = [...slides.records.keys()];
  const featureIds = [...features.records.keys()];
  const slideFiles = useScopedLinks(
    context,
    slidesToFileStorageModuleFilesApi,
    "slideId",
    slideIds,
  );
  const slideArrays = useScopedLinks(
    context,
    slidesToButtonsArraysApi,
    "slideId",
    slideIds,
  );
  const featureFiles = useScopedLinks(
    context,
    featuresToFileStorageModuleFilesApi,
    "featureId",
    featureIds,
  );
  const featureArrays = useScopedLinks(
    context,
    featuresToButtonsArraysApi,
    "featureId",
    featureIds,
  );
  const logoFiles = useScopedLinks(
    context,
    logotypesToFileStorageModuleFilesApi,
    "logotypeId",
    [...logotypes.records.keys()],
  );

  const arrays = useScopedRecords(
    context,
    buttonsArrayApi,
    [...widgetArrays.links, ...slideArrays.links, ...featureArrays.links].map(
      (link) => link.buttonsArrayId,
    ),
  );
  const arrayButtons = useScopedLinks(
    context,
    buttonsArraysToButtonsApi,
    "buttonsArrayId",
    [...arrays.records.keys()],
  );
  const buttons = useScopedRecords(
    context,
    buttonApi,
    arrayButtons.links.map((link) => link.buttonId),
  );
  const buttonFiles = useScopedLinks(
    context,
    buttonsToFileStorageModuleFilesApi,
    "buttonId",
    [...buttons.records.keys()],
  );

  const filesByButton = new Map(
    buttonFiles.links.map((link) => [
      link.buttonId,
      link.fileStorageModuleFileId,
    ]),
  );
  const grouped = new Map<string, IPublicationMaterialButton[]>();
  for (const { id, buttonsArrayId, buttonId } of arrayButtons.links) {
    const button = buttons.records.get(buttonId);
    if (!button?.title || !button.url) continue;
    const group = grouped.get(buttonsArrayId) ?? [];
    const fileId = filesByButton.get(buttonId);
    group.push({
      relationId: id,
      title: button.title,
      url: button.url,
      ...(fileId && { fileStorageModuleFileId: fileId }),
    });
    grouped.set(buttonsArrayId, group);
  }

  const records = new Map<string, IPublicationMaterial>();
  function append(
    widgetId: string,
    kind: IPublicationMaterial["kind"],
    row: IPublicationMaterialItem,
  ) {
    const material = records.get(widgetId) ?? { kind, items: [] };
    if (material.kind !== kind) return;
    material.items.push(row);
    records.set(widgetId, material);
  }
  for (const { widgetId, sliderId } of widgetSliders.links) {
    for (const link of sliderSlides.links) {
      if (link.sliderId !== sliderId) continue;
      const slide = slides.records.get(link.slideId);
      if (!slide) continue;
      const file = slideFiles.links.find(({ slideId }) => slideId === slide.id);
      const array = slideArrays.links.find(
        ({ slideId }) => slideId === slide.id,
      );
      append(
        widgetId,
        "slider",
        item(
          link.id,
          slide,
          file?.fileStorageModuleFileId,
          array && grouped.get(array.buttonsArrayId),
        ),
      );
    }
  }
  for (const { id, widgetId, featureId } of widgetFeatures.links) {
    const feature = features.records.get(featureId);
    if (!feature) continue;
    const file = featureFiles.links.find(
      (link) => link.featureId === featureId,
    );
    const array = featureArrays.links.find(
      (link) => link.featureId === featureId,
    );
    append(
      widgetId,
      "features",
      item(
        id,
        feature,
        file?.fileStorageModuleFileId,
        array && grouped.get(array.buttonsArrayId),
      ),
    );
  }
  for (const { widgetId, buttonsArrayId } of widgetArrays.links) {
    for (const button of grouped.get(buttonsArrayId) ?? [])
      append(widgetId, "buttons", button);
  }
  for (const {
    id,
    widgetId,
    fileStorageModuleFileId,
    description,
  } of widgetFiles.links) {
    append(widgetId, "media", {
      relationId: id,
      fileStorageModuleFileId,
      ...(description && { description }),
    });
  }
  for (const { id, widgetId, logotypeId } of widgetLogotypes.links) {
    const logo = logotypes.records.get(logotypeId);
    if (!logo) continue;
    const file = logoFiles.links.find((link) => link.logotypeId === logotypeId);
    append(widgetId, "logotype", item(id, logo, file?.fileStorageModuleFileId));
  }

  const queries = [
    widgetSliders,
    widgetFeatures,
    widgetArrays,
    widgetFiles,
    widgetLogotypes,
    sliders,
    features,
    logotypes,
    sliderSlides,
    slides,
    slideFiles,
    slideArrays,
    featureFiles,
    featureArrays,
    logoFiles,
    arrays,
    arrayButtons,
    buttons,
    buttonFiles,
  ].flatMap((read) => read.queries);
  return { records, queries };
}
