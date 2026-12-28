/**
 * BDD Suite: publication ownership and audience changes.
 * Given: an author has multiple profiles, private sections and files.
 * When: a profile creates or edits an article or changes its paying audience.
 * Then: ownership limits edits and only the selected audience gains access.
 */
import { createHash } from "node:crypto";

import { Service as WidgetPlacements } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/service";

import {
  publicationCreateSchema,
  publicationUpdateSchema,
  publicationWidgetSchema,
  type IPublicationCreateInput,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model/src/lib/blog-publications";
import type { IPublicationMaterial } from "@sps/website-builder/models/widget/sdk/model";
import { Service } from "./index";
import { Service as Attachments } from "../private-files";
import { Service as PublicationGrants } from "../publication-grants";

const owner = { subjectId: "owner", profileId: "primary" };
const second = { subjectId: "owner", profileId: "second" };
const other = { subjectId: "other", profileId: "foreign" };
const description = {
  en: JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Public introduction" }],
      },
    ],
  }),
};
const body = {
  en: JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "Closed continuation" }],
      },
    ],
  }),
};
const initial: IPublicationCreateInput = {
  requestId: "58b7e5cd-e66c-43f5-b34e-55548fef5b9c",
  title: { en: "Publication" },
  description,
  visibility: "private",
  productId: "one",
};

function widgetPaths(placementId: string) {
  return [
    `/api/blog/articles-to-website-builder-module-widgets/${placementId}`,
    `/api/website-builder/widgets/content-${placementId}`,
  ];
}

interface IRow {
  id: string;
  [key: string]: any;
}

function repository(name: string, rows: IRow[] = []) {
  return {
    rows,
    lockRecord: async (id: string) => rows.find((row) => row.id === id),
    find: jest.fn(async ({ params }) =>
      rows.filter((row) =>
        params.filters.and.every(
          (condition: { column: string; value: string | string[] }) =>
            Array.isArray(condition.value)
              ? condition.value.includes(row[condition.column])
              : row[condition.column] === condition.value,
        ),
      ),
    ),
    findById: jest.fn(async ({ id }) => rows.find((row) => row.id === id)),
    create: jest.fn(async ({ data }) => {
      const row = {
        id: `${name}-${rows.length + 1}`,
        updatedAt: new Date(),
        ...data,
      };
      rows.push(row);
      return row;
    }),
    update: jest.fn(async ({ id, data }) => {
      const row = rows.find((entry) => entry.id === id);
      return row ? Object.assign(row, data) : null;
    }),
    delete: jest.fn(async ({ id }) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index >= 0) rows.splice(index, 1);
    }),
  };
}

