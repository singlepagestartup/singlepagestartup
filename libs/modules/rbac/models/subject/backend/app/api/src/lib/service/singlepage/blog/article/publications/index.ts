import { Service as Audience } from "../../../../startup/blog/article/publications/audience";
import { Service as DeleteWidget } from "../../../../startup/blog/article/publications/delete-widget";
import { Service as UpdateWidgetVisibility } from "../../../../startup/blog/article/publications/update-widget-visibility";
import { Service as ReorderWidgets } from "../../../../startup/blog/article/publications/reorder-widgets";
import { Service as FindWidget } from "../../../../startup/blog/article/publications/find-widget";
import { Service as FindWidgets } from "../../../../startup/blog/article/publications/find-widgets";
import { Service as UpdateProducts } from "../../../../startup/blog/article/publications/update-products";
import { Service as UpdateCover } from "../../../../startup/blog/article/publications/update-cover";
import { Service as MigrateOwners } from "../../../../startup/blog/article/publications/migrate-owners";
import { Service as PlacementOwner } from "../../../../startup/blog/article/publications/placement-owner";
import { Service as WidgetOwner } from "../../../../startup/blog/article/publications/widget-owner";
import { Service as ArticleOwner } from "../../../../startup/blog/article/publications/article-owner";
import { Service as ProfileOwner } from "../../../../startup/blog/article/publications/profile-owner";
import {
  publicationMaterialFileIds,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  route as articleRoute,
  type IModel as IArticle,
} from "@sps/blog/models/article/sdk/model";
import { route as productPlacementRoute } from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import { type IModel as IPlacement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  samePublicationMaterial,
  type IPublicationDetail,
  type IPublicationSummary,
  type IArticleContentInput,
  type IPublicationWidgetInput,
  type IPublicationWidget,
} from "@sps/rbac/models/subject/sdk/model";

import type { Service as Subject } from "../../../index";
import { PublicationImages } from "../../../../startup/blog/article/publication-images";

import {
  filter,
  localized,
  sameText,
  articleSeo,
  articleUnavailable,
  linkedProductIds,
  groupBy,
} from "./utils";
import { Service as Workspace } from "../../../../startup/blog/article/publications/workspace";
import { Service as Create } from "../../../../startup/blog/article/publications/create";
import { Service as Update } from "../../../../startup/blog/article/publications/update";
import { Service as Delete } from "../../../../startup/blog/article/publications/delete";
import { Service as CreateWidget } from "../../../../startup/blog/article/publications/create-widget";
import { Service as UpdateWidget } from "../../../../startup/blog/article/publications/update-widget";
import { Service as File } from "../../../../startup/blog/article/publications/file";
export type TArticleChanges = Partial<
  Pick<
    IArticle,
    | "metadata"
    | "variant"
    | "slug"
    | "adminTitle"
    | "title"
    | "subtitle"
    | "description"
  >
>;

export interface IProfileScope {
  subjectId: string;
  profileId: string;
}

export interface IArticleScope extends IProfileScope {
  articleId: string;
}

export interface IWidgetScope extends IArticleScope {
  placementId: string;
}

export interface IDeleteArticleScope extends IArticleScope {
  cascade?: boolean;
}

export class Service {
  constructor(readonly subject: Subject) {}

  get migrateWidgetOwners() {
    const action = new MigrateOwners(this);
    return action.execute.bind(action);
  }

  get workspace() {
    const action = new Workspace(this);
    return action.execute.bind(action);
  }

  get create() {
    const action = new Create(this);
    return action.execute.bind(action);
  }

  get update() {
    const action = new Update(this);
    return action.execute.bind(action);
  }

  get delete() {
    const action = new Delete(this);
    return action.execute.bind(action);
  }

  get updateCover() {
    const action = new UpdateCover(this);
    return action.execute.bind(action);
  }
  get updateProducts() {
    const action = new UpdateProducts(this);
    return action.execute.bind(action);
  }
  get findWidgets() {
    const action = new FindWidgets(this);
    return action.execute.bind(action);
  }
  get findWidget() {
    const action = new FindWidget(this);
    return action.execute.bind(action);
  }
  get reorderWidgets() {
    const action = new ReorderWidgets(this);
    return action.execute.bind(action);
  }
  get updateWidgetVisibility() {
    const action = new UpdateWidgetVisibility(this);
    return action.execute.bind(action);
  }
  get deleteWidget() {
    const action = new DeleteWidget(this);
    return action.execute.bind(action);
  }

