/**
 * BDD Suite: author access to publication records.
 * Given: authors, buyers and independently granted roles share publication material.
 * When: an author edits an audience or deletes an article, or an admin removes a link.
 * Then: each surviving record keeps its own grants and a failed change rolls back.
 */
import { Service as CreateStore } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/ecommerce/catalog/store/create";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServices as createHostServices } from "@sps/host/backend/app/api/src/lib/services";
import { Provider as KvProvider } from "@sps/providers-kv";
import { Table as WidgetOwner } from "@sps/social/relations/profiles-to-website-builder-module-widgets/backend/repository/database";
import { Table as FilePlacementTable } from "@sps/blog/relations/articles-to-file-storage-module-files/backend/repository/database";
import { route as articleRoute } from "@sps/blog/models/article/sdk/model";
import { route as filePlacementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  publicEditorImageId,
  fileContentPath,
  route as fileRoute,
} from "@sps/file-storage/models/file/sdk/model";
import { Handler as DeleteWidgetHandler } from "@sps/rbac/models/subject/backend/app/api/src/lib/controller/startup/blog-module/article/author/delete-widget";
import { Service as ChangeVisibility } from "@sps/rbac/models/subject/backend/app/api/src/lib/service/startup/blog-module/article/author/update-widget-visibility";
import {
  route as placementRoute,
  type IModel as IPlacement,
} from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { signJwt } from "@sps/backend-utils";
import { App as RbacApp } from "@sps/rbac/backend/app/api/src/lib/app";
import { App as BlogApp } from "@sps/blog/backend/app/api/src/lib/app";
import { App as WebsiteBuilderApp } from "@sps/website-builder/backend/app/api/src/lib/app";
import { IsAuthorizedMiddleware } from "@sps/middlewares";
import { route as slideRoute } from "@sps/website-builder/models/slide/sdk/model";
import { route as widgetSliderRoute } from "@sps/website-builder/relations/widgets-to-sliders/sdk/model";
import {
  protectedFileContentPath,
  authorArticlesPath,
  type IAuthorArticleCreateInput,
} from "@sps/rbac/models/subject/sdk/model";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  consistencyContext,
  createAppAssembly,
  ExceptionFilter,
  recordCollectionMetadata,
  withRecordReadScope,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import {
  DATABASE_OPTIONS,
  KV_PROVIDER,
  RBAC_JWT_SECRET,
} from "@sps/shared-utils";

import {
  route as widgetRoute,
  type IWidgetMaterial,
} from "@sps/website-builder/models/widget/sdk/model";
import { Table as SliderSlide } from "@sps/website-builder/relations/sliders-to-slides/backend/repository/database";
import { Table as WidgetSlider } from "@sps/website-builder/relations/widgets-to-sliders/backend/repository/database";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import {
  bootstrap,
  createService,
} from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";

// These HTTP routes do not need the Bun WebSocket adapter in Jest.
jest.mock("@hono/bun", () => ({ upgradeWebSocket: jest.fn() }));

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

function fixtures(assembly = createAppAssembly()) {
  expect(["localhost", "127.0.0.1", "::1"]).toContain(DATABASE_OPTIONS.host);
  const subject = createService(assembly);
  subject.configureRoleRevocation();
  new RbacApp(new ExceptionFilter(), assembly).configureRecordAccess();
  // The host normally instantiates each repository and registers its record route.
  Object.values(subject.modules.websiteBuilder);
  return subject;
}

async function authorArticleApi(
  assembly: ReturnType<typeof createAppAssembly>,
) {
  const rbac = new RbacApp(new ExceptionFilter(), assembly);
  const { app: subjectApp } = await bootstrap(assembly);
  rbac.hono.route("/subjects", subjectApp.hono);
  const blogApp = new BlogApp(new ExceptionFilter(), assembly);
  await blogApp.init();
  const websiteApp = new WebsiteBuilderApp(new ExceptionFilter(), assembly);
  await websiteApp.init();
  const api = new Hono();
  api.use(
    new IsAuthorizedMiddleware({
      dispatchAuthorizationRequest: rbac.dispatchAuthorizationRequest,
    }).init(),
  );
  api.route("/api/rbac", rbac.hono);
  api.route("/api/blog", blogApp.hono);
  api.route("/api/website-builder", websiteApp.hono);
  return api;
}

async function articleReader(assembly: ReturnType<typeof createAppAssembly>) {
  const api = await authorArticleApi(assembly);
  return async (path: string, subjectId?: string) => {
    if (!subjectId) return api.request(path);
    const jwt = await signJwt(
      { subjectId, type: "access", lifetimeInSeconds: 300 },
      RBAC_JWT_SECRET!,
    );
    return api.request(path, { headers: { Authorization: `Bearer ${jwt}` } });
  };
}

async function authorize(
  subject: ReturnType<typeof createService>,
  route: string,
  subjectId?: string,
) {
  const value = subjectId
    ? await signJwt(
        { subjectId, type: "access", lifetimeInSeconds: 300 },
        RBAC_JWT_SECRET!,
      )
    : undefined;
  return subject.isAuthorizedService.execute({
    permission: { type: "HTTP", method: "GET", route },
    authorization: { value },
  });
}

function doc(text: string) {
  return JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

async function account(
  subject: ReturnType<typeof createService>,
  name: string,
) {
  const actor = await subject.create({ data: { variant: "default" } });
  const identity = await subject.module.identity.create({
    data: { account: `${randomUUID()}@example.test`, provider: "email" },
  });
  await subject.module.subjectsToIdentities.create({
    data: { subjectId: actor.id, identityId: identity.id },
  });
  const profile = await subject.modules.social.profile.create({
    data: { variant: "default", title: { en: name } },
  });
  await subject.module.subjectsToSocialModuleProfiles.create({
    data: {
      subjectId: actor.id,
      socialModuleProfileId: profile.id,
      variant: "default",
    },
  });
  return { subjectId: actor.id, profileId: profile.id };
}

it("requires both action permission and the placement under the selected article and isolates a Startup visibility policy", async () => {
  const assembly = createAppAssembly();
  const subject = fixtures(assembly);
  const rollback = new Error("Rollback publication permission checks");
  const authorArticles = subject.authorArticles;
  const { role, subjectsToRoles } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const remove = jest.spyOn(DeleteWidgetHandler.prototype, "execute");
  try {
    const api = await authorArticleApi(assembly);
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const owner = await account(subject, "Author");
        const other = await account(subject, "Second author");
        const request = {
          title: { en: "Title" },
          description: { en: doc("Read first") },
        };
        const make = () =>
          authorArticles.create(owner, { ...request, requestId: randomUUID() });
        const article = await make();
        const different = await make();
        const scope = { ...owner, articleId: article.id };
        const saved = await authorArticles.createWidget(scope, {
          title: {},
          description: { en: doc("Original") },
          visibility: "public",
          orderIndex: 0,
        });
        const { placementId } = saved.widgets[0];
        const root = (id: string) =>
          authorArticlesPath(
            { id: owner.subjectId, socialModuleProfileId: owner.profileId },
            id,
          ) +
          "/widgets/" +
          placementId;
        const path = root(article.id);
        const token = await signJwt(
          {
            subjectId: owner.subjectId,
            type: "access",
            lifetimeInSeconds: 300,
          },
          RBAC_JWT_SECRET!,
        );
        const call = (route: string, data?: unknown) =>
          api.request(route, {
            method: data ? "PATCH" : "DELETE",
            headers: {
              Authorization: "Bearer " + token,
              "Content-Type": "application/json",
            },
            body: data ? JSON.stringify({ data }) : undefined,
          });
        const allow = async (
          method: string,
          route: string,
          subjectId: string,
        ) => {
          const { permission: match } = await permission.resolveByRoute({
            permission: { type: "HTTP", route, method },
          });
          const group = await role.create({
            data: { title: method + " " + match!.id, slug: randomUUID() },
          });
          await rolesToPermissions.create({
            data: { roleId: group.id, permissionId: match!.id },
          });
          return subjectsToRoles.create({
            data: { subjectId, roleId: group.id },
          });
        };
        const articlePath = authorArticlesPath(
          { id: owner.subjectId, socialModuleProfileId: owner.profileId },
          article.id,
        );
        const author = await allow("PATCH", articlePath, owner.subjectId);
        const address = "article-" + randomUUID();
        const patch = { slug: address, status: "published" };
        const result = await call(articlePath, patch);
        expect(result.status).toBe(200);
        expect(await result.json()).toMatchObject({
          data: { id: article.id, slug: address, variant: "default" },
        });
        expect((await call(articlePath, { status: "draft" })).status).toBe(200);
        await subjectsToRoles.delete({ id: author.id });
        const editor = await allow("PATCH", path, owner.subjectId);
        expect(
          (await call(articlePath, { ...patch, slug: "forbidden" })).status,
        ).toBe(403);
        expect((await authorArticles.workspace(scope)).article).toMatchObject({
          slug: address,
          variant: "hidden",
        });
        await allow("DELETE", path, other.subjectId);
        const edit = { description: { en: doc("Edited") } };
        expect((await call(path, edit)).status).toBe(200);
        expect((await call(path)).status).toBe(403);
        expect(remove).not.toHaveBeenCalled();
        expect(
          (
            await call(root(different.id), {
              description: { en: doc("Wrong article") },
            })
          ).status,
        ).toBe(404);
        const original = ChangeVisibility.prototype.execute;
        class Restricted extends ChangeVisibility {
          override async execute(
            ...args: Parameters<ChangeVisibility["execute"]>
          ) {
            if (args[0].subjectId === owner.subjectId)
              throw new Error(
                "Permission error. A publisher must change visibility",
              );
            return original.apply(this, args);
          }
        }
        const restricted = new Restricted(authorArticles);
        const policy = jest
          .spyOn(ChangeVisibility.prototype, "execute")
          .mockImplementation(restricted.execute.bind(restricted));
        try {
          expect(
            (await call(path + "/visibility", { visibility: "private" }))
              .status,
          ).toBe(403);
          expect(policy).toHaveBeenCalled();
          expect((await call(path, edit)).status).toBe(200);
        } finally {
          policy.mockRestore();
        }
        await subjectsToRoles.delete({ id: editor.id });
        expect((await call(path, edit)).status).toBe(403);
        expect(
          await authorArticles.findWidget({ ...scope, placementId }),
        ).toMatchObject({
          visibility: "public",
          description: edit.description,
        });
        throw rollback;
      }),
    ).rejects.toBe(rollback);
  } finally {
    remove.mockRestore();
  }
}, 30000);

