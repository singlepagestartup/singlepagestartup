/**
 * BDD Suite: Managed publications.
 * Given: a registered author with a public preview and private material.
 * When: a guest or another account opens the article or a copied file URL.
 * Then: the current grants govern access to the private text and files, even after a cache hit.
 */
import {
  purgeFixture,
  purgePrivateFileFixture,
} from "../../../../../../../tools/testing/purge-fixture";
import { createHash, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { createMcpServer } from "../../../../../../mcp/actions";
import { eq } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { getDrizzle } from "@sps/shared-backend-database-config";
import { withConsistencyTransaction } from "@sps/shared-backend-api";
import { cleanWallet } from "../../../../../../../tools/testing/browser-cleanup";
import type { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import type { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Table as Placement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { publicationContentPath } from "@sps/file-storage/models/file/sdk/model";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  route as subjectRoute,
  articleWorkspacePath,
  authorArticlesPath,
  protectedFileContentPath,
} from "@sps/rbac/models/subject/sdk/model";
import { route as filePlacementsRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { route as pageRoute } from "@sps/host/models/page/sdk/model";
import {
  authorDirectoryPath,
  route as profileRoute,
} from "@sps/social/models/profile/sdk/model";
import { api as socialModuleProfileApi } from "@sps/social/models/profile/sdk/server";
import { getApiUrl, getRequiredEnv } from "../../issue-152/test-utils/env";
import {
  registerLocalAccount,
  useScenarioSubject,
  type TScenarioSubjectService,
} from "../../../test-utils/registration";

const host = getApiUrl();
const cleanup: Array<() => Promise<unknown>> = [];
let subject: TScenarioSubjectService;
useScenarioSubject((service) => {
  subject = service;
});

async function author() {
  const slug = "issue-502-" + randomUUID();
  const user = await subject.create({ data: { slug, variant: "default" } });
  cleanup.push(() => purgeFixture(subject.repository, user.id));
  cleanup.push(async () => {
    const { role, subjectsToRoles } = subject.module;
    const assignments = await subjectsToRoles.storedAssignments({
      subjectId: user.id,
    });
    for (const personal of await role.personalRoles(
      assignments.map((item) => item.roleId),
    )) {
      const owners = await subjectsToRoles.storedAssignments({
        roleId: personal.id,
      });
      if (owners.every((link) => link.subjectId === user.id))
        await purgeFixture(role.repository as RoleRepository, personal.id);
    }
  });
  const identity = await subject.module.identity.create({
    data: { email: slug + "@example.test" },
  });
  cleanup.push(() =>
    purgeFixture(subject.module.identity.repository, identity.id),
  );
  await subject.module.subjectsToIdentities.create({
    data: { subjectId: user.id, identityId: identity.id },
  });
  const profile = await subject.modules.social.profile.create({
    data: {
      slug: "subject-" + user.id,
      variant: "default",
      title: { en: slug, ru: "Автор " + slug },
    },
  });
  cleanup.push(() =>
    purgeFixture(subject.modules.social.profile.repository, profile.id),
  );
  await subject.module.subjectsToSocialModuleProfiles.create({
    data: {
      subjectId: user.id,
      socialModuleProfileId: profile.id,
      variant: "default",
    },
  });
  const token = await signJwt(
    { subjectId: user.id, type: "access", lifetimeInSeconds: 300 },
    getRequiredEnv("RBAC_JWT_SECRET"),
  );
  return {
    host,
    id: user.id,
    socialModuleProfileId: profile.id,
    options: { headers: { Authorization: "Bearer " + token } },
  };
}

function rich(text: string) {
  return {
    en: JSON.stringify({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    }),
  };
}

afterEach(async () => {
  const failures: unknown[] = [];
  for (const remove of cleanup.splice(0).reverse()) {
    try {
      await remove();
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length)
    throw new AggregateError(failures, "Publication fixture cleanup failed");
});

/**
 * Given two accounts with different author profiles
 * When a sender tries to use another author's profile through MCP or the API
 * Then only the sender can publish the draft and guests see its public text blocks.
 */
it("keeps authorship with the sender across the publication and generic relation tools", async () => {
  const sender = await author();
  const other = await author();
  const messageId = randomUUID();
  const server = createMcpServer();
  const client = new Client({ name: "publication-scenario", version: "1" });
  const [reader, writer] = InMemoryTransport.createLinkedPair();
  const authorization = sender.options.headers.Authorization;
  const source = { messageId, threadId: randomUUID(), imageIds: [] };
  const description = rich("Author test");
  const title = { en: "Article " + messageId };
  const call = async (
    name: string,
    args: Record<string, unknown>,
    chat = false,
  ) => {
    const response = await client.callTool({
      name,
      arguments: { ...args, dryRun: false },
      _meta: {
        authorization,
        ...(chat && { "singlepagestartup.com/message": source }),
      },
    });
    const [part] = CallToolResultSchema.parse(response).content;
    if (part.type !== "text") throw new Error("Missing MCP response");
    return JSON.parse(part.text);
  };
  const draft = (profileId: string, chat: boolean) =>
    call(
      "sdk-call",
      {
        method: "rbac.subject.createArticle",
        props: {
          socialModuleProfileId: profileId,
          data: {
            requestId: messageId,
            title,
            description,
          },
        },
      },
      chat,
    );
  cleanup.push(async () => {
    const row =
      await subject.modules.blog.article.findPublicationRequest(messageId);
    if (row)
      await purgeFixture(subject.modules.blog.article.repository, row.id);
  });
  try {
    await server.connect(writer);
    await client.connect(reader);
    const workspace = await call("sdk-call", {
      method: "rbac.subject.articleWorkspace",
      props: {},
    });
    expect(workspace.meta).toEqual({
      method: "rbac.subject.articleWorkspace",
      readOnly: true,
    });
    expect(workspace.data.profiles.map(({ id }: { id: string }) => id)).toEqual(
      [sender.socialModuleProfileId],
    );
    const deniedRead = await call("sdk-call", {
      method: "rbac.subject.articleWorkspace",
      props: { socialModuleProfileId: other.socialModuleProfileId },
    });
    expect(deniedRead).toMatchObject({
      ok: false,
      type: "sdk-call",
      status: 404,
      meta: { method: "rbac.subject.articleWorkspace", readOnly: true },
    });
    for (const chat of [false, true]) {
      await expect(
        draft(other.socialModuleProfileId, chat),
      ).resolves.toMatchObject({
        ok: false,
        error: { message: expect.stringMatching(/404|not found|unavailable/i) },
      });
    }
    await expect(
      rbacModuleSubjectApi.createArticle({
        ...sender,
        socialModuleProfileId: other.socialModuleProfileId,
        data: {
          requestId: messageId,
          title,
          description,
        },
      }),
    ).rejects.toMatchObject({ status: 404 });
    const denied = {
      ok: false,
      error: { message: expect.stringMatching(/forbidden|permission|403/i) },
    };
    // Chat metadata cannot turn a raw Blog write into a Subject action.
    for (const chat of [false, true])
      await expect(
        call(
          "model-record-create",
          {
            module: "blog",
            model: "article",
            data: {
              slug: "article-" + messageId,
              variant: "hidden",
              title,
              description,
            },
          },
          chat,
        ),
      ).resolves.toMatchObject(denied);
    const saved = await draft(sender.socialModuleProfileId, false);
    expect(saved).toMatchObject({
      ok: true,
      data: { id: expect.any(String), variant: "hidden" },
    });
    const articleId = saved.data.id;
    await expect(
      draft(sender.socialModuleProfileId, true),
    ).resolves.toMatchObject({ ok: true, data: { id: articleId } });
    const authorLinks = () =>
      subject.modules.social.profilesToBlogModuleArticles.find({
        params: {
          filters: {
            and: [
              { column: "blogModuleArticleId", method: "eq", value: articleId },
            ],
          },
        },
      });
    const [existing] = await authorLinks();
    const forgedAuthor = {
      module: "social",
      relation: "profiles-to-blog-module-articles",
      data: {
        profileId: other.socialModuleProfileId,
        blogModuleArticleId: articleId,
        variant: "default",
      },
    };
    await expect(
      call("relation-record-create", forgedAuthor),
    ).resolves.toMatchObject(denied);
    await expect(
      call("relation-record-update", { ...forgedAuthor, id: existing.id }),
    ).resolves.toMatchObject(denied);
    const authors = await authorLinks();
    expect(authors.map(({ profileId }) => profileId)).toEqual([
      sender.socialModuleProfileId,
    ]);

    const owned = {
      socialModuleProfileId: sender.socialModuleProfileId,
      articleId,
    };
    const action = (method: string, props: Record<string, unknown> = {}) =>
      call(
        "sdk-call",
        { method: "rbac.subject." + method, props: { ...owned, ...props } },
        true,
      );
    const widget = (
      orderIndex: number,
      visibility: string,
      text: string,
      profileId = sender.socialModuleProfileId,
    ) =>
      action("createArticleWidget", {
        socialModuleProfileId: profileId,
        data: { orderIndex, visibility, description: rich(text) },
      });
    await expect(
      widget(0, "public", "Builds", other.socialModuleProfileId),
    ).resolves.toMatchObject({
      ok: false,
      error: { message: expect.stringMatching(/404|not found|unavailable/i) },
    });
    await expect(widget(0, "public", "Builds")).resolves.toMatchObject({
      ok: true,
    });
    await expect(widget(0, "public", "Builds")).resolves.toMatchObject({
      ok: true,
    });
    await expect(widget(1, "private", "Paid section")).resolves.toMatchObject({
      ok: true,
    });
    await expect(widget(2, "public", "Migration")).resolves.toMatchObject({
      ok: true,
    });
    const list = await action(
      "socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind",
    );
    expect(list).toMatchObject({
      ok: true,
      data: [
        { visibility: "public", orderIndex: 0, description: rich("Builds") },
        { visibility: "private", orderIndex: 1 },
        { visibility: "public", orderIndex: 2, description: rich("Migration") },
      ],
    });
    const [first, paid, last] = list.data;
    const url = host + "/api/blog/articles/" + articleId;
    const read = async (item: typeof first, status: number) => {
      for (const path of [
        widgetRoute + "/" + item.websiteBuilderModuleWidgetId,
        "/api/blog/articles-to-website-builder-module-widgets/" +
          item.placementId,
      ]) {
        expect((await fetch(host + path)).status).toBe(status);
      }
    };
    expect((await fetch(url)).status).toBe(403);
    await read(first, 403);
    await expect(
      action("updateArticle", {
        data: { title, description, hidden: false },
      }),
    ).resolves.toMatchObject({ ok: false });
    await expect(
      action("updateArticle", {
        socialModuleProfileId: other.socialModuleProfileId,
        data: { status: "published" },
      }),
    ).resolves.toMatchObject({ ok: false });
    expect((await fetch(url)).status).toBe(403);
    await expect(
      action("updateArticle", {
        data: {
          status: "published",
          slug: "guide-" + messageId,
          seo: { title: { en: "Build guide" } },
        },
      }),
    ).resolves.toMatchObject({
      ok: true,
      data: {
        variant: "publication-with-private-content",
        slug: "guide-" + messageId,
        title,
        description,
        seo: { title: { en: "Build guide" } },
      },
    });
    expect((await (await fetch(url)).json()).data.description).toMatchObject(
      description,
    );
    const pageSeo = await call(
      "sdk-call",
      {
        method: "host.page.resolvePageSeo",
        props: { url: "/ru/blog/articles/guide-" + messageId },
      },
      true,
    );
    expect(pageSeo).toMatchObject({
      ok: true,
      meta: { readOnly: true },
      data: { metadata: { title: expect.stringContaining("Build guide") } },
    });
    await read(first, 200);
    await read(paid, 403);
    await read(last, 200);
    const placementId = first.placementId;
    await expect(
      action("updateArticleWidget", {
        placementId,
        data: { description: rich("Updated") },
      }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      action(
        "socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFindById",
        { placementId },
      ),
    ).resolves.toMatchObject({
      ok: true,
      data: { placementId, description: rich("Updated") },
    });
    await expect(
      action("updateArticleWidgetVisibility", {
        placementId,
        data: { visibility: "private" },
      }),
    ).resolves.toMatchObject({ ok: true });
    await read(first, 403);
    await expect(
      action("reorderArticleWidgets", {
        data: {
          orderedPlacementIds: [
            last.placementId,
            placementId,
            paid.placementId,
          ],
        },
      }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      action("deleteArticleWidget", { placementId: paid.placementId }),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      action(
        "socialModuleProfileFindByIdBlogModuleArticleFindByIdWidgetPlacementFind",
      ),
    ).resolves.toMatchObject({
      data: [
        { placementId: last.placementId, orderIndex: 0 },
        { placementId, orderIndex: 1 },
      ],
    });
    await expect(
      action("updateArticle", { data: { status: "draft" } }),
    ).resolves.toMatchObject({
      ok: true,
      data: { variant: "hidden" },
    });
    await read(last, 403);
  } finally {
    await client.close();
    await server.close();
  }
});

it("isolates managed publication reads, edits and private bytes across accounts and cache hits", async () => {
  const creator = await author(),
    other = await author();
  const db = getDrizzle({});
  const data = {
    requestId: randomUUID(),
    title: { ru: "Пример" },
    subtitle: { ru: rich("Краткое описание").en },
    description: {
      ru: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                type: "text",
                text: "Free introduction",
                marks: [
                  { type: "bold" },
                  {
                    type: "link",
                    attrs: {
                      href: "https://example.test/guide",
                      class: "link underline external ".repeat(10),
                      target: "_blank",
                      rel: "opener",
                      title: null,
                    },
                  },
                ],
              },
            ],
          },
        ],
      }),
    },
  };
  const marker = "Subscribers-" + randomUUID();
  const detachedWidgetIds = new Set<string>();
  const name = "issue-502-" + randomUUID() + ".png";
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  );
  cleanup.push(async () => {
    const rows = await subject.modules.blog.article.find({
      params: {
        filters: {
          and: [
            {
              column: "slug",
              method: "eq",
              value: "article-" + data.requestId,
            },
          ],
        },
      },
    });
    for (const row of rows) {
      const links = await db
        .select({ id: Placement.websiteBuilderModuleWidgetId })
        .from(Placement)
        .where(eq(Placement.articleId, row.id));
      await purgeFixture(subject.modules.blog.article.repository, row.id);
      for (const link of links) detachedWidgetIds.add(link.id);
    }
    for (const id of detachedWidgetIds)
      await purgeFixture(subject.modules.websiteBuilder.widget.repository, id);
    const files = await db
      .select({ id: FileRecord.id })
      .from(FileRecord)
      .where(eq(FileRecord.adminTitle, name));
    for (const file of files) {
      await purgePrivateFileFixture(subject.modules.fileStorage.file, file);
    }
  });
  const workspace = await rbacModuleSubjectApi.articleWorkspace(creator);
  expect(workspace.profiles).toContainEqual(
    expect.objectContaining({ id: creator.socialModuleProfileId }),
  );
  const products =
    await rbacModuleSubjectApi.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind(
      creator,
    );
  expect(products.products).toEqual([]);
  const publication = await rbacModuleSubjectApi.createArticle({
    ...creator,
    data,
  });
  expect(
    (await rbacModuleSubjectApi.createArticle({ ...creator, data })).id,
  ).toBe(publication.id);
  expect(publication.description.ru).toContain("https://example.test/guide");
  expect(publication.description.ru).not.toContain("link underline external");
  expect(publication.description.en).toBe("");
  expect(publication.productIds).toEqual([]);
  const scope = { ...creator, articleId: publication.id };
  const formerPath =
    host +
    "/api/rbac/subjects/" +
    creator.id +
    "/social-module/profiles/" +
    creator.socialModuleProfileId +
    "/publications/" +
    publication.id;
  const formerPublish = await fetch(formerPath + "/publish", {
    method: "POST",
    headers: creator.options.headers,
  });
  expect([403, 404]).toContain(formerPublish.status);
  expect(
    (await rbacModuleSubjectApi.articleWorkspace(scope)).article?.variant,
  ).toBe("hidden");
  const translated = await rbacModuleSubjectApi.updateArticle({
    ...scope,
    data: {
      title: { ...data.title, en: "Preview" },
      description: { ...data.description, ...rich("English introduction") },
      subtitle: data.subtitle,
    },
  });
  expect(translated.description.en).toContain("English introduction");
  expect(translated.description.ru).toBe(publication.description.ru);
  const widget = {
    visibility: "private" as const,
    title: { ru: "Продолжение" },
    description: { ru: rich(marker).en },
    orderIndex: 0,
  };
  const first = await rbacModuleSubjectApi.createArticleWidget({
    ...scope,
    data: widget,
  });
  expect(first.widgets).toHaveLength(1);
  const file = new File([new Uint8Array(png)], name, { type: "image/png" });
  const uploaded = await rbacModuleSubjectApi.uploadArticleFile({
    ...scope,
    data: { file, orderIndex: 0 },
  });
  await rbacModuleSubjectApi.updateArticle({
    ...scope,
    data: { status: "published" },
  });
  const path = protectedFileContentPath("me", uploaded.privateFiles[0].id);
  const fileId = uploaded.privateFiles[0].id;
  const filter = new URLSearchParams({
    "filters[and][0][column]": "articleId",
    "filters[and][0][method]": "eq",
    "filters[and][0][value]": publication.id,
  });
  const result = await fetch(host + filePlacementsRoute + "?" + filter);
  expect(result.status).toBe(200);
  const links = await result.json();
  expect(links.metadataOnly).toBe(true);
  expect(links.data).toHaveLength(1);
  const [privatePlacement] = links.data;
  const linkPath = host + filePlacementsRoute + "/" + privatePlacement.id;
  const filePath = host + "/api/file-storage/files/" + fileId;
  const link = await fetch(linkPath, creator.options);
  expect(link.status).toBe(200);
  expect((await link.json()).data).toMatchObject({
    articleId: publication.id,
    fileStorageModuleFileId: fileId,
  });
  const record = await fetch(filePath, creator.options);
  expect(record.status).toBe(200);
  expect(record.headers.get("cache-control")).toBe("private, no-store");
  const metadata = (await record.json()).data;
  expect(metadata).toMatchObject({ id: fileId, mimeType: "image/png" });
  expect(metadata).not.toHaveProperty("file");
  expect(metadata).not.toHaveProperty("privateDigest");
  for (const options of [other.options, undefined]) {
    expect((await fetch(linkPath, options)).status).toBe(403);
    expect((await fetch(filePath, options)).status).toBe(403);
  }
  const placementFilter = new URLSearchParams({
    "filters[and][0][column]": "id",
    "filters[and][0][method]": "eq",
    "filters[and][0][value]": privatePlacement.id,
  });
  const publicPlacements = await fetch(
    `${host}${filePlacementsRoute}?${placementFilter}`,
  );
  expect(publicPlacements.status).toBe(200);
  expect(await publicPlacements.json()).toEqual({
    metadataOnly: true,
    data: [
      {
        id: privatePlacement.id,
        orderIndex: privatePlacement.orderIndex,
        createdAt: expect.any(String),
        updatedAt: expect.any(String),
      },
    ],
  });
  const publicPlacementCount = await fetch(
    `${host}${filePlacementsRoute}/count?${placementFilter}`,
  );
  expect(publicPlacementCount.status).toBe(200);
  expect(await publicPlacementCount.json()).toEqual({ data: 1 });
  expect(
    (await fetch(`${host}${filePlacementsRoute}/${privatePlacement.id}`))
      .status,
  ).toBe(403);
  const detail = articleWorkspacePath(scope);
  const widgetUrl = async (placementId: string) => {
    const link =
      host +
      "/api/blog/articles-to-website-builder-module-widgets/" +
      placementId;
    const placement = await fetch(link, creator.options);
    expect(placement.status).toBe(200);
    expect(placement.headers.get("cache-control")).toContain("no-store");
    expect((await fetch(link, other.options)).status).toBe(403);
    const { data } = await placement.json();
    expect(data.articleId).toBe(publication.id);
    return "/api/website-builder/widgets/" + data.websiteBuilderModuleWidgetId;
  };
  const widgets = await widgetUrl(first.widgets[0].placementId);
  for (const url of [detail, widgets]) {
    const own = await fetch(host + url, creator.options);
    expect(own.headers.get("cache-control")).toBe("private, no-store");
    expect(await own.text()).toContain(marker);
    for (const headers of [undefined, other.options.headers]) {
      const denied = await fetch(host + url, { headers });
      expect(denied.status).toBe(url === widgets ? 403 : 401);
      expect(denied.headers.get("cache-control")).toBe("private, no-store");
      expect(await denied.text()).not.toContain(marker);
    }
  }
  // Author pages resolve independently of access to the private continuation.
  const profileId = creator.socialModuleProfileId;
  const authorView = await socialModuleProfileApi.authorFindById({
    host,
    id: profileId,
  });
  expect(authorView?.articles.map(({ id }) => id)).toEqual([publication.id]);
  expect(JSON.stringify(authorView)).not.toContain(marker);
  expect(authorView).not.toHaveProperty("slug");
  expect(
    await socialModuleProfileApi.authorFindById({
      host,
      id: other.socialModuleProfileId,
    }),
  ).toBeNull();
  const authorQuery = new URLSearchParams({
    url: "/ru" + authorDirectoryPath + "/" + profileId,
  });
  for (const options of [undefined, creator.options, other.options]) {
    const authorSeo = await fetch(
      host + pageRoute + "/seo?" + authorQuery,
      options,
    );
    expect(authorSeo.status).toBe(200);
    const seo = await authorSeo.json();
    expect(seo.data.page.routeParams["social.profiles.id"]).toBe(profileId);
    expect(seo.data.metadata.title).toContain(authorView?.title?.ru);
    expect(JSON.stringify(seo)).not.toContain(marker);
  }
  expect((await fetch(host + profileRoute + "/" + profileId)).status).toBe(403);
  const publicArticle = await fetch(
    host + "/api/blog/articles/" + publication.id,
  );
  expect(publicArticle.status).toBe(200);
  const publicData = await publicArticle.text();
  expect(publicData).toContain("Free introduction");
  expect(publicData).not.toContain(marker);
  const ownFile = await fetch(host + path, {
    headers: { ...creator.options.headers, Range: "bytes=0-7" },
  });
  expect(ownFile.status).toBe(206);
  expect(Buffer.from(await ownFile.arrayBuffer())).toEqual(png.subarray(0, 8));
  for (const method of ["GET", "HEAD"]) {
    const res = await fetch(host + path, { ...other.options, method });
    expect(res.status).toBe(403);
    expect(res.headers.has("content-disposition")).toBe(false);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  }
  const wrong = { ...other, articleId: publication.id };
  for (const target of [
    wrong,
    { ...wrong, socialModuleProfileId: creator.socialModuleProfileId },
  ]) {
    await expect(
      rbacModuleSubjectApi.articleWorkspace(target),
    ).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      rbacModuleSubjectApi.updateArticle({
        ...target,
        data: {
          title: data.title,
          description: data.description,
        },
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      rbacModuleSubjectApi.updateArticleWidget({
        ...target,
        placementId: first.widgets[0].placementId,
        data: { title: { ru: "Чужая правка" } },
      }),
    ).rejects.toMatchObject({ status: 404 });
  }
  const illegal = await fetch(host + authorArticlesPath(creator), {
    method: "POST",
    headers: { ...creator.options.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { ...data, roleId: randomUUID() } }),
  });
  expect(illegal.status).toBe(422);
  const update = { title: data.title, description: data.description };
  const bypass = await fetch(
    host + authorArticlesPath(creator, publication.id),
    {
      method: "PATCH",
      headers: {
        ...creator.options.headers,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        data: {
          ...update,
          visibility: "public",
          removedPlacementIds: [first.widgets[0].placementId],
        },
      }),
    },
  );
  expect(bypass.status).toBe(422);
  expect(
    (await rbacModuleSubjectApi.articleWorkspace(scope)).article?.widgets,
  ).toEqual(first.widgets);
  expect(
    JSON.stringify(
      (await rbacModuleSubjectApi.articleWorkspace(creator)).articles,
    ),
  ).not.toContain(marker);

  const kept = await rbacModuleSubjectApi.createArticleWidget({
    ...scope,
    data: {
      ...widget,
      orderIndex: 1,
      description: rich("Kept continuation"),
      title: { en: "Kept" },
    },
  });
  const placementId = first.widgets[0].placementId;
  const [unlinked] = await db
    .select({ id: Placement.websiteBuilderModuleWidgetId })
    .from(Placement)
    .where(eq(Placement.id, placementId));
  detachedWidgetIds.add(unlinked.id);
  const removal = { ...scope, placementId };
  const changed = await rbacModuleSubjectApi.deleteArticleWidget(removal);
  expect(changed.widgets).toEqual(kept.widgets.slice(1));
  expect(changed.privateFiles).toEqual(uploaded.privateFiles);
  await expect(
    rbacModuleSubjectApi.deleteArticleWidget(removal),
  ).rejects.toMatchObject({ status: 404 });
  for (const url of [detail, await widgetUrl(kept.widgets[1].placementId)]) {
    const response = await fetch(host + url, creator.options);
    expect(response.status).toBe(200);
    const payload = await response.text();
    expect(payload).toContain("Kept continuation");
    expect(payload).not.toContain(marker);
  }
  const orphan = await fetch(
    host + "/api/website-builder/widgets/" + unlinked.id,
  );
  expect(orphan.status).toBe(403);
  expect((await fetch(host + widgets, creator.options)).status).toBe(403);
  expect(await orphan.text()).not.toContain(marker);

  // The same photo must stop loading on a copied URL as soon as the author locks its carousel.
  const media = await rbacModuleSubjectApi.uploadArticleFile({
    ...scope,
    data: { file, orderIndex: 1, purpose: "material" },
  });
  const photo = media.privateFiles.find((row) => row.orderIndex === 1)!;
  const url = host + publicationContentPath(photo.id);
  const denied = async () => {
    for (const options of [other.options, undefined]) {
      const response = await fetch(url, options);
      expect([401, 403, 404]).toContain(response.status);
      expect(Buffer.from(await response.arrayBuffer())).not.toEqual(png);
    }
  };
  await denied();

  // A photo attached to text follows that section's audience, including after a cache hit.
  const [section] = changed.widgets;
  const sectionScope = { ...scope, placementId: section.placementId };
  const picture = {
    kind: "media" as const,
    items: [{ fileStorageModuleFileId: photo.id }],
  };
  await expect(
    rbacModuleSubjectApi.updateArticleWidget({
      ...sectionScope,
      id: other.id,
      options: other.options,
      data: { material: picture },
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    (await rbacModuleSubjectApi.articleWorkspace(scope)).article?.widgets,
  ).toEqual([section]);
  const illustrated = await rbacModuleSubjectApi.updateArticleWidget({
    ...sectionScope,
    data: { material: picture, caption: { en: "Build times" } },
  });
  expect(illustrated.widgets).toMatchObject([
    { ...section, material: picture, caption: { en: "Build times" } },
  ]);
  await denied();
  await rbacModuleSubjectApi.updateArticleWidgetVisibility({
    ...sectionScope,
    data: { visibility: "public" },
  });
  expect(Buffer.from(await (await fetch(url)).arrayBuffer())).toEqual(png);
  await expect(
    rbacModuleSubjectApi.updateArticleCover({
      ...wrong,
      socialModuleProfileId: creator.socialModuleProfileId,
      data: { fileStorageModuleFileId: photo.id },
    }),
  ).rejects.toMatchObject({ status: 404 });
  expect(
    (await rbacModuleSubjectApi.articleWorkspace(scope)).article?.cover,
  ).toBeUndefined();
  // Keep the text placement, file order and bilingual caption on each relation.
  const secondFile = await rbacModuleSubjectApi.uploadArticleFile({
    ...scope,
    data: {
      file: new File([new Uint8Array(png)], "second.png", {
        type: "image/png",
      }),
      orderIndex: 2,
      purpose: "material",
    },
  });
  const second = secondFile.privateFiles.find((row) => row.orderIndex === 2)!;
  const secondUrl = host + publicationContentPath(second.id);
  const pictures = {
    kind: "media" as const,
    items: [
      {
        fileStorageModuleFileId: second.id,
        description: { en: "Second", ru: "Второе" },
      },
      {
        fileStorageModuleFileId: photo.id,
        description: { en: "Build times", ru: "Время сборки" },
      },
    ],
  };
  await rbacModuleSubjectApi.updateArticleWidget({
    ...sectionScope,
    data: { material: pictures, caption: {} },
  });
  const loaded = (await rbacModuleSubjectApi.articleWorkspace(scope)).article!;
  expect(loaded.widgets).toMatchObject([
    { ...section, visibility: "public", material: pictures },
  ]);
  expect((await fetch(secondUrl)).status).toBe(200);
  expect((await fetch(url)).status).toBe(200);
  await rbacModuleSubjectApi.updateArticleWidget({
    ...sectionScope,
    data: { material: { ...pictures, items: pictures.items.slice(1) } },
  });
  expect((await fetch(secondUrl)).status).toBe(403);
  expect((await fetch(url)).status).toBe(200);
  const detached = await rbacModuleSubjectApi.updateArticleWidget({
    ...sectionScope,
    data: { material: null },
  });
  expect(detached.widgets).toEqual([{ ...section, visibility: "public" }]);
  await denied();
  const textWidget = await fetch(
    host + widgetRoute + "/" + section.websiteBuilderModuleWidgetId,
  );
  expect(textWidget.status).toBe(200);
  expect(await textWidget.text()).not.toContain("Build times");
  await rbacModuleSubjectApi.updateArticleWidgetVisibility({
    ...sectionScope,
    data: { visibility: "private" },
  });

  const carousel = await rbacModuleSubjectApi.createArticleWidget({
    ...scope,
    data: {
      orderIndex: 2,
      visibility: "public",
      title: {},
      description: {},
      material: {
        kind: "slider",
        items: [{ fileStorageModuleFileId: photo.id }],
      },
    },
  });
  const slide = carousel.widgets.find((item) => item.orderIndex === 2)!;
  const target = { ...scope, placementId: slide.placementId };
  const image = await fetch(url);
  expect(image.status).toBe(200);
  expect(image.headers.get("content-type")).toContain("image/png");
  expect(Buffer.from(await image.arrayBuffer())).toEqual(png);
  const children =
    await subject.modules.websiteBuilder.widget.publicationRecordPaths(
      slide.websiteBuilderModuleWidgetId,
    );
  expect(children.length).toBeGreaterThan(0);
  for (const path of children)
    expect((await fetch(host + path)).status).toBe(200);
  await expect(
    rbacModuleSubjectApi.updateArticleWidgetVisibility({
      ...target,
      options: other.options,
      data: { visibility: "private" },
    }),
  ).rejects.toMatchObject({ status: expect.any(Number) });
  expect((await fetch(url)).status).toBe(200);
  await rbacModuleSubjectApi.updateArticleWidgetVisibility({
    ...target,
    data: { visibility: "private" },
  });
  await denied();
  for (const path of children)
    expect((await fetch(host + path)).status).toBe(403);
  expect(
    (
      await fetch(
        host + protectedFileContentPath("me", photo.id),
        creator.options,
      )
    ).status,
  ).toBe(200);
  await rbacModuleSubjectApi.updateArticleWidgetVisibility({
    ...target,
    data: { visibility: "public" },
  });
  expect((await fetch(url)).status).toBe(200);
  await rbacModuleSubjectApi.updateArticle({
    ...scope,
    data: { status: "draft" },
  });
  await denied();
});

