import {
  fileContentPath,
  route as fileRoute,
} from "@sps/file-storage/models/file/sdk/model";
import { UUID_VALUE_REGEX } from "@sps/shared-utils";
import { getHttpErrorType } from "@sps/backend-utils";
import {
  recordRouteFor,
  withConsistencyTransaction,
  type IService,
} from "@sps/shared-backend-api";

import type { SubjectServiceDependencies } from "./index";

export interface IRecordCollection {
  service?: Pick<IService<Record<string, unknown>>, "repository" | "find">;
  legacyPublicLists?: boolean;
}

export class Service {
  constructor(
    protected readonly subject: SubjectServiceDependencies<
      | "repository"
      | "recordAccess"
      | "protectedContent"
      | "authorArticles"
      | "articleGrants"
      | "blogModuleArticlePrivateFiles"
    >,
  ) {}

  async execute(collections: IRecordCollection[], apply = false) {
    const rollback = new Error("Dry run");
    let result!: Awaited<ReturnType<typeof this.convert>>;
    try {
      await withConsistencyTransaction(this.subject.repository.db, async () => {
        result = await this.convert(collections);
        if (!apply) {
          throw rollback;
        }
      });
    } catch (error) {
      if (error !== rollback) {
        throw error;
      }
    }
    return { apply, ...result };
  }

  protected async convert(collections: IRecordCollection[]) {
    const { permission } = this.subject.module.role.module;
    const { blog, fileStorage } = this.subject.modules;
    const http = await permission.find({
      params: {
        filters: { and: [{ column: "type", method: "eq", value: "HTTP" }] },
      },
    });
    const permissions = http.filter((row) => row.method === "GET");
    const covered = new Set(permissions.map((row) => row.path));
    const resources = collections.flatMap(({ service, legacyPublicLists }) => {
      const config = service?.repository?.configuration?.repository;
      const route = recordRouteFor(config);
      if (!service || !config || !route) {
        return [];
      }
      const masks = permissions.filter(
        (row) =>
          row.path.startsWith(route + "/") &&
          /^(?::uuid|\[[^/]+\]|\*)$/.test(row.path.slice(route.length + 1)),
      );
      return [{ service, config, route, legacyPublicLists, masks }];
    });
    // Only a template we can retire in this transaction marks a first conversion.
    const firstConversion = resources.some(({ masks }) => masks.length > 0);
    const widgetOwners = collections.some(
      ({ service }) => service === blog.articlesToWebsiteBuilderModuleWidgets,
    )
      ? await this.subject.authorArticles.migrateWidgetOwners()
      : { assigned: 0, unresolved: [], details: [] };
    const result = {
      widgetOwners,
      fileContentGrants: 0,
      collections: resources.length,
      restrictedRecords: 0,
      addedLists: 0,
      masks: 0,
      retired: 0,
      publicRecords: 0,
      placements: 0,
      files: 0,
    };
    if (collections.some(({ service }) => service === fileStorage.file)) {
      const prefix = fileRoute + "/";
      const suffix = "/publication-content";
      for (const row of permissions) {
        if (!row.path.startsWith(prefix) || !row.path.endsWith(suffix))
          continue;
        const id = row.path.slice(prefix.length, -suffix.length);
        if (!UUID_VALUE_REGEX.test(id)) continue;
        const path = fileContentPath(id);
        // Keep the Permission ID and its role links. Archived grants also count.
        if ((await permission.storedReads([path])).length)
          throw new Error(
            "Conflict error. Existing content permission for " + path,
          );
        if (!(await permission.update({ id: row.id, data: { path } })))
          throw new Error("Conflict error. Missing permission " + row.id);
        result.fileContentGrants++;
      }
    }
    let migrateArticles = false;
    for (const {
      service,
      config,
      route,
      legacyPublicLists,
      masks,
    } of resources) {
      const missingDetails =
        firstConversion &&
        !permissions.some(
          (row) =>
            row.path.startsWith(route + "/") && !row.path.endsWith("/count"),
        );
      const initializeLists =
        missingDetails && legacyPublicLists && !covered.has(route);
      const listOnly =
        missingDetails &&
        config.recordRoute &&
        (legacyPublicLists || config.seed.type === "relation") &&
        covered.has(route);
      if (!masks.length && !initializeLists && !listOnly) {
        continue;
      }
      if (initializeLists) {
        const paths = [route, route + "/count"].filter(
          (path) => !covered.has(path),
        );
        await this.subject.protectedContent.issueRecordPermissions(paths);
        result.addedLists += paths.length;
      }
      if (
        service === blog.articlesToWebsiteBuilderModuleWidgets ||
        service === blog.articlesToFileStorageModuleFiles
      ) {
        migrateArticles = true;
      }
      const { links } = await this.subject.protectedContent.grants(
        listOnly ? [route] : masks.map((row) => row.path),
        ["GET"],
      );
      if (masks.length > 1 || (links.length && config.recordRoute)) {
        throw new Error("Ambiguous creation policy for " + route);
      }
      if (config.recordRoute || links.length) {
        let rows: Record<string, unknown>[];
        if (service === fileStorage.file) {
          rows = await fileStorage.file.publicMetadata({});
        } else {
          rows = await service.find({});
        }
        const paths = rows
          .filter((row) =>
            this.subject.recordAccess.canGrantPublicRead(route, row),
          )
          .map((row) => {
            if (typeof row.id !== "string") {
              throw new Error("Missing record ID for " + route);
            }
            return route + "/" + row.id;
          })
          .filter((path) => !covered.has(path));
        const roles = links.map((link) => link.roleId);
        for (let offset = 0; offset < paths.length; offset += 500) {
          await this.subject.protectedContent.issueRecordPermissions(
            paths.slice(offset, offset + 500),
            roles,
          );
        }
        if (roles.length) {
          result.restrictedRecords += paths.length;
        } else {
          result.publicRecords += paths.length;
        }
      }
      for (const mask of masks) {
        await permission.delete({ id: mask.id });
        result.masks++;
      }
    }
    if (migrateArticles) {
      const counts = await this.convertArticles();
      result.placements = counts.placements;
      result.files = counts.files;
    }
    for (const row of http) {
      if (
        /^\/api\/rbac\/subjects\/(?:me\/blog-module\/articles\/[^/]+\/private-files|(?:me\/)?blog-module\/articles\/[^/]+\/private-widgets|website-builder-module\/protected-widgets(?:\/[^/]+)?)$/.test(
          row.path,
        )
      ) {
        await permission.delete({ id: row.id });
        result.retired++;
      }
    }
    return result;
  }