function fixture() {
  const profile = repository("profile", [
    { id: "primary", variant: "default", title: { en: "First" } },
    { id: "second", variant: "default", title: { en: "Second" } },
    { id: "assistant", variant: "artificial-intelligence" },
    { id: "foreign", variant: "default", title: { en: "Foreign" } },
  ]);
  const profileOwners = repository("profile-owner", [
    {
      id: "1",
      subjectId: "owner",
      socialModuleProfileId: "primary",
      variant: "default",
    },
    {
      id: "2",
      subjectId: "owner",
      socialModuleProfileId: "second",
      variant: "default",
    },
    {
      id: "3",
      subjectId: "owner",
      socialModuleProfileId: "assistant",
      variant: "assistant",
    },
    {
      id: "4",
      subjectId: "other",
      socialModuleProfileId: "foreign",
      variant: "default",
    },
  ]);
  const articles = {
    ...repository("article"),
    withArticleWriteLock: jest.fn((_id, run) => run()),
  };
  const widgetOwners = repository("widget-owner");
  const owners = repository("owner");
  const authors = repository("author");
  const products = repository("article-product");
  const files = repository("file");
  const fileOwners = repository("file-owner");
  const filePlacementRepository = repository("file-placement");
  const filePlacements = {
    ...filePlacementRepository,
    privatePlacements: jest.fn(async (articleId: string) =>
      filePlacementRepository.rows.filter(
        (row) =>
          row.articleId === articleId &&
          files.rows.some(
            (file) =>
              file.id === row.fileStorageModuleFileId && file.privateDigest,
          ),
      ),
    ),
    placementsForFiles: jest.fn(async (ids: string[]) =>
      filePlacementRepository.rows.filter((row) =>
        ids.includes(row.fileStorageModuleFileId),
      ),
    ),
  };
  const widgets = {
    ...repository("widget"),
    privatePlacements: jest.fn(async (articleId) =>
      widgets.rows
        .filter((row) => row.articleId === articleId)
        .sort(
          (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
        ),
    ),
    isExclusivePlacement: async (id: string) =>
      (await widgets.placementsForWidget(id)).length === 1,
    placementsForWidget: jest.fn(async (id) =>
      widgets.rows.filter(
        ({ websiteBuilderModuleWidgetId }) =>
          websiteBuilderModuleWidgetId === id,
      ),
    ),
    privateWidgets: jest.fn(async (placements: IRow[]) =>
      placements.map((placement) => ({ placement, widget: placement })),
    ),
    createPrivateTextWidget: jest.fn(async (data) => {
      const placement = await widgets.create({
        data: { ...data, variant: "private" },
      });
      placement.websiteBuilderModuleWidgetId = `content-${placement.id}`;
      return { placement, widget: placement };
    }),
    updatePrivateTextWidget: jest.fn(
      async ({ articleId, placementId, ...data }) => {
        if (
          !widgets.rows.some(
            (row) => row.id === placementId && row.articleId === articleId,
          )
        ) {
          throw new Error("Not Found error. Article Widget not found");
        }
        const placement = await widgets.update({ id: placementId, data });
        return { placement, widget: placement };
      },
    ),
    removePrivatePlacements: jest.fn(
      async (articleId: string, placementIds: string[]) => {
        const placements = await widgets.privatePlacements(articleId);
        for (const { id } of placements) {
          if (placementIds.includes(id)) {
            await widgets.delete({ id });
          }
        }
      },
    ),
    reorderPrivatePlacements(articleId: string, ids: string[]) {
      return WidgetPlacements.prototype.reorderPrivatePlacements.call(
        {
          repository: {
            inTransaction: (run: () => Promise<void>) => run(),
            privatePlacements: widgets.privatePlacements,
            updatePrivatePlacement: ({
              id,
              articleId,
              orderIndex,
            }: {
              id: string;
              articleId: string;
              orderIndex: number;
            }) => {
              if (
                !widgets.rows.some(
                  (row) => row.id === id && row.articleId === articleId,
                )
              ) {
                return undefined;
              }
              return widgets.update({ id, data: { orderIndex } });
            },
          },
        } as unknown as WidgetPlacements,
        articleId,
        ids,
      );
    },
  };
  const createAttachment = jest.fn(
    async (
      articleId: string,
      upload: File,
      orderIndex: number,
      variant: string,
      purpose?: "attachment" | "material",
    ) => {
      const privateDigest = createHash("sha256")
        .update(new Uint8Array(await upload.arrayBuffer()))
        .digest("hex");
      const file = await files.create({
        data: {
          variant,
          adminTitle: upload.name.trim(),
          mimeType: upload.type,
          privateDigest,
        },
      });
      await filePlacements.create({
        data: {
          articleId,
          fileStorageModuleFileId: file.id,
          orderIndex,
          variant: purpose === "material" ? "publication-private" : "private",
        },
      });
      return file;
    },
  );
  const availableProducts = new Set(["one", "two"]);
  const resolveRoles = jest.fn(
    async (
      { subjectId, profileId }: typeof owner,
      productIds: readonly string[],
    ) => {
      if (subjectId !== owner.subjectId || profileId !== owner.profileId) {
        return new Map<string, string>();
      }
      return new Map(
        productIds
          .filter((id) => availableProducts.has(id))
          .map((id) => [id, `role-${id}`]),
      );
    },
  );
  const revocationRoles = jest.fn(async (productIds: string[]) =>
    productIds.map((id) => `role-${id}`),
  );
  const grants = new Set<string>();
  const materials = new Map<string, IPublicationMaterial>();
  const publicationMaterial = jest.fn(async (id: string) => materials.get(id));
  const replacePublicationMaterial = jest.fn(
    async (id: string, value: IPublicationMaterial | null) => {
      if (value) {
        materials.set(id, value);
      } else {
        materials.delete(id);
      }
    },
  );
  const findGrants = jest.fn(async (paths: string[], methods: string[]) => ({
    permissions: paths.map((path) => ({ id: path, path, method: "GET" })),
    links: [...grants].flatMap((entry) => {
      const [method, path, roleId] = entry.split(" ");
      if (methods.includes(method) && paths.includes(path)) {
        return [{ roleId, permissionId: path }];
      }
      return [];
    }),
  }));
  const setRole = jest.fn(
    async (path: string, methods: string[], roleId: string, grant: boolean) => {
      for (const method of methods) {
        const entry = `${method} ${path} ${roleId}`;
        if (grant) grants.add(entry);
        else grants.delete(entry);
      }
    },
  );
  const subject = {
    lockRecord: async (id: string) => ({ id }),
    repository: {
      withArticleFileLock: jest.fn((_keys, run) => run()),
    },
    isAuthorizedService: {
      canReadRecords: jest.fn(
        async (_subjectId: string, paths: string[]) =>
          new Set(
            paths.filter(
              (path) =>
                path.startsWith("/api/blog/articles/") ||
                grants.has(`GET ${path} personal-owner`),
            ),
          ),
      ),
    },
    authenticationMe: jest.fn(async ({ subjectId }: { subjectId: string }) => ({
      variant: subjectId === "agent" ? "agent" : "default",
      authenticated: subjectId !== "guest",
    })),
    modules: {
      social: {
        profile,
        profilesToBlogModuleArticles: authors,
        profilesToWebsiteBuilderModuleWidgets: widgetOwners,
      },
      blog: {
        article: articles,
        articlesToEcommerceModuleProducts: products,
        articlesToFileStorageModuleFiles: filePlacements,
        articlesToWebsiteBuilderModuleWidgets: widgets,
      },
      fileStorage: {
        file: {
          lockRecord: files.lockRecord,
          privateContent: {
            metadataByIds: async (ids: string[]) =>
              files.rows.filter(({ id }) => ids.includes(id)),
          },
        },
      },
      websiteBuilder: {
        widget: {
          lockForPublication: async (id: string) => ({ id }),
          publicationMaterial,
          replacePublicationMaterial,
          publicationRecordPaths: async () => [],
        },
      },
    },
    module: {
      subjectsToSocialModuleProfiles: profileOwners,
      subjectsToBlogModuleArticles: owners,
      subjectsToFileStorageModuleFiles: fileOwners,
    },
    authorPublicationProducts: {
      resolveRoles,
      attachRoles: resolveRoles,
      revocationRoles,
    },
    blogArticlePrivateFiles: { createAttachment },
    protectedContent: {
      removeRecordPermissions: async (paths: string[]) => {
        for (const entry of grants)
          if (paths.includes(entry.split(" ")[1])) grants.delete(entry);
      },

      issueRecordPermissions: async (paths: string[], roleIds: string[]) => {
        for (const path of paths) {
          for (const roleId of roleIds) {
            await setRole(path, ["GET"], roleId, true);
          }
        }
      },
      personalRoleId: async () => "personal-owner",
      existingPersonalRoleId: async () => "personal-owner",
      setRole,
      grants: findGrants,
    },
  };
  const publicationGrants = new PublicationGrants(
    subject as unknown as ConstructorParameters<typeof PublicationGrants>[0],
  );
  const attachments = new Attachments(
    subject as unknown as ConstructorParameters<typeof Attachments>[0],
  );
  const service = new Service({
    ...subject,
    blogArticlePrivateFiles: {
      createAttachment,
      setRole: attachments.setRole.bind(attachments),
    },
    publicationGrants,
  } as unknown as ConstructorParameters<typeof Service>[0]);

  return {
    service,
    profileOwners,
    widgetOwners,
    articles,
    owners,
    authors,
    products,
    files,
    fileOwners,
    filePlacements,
    widgets,
    createAttachment,
    availableProducts,
    resolveRoles,
    setRole,
    grants,
    materials,
    replacePublicationMaterial,
  };
}

it("lists multiple owned author profiles and limits every edit to both ownership links", async () => {
  const f = fixture();
  const first = await f.service.create(owner, initial);
  const ownSecond = await f.service.create(second, {
    ...initial,
    visibility: "public",
    productId: null,
    requestId: "8a564d49-1683-4201-a3e2-763881e66683",
  });
  const workspace = await f.service.workspace(owner);
  expect(workspace.profiles.map(({ id }) => id)).toEqual(["primary", "second"]);
  expect(workspace.articles.map(({ id }) => id)).toEqual([first.id]);
  expect(
    (await f.service.workspace(second)).articles.map(({ id }) => id),
  ).toEqual([ownSecond.id]);
  await expect(
    f.service.workspace({ ...second, articleId: first.id }),
  ).rejects.toThrow("Publication is unavailable");
  await expect(
    f.service.update({ ...second, articleId: first.id }, initial),
  ).rejects.toThrow("Publication is unavailable");
  await expect(
    f.service.update({ ...other, articleId: first.id }, initial),
  ).rejects.toThrow("Publication is unavailable");
  await expect(
    f.service.assertProfile({ ...owner, profileId: "assistant" }),
  ).rejects.toThrow("Author profile is unavailable");
  await expect(f.service.workspace({ subjectId: "guest" })).rejects.toThrow(
    "registered account",
  );
  expect(f.articles.update).not.toHaveBeenCalled();

  f.authors.rows.push({
    id: "mixed",
    profileId: "second",
    blogModuleArticleId: first.id,
    variant: "default",
  });
  expect((await f.service.workspace(owner)).articles).toEqual([]);
});

it("accepts unfinished translations only while saving a draft and still validates rich text", () => {
  const request = {
    ...initial,
    productId: null,
    hidden: true,
    description: {},
  };
  expect(publicationCreateSchema.parse(request)).toMatchObject({
    hidden: true,
    description: {},
  });
  const update = {
    title: initial.title,
    visibility: "public",
    description: {},
    hidden: true,
  };
  expect(publicationUpdateSchema.parse(update)).toMatchObject(update);
  expect(
    publicationUpdateSchema.safeParse({ ...update, hidden: false }).success,
  ).toBe(false);
  expect(
    publicationCreateSchema.safeParse({ ...request, title: {} }).success,
  ).toBe(false);
  expect(
    publicationCreateSchema.safeParse({
      ...request,
      description: { en: "bad json" },
    }).success,
  ).toBe(false);
});

it("retains a draft's paid audience but grants access to the article and protected records only on publication", async () => {
  const f = fixture();
  const draft = { ...initial, hidden: true };
  const saved = await f.service.create(owner, draft);
  const scope = { ...owner, articleId: saved.id };
  const articlePath = "/api/blog/articles/" + saved.id;
  expect(f.grants).toContain("GET " + articlePath + " personal-owner");
  expect(await f.service.create(owner, draft)).toEqual(saved);
  expect((await f.service.workspace(scope)).articles).toMatchObject([
    { variant: "hidden", visibility: "private", productIds: ["one"] },
  ]);
  await expect(
    f.service.workspace({ ...other, articleId: saved.id }),
  ).rejects.toThrow("Publication is unavailable");
  await f.service.createWidget(scope, {
    orderIndex: 0,
    title: { en: "Paid" },
    description: body,
  });
  const withFile = await f.service.file(scope, {
    file: new File(["private"], "notes.txt"),
    orderIndex: 0,
  });
  const paths = [
    ...widgetPaths(withFile.privateWidgets[0].placementId),
    "/api/file-storage/files/" + withFile.privateFiles[0].id,
  ];
  const checkReader = (allowed: boolean) => {
    for (const path of paths) {
      expect(f.grants.has("GET " + path + " role-one")).toBe(allowed);
    }
  };
  checkReader(false);
  expect(await f.service.privateWidgetProductRoles(saved.id)).toEqual(
    new Set(),
  );
  expect(await f.service.update(scope, initial)).toMatchObject({
    variant: "hidden",
  });
  const published = await f.service.update(scope, {
    ...initial,
    hidden: false,
  });
  expect(published).toMatchObject({
    variant: "publication-with-private-content",
    productIds: ["one"],
  });
  expect(f.grants).not.toContain("GET " + articlePath + " personal-owner");
  checkReader(true);
  await f.service.update(scope, draft);
  checkReader(false);
  expect((await f.service.workspace(scope)).article).toMatchObject({
    variant: "hidden",
    productIds: ["one"],
  });
  await f.setRole(articlePath, ["GET"], "manual", true);
  await expect(
    f.service.update(scope, { ...initial, hidden: false }),
  ).rejects.toThrow("Article access has changed");
});

it("reopens the same custom URL on retry and keeps search settings separate from the article card", async () => {
  const f = fixture();
  const input = {
    ...initial,
    slug: "summer-in-town",
    seo: {
      title: { en: "Search title" },
      description: { en: "Search summary" },
    },
  };
  const article = await f.service.create(owner, input);
  const scope = { ...owner, articleId: article.id };
  expect(article).toMatchObject({
    slug: input.slug,
    title: initial.title,
    seo: input.seo,
  });
  expect(await f.service.create(owner, input)).toEqual(article);
  await expect(
    f.service.create(owner, {
      ...input,
      requestId: "d65c5582-d379-41b8-8bc0-4081014e8096",
    }),
  ).rejects.toThrow("slug");
  const renamed = await f.service.update(scope, { ...initial, slug: "summer" });
  expect(renamed).toMatchObject({
    id: article.id,
    slug: "summer",
    seo: input.seo,
  });
  expect(
    (await f.service.update(scope, { ...initial, seo: {} })).seo,
  ).toBeUndefined();
});

it("replays the same audience set, preserves omitted edits and requires explicit replacements of multiple products", async () => {
  const f = fixture();
  const input = {
    ...initial,
    productId: undefined,
    productIds: ["two", "one"],
  };
  const saved = await f.service.create(owner, input);
  const scope = { ...owner, articleId: saved.id };
  expect(saved).toMatchObject({ productIds: ["one", "two"], productId: null });
  expect(
    await f.service.create(owner, { ...input, productIds: ["one", "two"] }),
  ).toEqual(saved);
  await expect(
    f.service.create(owner, { ...input, productIds: ["one"] }),
  ).rejects.toThrow("cannot be replayed");
  expect(f.articles.rows).toHaveLength(1);
  expect(f.products.rows).toHaveLength(2);
  expect((await f.service.workspace(scope)).articles).toMatchObject([
    { id: scope.articleId, productId: null, productIds: ["one", "two"] },
  ]);
  const savedLinks = f.products.rows.map((row) => ({ ...row }));
  for (const productId of [null, "one"]) {
    await expect(
      f.service.update(scope, { ...initial, productId }),
    ).rejects.toThrow("Use productIds");
  }
  await expect(
    f.service.update(scope, { ...input, productIds: ["one", "foreign"] }),
  ).rejects.toThrow("Publication product is unavailable");
  expect(f.products.rows).toEqual(savedLinks);
  expect((await f.service.workspace(scope)).article).toEqual(saved);

  f.availableProducts.delete("two");
  expect(
    await f.service.update(scope, {
      ...initial,
      title: { en: "Updated title" },
      productId: undefined,
    }),
  ).toMatchObject({
    title: { en: "Updated title" },
    productIds: ["one", "two"],
  });
  expect(f.products.rows).toEqual(savedLinks);
  expect(await f.service.privateWidgetProductRoles(scope.articleId)).toEqual(
    new Set(["role-one"]),
  );

  // An old duplicate association has no independent audience or grant.
  await f.products.create({ data: { ...f.products.rows[0], id: "duplicate" } });
  expect(
    await f.service.update(scope, { ...input, productIds: ["one"] }),
  ).toMatchObject({ productIds: ["one"], productId: "one" });
  expect(
    f.products.rows.map(
      ({ ecommerceModuleProductId }) => ecommerceModuleProductId,
    ),
  ).toEqual(["one"]);
  expect((await f.service.workspace(scope)).article).toMatchObject({
    productIds: ["one"],
    productId: "one",
  });
  expect(
    await f.service.update(scope, { ...input, productIds: [] }),
  ).toMatchObject({ productIds: [], productId: null });
  expect(f.products.rows).toEqual([]);
  expect((await f.service.workspace(scope)).article).toMatchObject({
    productIds: [],
    productId: null,
  });
});

it("checks all previous grants before removing a section and an unlisted product together", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, {
    ...initial,
    productId: undefined,
    productIds: ["one", "two"],
  });
  const scope = { ...owner, articleId: saved.id };
  const section = {
    orderIndex: 0,
    title: { en: "Section" },
    description: body,
  };
  await f.service.createWidget(scope, section);
  const { privateWidgets } = await f.service.createWidget(scope, {
    ...section,
    orderIndex: 1,
  });
  const [removed, retained] = privateWidgets;
  const edit = {
    ...initial,
    productId: undefined,
    productIds: ["one"],
    removedPlacementIds: [removed.placementId],
  };
  f.availableProducts.delete("two");
  const [path] = widgetPaths(retained.placementId);
  await f.setRole(path, ["GET"], "manual", true);
  const before = (await f.service.workspace(scope)).article;
  await expect(f.service.update(scope, edit)).rejects.toThrow(
    "Publication role does not match the existing grants",
  );
  expect((await f.service.workspace(scope)).article).toEqual(before);

  await f.setRole(path, ["GET"], "manual", false);
  expect(await f.service.update(scope, edit)).toMatchObject({
    productIds: ["one"],
    privateWidgets: [retained],
  });
  expect((await f.service.workspace(scope)).article).toMatchObject({
    productIds: ["one"],
    privateWidgets: [retained],
  });
});