  get createWidget() {
    const action = new CreateWidget(this);
    return action.execute.bind(action);
  }

  get updateWidget() {
    const action = new UpdateWidget(this);
    return action.execute.bind(action);
  }

  get file() {
    const action = new File(this);
    return action.execute.bind(action);
  }

  get audience() {
    return new Audience(this);
  }

  get blog() {
    return this.subject.modules.blog;
  }

  get publicationImages() {
    return new PublicationImages(this.subject);
  }

  get authors() {
    return this.subject.modules.social.profilesToBlogModuleArticles;
  }

  protected async isAuthorSubject(subjectId: string) {
    const actor = await this.subject.authenticationMe({ subjectId });
    return actor?.variant === "default" && actor.authenticated;
  }

  async assertActor(subjectId: string) {
    if (!(await this.isAuthorSubject(subjectId))) {
      throw new Error("Permission error. A registered account is required");
    }
  }

  async ownedProfiles(subjectId: string, profileId?: string) {
    const ownership = this.subject.module.subjectsToSocialModuleProfiles;
    const owned = await ownership.find(
      filter({
        subjectId,
        variant: "default",
        ...(profileId ? { socialModuleProfileId: profileId } : {}),
      }),
    );
    const profileIds = [
      ...new Set(owned.map((link) => link.socialModuleProfileId)),
    ];
    if (!profileIds.length) {
      return [];
    }

    const [links, profiles] = await Promise.all([
      ownership.find(filter({ socialModuleProfileId: profileIds })),
      this.subject.modules.social.profile.find(filter({ id: profileIds })),
    ]);
    const owners = groupBy(links, (link) => link.socialModuleProfileId);
    return profiles.filter((profile) => {
      const entries = owners.get(profile.id);
      return (
        ["default", "telegram"].includes(profile.variant) &&
        entries?.length === 1 &&
        entries[0].subjectId === subjectId &&
        entries[0].variant === "default"
      );
    });
  }

  get assertProfile() {
    const policy = new ProfileOwner(this);
    return policy.execute.bind(policy);
  }

  async publicationOwner(articleId: string) {
    const owners = await this.subject.module.subjectsToBlogModuleArticles.find(
      filter({ blogModuleArticleId: articleId }),
    );
    if (!owners.some(({ variant }) => variant === "publication")) {
      return undefined;
    }
    if (owners.length !== 1) {
      return null;
    }
    const authors = await this.authors.find(
      filter({ blogModuleArticleId: articleId }),
    );
    return authors.length === 1 && authors[0].variant === "default"
      ? {
          subjectId: owners[0].subjectId,
          profileId: authors[0].profileId,
          assignmentDate: owners[0].createdAt,
          authorDate: authors[0].createdAt,
        }
      : null;
  }

  async ownsManagedArticle(scope: IArticleScope) {
    const owner = await this.publicationOwner(scope.articleId);
    return (
      owner?.subjectId === scope.subjectId &&
      owner.profileId === scope.profileId
    );
  }

  isPublication(article: IArticle) {
    // A hidden article outside this workflow may have been withdrawn by an administrator.
    if (article.variant === "hidden") {
      const visibility = article.metadata?.publicationVisibility;
      return visibility === "private" || visibility === "public";
    }
    return ["default", "publication-with-private-content"].includes(
      article.variant,
    );
  }

  visibility(article: IArticle): IPublicationSummary["visibility"] {
    const restricted =
      article.variant === "publication-with-private-content" ||
      (article.variant === "hidden" &&
        article.metadata?.publicationVisibility === "private");
    return restricted ? "private" : "public";
  }

  get managedArticle() {
    const policy = new ArticleOwner(this);
    return policy.execute.bind(policy);
  }

  async readProductRoles(owner: IProfileScope, articleId: string) {
    try {
      const links = await this.accessProducts(articleId);
      const roles = await this.subject.authorPublicationProducts.resolveRoles(
        owner,
        linkedProductIds(links),
      );
      return new Set(roles.values());
    } catch (error) {
      if ([403, 404, 409].includes(getHttpErrorType(error).status)) {
        return new Set<string>();
      }
      throw error;
    }
  }

