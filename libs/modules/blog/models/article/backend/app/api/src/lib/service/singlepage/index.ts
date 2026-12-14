import { createModule } from "../module";
import { createModules } from "@sps/blog/backend/app/api/src/lib/modules";
import "reflect-metadata";
import { injectFromBase, injectable } from "inversify";
import { CRUDService } from "@sps/shared-backend-api";
import { Table } from "@sps/blog/models/article/backend/repository/database";
import type { IModel as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import type { IModel as IWidget } from "@sps/website-builder/models/widget/sdk/model";
import type { Repository } from "../../repository";

interface IArticleContent {
  articlesToWebsiteBuilderModuleWidgets: (IPlacement & {
    websiteBuilderModuleWidget: IWidget | null;
  })[];
}

@injectable()
@injectFromBase()
export class Service extends CRUDService<(typeof Table)["$inferSelect"]> {
  declare repository: Repository;

  get modules() {
    return this.appAssembly.getOrCreate(createModules);
  }

  get module() {
    return this.appAssembly.getOrCreate(createModule);
  }

  /** Called after the owner has authorized this article in the same snapshot. */
  async populatePrivateWidgets(
    article: typeof Table.$inferSelect,
    placements: IPlacement[],
  ) {
    const [populated] = await this.populate<IArticleContent>(
      {},
      {
        read: async () => [article],
        children: {
          articlesToWebsiteBuilderModuleWidgets:
            this.module.articlesToWebsiteBuilderModuleWidgets.privateWidgetBranch(
              article.id,
              placements,
            ),
        },
      },
    );
    return populated.articlesToWebsiteBuilderModuleWidgets.flatMap(
      ({ websiteBuilderModuleWidget: widget, ...placement }) =>
        widget ? [{ placement, widget }] : [],
    );
  }

  withArticleWriteLock<T>(id: string, operation: () => Promise<T>) {
    return this.repository.inTransaction(async () => {
      await this.repository.lockForWrite(id);
      return operation();
    });
  }

  override delete(props: { id: string }) {
    return this.withArticleWriteLock(props.id, () => super.delete(props));
  }
}
