"use client";

import * as Button from "@sps/website-builder/models/button/sdk/model";
import * as ButtonsArray from "@sps/website-builder/models/buttons-array/sdk/model";
import * as Feature from "@sps/website-builder/models/feature/sdk/model";
import * as Logotype from "@sps/website-builder/models/logotype/sdk/model";
import * as Slide from "@sps/website-builder/models/slide/sdk/model";
import * as Slider from "@sps/website-builder/models/slider/sdk/model";
import * as ButtonsArraysToButtons from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/model";
import { api as buttonsArraysToButtonsApi } from "@sps/website-builder/relations/buttons-arrays-to-buttons/sdk/client";
import * as ButtonsToFiles from "@sps/website-builder/relations/buttons-to-file-storage-module-files/sdk/model";
import { api as buttonsToFilesApi } from "@sps/website-builder/relations/buttons-to-file-storage-module-files/sdk/client";
import * as FeaturesToButtonsArrays from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/model";
import { api as featuresToButtonsArraysApi } from "@sps/website-builder/relations/features-to-buttons-arrays/sdk/client";
import * as FeaturesToFiles from "@sps/website-builder/relations/features-to-file-storage-module-files/sdk/model";
import { api as featuresToFilesApi } from "@sps/website-builder/relations/features-to-file-storage-module-files/sdk/client";
import * as LogotypesToFiles from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/model";
import { api as logotypesToFilesApi } from "@sps/website-builder/relations/logotypes-to-file-storage-module-files/sdk/client";
import * as SlidersToSlides from "@sps/website-builder/relations/sliders-to-slides/sdk/model";
import { api as slidersToSlidesApi } from "@sps/website-builder/relations/sliders-to-slides/sdk/client";
import * as SlidesToButtonsArrays from "@sps/website-builder/relations/slides-to-buttons-arrays/sdk/model";
import { api as slidesToButtonsArraysApi } from "@sps/website-builder/relations/slides-to-buttons-arrays/sdk/client";
import * as SlidesToFiles from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/model";
import { api as slidesToFilesApi } from "@sps/website-builder/relations/slides-to-file-storage-module-files/sdk/client";
import * as WidgetsToButtonsArrays from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/model";
import { api as widgetsToButtonsArraysApi } from "@sps/website-builder/relations/widgets-to-buttons-arrays/sdk/client";
import * as WidgetsToFeatures from "@sps/website-builder/relations/widgets-to-features/sdk/model";
import { api as widgetsToFeaturesApi } from "@sps/website-builder/relations/widgets-to-features/sdk/client";
import * as WidgetsToFiles from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/model";
import { api as widgetsToFilesApi } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/sdk/client";
import * as WidgetsToLogotypes from "@sps/website-builder/relations/widgets-to-logotypes/sdk/model";
import { api as widgetsToLogotypesApi } from "@sps/website-builder/relations/widgets-to-logotypes/sdk/client";
import * as WidgetsToSliders from "@sps/website-builder/relations/widgets-to-sliders/sdk/model";
import { api as widgetsToSlidersApi } from "@sps/website-builder/relations/widgets-to-sliders/sdk/client";
import type {
  IPublicationMaterial,
  IPublicationMaterialButton,
  IPublicationMaterialItem,
} from "@sps/website-builder/models/widget/sdk/model";
import { useLinks, useRecords } from "./queries";

interface IItem {
  id: string;
  title?: IPublicationMaterialItem["title"] | null;
  description?: IPublicationMaterialItem["description"] | null;
  url?: string | null;
}

function item(
  row: IItem,
  fileId?: string,
  buttons?: IPublicationMaterialButton[],
): IPublicationMaterialItem {
  return {
    ...(row.title && { title: row.title }),
    ...(row.description && { description: row.description }),
    ...(row.url && { url: row.url }),
    ...(fileId && { fileStorageModuleFileId: fileId }),
    ...(buttons?.length && { buttons }),
  };
}