it("checks the profile owning the widget independently of the read audience", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const input = {
    orderIndex: 0,
    title: { en: "Other owner" },
    description: body,
  };
  const saved = await f.service.createWidget(scope, input);
  const [{ placementId }] = saved.privateWidgets;
  const [, widget] = widgetPaths(placementId);
  await f.setRole(widget, ["GET"], "personal-owner", false);
  const updated = await f.service.updateWidget(
    { ...scope, placementId },
    { ...input, title: { en: "Own block" } },
  );
  expect(updated.privateWidgets[0].title).toMatchObject({ en: "Own block" });
  await f.setRole(widget, ["GET"], "personal-owner", true);
  const link = f.widgetOwners.rows[0];
  const profileId = link.profileId;
  link.profileId = "foreign";
  await expect(
    f.service.update(scope, {
      title: initial.title,
      description,
      visibility: "private",
      orderedPlacementIds: [placementId],
    }),
  ).rejects.toThrow("Publication is unavailable");
  await expect(
    f.service.updateWidget(
      { ...scope, placementId },
      {
        ...input,
        title: { en: "Must not replace the original" },
      },
    ),
  ).rejects.toThrow("Publication is unavailable");
  await expect(
    f.service.update(scope, {
      ...initial,
      removedPlacementIds: [placementId],
    }),
  ).rejects.toThrow("Publication is unavailable");
  await expect(f.service.delete({ ...scope, cascade: true })).rejects.toThrow(
    "Publication is unavailable",
  );
  link.profileId = profileId;
  expect((await f.service.workspace(scope)).article).toEqual(updated);
});

