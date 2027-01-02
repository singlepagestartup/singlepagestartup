/**
 * BDD Suite: publication ownership and audience changes.
 * Given: an author has multiple profiles, private sections and files.
 * When: a profile creates or edits an article or changes its paying audience.
 * Then: ownership limits edits and only the selected audience gains access.
 */
import { createHash } from "node:crypto";

import { Service as WidgetPlacements } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/service";

import {
  authorArticleCreateSchema,
  publicationWidgetOrderSchema,
  publicationWidgetUpdateSchema,
  articleUpdateSchema,
  publicationWidgetSchema,
  type IAuthorArticleCreateInput,
  type IPublicationWidgetInput,
} from "@sps/rbac/models/subject/sdk/model";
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
const initial: IAuthorArticleCreateInput = {
  requestId: "58b7e5cd-e66c-43f5-b34e-55548fef5b9c",
  title: { en: "Publication" },
  description,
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
    async findPublicationRequest(requestId: string) {
      return this.rows.find(
        (row) => row.metadata?.publicationRequestId === requestId,
      );
    },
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
    publicationPlacements: jest.fn(async (articleId) =>
      widgets.rows
        .filter((row) => row.articleId === articleId)
        .sort(
          (a, b) => a.orderIndex - b.orderIndex || a.id.localeCompare(b.id),
        ),
    ),
    privatePlacements: async (articleId: string) =>
      (await widgets.publicationPlacements(articleId)).filter(
        (row) => row.variant === "private",
      ),
    isExclusivePlacement: async (id: string) =>
      (await widgets.placementsForWidget(id)).length === 1,
    placementsForWidget: jest.fn(async (id) =>
      widgets.rows.filter(
        ({ websiteBuilderModuleWidgetId }) =>
          websiteBuilderModuleWidgetId === id,
      ),
    ),
    publicationWidgets: jest.fn(async (placements: IRow[]) =>
      placements.map((placement) => ({
        placement,
        widget: { ...placement, id: placement.websiteBuilderModuleWidgetId },
      })),
    ),
    createPublicationWidget: jest.fn(async (data) => {
      const placement = await widgets.create({
        data: {
          ...data,
          variant: data.visibility === "public" ? "default" : "private",
        },
      });
      placement.websiteBuilderModuleWidgetId = `content-${placement.id}`;
      return { placement, widget: placement };
    }),
    updatePublicationWidget: jest.fn(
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
    removePublicationPlacements: jest.fn(
      async (articleId: string, placementIds: string[]) => {
        const placements = await widgets.privatePlacements(articleId);
        for (const { id } of placements) {
          if (placementIds.includes(id)) {
            await widgets.delete({ id });
          }
        }
      },
    ),
    reorderPublicationPlacements(
      articleId: string,
      ids: string[],
      placements: Parameters<
        WidgetPlacements["reorderPublicationPlacements"]
      >[2],
    ) {
      return WidgetPlacements.prototype.reorderPublicationPlacements.call(
        {
          publicationPlacements: widgets.publicationPlacements,
          repository: {
            inTransaction: (run: () => Promise<void>) => run(),
            privatePlacements: widgets.privatePlacements,
            updatePublicationPlacement: ({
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
        placements,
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
    permissions: paths.flatMap((path) =>
      methods
        .filter(
          (method) =>
            method === "GET" ||
            [...grants].some((entry) =>
              entry.startsWith(method + " " + path + " "),
            ),
        )
        .map((method) => ({ id: method + " " + path, path, method })),
    ),
    links: [...grants].flatMap((entry) => {
      const [method, path, roleId] = entry.split(" ");
      if (methods.includes(method) && paths.includes(path)) {
        return [{ roleId, permissionId: method + " " + path }];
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
          update: async ({ id }: { id: string }) => ({ id }),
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
  const request = { ...initial, description: {} };
  expect(authorArticleCreateSchema.parse(request)).toMatchObject({
    description: {},
  });
  const update = { title: initial.title, description: {} };
  expect(articleUpdateSchema.parse(update)).toMatchObject(update);
  expect(
    articleUpdateSchema.safeParse({ ...update, hidden: false }).success,
  ).toBe(false);
  expect(
    authorArticleCreateSchema.safeParse({ ...request, title: {} }).success,
  ).toBe(false);
  expect(
    authorArticleCreateSchema.safeParse({
      ...request,
      description: { en: "bad json" },
    }).success,
  ).toBe(false);
});

it("validates the resulting article before applying a combined change of address and status", async () => {
  const f = fixture();
  const draft = await f.service.create(owner, { ...initial, description: {} });
  const scope = { ...owner, articleId: draft.id };
  await expect(
    f.service.update(scope, { slug: "incomplete", status: "published" }),
  ).rejects.toThrow("A translation needs a title and body");
  expect((await f.service.workspace(scope)).article).toEqual(draft);
  const published = await f.service.update(scope, {
    description,
    slug: "complete",
    status: "published",
  });
  expect(published).toMatchObject({
    slug: "complete",
    variant: "default",
    description,
  });
  await expect(f.service.update(scope, { description: {} })).rejects.toThrow(
    "A translation needs a title and body",
  );
  expect((await f.service.workspace(scope)).article).toEqual(published);
});

it("retains a draft's paid audience but grants access to the article and protected records only on publication", async () => {
  const f = fixture();
  const draft = initial;
  const saved = await f.service.create(owner, draft);
  const scope = { ...owner, articleId: saved.id };
  const articlePath = "/api/blog/articles/" + saved.id;
  expect(f.grants).toContain("GET " + articlePath + " personal-owner");
  expect(await f.service.create(owner, draft)).toEqual(saved);
  await f.service.updateProducts(scope, { productIds: ["one"] });
  expect((await f.service.workspace(scope)).articles).toMatchObject([
    { variant: "hidden", visibility: "private", productIds: ["one"] },
  ]);
  await expect(
    f.service.workspace({ ...other, articleId: saved.id }),
  ).rejects.toThrow("Publication is unavailable");
  await f.service.createWidget(scope, {
    orderIndex: 0,
    visibility: "private",
    title: { en: "Paid" },
    description: body,
  });
  const withFile = await f.service.file(scope, {
    file: new File(["private"], "notes.txt"),
    orderIndex: 0,
  });
  const paths = [
    ...widgetPaths(withFile.widgets[0].placementId),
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
  const published = await f.service.update(scope, { status: "published" });
  expect(published).toMatchObject({
    variant: "publication-with-private-content",
    productIds: ["one"],
  });
  expect(f.grants).not.toContain("GET " + articlePath + " personal-owner");
  checkReader(true);
  await f.service.update(scope, { status: "draft" });
  checkReader(false);
  expect((await f.service.workspace(scope)).article).toMatchObject({
    variant: "hidden",
    productIds: ["one"],
  });
  await f.setRole(articlePath, ["GET"], "manual", true);
  await expect(
    f.service.update(scope, { status: "published" }),
  ).rejects.toThrow("Article access has changed");
});

it("changes the URL and search settings together, preserving the public teaser and unrelated metadata", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const seo = {
    title: { en: "Search title" },
    description: { en: "Search result" },
  };
  await f.service.update(scope, { seo, slug: "summer" });
  expect((await f.service.create(owner, initial)).id).toBe(scope.articleId);
  const reloaded = await f.service.findWidgets(scope);
  expect(reloaded).toEqual([]);
  expect((await f.service.workspace(scope)).article).toMatchObject({
    slug: "summer",
    seo,
    title: initial.title,
    description,
    variant: "hidden",
  });
  const other = await f.service.create(owner, {
    ...initial,
    requestId: "0b05747d-c226-4878-b04a-80c98697a49c",
  });
  await expect(
    f.service.update(
      { ...owner, articleId: other.id },
      { slug: "summer", seo, status: "published" },
    ),
  ).rejects.toThrow("already in use");
  expect(
    (await f.service.workspace({ ...owner, articleId: other.id })).article,
  ).toEqual(other);
  expect((await f.service.update(scope, { seo: {} })).seo).toBeUndefined();
  expect(f.articles.rows[0].metadata.publicationRequestId).toBe(
    initial.requestId,
  );
});

it("checks the previous roles before replacing an unlisted product and never grants buyer rights to a public section", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: saved.id };
  const products = { productIds: ["two", "one"] };
  const first = await f.service.updateProducts(scope, products);
  expect(first.productIds).toEqual(["one", "two"]);
  expect((await f.service.updateProducts(scope, products)).productIds).toEqual(
    first.productIds,
  );
  const section = { title: {}, description: body, orderIndex: 0 };
  await f.service.createWidget(scope, { ...section, visibility: "public" });
  await f.service.createWidget(scope, {
    ...section,
    visibility: "private",
    orderIndex: 1,
  });
  const { widgets } = await f.service.update(scope, { status: "published" });
  const [open, paid] = widgets;
  const [path] = widgetPaths(paid.placementId);
  for (const id of ["one", "two"]) {
    expect(f.grants.has("GET " + path + " role-" + id)).toBe(true);
    for (const record of widgetPaths(open.placementId))
      expect(f.grants.has("GET " + record + " role-" + id)).toBe(false);
  }
  f.availableProducts.delete("two");
  await f.setRole(path, ["GET"], "manual", true);
  const before = (await f.service.workspace(scope)).article;
  await expect(
    f.service.updateProducts(scope, { productIds: ["one"] }),
  ).rejects.toThrow("existing grants");
  expect((await f.service.workspace(scope)).article).toEqual(before);
  await f.setRole(path, ["GET"], "manual", false);
  expect(
    await f.service.updateProducts(scope, { productIds: ["one"] }),
  ).toMatchObject({ productIds: ["one"], widgets });
  expect(f.grants.has("GET " + path + " role-two")).toBe(false);
  await f.service.updateProducts(scope, { productIds: [] });
  expect(f.grants.has("GET " + path + " role-one")).toBe(false);
  expect(f.grants.has("GET " + path + " personal-owner")).toBe(true);
});

it("checks the profile owning the widget independently of the read audience", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const input = {
    orderIndex: 0,
    visibility: "private" as const,
    title: { en: "Other owner" },
    description: body,
  };
  const saved = await f.service.createWidget(scope, input);
  const [{ placementId }] = saved.widgets;
  const [, widget] = widgetPaths(placementId);
  await f.setRole(widget, ["GET"], "personal-owner", false);
  const updated = await f.service.updateWidget(
    { ...scope, placementId },
    { ...input, title: { en: "Own block" } },
  );
  expect(updated.widgets[0].title).toMatchObject({ en: "Own block" });
  await f.setRole(widget, ["GET"], "personal-owner", true);
  const link = f.widgetOwners.rows[0];
  const profileId = link.profileId;
  link.profileId = "foreign";
  await expect(
    f.service.reorderWidgets(scope, {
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
    f.service.deleteWidget({ ...scope, placementId }),
  ).rejects.toThrow("Publication is unavailable");
  await expect(f.service.delete({ ...scope, cascade: true })).rejects.toThrow(
    "Publication is unavailable",
  );
  link.profileId = profileId;
  expect((await f.service.workspace(scope)).article).toEqual(updated);
});

it("retains concurrent additions and standalone files when changing access, reordering and removing individual widgets", async () => {
  const f = fixture();
  const saved = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: saved.id };
  const input = {
    visibility: "private" as const,
    title: {},
    description: body,
    orderIndex: 0,
  };
  const first = await f.service.createWidget(scope, input);
  const placementId = first.widgets[0].placementId;
  const savedSecond = await f.service.createWidget(scope, {
    ...input,
    orderIndex: 1,
  });
  const secondId = savedSecond.widgets[1].placementId;
  await f.service.file(scope, {
    orderIndex: 0,
    file: new File(["Private"], "private.txt"),
  });
  await f.service.update(scope, { status: "published" });
  for (const ids of [
    [placementId],
    [secondId, secondId],
    [placementId, "foreign"],
  ])
    await expect(
      f.service.reorderWidgets(scope, { orderedPlacementIds: ids }),
    ).rejects.toThrow("sections changed");
  const ordered = { orderedPlacementIds: [secondId, placementId] };
  await f.service.reorderWidgets(scope, ordered);
  expect(
    (await f.service.reorderWidgets(scope, ordered)).widgets.map(
      (w) => w.placementId,
    ),
  ).toEqual(ordered.orderedPlacementIds);
  await expect(
    f.service.deleteWidget({ ...second, articleId: saved.id, placementId }),
  ).rejects.toThrow("Publication is unavailable");
  await f.service.updateWidgetVisibility(
    { ...scope, placementId },
    { visibility: "public" },
  );
  const result = await f.service.deleteWidget({
    ...scope,
    placementId: secondId,
  });
  expect(result.widgets).toMatchObject([{ placementId, visibility: "public" }]);
  expect(result.visibility).toBe("private");
  expect(result.privateFiles).toHaveLength(1);
  expect(
    f.grants.has(
      "GET /api/file-storage/files/" +
        result.privateFiles[0].id +
        " personal-owner",
    ),
  ).toBe(true);
});

it("adds and removes a single image in the same bilingual text section without changing its links or audience", async () => {
  const f = fixture();
  const article = await f.service.create(owner, initial);
  const scope = { ...owner, articleId: article.id };
  const text = {
    title: { en: "Faster builds and everyday development", ru: "Сборка" },
    description: {
      ru: body.en,
      en: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Request Insights",
                marks: [
                  { type: "link", attrs: { href: "https://nextjs.org/" } },
                ],
              },
            ],
          },
        ],
      }),
    },
  };
  const {
    widgets: [section],
  } = await f.service.createWidget(scope, {
    ...text,
    orderIndex: 0,
    visibility: "public",
  });
  const target = { ...scope, placementId: section.placementId };
  const uploaded = await f.service.file(scope, {
    orderIndex: 0,
    file: new File(["photo"], "screen.avif", { type: "image/avif" }),
    purpose: "material",
  });
  const fileId = uploaded.privateFiles[0].id;
  const material: IPublicationMaterial = {
    kind: "media",
    items: [{ fileStorageModuleFileId: fileId }],
  };
  await expect(
    f.service.updateWidget({ ...target, ...other }, { material }),
  ).rejects.toThrow("unavailable");
  await expect(
    f.service.updateWidget(target, {
      material: {
        kind: "media",
        items: [{ fileStorageModuleFileId: "foreign" }],
      },
    }),
  ).rejects.toThrow("material file is unavailable");
  expect((await f.service.workspace(scope)).article).toEqual(uploaded);
  const saved = await f.service.updateWidget(target, { ...text, material });
  expect(saved.widgets).toEqual([{ ...section, ...text, material }]);
  await expect(
    f.service.updateWidget(target, {
      material: { kind: "slider", items: material.items },
    }),
  ).rejects.toThrow("separate publication block for slider");
  expect(await f.service.updateWidget(target, { material })).toEqual(saved);
  expect(f.replacePublicationMaterial).toHaveBeenCalledTimes(1);
  const detached = await f.service.updateWidget(target, { material: null });
  expect(detached.widgets).toEqual([section]);
  expect((await f.service.updateWidget(target, { material })).widgets).toEqual(
    saved.widgets,
  );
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
    visibility: "private",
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
  expect(added.widgets[0].material).toEqual(input.material);
  expect(added.privateFiles[0]).toMatchObject({
    id: fileId,
    purpose: "material",
  });
  expect(added.privateFiles[1]).toEqual(independentFile);
  expect(await f.service.createWidget(scope, input)).toEqual(added);
  expect((await f.service.workspace(scope)).article).toEqual(added);
  const savedWidgetId = f.widgets.rows.find(
    (row) => row.id === added.widgets[0].placementId,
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
  expect(replayed.widgets[0].placementId).toBe(added.widgets[0].placementId);
  expect(replayed.widgets[0].material).toEqual(materialWithRelations);
  expect(f.replacePublicationMaterial).toHaveBeenCalledTimes(1);
  f.materials.set(savedWidgetId, input.material!);

  const placementId = added.widgets[0].placementId;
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
    widgets: [{ ...added.widgets[0], description: { ...body, ru: "" } }],
  });
  expect(await f.service.updateWidget({ ...scope, placementId }, edit)).toEqual(
    edited,
  );
  expect((await f.service.workspace(scope)).article).toEqual(edited);
  const removed = await f.service.updateWidget(
    { ...scope, placementId },
    { ...edit, material: null },
  );
  expect(removed.widgets[0].material).toBeUndefined();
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

it("rejects mixed commands and duplicate placement IDs before any write", () => {
  const id = initial.requestId;
  const text = { title: initial.title, description };
  for (const foreign of [
    { hidden: true },
    { variant: "default" },
    { status: "default" },
    { metadata: {} },
    { slug: "bad/slug" },
    { productIds: [] },
    { orderedPlacementIds: [id] },
    { removedPlacementIds: [id] },
  ]) {
    expect(articleUpdateSchema.safeParse({ ...text, ...foreign }).success).toBe(
      false,
    );
  }
  expect(
    publicationWidgetUpdateSchema.safeParse({ ...text, visibility: "public" })
      .success,
  ).toBe(false);
  expect(
    publicationWidgetUpdateSchema.safeParse({ ...text, orderIndex: 0 }).success,
  ).toBe(false);
  expect(
    publicationWidgetOrderSchema.parse({
      orderedPlacementIds: [id.toUpperCase()],
    }),
  ).toEqual({ orderedPlacementIds: [id] });
  for (const ids of [[id, id.toUpperCase()], ["*"]])
    expect(
      publicationWidgetOrderSchema.safeParse({ orderedPlacementIds: ids })
        .success,
    ).toBe(false);
});

it("rejects foreign audiences, reused file placements and disguised publication inputs", async () => {
  const f = fixture();
  const peer = await f.service.create(second, {
    ...initial,
    requestId: "8a564d49-1683-4201-a3e2-763881e66683",
  });
  await expect(
    f.service.updateProducts(
      { ...second, articleId: peer.id },
      { productIds: ["one"] },
    ),
  ).rejects.toThrow("Publication product is unavailable");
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
    f.service.updateProducts(scope, { productIds: [] }),
  ).rejects.toThrow("file ownership changed");
  await expect(f.service.delete(scope)).rejects.toThrow(
    "file ownership changed",
  );
  expect(f.filePlacements.rows).toEqual(placements);
  expect(f.grants).toEqual(grants);
  await f.filePlacements.delete({ id: "shared" });
  expect((await f.service.workspace(scope)).article).toEqual(file);
  expect(
    authorArticleCreateSchema.safeParse({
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
    visibility: "public",
    orderIndex: 0,
    description: divider,
  });
  await f.service.createWidget(scope, parsed);
  await f.service.createWidget(scope, {
    visibility: "private",
    orderIndex: 1,
    title: {},
    description: body,
  });
  const result = (await f.service.workspace(scope)).article;
  expect(result?.widgets).toMatchObject([
    { description: divider },
    { description: body },
  ]);
  expect(
    authorArticleCreateSchema.safeParse({
      ...initial,
      description: { en: divider.ru },
    }).success,
  ).toBe(false);
});
