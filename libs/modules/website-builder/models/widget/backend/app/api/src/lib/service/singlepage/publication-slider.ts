import type { createServices } from "@sps/website-builder/backend/app/api/src/lib/services";

export interface ICreatedSlide {
  slideId: string;
  linkId: string;
  fileLinkId: string;
}

function unavailable(): never {
  throw new Error("Conflict error. Publication carousel is unavailable");
}

function single<T>(rows: T[]) {
  return rows.length === 1 ? rows[0] : unavailable();
}

/** A photo carousel uses ordinary Website Builder records. File lifetime is managed by the publication. */
export class PublicationSlider {
  constructor(private readonly services: ReturnType<typeof createServices>) {}

  async create(fileIds: string[]) {
    const { widget, slider, widgetsToSliders } = this.services;
    const data = { adminTitle: "Publication photo carousel" };
    const owner = await widget.create({
      data: { ...data, variant: "content-collection" },
    });
    const gallery = await slider.create({ data });
    const placement = await widgetsToSliders.create({
      data: { widgetId: owner.id, sliderId: gallery.id },
    });
    const slides: ICreatedSlide[] = [];
    for (const [index, id] of fileIds.entries()) {
      slides.push(await this.add(gallery.id, id, index));
    }
    return {
      widgetId: owner.id,
      sliderId: gallery.id,
      linkId: placement.id,
      slides,
    };
  }

  private async add(
    sliderId: string,
    fileId: string,
    orderIndex: number,
  ): Promise<ICreatedSlide> {
    const { slide, slidersToSlides, slidesToFileStorageModuleFiles } =
      this.services;
    const photo = await slide.create({
      data: { variant: "photo", adminTitle: "Publication photo" },
    });
    const fileLink = await slidesToFileStorageModuleFiles.create({
      data: { slideId: photo.id, fileStorageModuleFileId: fileId },
    });
    const link = await slidersToSlides.create({
      data: { sliderId, slideId: photo.id, orderIndex },
    });
    return { slideId: photo.id, linkId: link.id, fileLinkId: fileLink.id };
  }

  private async load(widgetId: string) {
    const {
      widget,
      slider,
      slide,
      widgetsToSliders,
      slidersToSlides,
      slidesToFileStorageModuleFiles,
    } = this.services;
    const owner = await widget.findById({ id: widgetId });
    if (owner?.variant !== "content-collection") {
      return unavailable();
    }
    const placement = single(
      await widgetsToSliders.find({
        params: {
          filters: {
            and: [{ column: "widgetId", method: "eq", value: widgetId }],
          },
        },
      }),
    );
    const { sliderId } = placement;
    if (!(await slider.findById({ id: sliderId }))) {
      return unavailable();
    }
    const links = await slidersToSlides.find({
      params: {
        filters: {
          and: [{ column: "sliderId", method: "eq", value: sliderId }],
        },
      },
    });
    if (!links.length) {
      return unavailable();
    }
    const ids = links.map((link) => link.slideId);
    const [photos, files] = await Promise.all([
      slide.find({
        params: {
          filters: {
            and: [
              { column: "id", method: "inArray", value: ids },
              { column: "variant", method: "eq", value: "photo" },
            ],
          },
        },
      }),
      slidesToFileStorageModuleFiles.find({
        params: {
          filters: {
            and: [{ column: "slideId", method: "inArray", value: ids }],
          },
        },
      }),
    ]);
    if (photos.length !== ids.length) {
      return unavailable();
    }
    const slides = links
      .toSorted(
        (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
      )
      .map((link) => {
        const file = single(
          files.filter((row) => row.slideId === link.slideId),
        );
        return {
          link,
          fileId: file.fileStorageModuleFileId,
          fileLinkId: file.id,
        };
      });
    return { placement, slides };
  }

  async files(widgetId: string) {
    const { slides } = await this.load(widgetId);
    return slides.map(({ fileId }) => fileId);
  }

  async replace(widgetId: string, fileIds: string[]) {
    const { placement, slides } = await this.load(widgetId);
    const {
      slide,
      slidersToSlides,
      slidesToFileStorageModuleFiles,
      widgetsToSliders,
      slider,
      widget,
    } = this.services;
    for (const { link, fileId, fileLinkId } of slides) {
      const orderIndex = fileIds.indexOf(fileId);
      if (orderIndex < 0) {
        await slidesToFileStorageModuleFiles.delete({ id: fileLinkId });
        await slidersToSlides.delete({ id: link.id });
        await slide.delete({ id: link.slideId });
      } else if (orderIndex !== link.orderIndex) {
        await slidersToSlides.update({ id: link.id, data: { orderIndex } });
      }
    }
    const added: ICreatedSlide[] = [];
    for (const [index, id] of fileIds.entries()) {
      if (!slides.some((item) => item.fileId === id)) {
        added.push(await this.add(placement.sliderId, id, index));
      }
    }
    if (!fileIds.length) {
      await widgetsToSliders.delete({ id: placement.id });
      await slider.delete({ id: placement.sliderId });
      await widget.delete({ id: widgetId });
    }
    return added;
  }
}