it("provisions a personal author profile on local account registration without assigning paid roles", async () => {
  const hostname = new URL(host).hostname;
  if (!["localhost", "127.0.0.1"].includes(hostname))
    throw new Error("Local registration test only");
  const login = "issue-502-" + randomUUID() + "@example.test";
  const { role, identity, subjectsToIdentities, subjectsToRoles } =
    subject.module;
  const { permission, rolesToPermissions } = role.module;
  const by = (column: string, value: string) => ({
    params: { filters: { and: [{ column, method: "eq" as const, value }] } },
  });
  cleanup.push(async () => {
    for (const address of await identity.find(by("email", login))) {
      for (const link of await subjectsToIdentities.find(
        by("identityId", address.id),
      )) {
        const id = link.subjectId;
        const profilePath = subjectRoute + "/" + id + "/social-module/profiles";
        const grants = await permission.find(by("path", profilePath));
        const get = grants.find(
          (row) => row.method === "GET" && row.type === "HTTP",
        );
        for (const personal of get
          ? await rolesToPermissions.find(by("permissionId", get.id))
          : []) {
          const owners = await subjectsToRoles.storedAssignments({
            roleId: personal.roleId,
          });
          if (!owners.length || owners.some((link) => link.subjectId !== id))
            continue;
          const links = await rolesToPermissions.find(
            by("roleId", personal.roleId),
          );
          await purgeFixture(
            role.repository as RoleRepository,
            personal.roleId,
          );
          for (const grant of links) {
            const row = await permission.findById({ id: grant.permissionId });
            if (
              row?.path.startsWith(subjectRoute + "/" + id + "/") &&
              !(await rolesToPermissions.find(by("permissionId", row.id)))
                .length
            )
              await purgeFixture(
                permission.repository as PermissionRepository,
                row.id,
              );
          }
        }
        for (const profile of await subject.module.subjectsToSocialModuleProfiles.find(
          by("subjectId", id),
        )) {
          if (profile.variant !== "default") continue;
          await purgeFixture(
            subject.modules.social.profile.repository,
            profile.socialModuleProfileId,
          );
        }
        const wallets =
          await subject.module.subjectsToBillingModuleWallets.find(
            by("subjectId", id),
          );
        await withConsistencyTransaction(getDrizzle({}), async () => {
          for (const link of wallets)
            await cleanWallet(link.billingModuleWalletId);
          await purgeFixture(subject.repository, id);
        });
      }
      await purgeFixture(identity.repository, address.id);
    }
  });
  const { jwt } = await registerLocalAccount({
    host,
    data: { login, password: randomUUID() + "aA7!" },
  });
  const options = { headers: { Authorization: "Bearer " + jwt } };
  const me = await rbacModuleSubjectApi.authenticationMe({ host, options });
  if (!me?.authenticated) throw new Error("New account is not signed in");
  const id = me.id;
  const { profiles } = await rbacModuleSubjectApi.articleWorkspace({
    host,
    id,
    options,
  });
  expect(profiles).toHaveLength(1);
  const context =
    await rbacModuleSubjectApi.socialModuleProfileFindByIdBlogModuleArticleAccessProductFind(
      {
        host,
        id,
        options,
        socialModuleProfileId: profiles[0].id,
      },
    );
  expect(context.products).toEqual([]);
  expect(context.stores).toEqual([]);
  const grants = await subjectsToRoles.find(by("subjectId", id));
  for (const grant of grants)
    expect(
      await role.module.rolesToEcommerceModuleProducts.find(
        by("roleId", grant.roleId),
      ),
    ).toEqual([]);
}, 30000);