it("opens the last private blocks together and refuses to discard a concurrent addition", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: saved.id };
  const draft = { orderIndex: 0, title: {}, description: body };
  const first = await f.service.createWidget(scope, draft);
  const second = await f.service.createWidget(scope, {
    ...draft,
    orderIndex: 1,
  });
  const open = {
    title: initial.title,
    description: body,
    visibility: "public" as const,
    productIds: [],
    removedPlacementIds: [first.privateWidgets[0].placementId],
  };
  await expect(f.service.update(scope, open)).rejects.toThrow(
    "must remain private",
  );
  expect((await f.service.workspace(scope)).article).toEqual(second);
  const result = await f.service.update(scope, {
    ...open,
    removedPlacementIds: second.privateWidgets.map(
      ({ placementId }) => placementId,
    ),
  });
  expect(result).toMatchObject({
    visibility: "public",
    productIds: [],
    description: body,
    privateWidgets: [],
  });
});

it("never opens a standalone private attachment when the article becomes public", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: saved.id };
  const before = await f.service.file(scope, {
    file: new File(["bytes"], "secret.txt"),
    orderIndex: 0,
  });
  await expect(
    f.service.update(scope, {
      title: initial.title,
      description,
      visibility: "public",
      productIds: [],
    }),
  ).rejects.toThrow("must remain private");
  expect((await f.service.workspace(scope)).article).toEqual(before);
});