  protected async convertArticles() {
    const { subject } = this;
    const { blog } = subject.modules;
    const owners = await subject.module.subjectsToBlogModuleArticles.find({
      params: {
        filters: {
          and: [
            {
              column: "variant",
              method: "eq",
              value: "publication",
            },
          ],
        },
      },
    });
    if (
      new Set(owners.map((row) => row.blogModuleArticleId)).size !==
      owners.length
    ) {
      throw new Error("Ambiguous article owner");
    }
    const result = { placements: 0, files: 0 };
    for (const { subjectId, blogModuleArticleId: articleId } of owners) {
      const widgets =
        await blog.articlesToWebsiteBuilderModuleWidgets.privatePlacements(
          articleId,
        );
      const files =
        await blog.articlesToFileStorageModuleFiles.privatePlacements(
          articleId,
        );
      if (!widgets.length && !files.length) {
        continue;
      }
      const articles = subject.authorArticles;
      const owner = await articles.articleOwner(articleId);
      const article = await blog.article.findById({ id: articleId });
      if (
        !owner ||
        owner.subjectId !== subjectId ||
        !article ||
        !articles.isAuthorArticle(article) ||
        !(await articles.ownedProfiles(owner.subjectId, owner.profileId)).length
      ) {
        continue;
      }
      const managed: typeof widgets = [];
      for (const placement of widgets) {
        try {
          await articles.assertOwnedWidgets(owner.profileId, [placement], true);
          managed.push(placement);
        } catch (error) {
          if (![404, 409].includes(getHttpErrorType(error).status)) {
            throw error;
          }
        }
      }
      try {
        await articles.files(subjectId, articleId);
      } catch (error) {
        if (getHttpErrorType(error).status !== 409) {
          throw error;
        }
        continue;
      }
      if (!managed.length && !files.length) {
        continue;
      }
      const roles = await articles.privateWidgetProductRoles(articleId);
      const ownerRole =
        await subject.protectedContent.personalRoleId(subjectId);
      roles.add(ownerRole);
      await subject.articleGrants.setPlacementRoles(managed, roles, true);
      for (const file of files) {
        for (const role of roles) {
          await subject.blogModuleArticlePrivateFiles.setRole(
            articleId,
            file.fileStorageModuleFileId,
            role,
            true,
          );
        }
      }
      result.placements += managed.length;
      result.files += files.length;
    }
    return result;
  }
}