/** Descend only through granted links and granted endpoints. File bytes use the Subject media reader. */
export function usePublicationMaterials(
  subjectId: string,
  widgetIds: string[],
) {
  const widgetSliders = useLinks(
    subjectId,
    WidgetsToSliders,
    widgetsToSlidersApi,
    "widgetId",
    widgetIds,
  );
  const widgetFeatures = useLinks(
    subjectId,
    WidgetsToFeatures,
    widgetsToFeaturesApi,
    "widgetId",
    widgetIds,
  );
  const widgetArrays = useLinks(
    subjectId,
    WidgetsToButtonsArrays,
    widgetsToButtonsArraysApi,
    "widgetId",
    widgetIds,
  );
  const widgetFiles = useLinks(
    subjectId,
    WidgetsToFiles,
    widgetsToFilesApi,
    "widgetId",
    widgetIds,
  );
  const widgetLogotypes = useLinks(
    subjectId,
    WidgetsToLogotypes,
    widgetsToLogotypesApi,
    "widgetId",
    widgetIds,
  );

  const sliders = useRecords<Slider.IModel>(
    subjectId,
    Slider,
    widgetSliders.links.map((link) => link.sliderId),
  );
  const features = useRecords<Feature.IModel>(
    subjectId,
    Feature,
    widgetFeatures.links.map((link) => link.featureId),
  );
  const logotypes = useRecords<Logotype.IModel>(
    subjectId,
    Logotype,
    widgetLogotypes.links.map((link) => link.logotypeId),
  );
  const sliderSlides = useLinks(
    subjectId,
    SlidersToSlides,
    slidersToSlidesApi,
    "sliderId",
    [...sliders.records.keys()],
  );
  const slides = useRecords<Slide.IModel>(
    subjectId,
    Slide,
    sliderSlides.links.map((link) => link.slideId),
  );

  const slideIds = [...slides.records.keys()];
  const featureIds = [...features.records.keys()];
  const slideFiles = useLinks(
    subjectId,
    SlidesToFiles,
    slidesToFilesApi,
    "slideId",
    slideIds,
  );
  const slideArrays = useLinks(
    subjectId,
    SlidesToButtonsArrays,
    slidesToButtonsArraysApi,
    "slideId",
    slideIds,
  );
  const featureFiles = useLinks(
    subjectId,
    FeaturesToFiles,
    featuresToFilesApi,
    "featureId",
    featureIds,
  );
  const featureArrays = useLinks(
    subjectId,
    FeaturesToButtonsArrays,
    featuresToButtonsArraysApi,
    "featureId",
    featureIds,
  );
  const logoFiles = useLinks(
    subjectId,
    LogotypesToFiles,
    logotypesToFilesApi,
    "logotypeId",
    [...logotypes.records.keys()],
  );

  const arrays = useRecords<ButtonsArray.IModel>(
    subjectId,
    ButtonsArray,
    [...widgetArrays.links, ...slideArrays.links, ...featureArrays.links].map(
      (link) => link.buttonsArrayId,
    ),
  );
  const arrayButtons = useLinks(
    subjectId,
    ButtonsArraysToButtons,
    buttonsArraysToButtonsApi,
    "buttonsArrayId",
    [...arrays.records.keys()],
  );
  const buttons = useRecords<Button.IModel>(
    subjectId,
    Button,
    arrayButtons.links.map((link) => link.buttonId),
  );
  const buttonFiles = useLinks(
    subjectId,
    ButtonsToFiles,
    buttonsToFilesApi,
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
  for (const { buttonsArrayId, buttonId } of arrayButtons.links) {
    const button = buttons.records.get(buttonId);
    if (!button?.title || !button.url) continue;
    const group = grouped.get(buttonsArrayId) ?? [];
    const fileId = filesByButton.get(buttonId);
    group.push({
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
          slide,
          file?.fileStorageModuleFileId,
          array && grouped.get(array.buttonsArrayId),
        ),
      );
    }
  }
  for (const { widgetId, featureId } of widgetFeatures.links) {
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
  for (const { widgetId, fileStorageModuleFileId } of widgetFiles.links) {
    append(widgetId, "media", { fileStorageModuleFileId });
  }
  for (const { widgetId, logotypeId } of widgetLogotypes.links) {
    const logo = logotypes.records.get(logotypeId);
    if (!logo) continue;
    const file = logoFiles.links.find((link) => link.logotypeId === logotypeId);
    append(widgetId, "logotype", item(logo, file?.fileStorageModuleFileId));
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
