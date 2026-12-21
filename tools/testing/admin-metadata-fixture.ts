import { randomUUID } from "node:crypto";
import { signJwt } from "@sps/backend-utils";
import { api as blogModuleArticleApi } from "@sps/blog/models/article/sdk/server";
import { api as ecommerceModuleProductApi } from "@sps/ecommerce/models/product/sdk/server";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";
import { internationalization } from "@sps/shared-configuration";
import { api as hostModulePageApi } from "@sps/host/models/page/sdk/server";
import { api as hostModuleMetadataApi } from "@sps/host/models/metadata/sdk/server";
import { api as hostModulePagesToMetadataApi } from "@sps/host/relations/pages-to-metadata/sdk/server";
import { api as socialModuleProfileApi } from "@sps/social/models/profile/sdk/server";
import { api as socialModuleSkillApi } from "@sps/social/models/skill/sdk/server";
import { api as socialModuleProfilesToSkillsApi } from "@sps/social/relations/profiles-to-skills/sdk/server";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import {
  API_SERVICE_URL,
  RBAC_JWT_SECRET,
  RBAC_SECRET_KEY,
} from "@sps/shared-utils";
import { cleanAccount } from "./browser-cleanup";

function by(column: string, value: string) {
  return { filters: { and: [{ column, method: "eq" as const, value }] } };
}

function requireRecords<T extends { id: string }[]>(records: T | undefined): T {
  if (!Array.isArray(records)) {
    throw new Error(
      "Expected a complete collection response for the test fixture",
    );
  }
  return records;
}

