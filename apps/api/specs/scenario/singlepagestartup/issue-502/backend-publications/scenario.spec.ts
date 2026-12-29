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
import { eq } from "drizzle-orm";
import { signJwt } from "@sps/backend-utils";
import { getDrizzle } from "@sps/shared-backend-database-config";
import type { Repository as RoleRepository } from "@sps/rbac/models/role/backend/app/api/src/lib/repository";
import type { Repository as PermissionRepository } from "@sps/rbac/models/permission/backend/app/api/src/lib/repository";
import { Table as Placement } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import { api as rbacModuleSubjectApi } from "@sps/rbac/models/subject/sdk/server";
import {
  route as subjectRoute,
  publicationWorkspacePath,
  publicationsPath,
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
    productIds: [],
    visibility: "private" as const,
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
  const workspace = await rbacModuleSubjectApi.publicationWorkspace(creator);
  expect(workspace.profiles).toContainEqual(
    expect.objectContaining({ id: creator.socialModuleProfileId }),
  );
  const products = await rbacModuleSubjectApi.publicationProducts(creator);
  expect(products.products).toEqual([]);
  const publication = await rbacModuleSubjectApi.createPublication({
    ...creator,
    data,
  });
  expect(
    (await rbacModuleSubjectApi.createPublication({ ...creator, data })).id,
  ).toBe(publication.id);
  expect(publication.description.ru).toContain("https://example.test/guide");
  expect(publication.description.ru).not.toContain("link underline external");
  expect(publication.description.en).toBe("");
  expect(publication.productIds).toEqual([]);
  const scope = { ...creator, articleId: publication.id };
  const translated = await rbacModuleSubjectApi.updatePublication({
    ...scope,
    data: {
      visibility: "private",
      title: { ...data.title, en: "Preview" },
      description: { ...data.description, ...rich("English introduction") },
      subtitle: data.subtitle,
      productIds: [],
    },
  });
  expect(translated.description.en).toContain("English introduction");
  expect(translated.description.ru).toBe(publication.description.ru);
  const widget = {
    title: { ru: "Продолжение" },
    description: { ru: rich(marker).en },
    orderIndex: 0,
  };
  const first = await rbacModuleSubjectApi.createPublicationWidget({
    ...scope,
    data: widget,
  });
  expect(first.privateWidgets).toHaveLength(1);
  const file = new File([new Uint8Array(png)], name, { type: "image/png" });
  const uploaded = await rbacModuleSubjectApi.uploadPublicationFile({
    ...scope,
    data: { file, orderIndex: 0 },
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
  const detail = publicationWorkspacePath(scope);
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
  const widgets = await widgetUrl(first.privateWidgets[0].placementId);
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
      rbacModuleSubjectApi.publicationWorkspace(target),
    ).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      rbacModuleSubjectApi.updatePublication({
        ...target,
        data: {
          title: data.title,
          description: data.description,
          visibility: "private",
          removedPlacementIds: [first.privateWidgets[0].placementId],
        },
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      rbacModuleSubjectApi.updatePublicationWidget({
        ...target,
        placementId: first.privateWidgets[0].placementId,
        data: widget,
      }),
    ).rejects.toMatchObject({ status: 404 });
  }
  const illegal = await fetch(host + publicationsPath(creator), {
    method: "POST",
    headers: { ...creator.options.headers, "Content-Type": "application/json" },
    body: JSON.stringify({ data: { ...data, roleId: randomUUID() } }),
  });
  expect(illegal.status).toBe(422);
  const update = { title: data.title, description: data.description };
  await expect(
    rbacModuleSubjectApi.updatePublication({
      ...scope,
      data: { ...update, visibility: "public" },
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(
    (await rbacModuleSubjectApi.publicationWorkspace(scope)).article
      ?.privateWidgets,
  ).toEqual(first.privateWidgets);
  expect(
    JSON.stringify(
      (await rbacModuleSubjectApi.publicationWorkspace(creator)).articles,
    ),
  ).not.toContain(marker);

  const kept = await rbacModuleSubjectApi.createPublicationWidget({
    ...scope,
    data: {
      ...widget,
      orderIndex: 1,
      description: rich("Kept continuation"),
      title: { en: "Kept" },
    },
  });
  const placementId = first.privateWidgets[0].placementId;
  const [unlinked] = await db
    .select({ id: Placement.websiteBuilderModuleWidgetId })
    .from(Placement)
    .where(eq(Placement.id, placementId));
  detachedWidgetIds.add(unlinked.id);
  const removal = {
    ...scope,
    data: {
      ...update,
      visibility: "private" as const,
      removedPlacementIds: [placementId],
    },
  };
  for (let attempt = 0; attempt < 2; attempt++) {
    const changed = await rbacModuleSubjectApi.updatePublication(removal);
    expect(changed.privateWidgets).toEqual(kept.privateWidgets.slice(1));
    expect(changed.privateFiles).toEqual(uploaded.privateFiles);
  }
  for (const url of [
    detail,
    await widgetUrl(kept.privateWidgets[1].placementId),
  ]) {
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
        await purgeFixture(subject.repository, id);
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
  const { profiles } = await rbacModuleSubjectApi.publicationWorkspace({
    host,
    id,
    options,
  });
  expect(profiles).toHaveLength(1);
  const context = await rbacModuleSubjectApi.publicationProducts({
    host,
    id,
    options,
    socialModuleProfileId: profiles[0].id,
  });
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