it("keeps the existing audience, files and other sections when removing a private continuation", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, {
    ...initial,
    productId: undefined,
    productIds: ["one", "two"],
  });
  const scope = { ...owner, articleId: saved.id };
  const widget = {
    orderIndex: 0,
    title: { en: "First section" },
    description: body,
  };
  const firstSection = await f.service.createWidget(scope, widget);
  const [{ placementId }] = firstSection.privateWidgets;
  const withSecondSection = await f.service.createWidget(scope, {
    ...widget,
    orderIndex: 1,
    title: { en: "Second section" },
  });
  const [, secondSection] = withSecondSection.privateWidgets;
  const before = await f.service.file(scope, {
    file: new File(["private bytes"], "notes.txt"),
    orderIndex: 0,
  });
  const update = {
    title: initial.title,
    description,
    visibility: "private" as const,
    removedPlacementIds: [placementId],
  };

  await expect(
    f.service.update({ ...second, articleId: saved.id }, update),
  ).rejects.toThrow("Publication is unavailable");
  expect((await f.service.workspace(scope)).article).toEqual(before);
  const updated = await f.service.update(scope, update);
  expect(updated).toMatchObject({
    privateWidgets: [secondSection],
    privateFiles: before.privateFiles,
    productIds: ["one", "two"],
  });
  expect((await f.service.workspace(scope)).article).toEqual(updated);
  expect(await f.service.update(scope, update)).toEqual(updated);
  expect((await f.service.workspace(scope)).article).toEqual(updated);
});