export async function createAdminMetadataFixture(apiOrigin: string) {
  if (
    API_SERVICE_URL !== apiOrigin ||
    !["127.0.0.1", "localhost"].includes(new URL(apiOrigin).hostname) ||
    !["127.0.0.1", "localhost"].includes(process.env.DATABASE_HOST ?? "") ||
    !RBAC_SECRET_KEY ||
    !RBAC_JWT_SECRET
  ) {
    throw new Error(
      "Admin metadata fixtures require the connected local API and development database",
    );
  }
  const options = { headers: { "X-RBAC-SECRET-KEY": RBAC_SECRET_KEY } };
  const suffix = randomUUID();
  const slug = `bdd-admin-metadata-${suffix}`;
  const ids = {
    article: "",
    product: "",
    profile: "",
    page: "",
    dynamicPage: "",
    skills: [] as string[],
  };
  const title = { ru: `Статья BDD ${suffix}`, en: `BDD article ${suffix}` };
  const subtitle = { ru: `Описание ${suffix}`, en: `Description ${suffix}` };
  const pageTitle = { ru: `Страница BDD ${suffix}`, en: `BDD page ${suffix}` };
  const profileTitle = `BDD profile ${suffix}`;
  const skillTitles = [0, 1].map(
    (_, index) => `BDD skill ${index + 1} ${suffix}`,
  );
  const articleSlug = `${slug}-article`;
  const roundtripSlug = `${slug}-roundtrip`;
  const pagePath = `/${slug}-page`;
  const articlePath = `/${slug}-blog/${articleSlug}`;
  const genericMetadata = {
    social: { image: "https://example.test/cover.png" },
    seo: {
      title: { ru: "Legacy metadata value", en: "Legacy metadata value" },
    },
  };
  const cleanupRecords = [
    [fileStorageModuleFileApi, "slug", `${slug}-file`],
    [socialModuleSkillApi, "slug", `${slug}-skill-0`],
    [socialModuleSkillApi, "slug", `${slug}-skill-1`],
    [socialModuleProfileApi, "slug", `${slug}-profile`],
    [ecommerceModuleProductApi, "slug", `${slug}-product`],
    [blogModuleArticleApi, "slug", articleSlug],
    [blogModuleArticleApi, "slug", roundtripSlug],
    [hostModuleMetadataApi, "author", `${slug}-static`],
    [hostModuleMetadataApi, "author", `${slug}-dynamic`],
    [hostModulePageApi, "slug", `${slug}-page`],
    [hostModulePageApi, "slug", `${slug}-dynamic`],
  ] as const;
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const { identity, role, subjectsToIdentities, subjectsToRoles } =
    subjects.module;
  const account = await withConsistencyTransaction(database, async () => {
    const [adminRole] = await role.find({ params: by("slug", "admin") });
    if (!adminRole) throw new Error("The demo administrator role is required");
    const subject = await subjects.create({
      data: { name: `${slug}@example.test` },
    });
    const credentials = await identity.preparePasswordRegistration({
      password: randomUUID() + "Aa3!",
    });
    const signIn = await identity.createVerifiedPasswordIdentity({
      email: `${slug}@example.test`,
      ...credentials,
    });
    await subjectsToIdentities.create({
      data: { subjectId: subject.id, identityId: signIn.id },
    });
    await subjectsToRoles.create({
      data: { subjectId: subject.id, roleId: adminRole.id },
    });
    return { id: subject.id, identityId: signIn.id };
  });
  async function cleanup() {
    const failures: unknown[] = [];
    async function remove(action: () => Promise<unknown>) {
      try {
        await action();
      } catch (error) {
        failures.push(error);
      }
    }
    if (ids.profile)
      await remove(async () => {
        const links = requireRecords(
          await socialModuleProfilesToSkillsApi.find({
            params: by("profileId", ids.profile),
            options,
          }),
        );
        for (const link of links)
          await socialModuleProfilesToSkillsApi.delete({
            id: link.id,
            options,
          });
        const remaining = requireRecords(
          await socialModuleProfilesToSkillsApi.find({
            params: by("profileId", ids.profile),
            options,
          }),
        );
        if (remaining.length) throw new Error("Test skill relations remain");
      });
    for (const pageId of [ids.page, ids.dynamicPage].filter(Boolean)) {
      await remove(async () => {
        const params = by("pageId", pageId);
        for (const link of requireRecords(
          await hostModulePagesToMetadataApi.find({
            params,
            options,
          }),
        )) {
          await hostModulePagesToMetadataApi.delete({ id: link.id, options });
        }
        if (
          requireRecords(
            await hostModulePagesToMetadataApi.find({ params, options }),
          ).length
        ) {
          throw new Error("Test Metadata links remain");
        }
      });
    }
    for (const [sdk, column, value] of [...cleanupRecords].reverse()) {
      await remove(async () => {
        const records = requireRecords(
          await sdk.find({ params: by(column, value), options }),
        );
        for (const record of records)
          await sdk.delete({ id: record.id, options });
        if (
          requireRecords(await sdk.find({ params: by(column, value), options }))
            .length
        ) {
          throw new Error(`Test record ${value} remains`);
        }
      });
    }
    await remove(async () => {
      await withConsistencyTransaction(database, () =>
        cleanAccount(subjects, account),
      );
      if (await subjects.findById({ id: account.id }))
        throw new Error("Test administrator remains");
    });
    if (failures.length)
      throw new AggregateError(
        failures,
        "Admin metadata fixture cleanup failed",
      );
  }
  try {
    const adminJwt = await signJwt(
      { subjectId: account.id, type: "access", lifetimeInSeconds: 1800 },
      RBAC_JWT_SECRET,
    );
    ids.article = (
      await blogModuleArticleApi.create({
        data: {
          slug: articleSlug,
          adminTitle: title.en,
          title,
          subtitle,
          metadata: genericMetadata,
        },
        params: { publicRead: true },
        options,
      })
    ).id;
    ids.product = (
      await ecommerceModuleProductApi.create({
        data: {
          slug: `${slug}-product`,
          adminTitle: `BDD product ${suffix}`,
          title: { ru: "Тестовый товар", en: "BDD product" },
          metadata: genericMetadata,
        },
        params: { publicRead: false },
        options,
      })
    ).id;
    ids.profile = (
      await socialModuleProfileApi.create({
        data: {
          slug: `${slug}-profile`,
          adminTitle: profileTitle,
          title: { ru: profileTitle, en: profileTitle },
          metadata: genericMetadata,
        },
        params: { publicRead: false },
        options,
      })
    ).id;
    for (const [index, skillTitle] of skillTitles.entries()) {
      const skill = await socialModuleSkillApi.create({
        data: {
          slug: `${slug}-skill-${index}`,
          title: skillTitle,
          adminTitle: skillTitle,
        },
        params: { publicRead: false },
        options,
      });
      ids.skills.push(skill.id);
    }
    ids.page = (
      await hostModulePageApi.create({
        data: {
          slug: `${slug}-page`,
          url: pagePath,
          title: pageTitle.en,
          metadata: { seo: { title: pageTitle, description: subtitle } },
        },
        params: { publicRead: true },
        options,
      })
    ).id;
    ids.dynamicPage = (
      await hostModulePageApi.create({
        data: {
          slug: `${slug}-dynamic`,
          url: `/${slug}-blog/[blog.articles.slug]`,
          title: "BDD dynamic page",
        },
        params: { publicRead: true },
        options,
      })
    ).id;
    const metadata = await hostModuleMetadataApi.create({
      data: {
        author: `${slug}-static`,
        title: "[host.pages.metadata.seo.title]",
        description: "[host.pages.metadata.seo.description]",
      },
      params: { publicRead: true },
      options,
    });
    const dynamicMetadata = await hostModuleMetadataApi.create({
      data: {
        author: `${slug}-dynamic`,
        title: "[blog.articles.title] — BDD",
        description: "[blog.articles.subtitle]",
        opengraphTitle: "[blog.articles.title] — BDD",
        twitterTitle: "[blog.articles.title] — BDD",
      },
      params: { publicRead: true },
      options,
    });
    await hostModulePagesToMetadataApi.create({
      data: { pageId: ids.page, metadataId: metadata.id },
      params: { publicRead: true },
      options,
    });
    await hostModulePagesToMetadataApi.create({
      data: {
        pageId: ids.dynamicPage,
        metadataId: dynamicMetadata.id,
      },
      params: { publicRead: true },
      options,
    });
    return {
      ids,
      adminJwt,
      title,
      subtitle,
      pageTitle,
      profileTitle,
      skillTitles,
      roundtripSlug,
      genericMetadata,
      articlePath,
      pagePath,
      defaultLanguage: internationalization.defaultLanguage.code,
      async createSeoFile() {
        const png = Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jD1sAAAAASUVORK5CYII=",
          "base64",
        );
        return fileStorageModuleFileApi.create({
          data: {
            slug: `${slug}-file`,
            adminTitle: `${slug}-file`,
            file: new File([png], `${slug}.png`, { type: "image/png" }),
            alt: { en: "Original image text", ru: "Исходное описание" },
          },
          params: { publicRead: true },
          options,
        });
      },
      async readSeoFile(id: string) {
        return fileStorageModuleFileApi.findById({ id, options });
      },
      async roundtrip() {
        const [record] = requireRecords(
          await blogModuleArticleApi.find({
            params: by("slug", roundtripSlug),
            options,
          }),
        );
        return record;
      },
      async skillLinks() {
        return requireRecords(
          await socialModuleProfilesToSkillsApi.find({
            params: by("profileId", ids.profile),
            options,
          }),
        );
      },
      cleanup,
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}