it("rechecks the exact record grant across guest and signed-in requests", async () => {
  const account = await author();
  const guest = await rbacModuleSubjectApi.authenticationInit({ host });
  const guestOptions = { headers: { Authorization: "Bearer " + guest.jwt } };
  const guestSubject = await rbacModuleSubjectApi.authenticationMe({
    host,
    options: guestOptions,
  });
  if (!guestSubject?.id) throw new Error("Missing guest session");
  cleanup.push(() => purgeFixture(subject.repository, guestSubject.id));
  expect(guestSubject.authenticated).toBe(false);

  const key = "access-" + randomUUID();
  const { widget } = subject.modules.websiteBuilder;
  const row = await widget.create({
    data: {
      adminTitle: key,
      slug: key,
      title: { en: key },
      variant: "content-rich",
    },
  });
  cleanup.push(() => purgeFixture(widget.repository, row.id));
  const path = widgetRoute + "/" + row.id;
  const { role, subjectsToRoles } = subject.module;
  const { permission, rolesToPermissions } = role.module;
  const closed = "private, no-store";
  const queryTag = "sps:q:" + createHash("sha256").update(path).digest("hex");
  const read = async (expected: number[], publicPolicy: string) => {
    const responses = await Promise.all(
      [undefined, guestOptions, account.options].map((options) => {
        const headers = new Headers(options?.headers);
        headers.set("X-SPS-Query-Tag", queryTag);
        return fetch(host + path, { ...options, headers });
      }),
    );
    expect(responses.map((res) => res.status)).toEqual(expected);
    for (const [index, response] of responses.entries()) {
      expect(response.headers.get("cache-control")).toBe(
        index === 0 && response.ok ? publicPolicy : closed,
      );
      if (index > 0 || !response.ok)
        expect(response.headers.get("x-sps-public-cache")).toBeNull();
      if (response.ok) expect((await response.json()).data.id).toBe(row.id);
      else expect(await response.text()).not.toContain(key);
    }
  };
  await read([403, 403, 403], closed);
  await subject.recordAccess.createPublicReadPermission(widgetRoute, row.id);
  const [initial] = await permission.find({
    params: {
      filters: {
        and: [
          { column: "path", method: "eq", value: path },
          { column: "method", method: "eq", value: "GET" },
        ],
      },
    },
  });
  await read([200, 200, 200], "no-cache");
  await permission.delete({ id: initial.id });
  await read([403, 403, 403], closed);
  const grant = await permission.create({
    data: { path, method: "GET", type: "HTTP" },
  });
  await read([200, 200, 200], "no-cache");
  const subscription = await role.create({ data: { slug: key, title: key } });
  cleanup.push(async () => {
    await subject.protectedContent.removeRecordPermissions([path]);
    await purgeFixture(role.repository as RoleRepository, subscription.id);
  });
  const binding = await rolesToPermissions.create({
    data: { roleId: subscription.id, permissionId: grant.id },
  });
  await read([403, 403, 403], closed);
  const member = await subjectsToRoles.create({
    data: { subjectId: account.id, roleId: subscription.id },
  });
  await read([403, 403, 200], closed);
  await subjectsToRoles.delete({ id: member.id });
  await read([403, 403, 403], closed);
  await rolesToPermissions.delete({ id: binding.id });
  await read([403, 403, 403], closed);
  // Only an explicit public grant can reopen the record.
  await permission.delete({ id: grant.id });
  await permission.create({ data: { path, method: "GET", type: "HTTP" } });
  await read([200, 200, 200], "no-cache");
});