it("keeps a Website Builder carousel in place across replay, reorder, and removal without losing a reused photo", async () => {
  const subject = fixtures();
  const authorArticles = subject.authorArticles;
  const { blog, websiteBuilder } = subject.modules;
  const { default: sharp } = await import("sharp");
  const uploads = await Promise.all(
    ["red", "blue"].map(async (background) => {
      const bytes = await sharp({
        create: { width: 4, height: 3, channels: 3, background },
      })
        .png()
        .toBuffer();
      return {
        id: randomUUID(),
        file: new File([new Uint8Array(bytes)], background + ".png", {
          type: "image/png",
        }),
      };
    }),
  );
  const directory = await mkdtemp(join(tmpdir(), "sps-widget-photos-"));
  const previousDirectory = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = directory;
  const rollback = new Error("Rollback carousel");
  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const author = await account(subject, "Gallery author");
        const draft = await authorArticles.create(author, {
          requestId: randomUUID(),
          title: { en: "Carousel" },
          description: { en: doc("Read first") },
        });
        const scope = { ...author, articleId: draft.id };
        const images: string[] = [];
        for (const [orderIndex, upload] of uploads.entries()) {
          const result = await authorArticles.file(scope, {
            orderIndex,
            file: upload.file,
            purpose: "material",
          });
          images.push(result.privateFiles[orderIndex].id);
        }
        const data = {
          visibility: "public" as const,
          orderIndex: 0,
          title: {},
          description: {},
          material: {
            kind: "slider" as const,
            items: images.map((fileStorageModuleFileId) => ({
              fileStorageModuleFileId,
            })),
          },
        };
        const first = await authorArticles.createWidget(scope, data);
        expect(
          (await authorArticles.createWidget(scope, data)).widgets,
        ).toEqual(first.widgets);
        const [{ placementId, websiteBuilderModuleWidgetId: widgetId }] =
          first.widgets;
        const target = { ...scope, placementId };
        const children =
          await websiteBuilder.widget.widgetRecordPaths(widgetId);
        expect(children.some((path) => path.startsWith(slideRoute + "/"))).toBe(
          true,
        );
        const paths = [
          placementRoute + "/" + placementId,
          widgetRoute + "/" + widgetId,
          ...children,
          ...images.flatMap((id) => [fileRoute + "/" + id]),
        ];
        const check = async (open: boolean) => {
          for (const id of images)
            expect(
              await subject.recordAccess.hasPublicRead(
                fileContentPath(id),
                "GET",
              ),
            ).toBe(open);
          for (const path of paths) {
            if (open)
              await expect(authorize(subject, path)).resolves.toMatchObject({
                ok: true,
                public: true,
              });
            else
              await expect(authorize(subject, path)).rejects.toThrow(
                "Permission error",
              );
          }
        };
        await check(false);
        await authorArticles.update(scope, { status: "published" });
        await check(true);
        for (const cascade of [false, true]) {
          await authorArticles.delete({ ...scope, cascade });
          await check(false);
          const archived = await blog.article.findById({
            id: scope.articleId,
            params: { deleted: "only" },
          });
          await blog.article.restore({
            id: scope.articleId,
            deletedAt: archived!.deletedAt!.toISOString(),
          });
          await check(true);
        }
        await authorArticles.updateWidgetVisibility(target, {
          visibility: "private",
        });
        await check(false);
        await authorArticles.updateWidgetVisibility(target, {
          visibility: "public",
        });
        await check(true);
        const replacement = {
          title: {},
          description: {},
          material: {
            kind: "slider" as const,
            items: [{ fileStorageModuleFileId: images[0] }],
          },
        };
        const changed = await authorArticles.updateWidget(target, replacement);
        expect(changed.widgets).toMatchObject([
          {
            placementId,
            websiteBuilderModuleWidgetId: widgetId,
            material: replacement.material,
          },
        ]);
        expect(
          await subject.recordAccess.hasPublicRead(
            fileContentPath(images[1]),
            "GET",
          ),
        ).toBe(false);
        await authorArticles.createWidget(scope, {
          orderIndex: 1,
          title: {},
          description: { en: doc("After") },
          visibility: "public",
        });
        const rows = await authorArticles.findWidgets(scope);
        await authorArticles.reorderWidgets(scope, {
          orderedPlacementIds: [rows[1].placementId, placementId],
        });
        expect((await authorArticles.findWidget(target)).orderIndex).toBe(1);
        await authorArticles.deleteWidget(target);
        await check(false);
        expect(
          await blog.articlesToWebsiteBuilderModuleWidgets.findById({
            id: placementId,
          }),
        ).toBeUndefined();
        expect(
          await websiteBuilder.widget.findById({ id: widgetId }),
        ).toBeUndefined();
        expect(
          (await authorArticles.workspace(scope)).article?.description.en,
        ).toBe(doc("Read first"));
        throw rollback;
      }),
    ).rejects.toThrow(rollback);
    expect(await readdir(directory)).toEqual([]);
  } finally {
    if (previousDirectory === undefined)
      delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
    else process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previousDirectory;
    await rm(directory, { force: true, recursive: true });
  }
}, 40000);

it("validates the cover independently and preserves slug, teaser, SEO, and unrelated file links", async () => {
  const subject = fixtures();
  const authorArticles = subject.authorArticles;
  const storage = subject.modules.fileStorage.file;
  const { default: sharp } = await import("sharp");
  const png = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const file = new File([new Uint8Array(png)], "fixture.png", {
    type: "image/png",
  });
  const rollback = new Error("Rollback cover");
  const paths: string[] = [];
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await account(subject, "Photo author");
      const other = await account(subject, "Outsider");
      const text = {
        title: { en: "Photos" },
        description: { en: doc("Introduction") },
      };
      const article = await authorArticles.create(owner, {
        requestId: randomUUID(),
        ...text,
      });
      const scope = { ...owner, articleId: article.id };
      const id = randomUUID();
      const request = { coverUploadId: id };
      await expect(
        authorArticles.updateCover(
          { ...other, articleId: article.id },
          request,
          [{ id, file }],
        ),
      ).rejects.toThrow("unavailable");
      await expect(
        authorArticles.updateCover(scope, request, []),
      ).rejects.toThrow("cover image");
      await expect(
        authorArticles.updateCover(scope, request, [
          { id, file },
          { id, file },
        ]),
      ).rejects.toThrow("duplicate");
      await expect(
        authorArticles.updateCover(scope, request, [
          { id, file: new File(["invalid"], "photo.png") },
        ]),
      ).rejects.toThrow();
      const slug = "cover-" + randomUUID();
      const seo = {
        title: { en: "Search title" },
        description: { en: "Search summary" },
      };
      await authorArticles.update(scope, { slug, seo });
      const saved = await authorArticles.updateCover(scope, request, [
        { id, file },
      ]);
      expect(saved).toMatchObject({
        slug,
        seo,
        ...text,
        cover: expect.stringMatching(/^\/public\//),
      });
      paths.push(join(process.cwd(), "apps/api", saved.cover!));
      expect((await readFile(paths[0])).subarray(8, 12).toString()).toBe(
        "WEBP",
      );
      expect(
        await authorArticles.updateCover(scope, request, [{ id, file }]),
      ).toEqual(saved);
      const fileId = publicEditorImageId(saved.cover!)!;
      const widget = await subject.modules.websiteBuilder.widget.create({
        data: { variant: "default" },
      });
      const widgetFiles =
        subject.modules.websiteBuilder.widgetsToFileStorageModuleFiles;
      const link = await widgetFiles.create({
        data: { widgetId: widget.id, fileStorageModuleFileId: fileId },
      });
      expect((await authorArticles.update(scope, text)).cover).toBe(
        saved.cover,
      );
      const removed = await authorArticles.updateCover(
        scope,
        { coverUploadId: null },
        [],
      );
      expect(removed.cover).toBeFalsy();
      expect(removed).toMatchObject({ slug, seo, ...text });
      expect(await storage.findById({ id: fileId })).toBeUndefined();
      expect(await widgetFiles.findById({ id: link.id })).toMatchObject({
        fileStorageModuleFileId: fileId,
      });
      throw rollback;
    }),
  ).rejects.toThrow(rollback);
  for (const path of paths)
    await expect(readFile(path)).rejects.toHaveProperty("code", "ENOENT");
}, 40000);

