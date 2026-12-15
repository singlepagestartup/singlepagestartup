import "../../env";
import {
  defaultAppAssembly,
  clearHttpResponseCache,
} from "@sps/shared-backend-api";
import { app as rbac } from "@sps/rbac/backend/app/api";
import { createService } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { publicationArticleOwnerVariant } from "@sps/rbac/relations/subjects-to-blog-module-articles/sdk/model";

const apply = process.argv[2] === "--apply";
if (process.argv.length > 3 || (!apply && process.argv.length > 2))
  throw new Error("Usage: bun src/db/record-permissions.ts [--apply]");
rbac.configureRecordAccess();
const subject = createService(defaultAppAssembly);
const { permission } = subject.module.role.module;
const { blog, websiteBuilder, fileStorage } = subject.modules;
const rollback = new Error("Dry run");
const result = {
  apply,
  collections: 0,
  masks: 0,
  retired: 0,
  publicRecords: 0,
  placements: 0,
  files: 0,
};

try {
  await subject.repository.inTransaction(async () => {
    const permissions = await permission.find({
      params: {
        filters: {
          and: [
            { column: "type", method: "eq", value: "HTTP" },
            { column: "method", method: "eq", value: "GET" },
          ],
        },
      },
    });
    const covered = new Set(permissions.map((p) => p.path));
    for (const service of [
      ...Object.values(blog),
      ...Object.values(websiteBuilder),
      fileStorage.file,
    ]) {
      const route = service.repository.configuration?.repository.recordRoute;
      if (!route) continue;
      result.collections++;
      // A template is a one-time migration marker. Once removed, reruns never recreate revoked rights.
      const masks = permissions.filter(
        (p) =>
          p.path.startsWith(route + "/") &&
          /^(?::uuid|\[[^/]+\]|\*)$/.test(p.path.slice(route.length + 1)),
      );
      if (!masks.length) continue;
      const { links } = await subject.protectedContent.grants(
        masks.map((p) => p.path),
        ["GET"],
      );
      if (links.length)
        throw new Error(
          "Role-bound template requires explicit review: " + route,
        );
      const rows =
        service === fileStorage.file
          ? await fileStorage.file.publicMetadata({})
          : await service.find({});
      const paths = rows
        .filter((row) => permission.startsPublic(row))
        .map((row) => route + "/" + row.id)
        .filter((path) => !covered.has(path));
      for (let offset = 0; offset < paths.length; offset += 500)
        await subject.repository.issueRecordPermissions(
          paths.slice(offset, offset + 500),
        );
      result.publicRecords += paths.length;
      result.masks += masks.length;
      for (const mask of masks) await permission.delete({ id: mask.id });
    }
    if (result.masks) {
      const owners = await subject.module.subjectsToBlogModuleArticles.find({
        params: {
          filters: {
            and: [
              {
                column: "variant",
                method: "eq",
                value: publicationArticleOwnerVariant,
              },
            ],
          },
        },
      });
      for (const owner of owners) {
        const articleId = owner.blogModuleArticleId;
        if (
          owners.filter((row) => row.blogModuleArticleId === articleId)
            .length !== 1
        )
          throw new Error("Ambiguous publication owner");
        const widgets =
          await blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
            articleId,
          );
        const files =
          await blog.articlesToFileStorageModuleFiles.privatePlacements(
            articleId,
          );
        if (!widgets.length && !files.length) continue;
        const roles =
          await subject.authorPublications.privateWidgetProductRoles(articleId);
        roles.add(
          await subject.protectedContent.personalRoleId(owner.subjectId),
        );
        await subject.publicationGrants.setPlacementRoles(widgets, roles, true);
        for (const file of files)
          for (const role of roles)
            await subject.blogArticlePrivateFiles.setRole(
              file.fileStorageModuleFileId,
              role,
              true,
            );
        result.placements += widgets.length;
        result.files += files.length;
      }
    }
    for (const row of await permission.find({
      params: {
        filters: { and: [{ column: "type", method: "eq", value: "HTTP" }] },
      },
    })) {
      if (
        !/^\/api\/rbac\/subjects\/(?:(?:me\/)?blog-module\/articles\/[^/]+\/private-widgets|website-builder-module\/protected-widgets(?:\/[^/]+)?)$/.test(
          row.path,
        )
      )
        continue;
      await permission.delete({ id: row.id });
      result.retired++;
    }
    if (!apply) throw rollback;
  });
} catch (error) {
  if (error !== rollback) throw error;
}
if (apply && (result.masks || result.retired)) await clearHttpResponseCache();
console.log(JSON.stringify(result));
process.exit(0);