  async privateWidgetProductRoles(articleId: string) {
    const owner = await this.publicationOwner(articleId);
    if (!owner) {
      return new Set<string>();
    }
    const article = await this.blog.article.findById({ id: articleId });
    if (!article || article.variant === "hidden") {
      return new Set<string>();
    }
    return this.readProductRoles(owner, articleId);
  }

  accessProducts(articleId: string) {
    return this.blog.articlesToEcommerceModuleProducts.find(
      filter({ articleId, variant: "access" }),
    );
  }

  summary(article: IArticle, productIds: string[]): IPublicationSummary {
    return {
      id: article.id,
      slug: article.slug,
      title: localized(article.title),
      subtitle: localized(article.subtitle),
      variant: article.variant,
      visibility: this.visibility(article),
      productIds,
      productId: productIds.length === 1 ? productIds[0] : null,
      updatedAt: article.updatedAt.toISOString(),
    };
  }

  async files(subjectId: string, articleId: string, cascade = false) {
    const links =
      await this.blog.articlesToFileStorageModuleFiles.privatePlacements(
        articleId,
      );
    if (!links.length) {
      return [];
    }
    const fileIds = links.map((link) => link.fileStorageModuleFileId);
    const [owners, allPlacements, files] = await Promise.all([
      this.subject.module.subjectsToFileStorageModuleFiles.find(
        filter({ fileStorageModuleFileId: fileIds }),
      ),
      // Editing assumes one placement per file. A cascade only requires the
      // author's ownership and must not stop at another article's placement.
      cascade
        ? undefined
        : this.blog.articlesToFileStorageModuleFiles.placementsForFiles(
            fileIds,
          ),
      this.subject.modules.fileStorage.file.privateContent.metadataByIds(
        fileIds,
      ),
    ]);
    const ownership = groupBy(owners, (owner) => owner.fileStorageModuleFileId);
    const placements =
      allPlacements &&
      groupBy(allPlacements, (placement) => placement.fileStorageModuleFileId);
    const metadata = new Map(files.map((file) => [file.id, file]));
    return links
      .map((link) => {
        const entries = ownership.get(link.fileStorageModuleFileId);
        const file = metadata.get(link.fileStorageModuleFileId);
        if (
          entries?.length !== 1 ||
          entries[0].subjectId !== subjectId ||
          entries[0].variant !== "publication-owner" ||
          (placements &&
            placements.get(link.fileStorageModuleFileId)?.length !== 1) ||
          !file?.privateDigest
        ) {
          throw new Error("Conflict error. Publication file ownership changed");
        }
        return { placement: link, file };
      })
      .sort(
        (a, b) =>
          a.placement.orderIndex - b.placement.orderIndex ||
          a.placement.id.localeCompare(b.placement.id),
      );
  }

  get widgetOwners() {
    return this.subject.modules.social.profilesToWebsiteBuilderModuleWidgets;
  }

  get assertOwnedWidgets() {
    const policy = new WidgetOwner(this);
    return policy.execute.bind(policy);
  }

  get assertPlacement() {
    const policy = new PlacementOwner(this);
    return policy.execute.bind(policy);
  }

  // Ordinary Website Builder placements added in Admin have no publication owner.
  // Never claim them for the selected profile, include them in reorder, or edit their grants.
  async managedPlacements(articleId: string) {
    const rows =
      await this.blog.articlesToWebsiteBuilderModuleWidgets.publicationPlacements(
        articleId,
      );
    // An older private Widget may also have an ordinary Admin placement.
    // The editor only owns the original private placement in that case.
    const restricted = new Set(
      rows
        .filter((row) => row.variant === "private")
        .map((row) => row.websiteBuilderModuleWidgetId),
    );
    const ids = rows
      .filter(
        (row) =>
          row.variant === "default" &&
          !restricted.has(row.websiteBuilderModuleWidgetId),
      )
      .map((row) => row.websiteBuilderModuleWidgetId);
    if (!ids.length) return rows.filter((row) => row.variant === "private");
    const owners = await this.widgetOwners.find(
      filter({
        websiteBuilderModuleWidgetId: ids,
        variant: "publication-owner",
      }),
    );
    const managed = new Set(
      owners.map((row) => row.websiteBuilderModuleWidgetId),
    );
    return rows.filter(
      (row) =>
        row.variant === "private" ||
        managed.has(row.websiteBuilderModuleWidgetId),
    );
  }

