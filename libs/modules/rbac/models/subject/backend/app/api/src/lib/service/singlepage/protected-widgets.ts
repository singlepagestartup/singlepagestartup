import { privatePublicationArticleVariant } from "@sps/blog/models/article/sdk/model";
import {
  type IProtectedWidgetAdminDetail,
  type IProtectedWidgetAdminList,
  type IProtectedWidgetAdminQuery,
  type IProtectedWidgetAdminUpdate,
} from "@sps/rbac/models/subject/sdk/model";
import { publicationWidgetSchema } from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publications";
import { withConsistencySnapshot } from "@sps/shared-backend-api";
import type { SubjectServiceDependencies } from "./index";
import { privateArticleWidgetTextSchema } from "./blog/article/private-widgets";

interface IWidgetSummary {
  id: string;
  title: Record<string, string | undefined> | null;
  updatedAt: Date;
}

function localizedText(value: IWidgetSummary["title"]) {
  return Object.fromEntries(
    Object.entries(value ?? {}).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
}

function summary(widget: IWidgetSummary) {
  return {
    id: widget.id,
    title: localizedText(widget.title),
    updatedAt: widget.updatedAt.toISOString(),
  };
}

export class Service {
  constructor(protected readonly subject: SubjectServiceDependencies) {}

  private get widgets() {
    return this.subject.modules.websiteBuilder.widget;
  }

  async list({
    search,
    offset = 0,
    limit = 25,
  }: IProtectedWidgetAdminQuery): Promise<IProtectedWidgetAdminList> {
    const result = await this.widgets.listProtectedText({
      search,
      offset,
      limit,
    });
    return { items: result.items.map(summary), total: result.total };
  }

  detail(widgetId: string): Promise<IProtectedWidgetAdminDetail> {
    return withConsistencySnapshot(async () => {
      const [widget] = await this.widgets.findProtectedByIds([widgetId]);
      if (!widget) {
        throw new Error("Not Found error. Protected Widget not found");
      }
      const rows =
        await this.subject.modules.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacementsForWidget(
          widgetId,
        );
      const placements = rows.map(({ id, articleId, orderIndex }) => ({
        id,
        articleId,
        orderIndex,
      }));
      return {
        ...summary(widget),
        description: localizedText(widget.description),
        placements,
      };
    });
  }

  protected async validateText(
    text: Pick<IProtectedWidgetAdminUpdate, "title" | "description">,
    placements: IProtectedWidgetAdminDetail["placements"],
  ) {
    const articleIds = [
      ...new Set(placements.map(({ articleId }) => articleId)),
    ];
    if (articleIds.length === 0) {
      return privateArticleWidgetTextSchema.parse(text);
    }
    const articles = await this.subject.modules.blog.article.find({
      params: {
        filters: {
          and: [{ column: "id", method: "inArray", value: articleIds }],
        },
      },
    });
    const publication = articles.some(
      ({ variant }) => variant === privatePublicationArticleVariant,
    );
    if (!publication) {
      return privateArticleWidgetTextSchema.parse(text);
    }
    // The Article validator also checks the position. This endpoint edits text only.
    const { title, description } = publicationWidgetSchema.parse({
      ...text,
      orderIndex: 0,
    });
    if (
      articles.some(
        ({ variant }) => variant !== privatePublicationArticleVariant,
      )
    ) {
      privateArticleWidgetTextSchema.parse({ title, description });
    }
    return { title, description };
  }

  async update(
    widgetId: string,
    { title, description, expectedUpdatedAt }: IProtectedWidgetAdminUpdate,
  ): Promise<IProtectedWidgetAdminDetail> {
    const current = await this.detail(widgetId);
    const expected = new Date(expectedUpdatedAt);
    if (current.updatedAt !== expected.toISOString()) {
      throw new Error(
        "Conflict error. Protected Widget changed since it was opened",
      );
    }
    const text = await this.validateText(
      { title, description },
      current.placements,
    );
    const widget = await this.widgets.updateProtectedText(
      widgetId,
      text,
      expected,
    );
    if (!widget) {
      throw new Error(
        "Conflict error. Protected Widget changed since it was opened",
      );
    }
    return {
      ...summary(widget),
      description: localizedText(widget.description),
      placements: current.placements,
    };
  }
}