it("saves a complete private section order after inserting and removing placements", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const input = {
    title: { en: "Section" },
    description: body,
  };
  const first = await f.service.createWidget(scope, {
    ...input,
    orderIndex: 0,
  });
  const firstId = first.privateWidgets[0].placementId;
  const second = await f.service.createWidget(scope, {
    ...input,
    orderIndex: 1,
  });
  const secondId = second.privateWidgets[1].placementId;
  const third = await f.service.createWidget(scope, {
    ...input,
    orderIndex: 2,
  });
  const thirdId = third.privateWidgets[2].placementId;
  const metadata = {
    title: initial.title,
    description,
    visibility: "private" as const,
  };
  const placementIds = [thirdId, firstId];
  await expect(
    f.service.update(scope, { ...metadata, orderedPlacementIds: placementIds }),
  ).rejects.toThrow("sections changed");
  await expect(
    f.service.update(scope, {
      ...metadata,
      orderedPlacementIds: [firstId, secondId, "another-article"],
    }),
  ).rejects.toThrow("sections changed");
  expect((await f.service.workspace(scope)).article?.privateWidgets).toEqual(
    third.privateWidgets,
  );

  const reordered = await f.service.update(scope, {
    ...metadata,
    removedPlacementIds: [secondId],
    orderedPlacementIds: placementIds,
  });
  expect(
    reordered.privateWidgets.map(({ placementId, orderIndex }) => ({
      placementId,
      orderIndex,
    })),
  ).toEqual([
    { placementId: thirdId, orderIndex: 0 },
    { placementId: firstId, orderIndex: 1 },
  ]);
  expect((await f.service.workspace(scope)).article).toEqual(reordered);
  expect(
    await f.service.update(scope, {
      ...metadata,
      orderedPlacementIds: placementIds,
    }),
  ).toEqual(reordered);
});