  async widgetDetails(
    { subjectId, profileId }: IProfileScope,
    articleId: string,
    placementId?: string,
  ) {
    const widgetService = this.blog.articlesToWebsiteBuilderModuleWidgets;
    const [rows, files] = await Promise.all([
      this.managedPlacements(articleId),
      this.files(subjectId, articleId),
    ]);
    const placements = placementId
      ? rows.filter((row) => row.id === placementId)
      : rows;
    if (placementId && placements.length !== 1) return articleUnavailable();
    await this.assertOwnedWidgets(profileId, placements);
    const widgets = await widgetService.publicationWidgets(placements);
    if (widgets.length !== placements.length) {
      return articleUnavailable();
    }
    const blocks: IPublicationWidget[] = await Promise.all(
      widgets.map(async ({ placement, widget }) => {
        const material =
          await this.subject.modules.websiteBuilder.widget.publicationMaterial(
            placement.websiteBuilderModuleWidgetId,
          );
        return {
          placementId: placement.id,
          websiteBuilderModuleWidgetId: widget.id,
          visibility:
            placement.variant === "private"
              ? ("private" as const)
              : ("public" as const),
          orderIndex: placement.orderIndex,
          title: localized(widget.title),
          ...(material?.kind === "media" &&
            (widget.subtitle?.ru || widget.subtitle?.en) && {
              caption: localized(widget.subtitle),
            }),
          description: localized(widget.description),
          ...(material ? { material } : {}),
        };
      }),
    );
    const inlineFileIds = new Set(
      blocks.flatMap(({ material }) =>
        material ? [...publicationMaterialFileIds(material)] : [],
      ),
    );
    const ownedFiles = new Set(files.map(({ file }) => file.id));
    for (const id of inlineFileIds) {
      if (!ownedFiles.has(id)) {
        return articleUnavailable();
      }
    }
    return { blocks, files, inlineFileIds };
  }

  async detail(
    scope: IProfileScope,
    article: IArticle,
  ): Promise<IPublicationDetail> {
    const [access, { blocks, files, inlineFileIds }] = await Promise.all([
      this.accessProducts(article.id),
      this.widgetDetails(scope, article.id),
    ]);
    const [description, cover] = await Promise.all([
      this.publicationImages.forEditor(
        article.id,
        localized(article.description),
      ),
      this.publicationImages.cover(article.id),
    ]);
    const seo = articleSeo(article);
    return {
      ...this.summary(article, linkedProductIds(access)),
      description: localized(description),
      ...(cover && { cover }),
      ...(Object.keys(seo).length && { seo }),
      widgets: blocks,
      privateFiles: files.map(({ file, placement }) => ({
        id: file.id,
        name: file.adminTitle,
        mimeType: file.mimeType || "application/octet-stream",
        orderIndex: placement.orderIndex,
        ...(placement.variant === "publication-private-download"
          ? { purpose: "download" as const }
          : (placement.variant === "publication-private" ||
              inlineFileIds.has(file.id)) && {
              purpose: "material" as const,
            }),
      })),
    };
  }

  async requireRoles(
    scope: IProfileScope,
    productIds: string[],
    added: string[] = [],
  ) {
    const roles = await this.subject.authorPublicationProducts.attachRoles(
      scope,
      productIds,
      added,
    );
    if (roles.size !== productIds.length) {
      throw new Error("Not Found error. Publication product is unavailable");
    }
    return roles;
  }

  async attachProduct(articleId: string, productId: string) {
    const placement = await this.blog.articlesToEcommerceModuleProducts.create({
      data: {
        articleId,
        ecommerceModuleProductId: productId,
        variant: "access",
      },
    });
    await this.subject.protectedContent.issueRecordPermissions(
      [productPlacementRoute + "/" + placement.id],
      [],
    );
  }

