import { randomUUID } from "node:crypto";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Provider as KvProvider } from "@sps/providers-kv";
import {
  blogArticlePrivateWidgetsPath,
  protectedFileContentPath,
  type IPublicationCreateInput,
} from "@sps/rbac/models/subject/sdk/model";
import {
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
  resetPostgresClient,
} from "@sps/shared-backend-database-config";
import { KV_PROVIDER } from "@sps/shared-utils";
import { publicationProductVariant } from "@sps/social/relations/profiles-to-ecommerce-module-products/sdk/model";
import { createService } from "../../../../bootstrap";

afterAll(async () => {
  await getPostgresClient().end();
  resetPostgresClient();
  const kv = new KvProvider({ type: KV_PROVIDER }).client;
  if (kv.client && "disconnect" in kv.client) kv.client.disconnect();
});

function doc(text: string) {
  return JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
}

it("grants both audiences access to an article's body and files and revokes each grant on that article", async () => {
  const subject = createService(createAppAssembly());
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

  async function account(name: string) {
    const actor = await subject.create({ data: { variant: "default" } });
    const identity = await subject.module.identity.create({
      data: { account: `${randomUUID()}@example.test`, provider: "email" },
    });
    await subject.module.subjectsToIdentities.create({
      data: { subjectId: actor.id, identityId: identity.id },
    });
    const profile = await social.profile.create({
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
    const profileProduct =
      await social.profilesToEcommerceModuleProducts.create({
        data: {
          profileId: scope.profileId,
          ecommerceModuleProductId: item.id,
          variant: publicationProductVariant,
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
    await roles.module.rolesToEcommerceModuleProducts.create({
      data: {
        roleId: role.id,
        ecommerceModuleProductId: item.id,
        variant: type === "one_off" ? "permanent" : "default",
      },
    });
    return {
      productId: item.id,
      roleId: role.id,
      profileProductId: profileProduct.id,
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
        const author = await account("Author");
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
        const buyerA = await account("Buyer A");
        const buyerB = await account("Buyer B");
        const unrelated = await account("Unrelated role");
        const firstProduct = await product(author);
        const nextProduct = await product(author, "subscription");
        const foreignProduct = await product(second);
        for (const [reader, audience] of [
          [buyerA, firstProduct],
          [buyerB, nextProduct],
          [unrelated, foreignProduct],
        ] as const) {
          await subject.module.subjectsToRoles.create({
            data: { subjectId: reader.subjectId, roleId: audience.roleId },
          });
        }
        const input: Omit<IPublicationCreateInput, "requestId"> = {
          title: { en: "A series" },
          description: { en: doc("Open introduction") },
          visibility: "private",
          productId: firstProduct.productId,
        };
        const publications = subject.authorPublications;
        const first = await publications.create(author, {
          ...input,
          productId: undefined,
          productIds: [firstProduct.productId, nextProduct.productId],
          requestId: randomUUID(),
        });
        expect(first.productId).toBeNull();
        expect(first.productIds).toEqual(
          [firstProduct.productId, nextProduct.productId].sort(),
        );
        const peer = await publications.create(author, {
          ...input,
          requestId: randomUUID(),
        });
        articleIds.push(first.id, peer.id);
        const edit = { ...author, articleId: first.id };
        const editPeer = { ...author, articleId: peer.id };
        const widget = {
          orderIndex: 0,
          title: { en: "Continuation" },
          description: { en: doc("Protected text") },
        };
        await publications.widget(edit, widget);
        await publications.widget(editPeer, widget);
        await publications.file(edit, {
          file: new File(["hidden bytes"], "test.txt"),
          orderIndex: 0,
        });
        const [{ id: fileId }, { id: secondFileId }] = (
          await publications.file(edit, {
            file: new File(["second file"], "second.txt"),
            orderIndex: 1,
          })
        ).privateFiles;
        fileIds.push(fileId, secondFileId);
        const paths = [
          blogArticlePrivateWidgetsPath(first.id),
          protectedFileContentPath("me", fileId),
          protectedFileContentPath("me", secondFileId),
        ];
        expect(await privateFiles.findById({ id: fileId })).toBeFalsy();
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
            publications.file(edit, {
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
        const afterFailure = await publications.workspace(edit);
        expect(afterFailure.article?.privateFiles.map(({ id }) => id)).toEqual([
          fileId,
          secondFileId,
        ]);

        const readText = (articleId: string, subjectId: string) =>
          subject.blogArticlePrivateWidgets.read(articleId, subjectId);
        for (const { subjectId } of [buyerA, buyerB]) {
          expect((await readText(first.id, subjectId)).widgets).toHaveLength(1);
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
        expect((await readText(peer.id, buyerB.subjectId)).locked).toBe(true);
        expect(
          (await readText(first.id, author.subjectId)).widgets,
        ).toHaveLength(1);
        expect(
          await (await range(author.subjectId, fileId, false)).text(),
        ).toBe("hidden");

        await subject.protectedContent.setRole(
          blogArticlePrivateWidgetsPath(first.id),
          ["GET"],
          foreignProduct.roleId,
          true,
        );
        await subject.protectedContent.setRole(
          protectedFileContentPath("me", fileId),
          ["GET", "HEAD"],
          foreignProduct.roleId,
          true,
        );
        expect((await readText(first.id, unrelated.subjectId)).locked).toBe(
          true,
        );
        await expect(range(unrelated.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );
        expect(
          await subject.protectedContent.hasGrant(
            unrelated.subjectId,
            paths[0],
            "GET",
            true,
            [],
          ),
        ).toBe(false);
        await expect(
          publications.update(edit, {
            ...input,
            productId: undefined,
            productIds: [firstProduct.productId, foreignProduct.productId],
          }),
        ).rejects.toThrow("Publication product is unavailable");
        await expect(
          publications.update({ ...second, articleId: first.id }, input),
        ).rejects.toThrow("Publication is unavailable");

        const roleAssignments = roles.module.rolesToEcommerceModuleProducts;
        const sharedRole = await roleAssignments.create({
          data: {
            roleId: nextProduct.roleId,
            ecommerceModuleProductId: foreignProduct.productId,
            variant: "default",
          },
        });
        expect((await readText(first.id, buyerB.subjectId)).locked).toBe(true);
        await expect(range(buyerB.subjectId, secondFileId)).rejects.toThrow(
          "File not found",
        );
        expect((await readText(first.id, buyerA.subjectId)).locked).toBe(false);
        expect(await (await range(buyerA.subjectId, secondFileId)).text()).toBe(
          "second",
        );
        await roleAssignments.delete({ id: sharedRole.id });

        const keepSubscription = {
          ...input,
          productId: undefined,
          productIds: [nextProduct.productId],
        };
        const { links: secondFileGrants } =
          await subject.protectedContent.grants([paths[2]], ["GET"]);
        const [conditional] = secondFileGrants.filter(
          ({ roleId }) => roleId === firstProduct.roleId,
        );
        const rolePermissions = roles.module.rolesToPermissions;
        await rolePermissions.update({
          id: conditional.id,
          data: { condition: "active-subscription" },
        });
        await expect(range(buyerA.subjectId, secondFileId)).rejects.toThrow(
          "File not found",
        );
        await expect(
          publications.update(edit, keepSubscription),
        ).rejects.toThrow("Conditional access must be managed in RBAC");
        expect((await readText(first.id, buyerA.subjectId)).locked).toBe(false);
        expect(await (await range(buyerA.subjectId, fileId)).text()).toBe(
          "hidden",
        );
        await rolePermissions.update({
          id: conditional.id,
          data: { condition: null },
        });
        await publications.update(edit, keepSubscription);
        const { links } = await subject.protectedContent.grants(paths, [
          "GET",
          "HEAD",
        ]);
        expect(links.map(({ roleId }) => roleId).sort()).toEqual(
          [
            ...Array.from({ length: 5 }, () => nextProduct.roleId),
            ...Array.from({ length: 3 }, () => foreignProduct.roleId),
          ].sort(),
        );
        expect((await readText(first.id, buyerA.subjectId)).locked).toBe(true);
        expect(
          (await readText(peer.id, buyerA.subjectId)).widgets,
        ).toHaveLength(1);
        expect(
          (await readText(first.id, buyerB.subjectId)).widgets,
        ).toHaveLength(1);
        const response = await range(buyerB.subjectId, fileId);
        expect(response.status).toBe(206);
        expect(await response.text()).toBe("hidden");
        await expect(range(buyerA.subjectId, fileId)).rejects.toThrow(
          "File not found",
        );
        await expect(range(buyerA.subjectId, secondFileId)).rejects.toThrow(
          "File not found",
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
        await expect(range(unrelated.subjectId, legacy.id)).rejects.toThrow(
          "File not found",
        );
        await expect(publications.workspace({ ...edit })).rejects.toThrow(
          "file ownership changed",
        );
        await blog.articlesToFileStorageModuleFiles.delete({
          id: placement.id,
        });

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
        expect((await readText(first.id, buyerB.subjectId)).locked).toBe(true);

        await social.profilesToEcommerceModuleProducts.delete({
          id: nextProduct.profileProductId,
        });
        const detached = await publications.update(edit, {
          ...input,
          productId: undefined,
          productIds: [],
        });
        expect(detached.productId).toBeNull();
        expect(detached.productIds).toEqual([]);
        const removed = await subject.protectedContent.grants(paths, [
          "GET",
          "HEAD",
        ]);
        expect(removed.links.map((link) => link.roleId)).toEqual(
          Array(3).fill(foreignProduct.roleId),
        );
        expect((await readText(first.id, unrelated.subjectId)).locked).toBe(
          true,
        );
        await social.profilesToEcommerceModuleProducts.create({
          data: {
            profileId: author.profileId,
            ecommerceModuleProductId: nextProduct.productId,
            variant: publicationProductVariant,
          },
        });
        expect((await readText(first.id, buyerB.subjectId)).locked).toBe(true);
        await publications.update(edit, {
          ...input,
          productId: nextProduct.productId,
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
        expect((await readText(first.id, buyerB.subjectId)).locked).toBe(false);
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
        for (const reader of [author, buyerB, unrelated]) {
          expect((await readText(first.id, reader.subjectId)).locked).toBe(
            true,
          );
        }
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