it("links only files from the author publication and preserves material across legacy edits and retries", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const peer = await f.service.create(owner, {
    ...initial,
    requestId: "c88e24cf-69a4-4d62-a94b-1e4bbfa02b6e",
  });
  const addFile = async (articleId: string) => {
    const result = await f.service.file(
      { ...owner, articleId },
      { orderIndex: 0, file: new File(["private bytes"], "notes.txt") },
    );
    return result.privateFiles[0].id;
  };
  const fileId = await addFile(article.id);
  const peerFileId = await addFile(peer.id);
  const independent = await f.service.file(scope, {
    orderIndex: 1,
    file: new File(["standalone"], "independent.txt"),
    purpose: "attachment",
  });
  const independentFile = independent.privateFiles[1];
  const mediaUpload = {
    orderIndex: 2,
    file: new File(["media"], "media.jpg"),
    purpose: "material" as const,
  };
  const uploaded = await f.service.file(scope, mediaUpload);
  expect(uploaded.privateFiles[2]).toMatchObject({ purpose: "material" });
  expect(await f.service.file(scope, mediaUpload)).toEqual(uploaded);
  await expect(
    f.service.file(scope, { ...mediaUpload, purpose: "attachment" }),
  ).rejects.toThrow("position is already in use");
  const button = {
    title: { en: "Open" },
    url: "/notes",
    fileStorageModuleFileId: fileId,
  };
  const slide = {
    title: { en: "Private slide" },
    fileStorageModuleFileId: fileId,
    buttons: [button],
  };
  const input: IPublicationWidgetInput = {
    orderIndex: 0,
    title: {},
    description: {},
    material: {
      kind: "slider",
      items: [slide],
    },
  };
  const before = (await f.service.workspace(scope)).article;
  await expect(
    f.service.createWidget(scope, {
      ...input,
      material: {
        kind: "slider",
        items: [
          {
            ...slide,
            buttons: [{ ...button, fileStorageModuleFileId: peerFileId }],
          },
        ],
      },
    }),
  ).rejects.toThrow("material file is unavailable");
  expect((await f.service.workspace(scope)).article).toEqual(before);

  await expect(
    f.service.createWidget(scope, { ...input, title: { en: "Heading" } }),
  ).rejects.toThrow("separate publication block");
  await expect(
    f.service.createWidget(scope, { ...input, description: body }),
  ).rejects.toThrow("separate publication block");
  expect((await f.service.workspace(scope)).article).toEqual(before);
  const added = await f.service.createWidget(scope, input);
  expect(added.privateWidgets[0].material).toEqual(input.material);
  expect(added.privateFiles[0]).toMatchObject({
    id: fileId,
    purpose: "material",
  });
  expect(added.privateFiles[1]).toEqual(independentFile);
  expect(await f.service.createWidget(scope, input)).toEqual(added);
  expect((await f.service.workspace(scope)).article).toEqual(added);
  const savedWidgetId = f.widgets.rows.find(
    (row) => row.id === added.privateWidgets[0].placementId,
  )!.websiteBuilderModuleWidgetId;
  const materialWithRelations: IPublicationMaterial = {
    kind: "slider",
    items: [
      {
        ...slide,
        relationId: "saved-slide",
        buttons: [{ ...button, relationId: "saved-button" }],
      },
    ],
  };
  f.materials.set(savedWidgetId, materialWithRelations);
  const replayed = await f.service.createWidget(scope, input);
  expect(replayed.privateWidgets[0].placementId).toBe(
    added.privateWidgets[0].placementId,
  );
  expect(replayed.privateWidgets[0].material).toEqual(materialWithRelations);
  expect(f.replacePublicationMaterial).toHaveBeenCalledTimes(1);
  f.materials.set(savedWidgetId, input.material!);

  const placementId = added.privateWidgets[0].placementId;
  const edit = {
    orderIndex: 0,
    title: {},
    description: body,
  };
  const fileOwner = f.fileOwners.rows.find(
    (row) => row.fileStorageModuleFileId === fileId,
  )!;
  fileOwner.subjectId = other.subjectId;
  await expect(
    f.service.updateWidget(
      { ...scope, placementId },
      { ...edit, material: input.material },
    ),
  ).rejects.toThrow("file ownership changed");
  fileOwner.subjectId = owner.subjectId;
  expect((await f.service.workspace(scope)).article).toEqual(added);

  await expect(
    f.service.updateWidget({ ...scope, placementId }, edit),
  ).rejects.toThrow("separate publication block");
  expect((await f.service.workspace(scope)).article).toEqual(added);
  // Articles written by the previous editor may already have text and slides together.
  f.widgets.rows.find((row) => row.id === placementId)!.description =
    description;
  const edited = await f.service.updateWidget({ ...scope, placementId }, edit);
  expect(edited).toEqual({
    ...added,
    privateWidgets: [
      { ...added.privateWidgets[0], description: { ...body, ru: "" } },
    ],
  });
  expect(await f.service.updateWidget({ ...scope, placementId }, edit)).toEqual(
    edited,
  );
  expect((await f.service.workspace(scope)).article).toEqual(edited);
  const removed = await f.service.updateWidget(
    { ...scope, placementId },
    { ...edit, material: null },
  );
  expect(removed.privateWidgets[0].material).toBeUndefined();
  expect(removed.privateFiles).toEqual(added.privateFiles);
  expect(
    f.filePlacements.rows.find((row) => row.fileStorageModuleFileId === fileId)
      ?.variant,
  ).toBe("publication-private");
  expect(
    f.filePlacements.rows.find(
      (row) => row.fileStorageModuleFileId === independentFile.id,
    )?.variant,
  ).toBe("private");
  expect((await f.service.workspace(scope)).article).toEqual(removed);
});