  async setDraftAccess(subjectId: string, articleId: string, hidden: boolean) {
    const path = articleRoute + "/" + articleId;
    const access = this.subject.protectedContent;
    const { permissions, links } = await access.grants([path], ["GET", "HEAD"]);
    const owner = hidden
      ? await access.personalRoleId(subjectId)
      : await access.existingPersonalRoleId(subjectId);
    // Never replace a custom policy with the author's publication defaults.
    const expected = hidden
      ? links.length === 0
      : links.length === 1 && links[0].roleId === owner;
    if (
      permissions.length !== 1 ||
      permissions[0].method !== "GET" ||
      !expected
    ) {
      throw new Error("Conflict error. Article access has changed");
    }
    if (hidden) {
      await access.issueRecordPermissions([path], [owner]);
    } else {
      await access.setRole(path, ["GET"], owner, false);
      await access.issueRecordPermissions([path], []);
    }
  }

  articleFields(input: IArticleContentInput) {
    return {
      adminTitle: input.title.en || input.title.ru,
      title: input.title,
      subtitle: input.subtitle ?? {},
      description: input.description,
    };
  }

  async save(scope: IArticleScope, data: TArticleChanges) {
    const updated = await this.blog.article.update({
      id: scope.articleId,
      data,
    });
    if (!updated) return articleUnavailable();
    return this.detail(scope, updated);
  }

  async lockProfile(scope: IProfileScope) {
    await this.subject.lockRecord(scope.subjectId);
    await this.subject.modules.social.profile.lockRecord(scope.profileId);
    const links = await this.subject.module.subjectsToSocialModuleProfiles.find(
      filter({ socialModuleProfileId: scope.profileId }),
    );
    for (const link of links) {
      await this.subject.module.subjectsToSocialModuleProfiles.lockRecord(
        link.id,
      );
    }
    await this.assertProfile(scope);
  }

  async lockFiles(articleId: string) {
    const files = this.blog.articlesToFileStorageModuleFiles;
    const links = await files.privatePlacements(articleId);
    if (!links.length) {
      return;
    }
    const ids = links.map((link) => link.fileStorageModuleFileId).sort();
    await this.subject.modules.fileStorage.file.privateContent.metadataByIds(
      ids,
      { lock: true },
    );
    const ownership = this.subject.module.subjectsToFileStorageModuleFiles;
    const owners = await ownership.find(
      filter({ fileStorageModuleFileId: ids }),
    );
    for (const owner of owners) {
      await ownership.lockRecord(owner.id);
    }
    for (const link of links) {
      await files.lockRecord(link.id);
    }
  }

  withArticleLock<T>(scope: IArticleScope, operation: () => Promise<T>) {
    const { articleId } = scope;
    return this.subject.repository.withArticleFileLock(
      [`article:${articleId}`],
      () =>
        this.blog.article.withArticleWriteLock(articleId, async () => {
          await this.lockProfile(scope);
          const owners = this.subject.module.subjectsToBlogModuleArticles;
          const [ownership, authors] = await Promise.all([
            owners.find(filter({ blogModuleArticleId: articleId })),
            this.authors.find(filter({ blogModuleArticleId: articleId })),
          ]);
          for (const link of ownership) {
            await owners.lockRecord(link.id);
          }
          for (const link of authors) {
            await this.authors.lockRecord(link.id);
          }
          await this.managedArticle(scope);
          await this.lockFiles(articleId);
          return operation();
        }),
      true,
    );
  }

  async existingRoles(
    subjectId: string,
    productIds: readonly string[],
    placements: readonly IPlacement[],
    filePlacementIds: readonly string[],
  ) {
    const productRoles =
      await this.subject.authorPublicationProducts.revocationRoles(productIds);
    if (!placements.length && !filePlacementIds.length) {
      return { roleIds: [], productRoles };
    }
    const owner =
      await this.subject.protectedContent.existingPersonalRoleId(subjectId);
    const roleIds = [owner, ...productRoles];
    await this.subject.publicationGrants.assertGrantedRoles(
      placements,
      filePlacementIds,
      roleIds,
    );
    return { roleIds, productRoles };
  }

  // Legacy inline uploads used the standalone placement variant. Keep their
  // material scope while the former widget still identifies their purpose.
  async preserveMaterialFileScope(
    articleId: string,
    placements: readonly IPlacement[],
    previous?: IPublicationMaterial,
  ) {
    const ids = new Set<string>();
    for (const placement of placements) {
      const material =
        previous ??
        (await this.subject.modules.websiteBuilder.widget.publicationMaterial(
          placement.websiteBuilderModuleWidgetId,
        ));
      if (material) {
        for (const id of publicationMaterialFileIds(material)) {
          ids.add(id);
        }
      }
    }
    if (!ids.size) {
      return;
    }
    const links = this.blog.articlesToFileStorageModuleFiles;
    const files = await links.privatePlacements(articleId);
    for (const link of files) {
      if (link.variant === "private" && ids.has(link.fileStorageModuleFileId)) {
        await links.update({
          id: link.id,
          data: { variant: "publication-private" },
        });
      }
    }
  }

