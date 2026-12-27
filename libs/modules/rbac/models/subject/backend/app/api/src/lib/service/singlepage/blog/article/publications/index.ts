import {
  publicationMaterialFileIds,
  publicationPrivateMaterialVariant,
} from "@sps/shared-utils";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  privatePublicationArticleVariant,
  route as articleRoute,
  type IModel as IArticle,
} from "@sps/blog/models/article/sdk/model";
import {
  publicationAccessProductVariant,
  route as productPlacementRoute,
  type IModel as IAccessProduct,
} from "@sps/blog/relations/articles-to-ecommerce-module-products/sdk/model";
import {
  publicationPrivateDownloadVariant,
  route as filePlacementRoute,
} from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import {
  route as fileRoute,
  privatePublicationFileVariant,
} from "@sps/file-storage/models/file/sdk/model";
import {
  publicationInlineMediaSources,
  samePublicationMaterial,
  type IPublicationCreateInput,
  type IPublicationDetail,
  type IPublicationFileInput,
  type IPublicationInlineImageInput,
  type IPublicationSummary,
  type IPublicationUpdateInput,
  type IPublicationWidgetInput,
  type IPublicationWorkspace,
} from "@sps/rbac/models/subject/sdk/model";
import { route as authorRoute } from "@sps/social/relations/profiles-to-blog-module-articles/sdk/model";
import { publicationArticleOwnerVariant } from "@sps/rbac/relations/subjects-to-blog-module-articles/sdk/model";
import { publicationFileOwnerVariant } from "@sps/rbac/relations/subjects-to-file-storage-module-files/sdk/model";
import {
  route as widgetRoute,
  type IPublicationMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import type { Service as Subject } from "../../../index";
import { PublicationImages } from "../../../../startup/blog/article/publication-images";

interface IProfileScope {
  subjectId: string;
  profileId: string;
}

interface IArticleScope extends IProfileScope {
  articleId: string;
}

interface IDeleteArticleScope extends IArticleScope {
  cascade?: boolean;
}

function filter(fields: Record<string, string | string[]>) {
  return {
    params: {
      filters: {
        and: Object.entries(fields).map(([column, value]) => ({
          column,
          method: Array.isArray(value) ? ("inArray" as const) : ("eq" as const),
          value,
        })),
      },
    },
  };
}

function localized(value?: Record<string, string | undefined> | null) {
  return { en: value?.en ?? "", ru: value?.ru ?? "" };
}

function sameText(
  first?: Record<string, string | undefined> | null,
  second?: Record<string, string | undefined> | null,
) {
  return JSON.stringify(localized(first)) === JSON.stringify(localized(second));
}

function articleSeo(article: IArticle) {
  const seo = article.metadata?.seo as IPublicationUpdateInput["seo"];
  const result: NonNullable<IPublicationUpdateInput["seo"]> = {};
  for (const field of ["title", "description"] as const) {
    for (const locale of ["en", "ru"] as const) {
      const value = seo?.[field]?.[locale];
      if (typeof value === "string" && value.trim())
        result[field] = { ...result[field], [locale]: value };
    }
  }
  return result;
}

function articleUnavailable(): never {
  throw new Error("Not Found error. Publication is unavailable");
}

function requestedProductIds(input: IPublicationUpdateInput) {
  if (input.productIds !== undefined) {
    if (input.productId !== undefined) {
      throw new Error("Validation error. Specify access products once");
    }
    return [...new Set(input.productIds)].sort();
  }
  if (input.productId !== undefined) {
    return input.productId === null ? [] : [input.productId];
  }
  return undefined;
}

function linkedProductIds(links: IAccessProduct[]) {
  return [
    ...new Set(links.map((link) => link.ecommerceModuleProductId)),
  ].sort();
}

function groupBy<T>(rows: T[], key: (row: T) => string) {
  const grouped = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const current = grouped.get(id);
    if (current) current.push(row);
    else grouped.set(id, [row]);
  }
  return grouped;
}

export class Service {
  constructor(protected readonly subject: Subject) {}

  private get blog() {
    return this.subject.modules.blog;
  }

  private get publicationImages() {
    return new PublicationImages(this.subject);
  }

  private get authors() {
    return this.subject.modules.social.profilesToBlogModuleArticles;
  }

  protected async isAuthorSubject(subjectId: string) {
    const actor = await this.subject.authenticationMe({ subjectId });
    return actor?.variant === "default" && actor.authenticated;
  }