it("grants both audiences access to an article's body and files and revokes each grant on that article", async () => {
  const assembly = createAppAssembly();
  const subject = fixtures(assembly);
  const get = await articleReader(assembly);
  const blog = subject.modules.blog;
  const social = subject.modules.social;
  const ecommerce = subject.modules.ecommerce;
  const roles = subject.module.role;
  const privateFiles = subject.modules.fileStorage.file;
  const previousDirectory = process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
  const privateDirectory = await mkdtemp(
    join(tmpdir(), "sps-publication-test-"),
  );
  process.env.FILE_STORAGE_PRIVATE_DIRECTORY = privateDirectory;
  const abort = new Error("Rollback publication fixtures");
  const articleIds: string[] = [];
  const fileIds: string[] = [];
  const roleIds: string[] = [];

  async function product(
    scope: { subjectId: string; profileId: string },
    type: "one_off" | "subscription" = "one_off",
  ) {
    const item = await ecommerce.product.create({
      data: {
        kind: "digital",
        type,
        title: { en: "Test publication access" },
      },
    });
    const store = await new CreateStore(subject).execute({
      subjectId: scope.subjectId,
      data: {},
    });
    await ecommerce.storesToProducts.create({
      data: { storeId: store.id, productId: item.id, sku: randomUUID() },
    });
    const profileProduct =
      await social.profilesToEcommerceModuleProducts.create({
        data: {
          profileId: scope.profileId,
          ecommerceModuleProductId: item.id,
          variant: "publication",
        },
      });
    await subject.module.subjectsToEcommerceModuleProducts.create({
      data: {
        subjectId: scope.subjectId,
        ecommerceModuleProductId: item.id,
        variant: "owner",
      },
    });
    const role = await roles.create({
      data: {
        slug: `publication-product-${item.id}`,
        title: `Test publication access role ${item.id}`,
        variant: "default",
        availableOnRegistration: false,
      },
    });
    roleIds.push(role.id);
    const assignment = await roles.module.rolesToEcommerceModuleProducts.create(
      {
        data: {
          roleId: role.id,
          ecommerceModuleProductId: item.id,
          variant: type === "one_off" ? "permanent" : "default",
        },
      },
    );
    return {
      productId: item.id,
      roleId: role.id,
      profileProductId: profileProduct.id,
      assignmentId: assignment.id,
    };
  }

  function range(subjectId: string, fileId: string, current = true) {
    return subject.protectedFile.content({
      subjectId,
      fileId,
      current,
      request: new Request("http://localhost/content", {
        headers: { Range: "bytes=0-5" },
      }),
    });
  }

  try {
    await expect(
      withConsistencyTransaction(getDrizzle({}), async () => {
        const author = await account(subject, "Author");
        const secondProfile = await social.profile.create({
          data: { variant: "default", title: { en: "Another author profile" } },
        });
        const second = {
          subjectId: author.subjectId,
          profileId: secondProfile.id,
        };
        await subject.module.subjectsToSocialModuleProfiles.create({
          data: {
            subjectId: second.subjectId,
            socialModuleProfileId: second.profileId,
            variant: "default",
          },
        });
        const buyerA = await account(subject, "Buyer A");
        const buyerB = await account(subject, "Buyer B");
        const unrelated = await account(subject, "Unrelated role");
        const firstProduct = await product(author);
        const nextProduct = await product(author, "subscription");
        const foreignProduct = await product(unrelated);
        await roles.update({
          id: firstProduct.roleId,
          data: { slug: randomUUID() },
        });
        const replacementRole = await roles.create({
          data: {
            slug: `publication-product-${firstProduct.productId}`,
            title: randomUUID(),
          },
        });
        for (const [reader, audience] of [
          [buyerA, firstProduct],
          [buyerB, nextProduct],
          [unrelated, foreignProduct],
        ] as const) {
          await subject.module.subjectsToRoles.create({
            data: { subjectId: reader.subjectId, roleId: audience.roleId },
          });
        }
        const input: Omit<IAuthorArticleCreateInput, "requestId"> = {
          title: { en: "A series" },
          description: { en: doc("Open introduction") },
        };
        const authorArticles = subject.authorArticles;
        const draft = await authorArticles.create(author, {
          ...input,
          requestId: randomUUID(),
        });
        const target = { ...author, articleId: draft.id };
        await authorArticles.updateProducts(target, {
          productIds: [firstProduct.productId, nextProduct.productId],
        });
        const first = await authorArticles.update(target, {
          status: "published",
        });
        expect(first.productId).toBeNull();
        expect(first.productIds).toEqual(
          [firstProduct.productId, nextProduct.productId].sort(),
        );
        const peerInput = { ...input, requestId: randomUUID() };
        const peer = await authorArticles.create(author, peerInput);
        expect((await authorArticles.create(author, peerInput)).id).toBe(
          peer.id,
        );
        await expect(authorArticles.create(second, peerInput)).rejects.toThrow(
          "Article is unavailable",
        );
        await authorArticles.updateProducts(
          { ...author, articleId: peer.id },
          { productIds: [firstProduct.productId] },
        );
        await authorArticles.update(
          { ...author, articleId: peer.id },
          { status: "published" },
        );
        articleIds.push(first.id, peer.id);
        const edit = { ...author, articleId: first.id };
        const widget = {
          visibility: "private" as const,
          orderIndex: 0,
          title: { en: "Continuation" },
          description: { en: doc("Protected text") },
        };
        const afterText = await authorArticles.createWidget(edit, widget);
        expect(afterText.description.en).toContain("Open introduction");
        expect(afterText.description.en).not.toContain("Protected text");
        expect(afterText.widgets).toHaveLength(1);
        expect(afterText.widgets[0].description.en).toContain("Protected text");
        expect(
          (await authorArticles.createWidget(edit, widget)).widgets,
        ).toEqual(afterText.widgets);
        const placements = blog.articlesToWebsiteBuilderModuleWidgets;
        let [firstPlacement] = await placements.privatePlacements(first.id);
        await authorArticles.createWidget(
          { ...author, articleId: peer.id },
          widget,
        );
        const [peerPlacement] = await placements.privatePlacements(peer.id);
        const ownerRole = await subject.protectedContent.personalRoleId(
          author.subjectId,
        );
        await roles.update({ id: ownerRole, data: { slug: randomUUID() } });
        const read = (path: string, subjectId?: string) =>
          authorize(subject, path, subjectId);
        const deny = async (path: string, subjectId?: string) => {
          await expect(read(path, subjectId)).rejects.toThrow(
            "Permission error",
          );
        };
        const allow = async (path: string, subjectId: string) => {
          await expect(read(path, subjectId)).resolves.toEqual({
            ok: true,
            public: false,
          });
        };
        const peerScope = { ...author, articleId: peer.id };
        const peerPath = `${widgetRoute}/${peerPlacement.websiteBuilderModuleWidgetId}`;
        const peerLink = `${placementRoute}/${peerPlacement.id}`;
        const roleAssignments = roles.module.rolesToEcommerceModuleProducts;
        await subject.protectedContent.setRole(
          peerLink,
          ["GET"],
          replacementRole.id,
          true,
        );
        await roleAssignments.update({
          id: firstProduct.assignmentId,
          data: { roleId: replacementRole.id },
        });
        // The replacement role has access to every placement of this article.
        const peerGrants = () =>
          subject.protectedContent.grants([peerLink, peerPath], ["GET"]);
        const before = await peerGrants();
        await expect(
          authorArticles.updateProducts(peerScope, { productIds: [] }),
        ).rejects.toThrow("Article role does not match the existing grants");
        await expect(authorArticles.delete(peerScope)).rejects.toThrow(
          "Article role does not match the existing grants",
        );
        expect(await peerGrants()).toEqual(before);
        expect(
          (await authorArticles.workspace(peerScope)).article?.productId,
        ).toBe(firstProduct.productId);
        await roleAssignments.update({
          id: firstProduct.assignmentId,
          data: { roleId: firstProduct.roleId },
        });
        await subject.protectedContent.setRole(
          peerLink,
          ["GET"],
          replacementRole.id,
          false,
        );
        const attachment = {
          file: new File(["hidden bytes"], "test.txt"),
          orderIndex: 0,
        };
        const upload = await authorArticles.file(edit, attachment);
        expect(upload.privateFiles).toHaveLength(1);
        expect(
          (await authorArticles.file(edit, attachment)).privateFiles,
        ).toEqual(upload.privateFiles);
        const [{ id: fileId }, { id: secondFileId }] = (
          await authorArticles.file(edit, {
            file: new File(["second file"], "second.txt"),
            orderIndex: 1,
          })
        ).privateFiles;
        fileIds.push(fileId, secondFileId);
        const [peerFile] = (
          await authorArticles.file(
            { ...author, articleId: peer.id },
            { file: new File(["another article"], "peer.txt"), orderIndex: 0 },
          )
        ).privateFiles;
        fileIds.push(peerFile.id);
        const material: IWidgetMaterial = {
          kind: "slider",
          items: [
            {
              title: { en: "Bonus slide" },
              description: { en: "Private caption" },
              fileStorageModuleFileId: secondFileId,
              buttons: [{ title: { en: "Open notes" }, url: "/notes" }],
            },
          ],
        };
        await expect(
          authorArticles.updateWidget(
            { ...edit, placementId: peerPlacement.id },
            {
              ...widget,
              material,
            },
          ),
        ).rejects.toThrow("Article is unavailable");
        await expect(
          authorArticles.updateWidget(
            { ...edit, placementId: firstPlacement.id },
            {
              ...widget,
              material: {
                kind: "media",
                items: [{ fileStorageModuleFileId: peerFile.id }],
              },
            },
          ),
        ).rejects.toThrow("Article material file is unavailable");
        const root = `${widgetRoute}/${firstPlacement.websiteBuilderModuleWidgetId}`;
        await subject.protectedContent.setRole(
          root,
          ["GET"],
          foreignProduct.roleId,
          true,
        );
        const mediaBlock = {
          orderIndex: widget.orderIndex,
          title: {},
          description: {},
        };
        const addedMaterial = await authorArticles.updateWidget(
          { ...edit, placementId: firstPlacement.id },
          {
            ...mediaBlock,
            material,
          },
        );
        expect(addedMaterial.widgets[0].material).toEqual(material);
        const db = subject.repository.db;
        const [slider] = await db
          .select()
          .from(WidgetSlider)
          .where(
            eq(
              WidgetSlider.widgetId,
              firstPlacement.websiteBuilderModuleWidgetId,
            ),
          );
        const [slide] = await db
          .select()
          .from(SliderSlide)
          .where(eq(SliderSlide.sliderId, slider.sliderId));
        const { websiteBuilder } = subject.modules;
        const widgetId = firstPlacement.websiteBuilderModuleWidgetId;
        const getMaterialPaths = () =>
          websiteBuilder.widget.widgetRecordPaths(widgetId);
        const originalPaths = await getMaterialPaths();
        expect(originalPaths).toEqual(
          expect.arrayContaining([
            `${slideRoute}/${slide.slideId}`,
            `${widgetSliderRoute}/${slider.id}`,
          ]),
        );
        for (const path of originalPaths) {
          await allow(path, author.subjectId);
          await allow(path, buyerA.subjectId);
          await allow(path, buyerB.subjectId);
          await deny(path, unrelated.subjectId);
          await deny(path);
        }
        await subject.protectedContent.setRole(
          originalPaths[0],
          ["GET"],
          ownerRole,
          false,
        );
        await deny(originalPaths[0], author.subjectId);
        expect(
          (await authorArticles.workspace(edit)).article?.widgets[0].material,
        ).toEqual(material);
        await allow(originalPaths[0], buyerA.subjectId);
        await subject.protectedContent.setRole(
          originalPaths[0],
          ["GET"],
          ownerRole,
          true,
        );
        expect(
          (await authorArticles.workspace(edit)).article?.widgets[0].material,
        ).toEqual(material);
        await allow(root, unrelated.subjectId);
        await subject.protectedContent.setRole(
          root,
          ["GET"],
          foreignProduct.roleId,
          false,
        );
        expect(
          await websiteBuilder.slide.findById({ id: slide.slideId }),
        ).toMatchObject({
          title: { en: "Bonus slide" },
          description: { en: "Private caption" },
        });
        expect(
          await websiteBuilder.widgetsToSliders.findById({ id: slider.id }),
        ).toEqual(slider);
        const replacement: IWidgetMaterial = {
          kind: "features",
          items: [
            {
              title: { en: "Private feature" },
              fileStorageModuleFileId: secondFileId,
            },
          ],
        };
        const replace = (material: IWidgetMaterial | null) =>
          authorArticles.updateWidget(
            { ...edit, placementId: firstPlacement.id },
            {
              ...(material ? mediaBlock : widget),
              material,
            },
          );
        expect((await replace(replacement)).widgets[0]).toMatchObject({
          placementId: firstPlacement.id,
          material: replacement,
        });
        expect(
          (await subject.protectedContent.grants(originalPaths, ["GET"]))
            .permissions,
        ).toEqual([]);
        const featurePaths = await getMaterialPaths();
        expect(featurePaths.length).toBeGreaterThan(0);
        expect((await replace(null)).widgets[0].material).toBeUndefined();
        expect(
          (await subject.protectedContent.grants(featurePaths, ["GET"]))
            .permissions,
        ).toEqual([]);
        expect((await replace(material)).widgets[0].material).toEqual(material);
        [firstPlacement] = await placements.privatePlacements(first.id);
        const paths = [
          `${placementRoute}/${firstPlacement.id}`,
          `${widgetRoute}/${firstPlacement.websiteBuilderModuleWidgetId}`,
          protectedFileContentPath("me", fileId),
          protectedFileContentPath("me", secondFileId),
        ];
        const privateLinks =
          await blog.articlesToFileStorageModuleFiles.privatePlacements(
            first.id,
          );
        expect(privateLinks).toHaveLength(2);
        const detailPaths = [
          ...paths.slice(0, 2),
          ...(await getMaterialPaths()),
          ...privateLinks.flatMap(({ id, fileStorageModuleFileId }) => [
            `${filePlacementRoute}/${id}`,
            `${fileRoute}/${fileStorageModuleFileId}`,
          ]),
        ];
        async function expectRoles(roleIds: string[]) {
          const { permissions, links } = await subject.protectedContent.grants(
            [...detailPaths, ...paths.slice(2)],
            ["GET", "HEAD"],
          );
          expect(
            permissions.map(({ path, method }) => `${method} ${path}`).sort(),
          ).toEqual(
            [
              ...detailPaths.map((path) => `GET ${path}`),
              ...paths
                .slice(2)
                .flatMap((path) => [`GET ${path}`, `HEAD ${path}`]),
            ].sort(),
          );
          for (const { id } of permissions) {
            expect(
              links
                .filter(({ permissionId }) => permissionId === id)
                .map(({ roleId }) => roleId)
                .sort(),
            ).toEqual([...roleIds].sort());
          }
        }
        await expectRoles([ownerRole, firstProduct.roleId, nextProduct.roleId]);
        expect(await privateFiles.findById({ id: fileId })).toBeFalsy();
        const metadata = new Hono();
        metadata.get("/:fileId", async (c) => {
          const file = await withRecordReadScope(
            fileRoute,
            c,
            () => privateFiles.findReadableMetadata(c.req.param("fileId")),
            true,
            privateFiles.repository.appAssembly,
          );
          return c.json(file ?? null);
        });
        expect(await (await metadata.request("/" + fileId)).json()).toBeNull();
        for (const variant of ["chat-attachment", "knowledge-material"]) {
          const outside = await privateFiles.createPrivateFile(
            new File(["unrelated"], "outside.txt"),
            variant,
          );
          fileIds.push(outside.id);
          // An exact metadata grant returns only presentation fields, independent of the file variant.
          const path = `${fileRoute}/${outside.id}`;
          await subject.protectedContent.issueRecordPermissions(
            [path],
            [ownerRole],
          );
          await allow(path, author.subjectId);
          const jwt = await signJwt(
            {
              subjectId: author.subjectId,
              type: "access",
              lifetimeInSeconds: 300,
            },
            RBAC_JWT_SECRET!,
          );
          const response = await metadata.request("/" + outside.id, {
            headers: { Authorization: "Bearer " + jwt },
          });
          const record = await response.json();
          expect(record).toMatchObject({
            id: outside.id,
            adminTitle: "outside.txt",
            variant,
          });
          expect(record).not.toHaveProperty("file");
          expect(record).not.toHaveProperty("privateDigest");
          await expect(range(author.subjectId, outside.id)).rejects.toThrow(
            "File not found",
          );
        }
        const filesFor = async (subjectId: string) => {
          const jwt = await signJwt(
            { subjectId, type: "access", lifetimeInSeconds: 300 },
            RBAC_JWT_SECRET!,
          );
          const ids: string[] = [];
          for (const { fileStorageModuleFileId } of privateLinks) {
            const response = await metadata.request(
              "/" + fileStorageModuleFileId,
              {
                headers: { Authorization: "Bearer " + jwt },
              },
            );
            const file = (await response.json()) as { id: string } | null;
            if (file) {
              expect(file).not.toHaveProperty("file");
              expect(file).not.toHaveProperty("privateDigest");
              expect(file).not.toHaveProperty("legacyOriginId");
              ids.push(file.id);
            }
          }
          return ids;
        };
        expect(await filesFor(author.subjectId)).toEqual([
          fileId,
          secondFileId,
        ]);
        expect(await filesFor(buyerA.subjectId)).toEqual([
          fileId,
          secondFileId,
        ]);
        expect(await filesFor(buyerB.subjectId)).toEqual([
          fileId,
          secondFileId,
        ]);
        expect(await filesFor(unrelated.subjectId)).toEqual([]);
        expect(
          (await blog.article.findById({ id: first.id }))?.description?.en,
        ).not.toContain("Protected text");

        const filesBeforeFailure = (await readdir(privateDirectory)).sort();
        const access = subject.protectedContent;
        const failure = new Error("Cannot write the attachment grant");
        jest.spyOn(access, "setRole").mockRejectedValueOnce(failure);
        const accessGetter = jest
          .spyOn(subject, "protectedContent", "get")
          .mockReturnValue(access);
        try {
          await expect(
            authorArticles.file(edit, {
              file: new File(["roll back these bytes"], "failed.txt"),
              orderIndex: 2,
            }),
          ).rejects.toBe(failure);
        } finally {
          accessGetter.mockRestore();
        }
        expect((await readdir(privateDirectory)).sort()).toEqual(
          filesBeforeFailure,
        );
        const afterFailure = await authorArticles.workspace(edit);
        expect(afterFailure.article?.privateFiles.map(({ id }) => id)).toEqual([
          fileId,
          secondFileId,
        ]);

        async function expectSection(placement: IPlacement, subjectId: string) {
          await allow(`${placementRoute}/${placement.id}`, subjectId);
          expect(await placements.findById({ id: placement.id })).toEqual(
            placement,
          );
          await allow(
            `${widgetRoute}/${placement.websiteBuilderModuleWidgetId}`,
            subjectId,
          );
          expect(
            await websiteBuilder.widget.findById({
              id: placement.websiteBuilderModuleWidgetId,
            }),
          ).toMatchObject({
            id: placement.websiteBuilderModuleWidgetId,
            description:
              placement.websiteBuilderModuleWidgetId === widgetId
                ? mediaBlock.description
                : widget.description,
          });
          if (placement.websiteBuilderModuleWidgetId === widgetId) {
            expect(
              await websiteBuilder.widget.widgetMaterial(widgetId),
            ).toEqual(material);
          }
        }
        async function expectDenied(placement: IPlacement, subjectId?: string) {
          await deny(`${placementRoute}/${placement.id}`, subjectId);
          await deny(
            `${widgetRoute}/${placement.websiteBuilderModuleWidgetId}`,
            subjectId,
          );
        }
        await expectDenied(firstPlacement);
        await expectDenied(firstPlacement, unrelated.subjectId);
        for (const { subjectId } of [buyerA, buyerB]) {
          await expectSection(firstPlacement, subjectId);
          expect(await (await range(subjectId, fileId)).text()).toBe("hidden");
          expect(await (await range(subjectId, secondFileId)).text()).toBe(
            "second",
          );
          const head = await subject.protectedFile.content({
            subjectId,
            fileId: secondFileId,
            current: true,
            request: new Request("http://localhost/content", {
              method: "HEAD",
            }),
          });
          expect(head.status).toBe(200);
          expect(await head.text()).toBe("");
        }
        await expectDenied(peerPlacement, buyerB.subjectId);
        await expectSection(firstPlacement, author.subjectId);
        await subject.protectedContent.setRole(
          paths[1],
          ["GET"],
          firstProduct.roleId,
          false,
        );
        await allow(paths[0], buyerA.subjectId);
        await deny(paths[1], buyerA.subjectId);
        await expectSection(firstPlacement, buyerB.subjectId);
        await subject.protectedContent.setRole(
          paths[1],
          ["GET"],
          firstProduct.roleId,
          true,
        );
        await expect(range(author.subjectId, fileId, false)).rejects.toThrow(
          "File not found",
        );
        expect(await (await range(author.subjectId, fileId)).text()).toBe(
          "hidden",
        );

        const personalStream = protectedFileContentPath(
          author.subjectId,
          fileId,
        );
        await subject.protectedContent.setRole(
          personalStream,
          ["GET"],
          ownerRole,
          true,
        );
        expect(
          await (await range(author.subjectId, fileId, false)).text(),
        ).toBe("hidden");
        await subject.protectedContent.setRole(
          personalStream,
          ["GET"],
          ownerRole,
          false,
        );
        await expect(range(author.subjectId, fileId, false)).rejects.toThrow(
          "File not found",
        );

        const fileLink = privateLinks.find(
          (link) => link.fileStorageModuleFileId === fileId,
        )!;
        for (const path of [
          `${fileRoute}/${fileId}`,
          `${filePlacementRoute}/${fileLink.id}`,
        ]) {
          await subject.protectedContent.setRole(
            path,
            ["GET"],
            firstProduct.roleId,
            false,
          );
          await deny(path, buyerA.subjectId);
          // A separate exact GET controls each resource, including the stream.
          expect(await (await range(buyerA.subjectId, fileId)).text()).toBe(
            "hidden",
          );
          expect(await filesFor(buyerA.subjectId)).toEqual(
            path === `${fileRoute}/${fileId}`
              ? [secondFileId]
              : [fileId, secondFileId],
          );
          expect(await (await range(buyerB.subjectId, fileId)).text()).toBe(
            "hidden",
          );
          await subject.protectedContent.setRole(
            path,
            ["GET"],
            firstProduct.roleId,
            true,
          );
          await allow(path, buyerA.subjectId);
          expect(await (await range(buyerA.subjectId, fileId)).text()).toBe(
            "hidden",
          );
        }

        // A direct role grant opens just that record, independently of other article links.
        await subject.protectedContent.setRole(
          paths[0],
          ["GET"],
          foreignProduct.roleId,
          true,
        );
        await allow(paths[0], unrelated.subjectId);
        await deny(paths[1], unrelated.subjectId);
        await subject.protectedContent.setRole(
          paths[0],
          ["GET"],
          foreignProduct.roleId,
          false,
        );
        await expectDenied(firstPlacement, unrelated.subjectId);
        await subject.protectedContent.setRole(
          paths[2],
          ["GET", "HEAD"],
          foreignProduct.roleId,
          true,
        );
        expect(await (await range(unrelated.subjectId, fileId)).text()).toBe(
          "hidden",
        );
        await deny(`${fileRoute}/${fileId}`, unrelated.subjectId);
        await subject.protectedContent.setRole(
          paths[2],
          ["GET", "HEAD"],
          foreignProduct.roleId,
          false,
        );
        await expect(range(unrelated.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );
        await expect(
          authorArticles.updateProducts(edit, {
            productIds: [firstProduct.productId, foreignProduct.productId],
          }),
        ).rejects.toThrow("Article product is unavailable");
        await expect(
          authorArticles.update({ ...second, articleId: first.id }, input),
        ).rejects.toThrow("Article is unavailable");

        const sharedRole = await roleAssignments.create({
          data: {
            roleId: nextProduct.roleId,
            ecommerceModuleProductId: foreignProduct.productId,
            variant: "default",
          },
        });
        await expect(
          authorArticles.updateProducts(edit, {
            productIds: [],
          }),
        ).rejects.toThrow("Article product role is ambiguous");
        await expectSection(firstPlacement, buyerB.subjectId);
        expect(await (await range(buyerB.subjectId, secondFileId)).text()).toBe(
          "second",
        );
        await expectSection(firstPlacement, buyerA.subjectId);
        expect(await (await range(buyerA.subjectId, secondFileId)).text()).toBe(
          "second",
        );
        await roleAssignments.delete({ id: sharedRole.id });

        const keepSubscription = {
          ...input,
          productId: undefined,
          productIds: [nextProduct.productId],
        };
        await roleAssignments.update({
          id: firstProduct.assignmentId,
          data: { roleId: replacementRole.id },
        });
        // A manual grant on one section cannot establish access to the files.
        await subject.protectedContent.setRole(
          paths[0],
          ["GET"],
          replacementRole.id,
          true,
        );
        await expect(authorArticles.delete(edit)).rejects.toThrow(
          "Article role does not match the existing grants",
        );
        await expect(
          authorArticles.updateProducts(edit, keepSubscription),
        ).rejects.toThrow("Article role does not match the existing grants");
        await expect(
          authorArticles.createWidget(edit, { ...widget, orderIndex: 2 }),
        ).rejects.toThrow("Article role does not match the existing grants");
        await expect(
          authorArticles.file(edit, {
            orderIndex: 2,
            file: new File(["hidden bytes"], "reassigned.txt"),
          }),
        ).rejects.toThrow("Article role does not match the existing grants");
        expect(
          (await authorArticles.workspace(edit)).article?.productIds,
        ).toEqual(first.productIds);
        await subject.protectedContent.setRole(
          paths[0],
          ["GET"],
          replacementRole.id,
          false,
        );
        await expectRoles([ownerRole, firstProduct.roleId, nextProduct.roleId]);
        await roleAssignments.update({
          id: firstProduct.assignmentId,
          data: { roleId: firstProduct.roleId },
        });
        await roles.update({
          id: firstProduct.roleId,
          data: { slug: randomUUID() },
        });
        const updateAccess = subject.protectedContent;
        const setRole = updateAccess.setRole.bind(updateAccess);
        const updateFailure = new Error("Cannot revoke the second file grant");
        jest
          .spyOn(updateAccess, "setRole")
          .mockImplementation(async (path, methods, roleId, grant) => {
            if (path === paths[3] && !grant) {
              throw updateFailure;
            }
            await setRole(path, methods, roleId, grant);
          });
        const updateGetter = jest
          .spyOn(subject, "protectedContent", "get")
          .mockReturnValue(updateAccess);
        try {
          await expect(
            authorArticles.updateProducts(edit, keepSubscription),
          ).rejects.toBe(updateFailure);
        } finally {
          updateGetter.mockRestore();
        }
        await expectSection(firstPlacement, buyerA.subjectId);
        expect(await (await range(buyerA.subjectId, fileId)).text()).toBe(
          "hidden",
        );
        const changed = await authorArticles.updateProducts(
          edit,
          keepSubscription,
        );
        expect(changed.productId).toBe(nextProduct.productId);
        expect(changed.productIds).toEqual([nextProduct.productId]);
        await expectRoles([ownerRole, nextProduct.roleId]);
        for (const path of detailPaths) {
          await deny(path, buyerA.subjectId);
          await allow(path, buyerB.subjectId);
        }
        await expectDenied(firstPlacement, buyerA.subjectId);
        expect(await filesFor(buyerA.subjectId)).toEqual([]);
        expect(await filesFor(buyerB.subjectId)).toEqual([
          fileId,
          secondFileId,
        ]);
        await expectSection(peerPlacement, buyerA.subjectId);
        await expectSection(firstPlacement, buyerB.subjectId);
        const response = await range(buyerB.subjectId, fileId);
        expect(response.status).toBe(206);
        expect(await response.text()).toBe("hidden");
        await expect(range(buyerA.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );
        await expect(range(buyerA.subjectId, secondFileId)).rejects.toThrow(
          "File not found",
        );

        const peerStream = protectedFileContentPath("me", peerFile.id);
        await subject.protectedContent.setRole(
          peerPath,
          ["GET"],
          foreignProduct.roleId,
          true,
        );
        await subject.protectedContent.setRole(
          peerStream,
          ["GET", "HEAD"],
          foreignProduct.roleId,
          true,
        );
        await expect(
          authorArticles.delete({ ...buyerA, articleId: peer.id }),
        ).rejects.toThrow("Article is unavailable");
        await expect(
          authorArticles.delete({ ...second, articleId: peer.id }),
        ).rejects.toThrow("Article is unavailable");
        const failDelete = jest
          .spyOn(blog.article, "delete")
          .mockRejectedValueOnce(new Error("Cannot delete the article"));
        try {
          await expect(authorArticles.delete(peerScope)).rejects.toThrow(
            "Cannot delete the article",
          );
        } finally {
          failDelete.mockRestore();
        }
        await expectSection(peerPlacement, buyerA.subjectId);
        await expectSection(peerPlacement, author.subjectId);
        expect(await (await range(buyerA.subjectId, peerFile.id)).text()).toBe(
          "anothe",
        );
        expect(await authorArticles.delete(peerScope)).toEqual({ id: peer.id });
        expect(await blog.article.findById({ id: peer.id })).toBeFalsy();
        const peerArticlePath = `${articleRoute}/${peer.id}`;
        // Route grants survive soft deletion, but no reader can retrieve the record.
        await expect(
          subject.isAuthorizedService.canReadRecord(undefined, peerArticlePath),
        ).resolves.toBe(false);
        expect((await get(peerArticlePath)).status).toBe(404);
        expect((await get(peerArticlePath, author.subjectId)).status).toBe(404);
        const hiddenPeer = await blog.article.findById({
          id: peer.id,
          params: { deleted: "only" },
        });
        expect(hiddenPeer?.deletedAt).toBeInstanceOf(Date);
        await expect(authorArticles.workspace(peerScope)).rejects.toThrow(
          "Article is unavailable",
        );
        for (const { subjectId } of [author, buyerA]) {
          await expect(
            subject.isAuthorizedService.canReadRecord(subjectId, peerLink),
          ).resolves.toBe(true);
          expect((await get(peerLink, subjectId)).status).toBe(200);
          await deny(peerPath, subjectId);
          expect((await get(peerPath, subjectId)).status).toBe(403);
          await expect(range(subjectId, peerFile.id)).rejects.toThrow(
            "File not found",
          );
          await expect(
            subject.protectedFile.content({
              subjectId,
              fileId: peerFile.id,
              current: true,
              request: new Request("http://localhost/content", {
                method: "HEAD",
              }),
            }),
          ).rejects.toThrow("File not found");
        }
        await allow(peerPath, unrelated.subjectId);
        expect(
          await (await range(unrelated.subjectId, peerFile.id)).text(),
        ).toBe("anothe");
        await expectSection(firstPlacement, buyerB.subjectId);
        await expectRoles([ownerRole, nextProduct.roleId]);

        await blog.article.restore({
          id: peer.id,
          deletedAt: hiddenPeer!.deletedAt!.toISOString(),
        });
        expect((await get(peerArticlePath)).status).toBe(200);
        for (const { subjectId } of [author, buyerA]) {
          await expectSection(peerPlacement, subjectId);
          expect((await get(peerLink, subjectId)).status).toBe(200);
          expect(await (await range(subjectId, peerFile.id)).text()).toBe(
            "anothe",
          );
        }
        await expectDenied(peerPlacement, buyerB.subjectId);
        const articleFiles = blog.articlesToFileStorageModuleFiles;
        const [attachmentLink] = await articleFiles.privatePlacements(peer.id);
        const otherAttachment = await articleFiles.create({
          data: {
            articleId: first.id,
            fileStorageModuleFileId: peerFile.id,
            variant: "default",
          },
        });
        await authorArticles.delete({ ...peerScope, cascade: true });
        expect(
          await articleFiles.findById({ id: otherAttachment.id }),
        ).toMatchObject({ id: otherAttachment.id, deletedAt: null });
        const attachmentInTrash = await articleFiles.findById({
          id: attachmentLink.id,
          params: { deleted: "only" },
        });
        expect(attachmentInTrash?.deletedAt).toBeInstanceOf(Date);
        await expect(range(buyerA.subjectId, peerFile.id)).rejects.toThrow(
          "File not found",
        );
        // A separate grant cannot expose a file while it is in the trash.
        await expect(range(unrelated.subjectId, peerFile.id)).rejects.toThrow(
          "File not found",
        );
        expect(
          await privateFiles.findById({
            id: peerFile.id,
            params: { deleted: "only" },
          }),
        ).toMatchObject({ id: peerFile.id, deletedAt: expect.any(Date) });
        const archived = await blog.article.findById({
          id: peer.id,
          params: { deleted: "only" },
        });
        await blog.article.restore({
          id: peer.id,
          deletedAt: archived!.deletedAt!.toISOString(),
        });
        expect(await (await range(buyerA.subjectId, peerFile.id)).text()).toBe(
          "anothe",
        );
        expect(
          await (await range(unrelated.subjectId, peerFile.id)).text(),
        ).toBe("anothe");
        expect(
          await articleFiles.findById({ id: otherAttachment.id }),
        ).toMatchObject({
          articleId: first.id,
          fileStorageModuleFileId: peerFile.id,
        });
        await expectSection(
          { ...peerPlacement, updatedAt: expect.any(Date) },
          buyerA.subjectId,
        );

        const legacy = await privateFiles.createPrivateFile(
          new File(["legacy bytes"], "legacy.txt"),
        );
        fileIds.push(legacy.id);
        await subject.protectedContent.setRole(
          protectedFileContentPath("me", legacy.id),
          ["GET", "HEAD"],
          foreignProduct.roleId,
          true,
        );
        const placement = await blog.articlesToFileStorageModuleFiles.create({
          data: {
            articleId: first.id,
            fileStorageModuleFileId: legacy.id,
            variant: "private",
          },
        });
        expect(await (await range(unrelated.subjectId, legacy.id)).text()).toBe(
          "legacy",
        );
        await expect(authorArticles.workspace({ ...edit })).rejects.toThrow(
          "file ownership changed",
        );
        await consistencyContext
          .getStore()!
          .database!.delete(FilePlacementTable)
          .where(eq(FilePlacementTable.id, placement.id));

        const legacyArticle = await blog.article.create({
          data: { variant: "overview-with-private-content-default" },
        });
        const { placement: legacyWidgetPlacement } =
          await placements.createArticleWidget({
            articleId: legacyArticle.id,
            ...widget,
          });
        const sharing = subject.articleGrants;
        await sharing.setPlacementRoles(
          [legacyWidgetPlacement],
          [foreignProduct.roleId],
          true,
        );
        await expectSection(legacyWidgetPlacement, unrelated.subjectId);
        const secondLegacyArticle = await blog.article.create({
          data: { variant: "overview-with-private-content-default" },
        });
        const secondLegacyPlacement = await placements.create({
          data: {
            variant: "private",
            articleId: secondLegacyArticle.id,
            websiteBuilderModuleWidgetId:
              legacyWidgetPlacement.websiteBuilderModuleWidgetId,
            orderIndex: 0,
          },
        });
        await sharing.setPlacementRoles(
          [secondLegacyPlacement],
          [foreignProduct.roleId],
          true,
        );
        await sharing.setPlacementRoles(
          [legacyWidgetPlacement],
          [foreignProduct.roleId],
          false,
        );
        await deny(
          `${placementRoute}/${legacyWidgetPlacement.id}`,
          unrelated.subjectId,
        );
        await expectSection(secondLegacyPlacement, unrelated.subjectId);
        await sharing.setPlacementRoles(
          [secondLegacyPlacement],
          [foreignProduct.roleId],
          false,
        );
        await expectDenied(legacyWidgetPlacement, unrelated.subjectId);
        await expectDenied(legacyWidgetPlacement);
        const legacyPlacement =
          await blog.articlesToFileStorageModuleFiles.create({
            data: {
              articleId: legacyArticle.id,
              fileStorageModuleFileId: legacy.id,
              variant: "private",
            },
          });
        await subject.blogModuleArticlePrivateFiles.setRole(
          legacyArticle.id,
          legacy.id,
          foreignProduct.roleId,
          true,
        );
        await allow(
          `${filePlacementRoute}/${legacyPlacement.id}`,
          unrelated.subjectId,
        );
        await allow(`${fileRoute}/${legacy.id}`, unrelated.subjectId);
        await deny(
          `${filePlacementRoute}/${legacyPlacement.id}`,
          buyerA.subjectId,
        );
        await deny(`${fileRoute}/${legacy.id}`, buyerA.subjectId);
        expect(await (await range(unrelated.subjectId, legacy.id)).text()).toBe(
          "legacy",
        );

        const grants = subject.module.subjectsToRoles;
        const [grant] = await grants.find({
          params: {
            filters: {
              and: [
                { column: "subjectId", method: "eq", value: buyerB.subjectId },
                { column: "roleId", method: "eq", value: nextProduct.roleId },
              ],
            },
          },
        });
        await grants.delete({ id: grant.id });
        await expect(range(buyerB.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );
        await expectDenied(firstPlacement, buyerB.subjectId);

        await social.profilesToEcommerceModuleProducts.delete({
          id: nextProduct.profileProductId,
        });
        const detached = await authorArticles.updateProducts(edit, {
          productIds: [],
        });
        expect(detached.productId).toBeNull();
        expect(detached.productIds).toEqual([]);
        await expectRoles([ownerRole]);
        await expectSection(firstPlacement, author.subjectId);
        await expectDenied(firstPlacement, unrelated.subjectId);
        await social.profilesToEcommerceModuleProducts.create({
          data: {
            profileId: author.profileId,
            ecommerceModuleProductId: nextProduct.productId,
            variant: "publication",
          },
        });
        await expectDenied(firstPlacement, buyerB.subjectId);
        await authorArticles.updateProducts(edit, {
          productIds: [nextProduct.productId],
        });
        const ownership = subject.module.subjectsToFileStorageModuleFiles;
        const [fileOwner] = await ownership.find({
          params: {
            filters: {
              and: [
                {
                  column: "fileStorageModuleFileId",
                  method: "eq",
                  value: fileId,
                },
              ],
            },
          },
        });
        await ownership.delete({ id: fileOwner.id });
        await expect(range(author.subjectId, fileId, false)).rejects.toThrow(
          "File not found",
        );
        await expect(range(unrelated.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );

        await grants.create({
          data: { subjectId: buyerB.subjectId, roleId: nextProduct.roleId },
        });
        await expectSection(firstPlacement, buyerB.subjectId);
        expect(await (await range(buyerB.subjectId, secondFileId)).text()).toBe(
          "second",
        );
        const [authorLink] = await social.profilesToBlogModuleArticles.find({
          params: {
            filters: {
              and: [
                {
                  column: "blogModuleArticleId",
                  method: "eq",
                  value: first.id,
                },
              ],
            },
          },
        });
        await social.profilesToBlogModuleArticles.delete({ id: authorLink.id });
        await expect(authorArticles.workspace(edit)).rejects.toThrow(
          "Article is unavailable",
        );
        expect(await (await range(buyerB.subjectId, secondFileId)).text()).toBe(
          "second",
        );
        await expectRoles([ownerRole, nextProduct.roleId]);
        const { placement: unassigned } = await placements.createArticleWidget({
          articleId: legacyArticle.id,
          ...widget,
          orderIndex: 1,
        });
        await expectDenied(unassigned);
        await expectDenied(unassigned, unrelated.subjectId);
        throw abort;
      }),
    ).rejects.toThrow(abort);
    expect(
      await Promise.all(articleIds.map((id) => blog.article.findById({ id }))),
    ).toEqual([undefined, undefined]);
    expect(await privateFiles.privateContent.metadataByIds(fileIds)).toEqual(
      [],
    );
    expect(
      await Promise.all(roleIds.map((id) => roles.findById({ id }))),
    ).toEqual([undefined, undefined, undefined]);
    expect(await readdir(privateDirectory)).toEqual([]);
  } finally {
    if (previousDirectory === undefined)
      delete process.env.FILE_STORAGE_PRIVATE_DIRECTORY;
    else process.env.FILE_STORAGE_PRIVATE_DIRECTORY = previousDirectory;
    await rm(privateDirectory, { recursive: true, force: true });
  }
}, 40_000);

it("preserves shared material and restores private access only for the remaining article audience", async () => {
  const assembly = createAppAssembly();
  const subject = fixtures(assembly);
  const { blog, websiteBuilder } = subject.modules;
  const placements = blog.articlesToWebsiteBuilderModuleWidgets;
  const authorArticles = subject.authorArticles;
  const get = await articleReader(assembly);
  const rollback = new Error("Rollback shared publication fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const author = await account(subject, "Author");
      const peer = await account(subject, "Other author");
      const reader = await account(subject, "Independent reader");
      const input = {
        title: { en: "Title" },
        description: { en: doc("Introduction") },
      };
      const publish = async () => {
        const draft = await authorArticles.create(author, {
          ...input,
          requestId: randomUUID(),
        });
        return authorArticles.update(
          { ...author, articleId: draft.id },
          { status: "published" },
        );
      };
      const empty = await publish();
      await authorArticles.delete({ ...author, articleId: empty.id });
      expect(
        await subject.protectedContent.existingPersonalRoleId(author.subjectId),
      ).toBeTruthy();

      const first = await publish();
      const scope = { ...author, articleId: first.id };
      const section = {
        visibility: "private" as const,
        orderIndex: 0,
        title: {},
        description: {},
        material: {
          kind: "slider" as const,
          items: [{ title: { en: "Slide" } }],
        },
      };
      const access = subject.protectedContent;
      await authorArticles.createWidget(scope, section);
      const [original] = await placements.privatePlacements(first.id);
      const widgetId = original.websiteBuilderModuleWidgetId;
      const children = await websiteBuilder.widget.widgetRecordPaths(widgetId);
      expect(children.length).toBeGreaterThan(0);
      const materialPaths = [`${widgetRoute}/${widgetId}`, ...children];
      const ownerRole = await access.existingPersonalRoleId(author.subjectId);
      await expect(
        authorize(
          subject,
          `${placementRoute}/${original.id}`,
          author.subjectId,
        ),
      ).resolves.toEqual({ ok: true, public: false });
      await expect(
        authorize(
          subject,
          `${placementRoute}/${original.id}`,
          reader.subjectId,
        ),
      ).rejects.toThrow("Permission error");
      const expectMaterialAccess = async (subjectId: string) => {
        for (const path of materialPaths) {
          const response = await get(path, subjectId);
          expect(response.status).toBe(200);
          const body = await response.json();
          expect(body).toMatchObject({
            data: { id: path.slice(path.lastIndexOf("/") + 1) },
          });
          if (path === `${widgetRoute}/${widgetId}`) {
            expect(body).toMatchObject({
              data: { description: section.description },
            });
          }
          if (path.startsWith(`${slideRoute}/`)) {
            expect(body).toMatchObject({
              data: { title: section.material.items[0].title },
            });
          }
          expect((await get(path, reader.subjectId)).status).toBe(403);
        }
      };
      await expectMaterialAccess(author.subjectId);
      const peerArticle = await authorArticles.create(peer, {
        ...input,
        requestId: randomUUID(),
      });
      const peerRole = await access.personalRoleId(peer.subjectId);
      const shared = await placements.create({
        data: {
          variant: "private",
          articleId: peerArticle.id,
          websiteBuilderModuleWidgetId: widgetId,
          orderIndex: 0,
        },
      });
      await subject.articleGrants.setPlacementRoles([shared], [peerRole], true);
      const cascading = await placements.create({
        data: {
          articleId: first.id,
          websiteBuilderModuleWidgetId: widgetId,
          variant: "default",
        },
      });
      await access.setRole(
        `${placementRoute}/${cascading.id}`,
        ["GET"],
        ownerRole,
        true,
      );
      await authorArticles.delete(scope);
      for (const path of materialPaths) {
        await expect(
          authorize(subject, path, author.subjectId),
        ).rejects.toThrow("Permission error");
        await expect(authorize(subject, path, peer.subjectId)).resolves.toEqual(
          { ok: true, public: false },
        );
      }
      expect(await websiteBuilder.widget.widgetMaterial(widgetId)).toEqual(
        section.material,
      );
      await expectMaterialAccess(peer.subjectId);
      const linked = await publish();
      const defaultPlacement = await placements.create({
        data: {
          articleId: linked.id,
          websiteBuilderModuleWidgetId: widgetId,
          variant: "default",
        },
      });
      await access.setRole(
        `${placementRoute}/${defaultPlacement.id}`,
        ["GET"],
        peerRole,
        true,
      );
      await authorArticles.delete({ ...peer, articleId: peerArticle.id });
      for (const path of materialPaths) {
        await expect(authorize(subject, path, peer.subjectId)).resolves.toEqual(
          { ok: true, public: false },
        );
      }
      const before = await access.grants(materialPaths, ["GET"]);
      const privateLink = await placements.create({
        data: {
          variant: "private",
          articleId: linked.id,
          websiteBuilderModuleWidgetId: widgetId,
          orderIndex: 1,
        },
      });
      await access.setRole(
        `${placementRoute}/${privateLink.id}`,
        ["GET"],
        peerRole,
        true,
      );
      await placements.delete({ id: privateLink.id });
      expect(await access.grants(materialPaths, ["GET"])).toEqual(before);
      await blog.article.delete({ id: linked.id });
      expect(await access.grants(materialPaths, ["GET"])).toEqual(before);
      await expectMaterialAccess(peer.subjectId);

      const standalone = await publish();
      await authorArticles.createWidget(
        { ...author, articleId: standalone.id },
        section,
      );
      const [detached] = await placements.privatePlacements(standalone.id);
      const detachedId = detached.websiteBuilderModuleWidgetId;
      const untouched = [
        `${widgetRoute}/${detachedId}`,
        ...(await websiteBuilder.widget.widgetRecordPaths(detachedId)),
      ];
      const privatePlacementPath = `${placementRoute}/${detached.id}`;
      const sourceGrants = await access.grants([privatePlacementPath], ["GET"]);
      expect(sourceGrants.links.map((link) => link.roleId)).toEqual([
        ownerRole,
      ]);
      const removed = await blog.article.delete({ id: standalone.id });
      expect(await access.grants([privatePlacementPath], ["GET"])).toEqual(
        sourceGrants,
      );
      expect((await get(privatePlacementPath, author.subjectId)).status).toBe(
        200,
      );
      for (const path of untouched) {
        expect((await get(path, author.subjectId)).status).toBe(403);
        expect((await get(path, reader.subjectId)).status).toBe(403);
      }
      await blog.article.restore({
        id: standalone.id,
        deletedAt: removed.deletedAt!.toISOString(),
      });
      expect((await get(privatePlacementPath, author.subjectId)).status).toBe(
        200,
      );
      for (const path of untouched) {
        expect((await get(path, author.subjectId)).status).toBe(200);
        expect((await get(path, reader.subjectId)).status).toBe(403);
      }
      const hidden = await blog.article.delete({ id: standalone.id });
      await expect(
        blog.article.destroy({
          id: standalone.id,
          deletedAt: hidden.deletedAt!.toISOString(),
          confirm: true,
        }),
      ).resolves.toEqual({ id: standalone.id, destroyed: true });
      expect(
        await blog.article.findById({
          id: standalone.id,
          params: { deleted: "only" },
        }),
      ).toBeFalsy();
      expect(await access.grants([privatePlacementPath], ["GET"])).toEqual({
        permissions: [],
        links: [],
      });
      expect(await websiteBuilder.widget.widgetMaterial(detachedId)).toEqual(
        section.material,
      );
      for (const path of untouched) {
        expect((await get(path, author.subjectId)).status).toBe(403);
      }
      await expectMaterialAccess(peer.subjectId);
      const ownerLink = await subject.module.subjectsToRoles.find({
        params: {
          filters: {
            and: [{ column: "roleId", method: "eq", value: ownerRole }],
          },
        },
      });
      await subject.module.subjectsToRoles.delete({ id: ownerLink[0].id });
      await expect(access.personalRoleId(author.subjectId)).rejects.toThrow(
        "Personal role unavailable",
      );
      await expect(
        access.existingPersonalRoleId(author.subjectId),
      ).rejects.toThrow("Personal role unavailable");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 40_000);

it("moves only the selected sections and their own widgets to the trash", async () => {
  const subject = fixtures();
  const blog = subject.modules.blog;
  const placements = blog.articlesToWebsiteBuilderModuleWidgets;
  const widgets = placements.modules.websiteBuilder.widget;
  const authorArticles = subject.authorArticles;
  const abort = new Error("Rollback removal fixtures");
  const articleIds: string[] = [];

  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const author = await account(subject, "Section author");
      const foreignAuthor = await account(subject, "Another section author");
      const input = {
        title: { en: "Article" },
        description: { en: doc("Introduction") },
      };
      const article = await authorArticles.create(author, {
        ...input,
        requestId: randomUUID(),
      });
      const peer = await authorArticles.create(foreignAuthor, {
        ...input,
        requestId: randomUUID(),
      });
      articleIds.push(article.id, peer.id);
      const scope = { ...author, articleId: article.id };
      const section = {
        visibility: "private" as const,
        orderIndex: 0,
        title: { en: "Continuation" },
        description: { en: doc("Protected body") },
      };
      const first = await authorArticles.createWidget(scope, section);
      const second = await authorArticles.createWidget(scope, {
        ...section,
        orderIndex: 1,
      });
      const foreign = await authorArticles.createWidget(
        { ...foreignAuthor, articleId: peer.id },
        section,
      );
      const [firstPlacement, secondPlacement] =
        await placements.privatePlacements(article.id);
      const firstWidgetId = firstPlacement.websiteBuilderModuleWidgetId;
      const secondWidgetId = secondPlacement.websiteBuilderModuleWidgetId;
      const privateIds = [firstWidgetId, secondWidgetId];
      const byIds = (ids: string[]) => ({
        params: {
          filters: {
            and: [{ column: "id", method: "inArray" as const, value: ids }],
          },
        },
      });
      const accessPaths = [
        `${widgetRoute}/${firstWidgetId}`,
        `${widgetRoute}/${secondWidgetId}`,
        `${placementRoute}/${firstPlacement.id}`,
        `${placementRoute}/${secondPlacement.id}`,
      ];
      for (const path of accessPaths) {
        await expect(
          authorize(subject, path, author.subjectId),
        ).resolves.toEqual({ ok: true, public: false });
        await expect(
          authorize(subject, path, foreignAuthor.subjectId),
        ).rejects.toThrow("Permission error");
        await expect(authorize(subject, path)).rejects.toThrow(
          "Permission error",
        );
      }
      const widgetIndex = recordCollectionMetadata(
        await widgets.find(byIds(privateIds)),
      );
      expect(widgetIndex.metadataOnly).toBe(true);
      expect(widgetIndex.data.map((row) => row.id).sort()).toEqual(
        [...privateIds].sort(),
      );
      expect(JSON.stringify(widgetIndex)).not.toContain("Protected body");
      const placementIndex = recordCollectionMetadata(
        await placements.find(byIds([firstPlacement.id, secondPlacement.id])),
        true,
      );
      expect(placementIndex.data).toHaveLength(2);
      expect(JSON.stringify(placementIndex)).not.toContain(article.id);
      expect(JSON.stringify(placementIndex)).not.toContain(firstWidgetId);
      // An ordinary placement can use this renderer with an explicit public grant.
      const ordinaryWidget = await widgets.create({
        data: { variant: "content-protected-rich" },
      });
      const ordinary = await placements.create({
        data: {
          articleId: article.id,
          websiteBuilderModuleWidgetId: ordinaryWidget.id,
          variant: "default",
        },
      });
      await subject.protectedContent.issueRecordPermissions([
        widgetRoute + "/" + ordinaryWidget.id,
      ]);
      const mixed = byIds([...privateIds, ordinaryWidget.id]);
      const visible = await withRecordReadScope(
        widgetRoute,
        undefined,
        () => widgets.find(mixed),
        true,
        widgets.repository.appAssembly,
      );
      expect(visible.map(({ id }) => id)).toEqual([ordinaryWidget.id]);
      expect(
        await withRecordReadScope(
          widgetRoute,
          undefined,
          () => widgets.count(mixed),
          true,
          widgets.repository.appAssembly,
        ),
      ).toBe(1);
      const alias = await placements.create({
        data: {
          articleId: peer.id,
          websiteBuilderModuleWidgetId: secondWidgetId,
        },
      });
      const hiddenAlias = await placements.delete({ id: alias.id });
      await expect(
        authorArticles.updateWidget(
          { ...scope, placementId: secondPlacement.id },
          {
            ...section,
            title: { en: "Must not change a shared widget" },
          },
        ),
      ).rejects.toThrow("Article Widget is shared");
      expect((await widgets.findById({ id: secondWidgetId }))?.title).toEqual(
        section.title,
      );
      await placements.destroy({
        id: alias.id,
        deletedAt: hiddenAlias.deletedAt!.toISOString(),
        confirm: true,
      });
      for (const id of [
        foreign.widgets[0].placementId,
        ordinary.id,
        randomUUID(),
      ]) {
        await expect(
          authorArticles.deleteWidget({ ...scope, placementId: id }),
        ).rejects.toThrow("unavailable");
      }
      const edit = { ...scope, placementId: first.widgets[0].placementId };
      const failure = new Error("Cannot update the article");
      const failUpdate = jest
        .spyOn(blog.article, "update")
        .mockImplementationOnce(async () => {
          expect(await placements.privatePlacements(article.id)).toHaveLength(
            1,
          );
          throw failure;
        });
      try {
        await expect(authorArticles.deleteWidget(edit)).rejects.toBe(failure);
      } finally {
        failUpdate.mockRestore();
      }
      expect((await authorArticles.workspace(scope)).article?.widgets).toEqual(
        second.widgets,
      );
      const afterRollback = await widgets.findById({ id: firstWidgetId });
      expect(afterRollback?.variant).toBe("content-protected-rich");

      const partial = await authorArticles.deleteWidget(edit);
      expect(partial.widgets).toEqual(second.widgets.slice(1));
      await expect(authorArticles.deleteWidget(edit)).rejects.toThrow(
        "unavailable",
      );
      const updated = await authorArticles.deleteWidget({
        ...scope,
        placementId: second.widgets[1].placementId,
      });
      expect(updated).toMatchObject({
        title: input.title,
        visibility: "public",
        widgets: [],
      });
      expect(await placements.privatePlacements(article.id)).toEqual([]);
      expect((await placements.findById({ id: ordinary.id }))?.variant).toBe(
        "default",
      );
      expect(
        (await placements.privatePlacements(peer.id)).map(({ id }) => id),
      ).toEqual([foreign.widgets[0].placementId]);
      expect(await widgets.find(byIds(privateIds))).toEqual([]);
      const deletedWidgets = await widgets.find({
        params: { ...byIds(privateIds).params, deleted: "only" },
      });
      expect(deletedWidgets.map(({ id }) => id).sort()).toEqual(
        [...privateIds].sort(),
      );
      expect(
        await placements.findById({ id: firstPlacement.id }),
      ).toBeUndefined();
      expect(
        (await subject.protectedContent.grants(accessPaths, ["GET"]))
          .permissions,
      ).toEqual([]);
      for (const path of accessPaths) {
        await expect(
          authorize(subject, path, author.subjectId),
        ).rejects.toThrow("Permission error");
        await expect(authorize(subject, path)).rejects.toThrow(
          "Permission error",
        );
      }
      throw abort;
    }),
  ).rejects.toThrow(abort);
  expect(
    await Promise.all(articleIds.map((id) => blog.article.findById({ id }))),
  ).toEqual([undefined, undefined]);
}, 40_000);

it("archives and restores all widget placements and their children only when the author requests a cascade", async () => {
  const assembly = createAppAssembly();
  const subject = fixtures(assembly);
  const api = await authorArticleApi(assembly);
  const { blog, websiteBuilder } = subject.modules;
  const placements = blog.articlesToWebsiteBuilderModuleWidgets;
  const widgets = websiteBuilder.widget;
  const authorArticles = subject.authorArticles;
  const access = subject.protectedContent;
  const rollback = new Error("Rollback publication deletion fixtures");
  const trash = { deleted: "only" as const };
  const host = "https://publication.test";

  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await account(subject, "Author");
      const peer = await account(subject, "Other author");
      const input = {
        title: { en: "Title" },
        description: { en: doc("Introduction") },
      };
      const article = await authorArticles.create(owner, {
        ...input,
        requestId: randomUUID(),
      });
      const other = await authorArticles.create(peer, {
        ...input,
        requestId: randomUUID(),
      });
      const scope = { ...owner, articleId: article.id };
      const body = {
        visibility: "private" as const,
        orderIndex: 0,
        title: {},
        description: {},
        material: {
          kind: "slider" as const,
          items: [{ title: { en: "First slide" } }],
        },
      };
      await authorArticles.createWidget(scope, body);
      const saved = await authorArticles.createWidget(scope, {
        visibility: "private",
        orderIndex: 1,
        title: { en: "Shared section" },
        description: { en: doc("Shared content") },
      });
      const [exclusive, shared] = await placements.privatePlacements(
        article.id,
      );
      const exclusiveId = exclusive.websiteBuilderModuleWidgetId;
      const sharedId = shared.websiteBuilderModuleWidgetId;
      const exclusivePath = widgetRoute + "/" + exclusiveId;
      const sharedPath = widgetRoute + "/" + sharedId;
      const materialPaths = await widgets.widgetRecordPaths(exclusiveId);
      const slideId = materialPaths
        .find((path) => path.startsWith(slideRoute + "/"))
        ?.slice(slideRoute.length + 1);
      const sliderLinkId = materialPaths
        .find((path) => path.startsWith(widgetSliderRoute + "/"))
        ?.slice(widgetSliderRoute.length + 1);
      if (!slideId || !sliderLinkId)
        throw new Error("Missing slide or slider link");
      const ownerRole = await access.existingPersonalRoleId(owner.subjectId);
      const peerRole = await access.personalRoleId(peer.subjectId);
      const peerPlacement = await placements.create({
        data: {
          variant: "private",
          articleId: other.id,
          websiteBuilderModuleWidgetId: sharedId,
          orderIndex: 0,
        },
      });
      await subject.articleGrants.setPlacementRoles(
        [peerPlacement],
        [peerRole],
        true,
      );
      // Both variants lead to the same widget. The other article is outside the branch.
      const ordinary = await placements.create({
        data: {
          articleId: article.id,
          websiteBuilderModuleWidgetId: sharedId,
          variant: "default",
        },
      });
      await access.setRole(
        placementRoute + "/" + ordinary.id,
        ["GET"],
        ownerRole,
        true,
      );

      async function remove(author: typeof owner, cascade?: boolean) {
        const jwt = await signJwt(
          {
            subjectId: author.subjectId,
            type: "access",
            lifetimeInSeconds: 300,
          },
          RBAC_JWT_SECRET!,
        );
        const transport = jest
          .spyOn(globalThis, "fetch")
          .mockImplementation(async (url, init) => {
            expect(new URL(String(url)).origin).toBe(host);
            return api.request(String(url), init);
          });
        try {
          return await rbacModuleSubjectApi.deleteArticle({
            host,
            id: author.subjectId,
            socialModuleProfileId: author.profileId,
            articleId: article.id,
            cascade,
            options: { headers: { Authorization: "Bearer " + jwt } },
          });
        } finally {
          transport.mockRestore();
        }
      }
      async function restoreArticle() {
        const hidden = await blog.article.findById({
          id: article.id,
          params: trash,
        });
        expect(hidden?.deletedAt).toBeInstanceOf(Date);
        await blog.article.restore({
          id: article.id,
          deletedAt: hidden!.deletedAt!.toISOString(),
        });
      }

      await expect(remove(peer, true)).rejects.toMatchObject({ status: 404 });
      await access.setRole(exclusivePath, ["GET"], ownerRole, false);
      await expect(
        authorize(subject, exclusivePath, owner.subjectId),
      ).rejects.toThrow("Permission error");
      // Losing a direct reading grant does not remove authorship.
      await expect(remove(owner)).resolves.toEqual({ id: article.id });
      await access.setRole(exclusivePath, ["GET"], ownerRole, true);
      expect(
        await widgets.findById({ id: exclusiveId, params: trash }),
      ).toBeUndefined();
      expect(
        await placements.findById({ id: exclusive.id, params: trash }),
      ).toBeUndefined();
      await restoreArticle();
      expect((await authorArticles.workspace(scope)).article?.widgets).toEqual(
        saved.widgets,
      );

      await expect(remove(owner, true)).resolves.toEqual({ id: article.id });
      expect(await blog.article.findById({ id: article.id })).toBeUndefined();
      for (const { id } of [exclusive, shared, ordinary]) {
        expect(
          (await placements.findById({ id, params: trash }))?.deletedAt,
        ).toBeInstanceOf(Date);
      }

      const hiddenWidget = await widgets.findById({
        id: exclusiveId,
        params: trash,
      });
      expect(hiddenWidget?.deletedAt).toBeInstanceOf(Date);
      await expect(
        widgets.restore({
          id: exclusiveId,
          deletedAt: hiddenWidget!.deletedAt!.toISOString(),
        }),
      ).rejects.toThrow("Restore the owner");
      expect(
        await widgets.findById({ id: exclusiveId, params: trash }),
      ).toEqual(hiddenWidget);
      expect(
        await websiteBuilder.slide.findById({ id: slideId, params: trash }),
      ).toMatchObject({
        deletedAt: expect.any(Date),
      });
      expect(
        await websiteBuilder.widgetsToSliders.findById({
          id: sliderLinkId,
          params: trash,
        }),
      ).toMatchObject({
        deletedAt: expect.any(Date),
      });
      expect(await widgets.findById({ id: sharedId })).toBeFalsy();
      expect(
        await widgets.findById({ id: sharedId, params: trash }),
      ).toMatchObject({ id: sharedId });
      expect(await placements.findById({ id: peerPlacement.id })).toMatchObject(
        { id: peerPlacement.id, deletedAt: null },
      );
      expect(
        await placements.findById({ id: peerPlacement.id, params: trash }),
      ).toBeFalsy();
      expect(await blog.article.findById({ id: other.id })).toMatchObject({
        id: other.id,
      });
      await expect(
        authorize(subject, sharedPath, peer.subjectId),
      ).resolves.toEqual({ ok: true, public: false });
      for (const path of [sharedPath, exclusivePath, ...materialPaths]) {
        await expect(authorize(subject, path, owner.subjectId)).rejects.toThrow(
          "Permission error",
        );
      }

      await restoreArticle();
      expect((await authorArticles.workspace(scope)).article?.widgets).toEqual(
        saved.widgets,
      );
      expect((await placements.findById({ id: ordinary.id }))?.id).toBe(
        ordinary.id,
      );
      expect(await placements.findById({ id: peerPlacement.id })).toMatchObject(
        { id: peerPlacement.id },
      );
      for (const path of [sharedPath, exclusivePath, ...materialPaths]) {
        await expect(
          authorize(subject, path, owner.subjectId),
        ).resolves.toEqual({ ok: true, public: false });
        await expect(authorize(subject, path)).rejects.toThrow(
          "Permission error",
        );
      }
      // A separately archived Host placement neither prevents deletion
      // of the widget nor becomes part of the article's restore operation.
      const pages = createHostServices(assembly);
      const pageWidget = await pages.widget.create({
        data: { variant: "default" },
      });
      const link = await pages.widgetsToExternalWidgets.create({
        data: {
          widgetId: pageWidget.id,
          externalModule: "website-builder",
          externalWidgetId: exclusiveId,
        },
      });
      await pages.widgetsToExternalWidgets.delete({ id: link.id });
      await expect(remove(owner, true)).resolves.toEqual({ id: article.id });
      expect(await widgets.findById({ id: exclusiveId })).toBeFalsy();
      await restoreArticle();
      expect(
        await pages.widgetsToExternalWidgets.findById({
          id: link.id,
          params: trash,
        }),
      ).toMatchObject({ id: link.id, deletedAt: expect.any(Date) });
      await placements.removeArticlePlacements(article.id, [exclusive.id]);
      expect((await widgets.findById({ id: exclusiveId }))?.id).toBe(
        exclusiveId,
      );
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 40_000);

it("restores only proven legacy editor blocks and never recreates a revoked ownership link", async () => {
  const subject = fixtures();
  const authorArticles = subject.authorArticles;
  const access = subject.protectedContent;
  const owners = subject.modules.social.profilesToWebsiteBuilderModuleWidgets;
  const rollback = new Error("Discard legacy publication fixtures");
  await expect(
    withConsistencyTransaction(getDrizzle({}), async () => {
      const owner = await account(subject, "Former editor");
      const article = await authorArticles.create(owner, {
        title: { en: "Author control" },
        description: { en: doc("Read this first") },
        requestId: randomUUID(),
      });
      const scope = { ...owner, articleId: article.id };
      const draft = {
        visibility: "private" as const,
        orderIndex: 0,
        title: { en: "Protected section" },
        description: { en: doc("Subscriber text") },
      };
      await authorArticles.createWidget(scope, draft);
      await authorArticles.createWidget(scope, { ...draft, orderIndex: 1 });
      const [legacy, revoked] =
        await subject.modules.blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          article.id,
        );
      const getLinks = (placement: IPlacement) =>
        owners.find({
          params: {
            filters: {
              and: [
                {
                  column: "websiteBuilderModuleWidgetId",
                  method: "eq",
                  value: placement.websiteBuilderModuleWidgetId,
                },
              ],
            },
          },
        });
      const [original] = await getLinks(legacy),
        [withdrawn] = await getLinks(revoked);
      const paths = [
        placementRoute + "/" + legacy.id,
        widgetRoute + "/" + legacy.websiteBuilderModuleWidgetId,
      ];
      const before = await access.grants(paths, ["GET"]);
      // Reproduce a database from before the editor began recording ownership.
      await subject.repository.db
        .delete(WidgetOwner)
        .where(eq(WidgetOwner.id, original.id));
      await owners.delete({ id: withdrawn.id });
      const migrate = () => authorArticles.migrateWidgetOwners();
      const result = await migrate();
      expect(result.unresolved).toContain(revoked.id);
      expect(result.unresolved).not.toContain(legacy.id);
      const restored = await getLinks(legacy);
      expect(restored).toEqual([
        expect.objectContaining({
          profileId: owner.profileId,
          variant: "publication-owner",
        }),
      ]);
      expect(await getLinks(revoked)).toEqual([]);
      await migrate();
      expect(await getLinks(legacy)).toEqual(restored);
      expect(await getLinks(revoked)).toEqual([]);
      expect(await access.grants(paths, ["GET"])).toEqual(before);
      await expect(
        authorArticles.updateWidget(
          { ...scope, placementId: revoked.id },
          draft,
        ),
      ).rejects.toThrow("Article is unavailable");
      throw rollback;
    }),
  ).rejects.toBe(rollback);
}, 120000);