  async assertMaterialFiles(
    { subjectId, articleId }: IArticleScope,
    material: IPublicationMaterial,
  ) {
    const fileIds = publicationMaterialFileIds(material);
    if (!fileIds.size) {
      return;
    }
    const files = await this.files(subjectId, articleId);
    const owned = new Map(files.map((entry) => [entry.file.id, entry]));
    for (const id of fileIds) {
      const record = owned.get(id);
      if (!record) {
        throw new Error(
          "Not Found error. Publication material file is unavailable",
        );
      }
      if (
        material.kind === "media" &&
        material.items.length > 1 &&
        (record.placement.variant === "publication-private-download" ||
          !record.file.mimeType?.startsWith("image/"))
      ) {
        throw new Error(
          "Validation error. Only photos can share a media block",
        );
      }
    }
  }

  async prepareWidget(
    scope: IArticleScope,
    input: IPublicationWidgetInput,
    article: IArticle,
    placements: Awaited<
      ReturnType<
        Service["blog"]["articlesToWebsiteBuilderModuleWidgets"]["publicationPlacements"]
      >
    >,
    placementId?: string,
  ) {
    const service = this.blog.articlesToWebsiteBuilderModuleWidgets;
    const widgetService = this.subject.modules.websiteBuilder.widget;
    if (input.material) {
      await this.assertMaterialFiles(scope, input.material);
    }

    const slot = placements.find(
      ({ id, orderIndex }) =>
        id !== placementId && orderIndex === input.orderIndex,
    );
    if (slot) {
      const [saved] = await service.publicationWidgets([slot]);
      if (
        !placementId &&
        (slot.variant === "private" ? "private" : "public") ===
          input.visibility &&
        saved &&
        sameText(saved.widget.title, input.title) &&
        sameText(saved.widget.subtitle, input.caption) &&
        sameText(saved.widget.description, input.description)
      ) {
        const currentMaterial = await widgetService.publicationMaterial(
          slot.websiteBuilderModuleWidgetId,
        );
        if (samePublicationMaterial(currentMaterial, input.material)) {
          return undefined;
        }
      }
      throw new Error(
        "Conflict error. Publication widget position is already in use",
      );
    }
    const previous = placements.find(({ id }) => id === placementId);
    if (placementId && !previous) {
      throw new Error("Not Found error. Article Widget not found");
    }

    const previousMaterial = previous
      ? await widgetService.publicationMaterial(
          previous.websiteBuilderModuleWidgetId,
        )
      : undefined;
    const material =
      input.material === undefined ? previousMaterial : input.material;
    if (input.caption && material?.kind !== "media") {
      throw new Error("Validation error. Only media can have a caption");
    }
    const hasBody = Boolean(input.description.en || input.description.ru);
    const hasTitle = Boolean(input.title.en || input.title.ru);
    if (material && material.kind !== "media" && (hasTitle || hasBody)) {
      // Existing compositions can keep editing their original text fields.
      const [saved] =
        previous && previousMaterial && previousMaterial.kind !== "media"
          ? await service.publicationWidgets([previous])
          : [];
      const { title, description } = saved?.widget ?? {};
      if (
        (hasTitle && !title?.ru && !title?.en) ||
        (hasBody && !description?.ru && !description?.en)
      ) {
        throw new Error(
          `Validation error. Use a separate publication block for ${material.kind}. To attach photos or a single file to text, use material.kind "media".`,
        );
      }
    }
    if (!material && !hasBody) {
      throw new Error(
        "Validation error. Publication widget requires text or material",
      );
    }
    const caption =
      previousMaterial?.kind === "media" && material?.kind !== "media"
        ? {}
        : input.caption;
    const data = {
      articleId: article.id,
      visibility: input.visibility,
      hasMaterial: Boolean(material),
      orderIndex: input.orderIndex,
      title: input.title,
      ...(caption && { subtitle: caption }),
      description: input.description,
    };

    return { data, previous, previousMaterial };
  }
}