  private async assertActor(subjectId: string) {
    if (!(await this.isAuthorSubject(subjectId))) {
      throw new Error("Permission error. A registered account is required");
    }
  }

  protected async ownedProfiles(subjectId: string, profileId?: string) {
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
    if (!profileIds.length) return [];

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

  async assertProfile({ subjectId, profileId }: IProfileScope) {
    await this.assertActor(subjectId);
    const [profile] = await this.ownedProfiles(subjectId, profileId);
    if (!profile || profile.id !== profileId) {
      throw new Error("Not Found error. Author profile is unavailable");
    }
    return profile;
  }

  private async publicationOwner(
    articleId: string,
  ): Promise<IProfileScope | null | undefined> {
    const owners = await this.subject.module.subjectsToBlogModuleArticles.find(
      filter({ blogModuleArticleId: articleId }),
    );
    if (
      !owners.some(({ variant }) => variant === publicationArticleOwnerVariant)
    ) {
      return undefined;
    }
    if (owners.length !== 1) return null;
    const authors = await this.authors.find(
      filter({ blogModuleArticleId: articleId }),
    );
    return authors.length === 1 && authors[0].variant === "default"
      ? { subjectId: owners[0].subjectId, profileId: authors[0].profileId }
      : null;
  }

  private async ownsManagedArticle(scope: IArticleScope) {
    const owner = await this.publicationOwner(scope.articleId);
    return (
      owner?.subjectId === scope.subjectId &&
      owner.profileId === scope.profileId
    );
  }

  private isPublication(article: IArticle) {
    // A hidden article outside this workflow may have been withdrawn by an administrator.
    if (article.variant === "hidden") {
      const visibility = article.metadata?.publicationVisibility;
      return visibility === "private" || visibility === "public";
    }
    return ["default", privatePublicationArticleVariant].includes(
      article.variant,
    );
  }

  private visibility(article: IArticle): IPublicationSummary["visibility"] {
    const restricted =
      article.variant === privatePublicationArticleVariant ||
      (article.variant === "hidden" &&
        article.metadata?.publicationVisibility === "private");
    return restricted ? "private" : "public";
  }

  private async managedArticle(scope: IArticleScope) {
    await this.assertProfile(scope);
    if (!(await this.ownsManagedArticle(scope))) return articleUnavailable();
    const article = await this.blog.article.findById({ id: scope.articleId });
    if (!article || !this.isPublication(article)) {
      return articleUnavailable();
    }
    return article;
  }

  private async readProductRoles(owner: IProfileScope, articleId: string) {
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

  private accessProducts(articleId: string) {
    return this.blog.articlesToEcommerceModuleProducts.find(
      filter({ articleId, variant: publicationAccessProductVariant }),
    );
  }

  private summary(
    article: IArticle,
    productIds: string[],
  ): IPublicationSummary {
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

  private async files(subjectId: string, articleId: string, cascade = false) {
    const links =
      await this.blog.articlesToFileStorageModuleFiles.privatePlacements(
        articleId,
      );
    if (!links.length) return [];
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
          entries[0].variant !== publicationFileOwnerVariant ||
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

  private async assertReadable(subjectId: string, paths: string[]) {
    const allowed = await this.subject.isAuthorizedService.canReadRecords(
      subjectId,
      paths,
    );
    if (paths.some((path) => !allowed.has(path))) {
      return articleUnavailable();
    }
  }

  // Article ownership alone cannot authorize changing a widget attached by
  // someone else. The author's personal role must cover both records.
  private async assertOwnedWidgets(
    subjectId: string,
    placements: readonly IPlacement[],
  ) {
    const access = this.subject.protectedContent;
    const owner = await access.existingPersonalRoleId(subjectId);
    const paths = placements.flatMap(({ id, websiteBuilderModuleWidgetId }) => [
      `${placementRoute}/${id}`,
      `${widgetRoute}/${websiteBuilderModuleWidgetId}`,
    ]);
    const { permissions, links } = await access.grants(paths, ["GET"]);
    const granted = new Set(
      links
        .filter((link) => link.roleId === owner)
        .map((link) => link.permissionId),
    );
    const owned = new Set(
      permissions.filter(({ id }) => granted.has(id)).map(({ path }) => path),
    );
    if (paths.some((path) => !owned.has(path))) return articleUnavailable();
  }

  private async detail(
    subjectId: string,
    article: IArticle,
  ): Promise<IPublicationDetail> {
    const widgetService = this.blog.articlesToWebsiteBuilderModuleWidgets;
    const [access, placements, files] = await Promise.all([
      this.accessProducts(article.id),
      widgetService.privatePlacements(article.id),
      this.files(subjectId, article.id),
    ]);
    const materials = this.subject.modules.websiteBuilder.widget;
    await this.assertReadable(subjectId, [
      `${articleRoute}/${article.id}`,
      ...placements.flatMap(({ id, websiteBuilderModuleWidgetId }) => [
        `${placementRoute}/${id}`,
        `${widgetRoute}/${websiteBuilderModuleWidgetId}`,
      ]),
      ...files.flatMap(({ file, placement }) => [
        `${filePlacementRoute}/${placement.id}`,
        `${fileRoute}/${file.id}`,
      ]),
    ]);
    const childPaths = await Promise.all(
      placements.map(({ websiteBuilderModuleWidgetId }) =>
        materials.publicationRecordPaths(websiteBuilderModuleWidgetId),
      ),
    );
    await this.assertReadable(subjectId, childPaths.flat());
    const widgets = await widgetService.privateWidgets(placements);
    const privateWidgets = await Promise.all(
      widgets.map(async ({ placement, widget }) => {
        const material =
          await this.subject.modules.websiteBuilder.widget.publicationMaterial(
            placement.websiteBuilderModuleWidgetId,
          );
        return {
          placementId: placement.id,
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
      privateWidgets.flatMap(({ material }) =>
        material ? [...publicationMaterialFileIds(material)] : [],
      ),
    );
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
      privateWidgets,
      privateFiles: files.map(({ file, placement }) => ({
        id: file.id,
        name: file.adminTitle,
        mimeType: file.mimeType || "application/octet-stream",
        orderIndex: placement.orderIndex,
        ...(placement.variant === publicationPrivateDownloadVariant
          ? { purpose: "download" as const }
          : (placement.variant === publicationPrivateMaterialVariant ||
              inlineFileIds.has(file.id)) && {
              purpose: "material" as const,
            }),
      })),
    };
  }

  async workspace(props: {
    subjectId: string;
    profileId?: string;
    articleId?: string;
  }): Promise<IPublicationWorkspace> {
    await this.assertActor(props.subjectId);
    const profiles = (await this.ownedProfiles(props.subjectId))
      .map(({ id, title }) => ({ id, title: localized(title) }))
      .sort(
        (a, b) =>
          (a.title.en || a.title.ru).localeCompare(b.title.en || b.title.ru) ||
          a.id.localeCompare(b.id),
      );
    if (!props.profileId) return { profiles, articles: [], article: null };
    if (!profiles.some(({ id }) => id === props.profileId)) {
      throw new Error("Not Found error. Author profile is unavailable");
    }
    const profileId = props.profileId;
    const ownership = this.subject.module.subjectsToBlogModuleArticles;
    const owned = await ownership.find(
      filter({
        subjectId: props.subjectId,
        variant: publicationArticleOwnerVariant,
      }),
    );
    const articleIds = [
      ...new Set(owned.map((link) => link.blogModuleArticleId)),
    ];
    if (!articleIds.length) {
      if (props.articleId) return articleUnavailable();
      return { profiles, articles: [], article: null };
    }

    const [owners, authors, articles, products] = await Promise.all([
      ownership.find(filter({ blogModuleArticleId: articleIds })),
      this.authors.find(filter({ blogModuleArticleId: articleIds })),
      this.blog.article.find(filter({ id: articleIds })),
      this.blog.articlesToEcommerceModuleProducts.find(
        filter({
          articleId: articleIds,
          variant: publicationAccessProductVariant,
        }),
      ),
    ]);
    const ownersByArticle = groupBy(
      owners,
      (record) => record.blogModuleArticleId,
    );
    const authorsByArticle = groupBy(
      authors,
      (record) => record.blogModuleArticleId,
    );
    const productsByArticle = groupBy(products, (record) => record.articleId);
    const eligible = articles.filter((article) => {
      const owner = ownersByArticle.get(article.id);
      const author = authorsByArticle.get(article.id);
      return (
        this.isPublication(article) &&
        owner?.length === 1 &&
        owner[0].subjectId === props.subjectId &&
        owner[0].variant === publicationArticleOwnerVariant &&
        author?.length === 1 &&
        author[0].profileId === profileId &&
        author[0].variant === "default"
      );
    });
    const readable = await this.subject.isAuthorizedService.canReadRecords(
      props.subjectId,
      eligible.map(({ id }) => `${articleRoute}/${id}`),
    );
    const visible = eligible.filter(({ id }) =>
      readable.has(`${articleRoute}/${id}`),
    );
    const listing = visible
      .map((article) =>
        this.summary(
          article,
          linkedProductIds(productsByArticle.get(article.id) ?? []),
        ),
      )
      .sort(
        (a, b) =>
          b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
      );
    const selected = visible.find(({ id }) => id === props.articleId);
    if (props.articleId && !selected) return articleUnavailable();
    return {
      profiles,
      articles: listing,
      article: selected ? await this.detail(props.subjectId, selected) : null,
    };
  }

  private async requireRoles(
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

  private async attachProduct(
    articleId: string,
    fileIds: string[],
    productId: string,
    roleId: string,
  ) {
    const placement = await this.blog.articlesToEcommerceModuleProducts.create({
      data: {
        articleId,
        ecommerceModuleProductId: productId,
        variant: publicationAccessProductVariant,
      },
    });
    await this.subject.protectedContent.issueRecordPermissions(
      [productPlacementRoute + "/" + placement.id],
      [],
    );
    await this.changeFileRole(fileIds, roleId, true);
  }

  private async changeFileRole(
    fileIds: string[],
    roleId: string,
    grant: boolean,
  ) {
    for (const fileId of fileIds) {
      await this.subject.blogArticlePrivateFiles.setRole(fileId, roleId, grant);
    }
  }

  private async setDraftAccess(
    subjectId: string,
    articleId: string,
    hidden: boolean,
  ) {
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

  protected articleFields(input: IPublicationUpdateInput, article?: IArticle) {
    const metadata = { ...article?.metadata };
    if (input.seo) {
      const seo = { ...(metadata.seo as Record<string, unknown>) };
      for (const key of ["title", "description"] as const) {
        const values = { ...(seo[key] as Record<string, string>) };
        delete values.en;
        delete values.ru;
        Object.assign(values, input.seo[key]);
        if (Object.keys(values).length) seo[key] = values;
        else delete seo[key];
      }
      metadata.seo = seo;
    }
    let variant: string =
      input.visibility === "private"
        ? privatePublicationArticleVariant
        : "default";
    const wasHidden = article?.variant === "hidden";
    const hidden = input.hidden ?? wasHidden;
    if (hidden) {
      variant = "hidden";
      metadata.publicationVisibility = input.visibility;
    } else if (wasHidden) {
      delete metadata.publicationVisibility;
    }
    return {
      ...((input.seo || hidden || wasHidden) && { metadata }),
      ...(input.slug && { slug: input.slug }),
      variant,
      adminTitle: input.title.en || input.title.ru,
      title: input.title,
      subtitle: input.subtitle ?? {},
      description: input.description,
    };
  }

  async create(
    scope: IProfileScope,
    input: IPublicationCreateInput,
    inlineImages: IPublicationInlineImageInput[] = [],
  ) {
    const productIds = requestedProductIds(input) ?? [];
    if (input.visibility === "public" && productIds.length) {
      throw new Error(
        "Validation error. Only private publications can use access products",
      );
    }
    const slug = input.slug ?? `article-${input.requestId}`;
    return this.subject.repository.withArticleFileLock(
      [`publication-request:${input.requestId}`, `publication-slug:${slug}`],
      async () => {
        await this.assertProfile(scope);
        const [existing] = await this.blog.article.find(filter({ slug }));
        const fields = this.articleFields(input);
        if (existing) {
          if (
            input.slug &&
            existing.metadata?.publicationRequestId !== input.requestId
          )
            throw new Error("Conflict error. Article slug is already in use");
          return this.withArticleLock(existing.id, async () => {
            const [article, owned, access] = await Promise.all([
              this.blog.article.findById({ id: existing.id }),
              this.ownsManagedArticle({ ...scope, articleId: existing.id }),
              this.accessProducts(existing.id),
            ]);
            if (
              !article ||
              !owned ||
              article.slug !== slug ||
              !sameText(articleSeo(article).title, input.seo?.title) ||
              !sameText(
                articleSeo(article).description,
                input.seo?.description,
              ) ||
              article.variant !== fields.variant ||
              !this.isPublication(article) ||
              this.visibility(article) !== input.visibility ||
              !isDeepStrictEqual(linkedProductIds(access), productIds) ||
              !sameText(article.title, fields.title) ||
              !sameText(article.subtitle, fields.subtitle)
            ) {
              throw new Error(
                "Conflict error. Article creation request cannot be replayed",
              );
            }
            const resolved = await this.publicationImages.resolve(
              article.id,
              input,
              inlineImages,
              "replay",
            );
            if (!sameText(article.description, resolved.description)) {
              throw new Error(
                "Conflict error. Article creation request cannot be replayed",
              );
            }
            return this.detail(scope.subjectId, article);
          });
        }
        const roles = await this.requireRoles(scope, productIds, productIds);
        const hasMedia =
          publicationInlineMediaSources(input.description).size > 0;
        const article = await this.blog.article.create({
          data: {
            slug,
            ...fields,
            ...(input.slug && {
              metadata: {
                ...fields.metadata,
                publicationRequestId: input.requestId,
              },
            }),
            description: hasMedia ? {} : fields.description,
          },
        });
        const access = this.subject.protectedContent;
        const readers = input.hidden
          ? [await access.personalRoleId(scope.subjectId)]
          : [];
        await access.issueRecordPermissions(
          [articleRoute + "/" + article.id],
          readers,
        );
        const resolved = await this.publicationImages.resolve(
          article.id,
          input,
          inlineImages,
          "create",
        );
        const saved = hasMedia
          ? await this.blog.article.update({
              id: article.id,
              data: { description: resolved.description },
            })
          : article;
        if (!saved) {
          return articleUnavailable();
        }
        await this.subject.module.subjectsToBlogModuleArticles.create({
          data: {
            subjectId: scope.subjectId,
            blogModuleArticleId: article.id,
            variant: publicationArticleOwnerVariant,
          },
        });
        const author = await this.authors.create({
          data: {
            profileId: scope.profileId,
            blogModuleArticleId: article.id,
            variant: "default",
          },
        });
        await access.issueRecordPermissions(
          [authorRoute + "/" + author.id],
          [],
        );
        for (const [productId, roleId] of roles) {
          await this.attachProduct(article.id, [], productId, roleId);
        }
        await this.publicationImages.apply(article.id, resolved);
        return this.detail(scope.subjectId, saved);
      },
      true,
    );
  }

  private withArticleLock<T>(articleId: string, operation: () => Promise<T>) {
    return this.subject.repository.withArticleFileLock(
      [`article:${articleId}`],
      () => this.blog.article.withArticleWriteLock(articleId, operation),
      true,
    );
  }

  private async existingRoles(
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

  private async rolesForNewContent(
    scope: IArticleScope,
    article: IArticle,
    placements: readonly IPlacement[],
    existingFilePlacementIds?: readonly string[],
  ) {
    const filePlacementIds =
      existingFilePlacementIds ??
      (await this.files(scope.subjectId, scope.articleId)).map(
        ({ placement }) => placement.id,
      );
    const access =
      article.variant === "hidden"
        ? []
        : await this.accessProducts(scope.articleId);
    const roles = await this.requireRoles(scope, linkedProductIds(access));
    const grants = this.subject.protectedContent;
    if (!placements.length && !filePlacementIds.length) {
      const owner = await grants.personalRoleId(scope.subjectId);
      return [owner, ...roles.values()];
    }
    const owner = await grants.existingPersonalRoleId(scope.subjectId);
    const roleIds = [owner, ...roles.values()];
    await this.subject.publicationGrants.assertGrantedRoles(
      placements,
      filePlacementIds,
      roleIds,
    );
    return roleIds;
  }

  delete(scope: IDeleteArticleScope) {
    return this.withArticleLock(scope.articleId, async () => {
      const article = await this.managedArticle(scope);
      const [placements, files, access] = await Promise.all([
        this.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          article.id,
        ),
        this.files(scope.subjectId, article.id, scope.cascade),
        this.accessProducts(article.id),
      ]);
      if (placements.length || files.length) {
        await this.existingRoles(
          scope.subjectId,
          article.variant === "hidden" ? [] : linkedProductIds(access),
          placements,
          files.map(({ placement }) => placement.id),
        );
      }
      if (scope.cascade && placements.length) {
        await this.assertOwnedWidgets(scope.subjectId, placements);
      }
      // The article and placement lifecycle hooks reconcile grants in this transaction.
      await this.blog.article.delete(
        scope.cascade ? { id: article.id, cascade: true } : { id: article.id },
      );
      return { id: article.id };
    });
  }

  update(
    scope: IArticleScope,
    input: IPublicationUpdateInput,
    inlineImages: IPublicationInlineImageInput[] = [],
  ) {
    return this.withArticleLock(scope.articleId, async () => {
      const article = await this.managedArticle(scope);
      if (input.slug && input.slug !== article.slug) {
        const [existing] = await this.blog.article.find(
          filter({ slug: input.slug }),
        );
        if (existing)
          throw new Error("Conflict error. Article slug is already in use");
      }
      const widgetService = this.blog.articlesToWebsiteBuilderModuleWidgets;
      const widgetGrants = this.subject.publicationGrants;
      const [access, placements, files] = await Promise.all([
        this.accessProducts(article.id),
        widgetService.privatePlacements(article.id),
        this.files(scope.subjectId, article.id),
      ]);
      const wasHidden = article.variant === "hidden";
      const hidden = input.hidden ?? wasHidden;
      const statusChanged = hidden !== wasHidden;
      const previousProductIds = linkedProductIds(access);
      const requested = requestedProductIds(input);
      if (input.productId !== undefined && previousProductIds.length > 1) {
        throw new Error(
          "Conflict error. Use productIds to edit a publication with multiple access products",
        );
      }
      const productIds = requested ?? previousProductIds;
      const requestedIds = new Set(input.removedPlacementIds);
      const removedPlacements = placements.filter(({ id }) =>
        requestedIds.has(id),
      );
      const retainedPlacements = placements.filter(
        ({ id }) => !requestedIds.has(id),
      );
      const makePublic = input.visibility === "public";
      // Removing the final block releases its dedicated file placements. Never
      // discard a standalone attachment or a widget added by another editor.
      const hasAttachments = files.some(
        ({ placement }) =>
          placement.variant !== publicationPrivateMaterialVariant &&
          placement.variant !== publicationPrivateDownloadVariant,
      );
      if (
        makePublic &&
        (productIds.length || retainedPlacements.length || hasAttachments)
      ) {
        throw new Error(
          "Conflict error. Publications with protected content or an access product must remain private",
        );
      }
      const resolved = await this.publicationImages.resolve(
        article.id,
        input,
        inlineImages,
        "update",
        localized(article.description),
      );
      let roles: Map<string, string> | undefined;
      if (requested !== undefined || statusChanged) {
        roles = await this.requireRoles(
          scope,
          productIds,
          productIds.filter((id) => !previousProductIds.includes(id)),
        );
      }
      const removesProduct = previousProductIds.some(
        (id) => !productIds.includes(id),
      );
      let removedRoles: string[] = [];
      const changedPlacements =
        input.orderedPlacementIds !== undefined
          ? placements
          : removedPlacements;
      if (changedPlacements.length) {
        await this.assertOwnedWidgets(scope.subjectId, changedPlacements);
      }
      if (
        removedPlacements.length ||
        removesProduct ||
        statusChanged ||
        (makePublic && files.length)
      ) {
        const { roleIds, productRoles } = await this.existingRoles(
          scope.subjectId,
          wasHidden ? [] : previousProductIds,
          placements,
          files.map(({ placement }) => placement.id),
        );
        if (removedPlacements.length) {
          await this.preserveMaterialFileScope(article.id, removedPlacements);
          await widgetGrants.revokePlacementGrants(removedPlacements, roleIds);
          await widgetService.removePrivatePlacements(
            article.id,
            removedPlacements.map(({ id }) => id),
          );
        }
        if (makePublic) {
          for (const { placement } of files) {
            await this.blog.articlesToFileStorageModuleFiles.delete({
              id: placement.id,
            });
          }
        }
        if (roles) {
          const retainedRoles = new Set(hidden ? [] : roles.values());
          removedRoles = productRoles.filter((id) => !retainedRoles.has(id));
        }
      }
      if (roles) {
        const fileIds = makePublic ? [] : files.map(({ file }) => file.id);
        await widgetGrants.setPlacementRoles(
          retainedPlacements,
          removedRoles,
          false,
        );
        for (const roleId of removedRoles) {
          await this.changeFileRole(fileIds, roleId, false);
        }
        const linksByProduct = groupBy(
          access,
          (link) => link.ecommerceModuleProductId,
        );
        for (const [productId, links] of linksByProduct) {
          const discarded = roles.has(productId) ? links.slice(1) : links;
          for (const link of discarded) {
            await this.blog.articlesToEcommerceModuleProducts.delete({
              id: link.id,
            });
          }
        }
        const addedRoleIds: string[] = [];
        for (const [productId, roleId] of roles) {
          if (!linksByProduct.has(productId)) {
            await this.attachProduct(
              article.id,
              hidden ? [] : fileIds,
              productId,
              roleId,
            );
          } else if (wasHidden && !hidden) {
            await this.changeFileRole(fileIds, roleId, true);
          }
          if (!hidden && (wasHidden || !linksByProduct.has(productId))) {
            addedRoleIds.push(roleId);
          }
        }
        await widgetGrants.setPlacementRoles(
          retainedPlacements,
          addedRoleIds,
          true,
        );
      }
      if (input.orderedPlacementIds !== undefined) {
        await widgetService.reorderPrivatePlacements(
          article.id,
          input.orderedPlacementIds,
        );
      }
      if (statusChanged) {
        await this.setDraftAccess(scope.subjectId, article.id, hidden);
      }
      const updated = await this.blog.article.update({
        id: article.id,
        data: this.articleFields(
          {
            ...input,
            description: resolved.description,
          },
          article,
        ),
      });
      if (!updated) return articleUnavailable();
      await this.publicationImages.apply(article.id, resolved);
      return this.detail(scope.subjectId, updated);
    });
  }

  private async privateArticle(scope: IArticleScope) {
    const article = await this.managedArticle(scope);
    if (this.visibility(article) !== "private") {
      return articleUnavailable();
    }
    return article;
  }

  // Legacy inline uploads used the standalone placement variant. Keep their
  // material scope while the former widget still identifies their purpose.
  private async preserveMaterialFileScope(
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
          data: { variant: publicationPrivateMaterialVariant },
        });
      }
    }
  }

  private async assertMaterialFiles(
    { subjectId, articleId }: IArticleScope,
    material: IPublicationMaterial,
  ) {
    const fileIds = publicationMaterialFileIds(material);
    if (!fileIds.size) {
      return;
    }
    const files = await this.files(subjectId, articleId);
    const ownedIds = new Set(files.map(({ file }) => file.id));
    for (const id of fileIds) {
      if (!ownedIds.has(id)) {
        throw new Error(
          "Not Found error. Publication material file is unavailable",
        );
      }
    }
  }

  widget(scope: IArticleScope, input: IPublicationWidgetInput) {
    return this.withArticleLock(scope.articleId, async () => {
      const article = await this.privateArticle(scope);
      const service = this.blog.articlesToWebsiteBuilderModuleWidgets;
      const widgetService = this.subject.modules.websiteBuilder.widget;
      if (input.material) {
        await this.assertMaterialFiles(scope, input.material);
      }
      const placements = await service.privatePlacements(article.id);
      const slot = placements.find(
        ({ id, orderIndex }) =>
          id !== input.placementId && orderIndex === input.orderIndex,
      );
      if (slot) {
        const [saved] = await service.privateWidgets([slot]);
        if (
          !input.placementId &&
          saved &&
          sameText(saved.widget.title, input.title) &&
          sameText(saved.widget.subtitle, input.caption) &&
          sameText(saved.widget.description, input.description)
        ) {
          const currentMaterial = await widgetService.publicationMaterial(
            slot.websiteBuilderModuleWidgetId,
          );
          if (samePublicationMaterial(currentMaterial, input.material)) {
            return this.detail(scope.subjectId, article);
          }
        }
        throw new Error(
          "Conflict error. Publication widget position is already in use",
        );
      }
      const previous = placements.find(({ id }) => id === input.placementId);
      if (input.placementId && !previous) {
        throw new Error("Not Found error. Article Widget not found");
      }
      if (previous) await this.assertOwnedWidgets(scope.subjectId, [previous]);
      const previousMaterial = previous
        ? await widgetService.publicationMaterial(
            previous.websiteBuilderModuleWidgetId,
          )
        : undefined;
      const material =
        input.material === undefined ? previousMaterial : input.material;
      if (input.caption && material?.kind !== "media")
        throw new Error("Validation error. Only media can have a caption");
      const hasBody = Boolean(input.description.en || input.description.ru);
      const hasTitle = Boolean(input.title.en || input.title.ru);
      if (material && (hasTitle || hasBody)) {
        // Existing compositions can keep editing their original text fields.
        const [saved] =
          previous && previousMaterial
            ? await service.privateWidgets([previous])
            : [];
        const { title, description } = saved?.widget ?? {};
        if (
          (hasTitle && !title?.ru && !title?.en) ||
          (hasBody && !description?.ru && !description?.en)
        ) {
          throw new Error(
            "Validation error. Add text in a separate publication block",
          );
        }
      }
      if (!material && !hasBody) {
        throw new Error(
          "Validation error. Publication widget requires text or material",
        );
      }
      const data = {
        articleId: article.id,
        orderIndex: input.orderIndex,
        title: input.title,
        ...(input.caption && { subtitle: input.caption }),
        description: input.description,
      };
      const { placement } = input.placementId
        ? await service.updatePrivateTextWidget({
            ...data,
            placementId: input.placementId,
            exclusive: true,
          })
        : await service.createPrivateTextWidget(data);
      const widgetId = placement.websiteBuilderModuleWidgetId;
      if (
        input.material !== undefined &&
        !samePublicationMaterial(previousMaterial, input.material)
      ) {
        const previousPaths = previousMaterial
          ? await widgetService.publicationRecordPaths(widgetId)
          : [];
        if (previousPaths.length && input.material) {
          const root = `${widgetRoute}/${widgetId}`;
          const { permissions, links } =
            await this.subject.protectedContent.grants(
              [root, ...previousPaths],
              ["GET"],
            );
          const rolesFor = (path: string) => {
            const id = permissions.find((p) => p.path === path)?.id;
            return new Set(
              links
                .filter((link) => link.permissionId === id)
                .map((link) => link.roleId),
            );
          };
          const expected = rolesFor(root);
          if (
            !expected.size ||
            previousPaths.some(
              (path) => !isDeepStrictEqual(rolesFor(path), expected),
            )
          ) {
            throw new Error(
              "Conflict error. Review individual permissions before replacing publication material",
            );
          }
        }
        if (previous && previousMaterial) {
          await this.preserveMaterialFileScope(
            article.id,
            [previous],
            previousMaterial,
          );
        }
        await widgetService.replacePublicationMaterial(
          widgetId,
          input.material,
        );
        await this.subject.repository.removeRecordPermissions(previousPaths);
        if (input.placementId && input.material) {
          const eligible = await this.rolesForNewContent(
            scope,
            article,
            placements,
          );
          const { links } = await this.subject.protectedContent.grants(
            [`${widgetRoute}/${widgetId}`],
            ["GET"],
          );
          const current = new Set(links.map((link) => link.roleId));
          const roles = eligible.filter((id) => current.has(id));
          if (!roles.length) {
            throw new Error("Conflict error. Missing publication grants");
          }
          await this.subject.protectedContent.issueRecordPermissions(
            await widgetService.publicationRecordPaths(widgetId),
            roles,
          );
        }
      }
      if (!input.placementId) {
        const roles = await this.rolesForNewContent(scope, article, placements);
        await this.subject.publicationGrants.setPlacementRoles(
          [placement],
          roles,
          true,
        );
      }
      return this.detail(scope.subjectId, article);
    });
  }

  file(scope: IArticleScope, input: IPublicationFileInput) {
    return this.withArticleLock(scope.articleId, async () => {
      const article = await this.privateArticle(scope);
      const files = await this.files(scope.subjectId, article.id);
      const slot = files.find(
        ({ placement }) => placement.orderIndex === input.orderIndex,
      );
      if (slot) {
        const digest = createHash("sha256")
          .update(new Uint8Array(await input.file.arrayBuffer()))
          .digest("hex");
        if (
          slot.file.adminTitle === input.file.name.trim() &&
          slot.file.privateDigest === digest &&
          (slot.placement.variant === publicationPrivateMaterialVariant) ===
            (input.purpose === "material") &&
          (slot.placement.variant === publicationPrivateDownloadVariant) ===
            (input.purpose === "download")
        ) {
          return this.detail(scope.subjectId, article);
        }
        throw new Error(
          "Conflict error. Publication file position is already in use",
        );
      }
      const placements =
        await this.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          article.id,
        );
      const roles = await this.rolesForNewContent(
        scope,
        article,
        placements,
        files.map(({ placement }) => placement.id),
      );
      const file = await this.subject.blogArticlePrivateFiles.createAttachment(
        article.id,
        input.file,
        input.orderIndex,
        privatePublicationFileVariant,
        input.purpose,
      );
      await this.subject.module.subjectsToFileStorageModuleFiles.create({
        data: {
          subjectId: scope.subjectId,
          fileStorageModuleFileId: file.id,
          variant: publicationFileOwnerVariant,
        },
      });
      for (const roleId of roles) {
        await this.changeFileRole([file.id], roleId, true);
      }
      return this.detail(scope.subjectId, article);
    });
  }
}