it("accepts distinct placement UUIDs only on publication updates", () => {
  const { requestId, ...fields } = initial;
  const placementIds = [requestId, "d65c5582-d379-41b8-8bc0-4081014e8096"];
  expect(
    publicationUpdateSchema.parse({
      ...fields,
      productId: null,
      removedPlacementIds: placementIds.map((id) => id.toUpperCase()),
    }).removedPlacementIds,
  ).toEqual(placementIds);
  expect(
    publicationUpdateSchema.safeParse({
      ...fields,
      productId: null,
      removedPlacementIds: [requestId, requestId.toUpperCase()],
    }).success,
  ).toBe(false);
  expect(
    publicationUpdateSchema.safeParse({
      ...fields,
      productId: null,
      removedPlacementIds: ["*"],
    }).success,
  ).toBe(false);
  expect(
    publicationCreateSchema.safeParse({
      ...initial,
      productId: null,
      removedPlacementIds: placementIds,
    }).success,
  ).toBe(false);
  expect(
    publicationUpdateSchema.parse({
      ...fields,
      productId: null,
      orderedPlacementIds: placementIds.map((id) => id.toUpperCase()),
    }).orderedPlacementIds,
  ).toEqual(placementIds);
  expect(
    publicationUpdateSchema.safeParse({
      ...fields,
      productId: null,
      orderedPlacementIds: [requestId, requestId.toUpperCase()],
    }).success,
  ).toBe(false);
});

it("rejects foreign audiences, reused file placements and disguised publication inputs", async () => {
  const f = fixture();
  await expect(f.service.create(second, initial)).rejects.toThrow(
    "Publication product is unavailable",
  );
  expect(f.articles.rows).toEqual([]);

  const saved = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: saved.id };
  const file = await f.service.file(scope, {
    file: new File(["data"], "file.txt"),
    orderIndex: 0,
  });
  f.filePlacements.rows.push({
    id: "shared",
    articleId: "admin-article",
    fileStorageModuleFileId: file.privateFiles[0].id,
    variant: "private",
  });
  const placements = f.filePlacements.rows.map((row) => ({ ...row }));
  const grants = new Set(f.grants);
  await expect(
    f.service.update(scope, { ...initial, productId: null }),
  ).rejects.toThrow("file ownership changed");
  await expect(f.service.delete(scope)).rejects.toThrow(
    "file ownership changed",
  );
  expect(f.filePlacements.rows).toEqual(placements);
  expect(f.grants).toEqual(grants);
  await f.filePlacements.delete({ id: "shared" });
  expect((await f.service.workspace(scope)).article).toEqual(file);
  expect(
    publicationCreateSchema.safeParse({
      ...initial,
      productId: null,
      roleId: initial.requestId,
    }).success,
  ).toBe(false);
  expect(
    publicationWidgetSchema.safeParse({
      orderIndex: 1,
      title: { en: "text" },
      description: body,
      roleId: initial.requestId,
    }).success,
  ).toBe(false);
});

it("keeps a divider as its own section across a save and reload without accepting it as a public introduction", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const divider = {
    ru: JSON.stringify({ type: "doc", content: [{ type: "horizontalRule" }] }),
  };
  const parsed = publicationWidgetSchema.parse({
    orderIndex: 0,
    description: divider,
  });
  await f.service.createWidget(scope, parsed);
  await f.service.createWidget(scope, {
    orderIndex: 1,
    title: {},
    description: body,
  });
  const result = (await f.service.workspace(scope)).article;
  expect(result?.privateWidgets).toMatchObject([
    { description: divider },
    { description: body },
  ]);
  expect(
    publicationCreateSchema.safeParse({
      ...initial,
      description: { en: divider.ru },
    }).success,
  ).toBe(false);
});
