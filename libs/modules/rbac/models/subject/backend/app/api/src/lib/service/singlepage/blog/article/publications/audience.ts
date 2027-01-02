import { isDeepStrictEqual } from "node:util";
import type { IModel as IArticle } from "@sps/blog/models/article/sdk/model";
import { route as placementRoute } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { route as filePlacementRoute } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import {
  route as fileRoute,
  publicationContentPath,
} from "@sps/file-storage/models/file/sdk/model";
import { protectedFileContentPath } from "@sps/rbac/models/subject/sdk/model";
import { route as widgetOwnerRoute } from "@sps/social/relations/profiles-to-website-builder-module-widgets/sdk/model";
import {
  route as widgetRoute,
  publicationMaterialFileIds,
} from "@sps/website-builder/models/widget/sdk/model";
import type {
  Service as Publications,
  IArticleScope,
  TArticleChanges,
} from "./index";
import { articleUnavailable, linkedProductIds } from "./utils";

interface IAudience {
  placements: Awaited<
    ReturnType<
      Publications["blog"]["articlesToWebsiteBuilderModuleWidgets"]["publicationPlacements"]
    >
  >;
  owners: Map<string, string>;
  reads: Map<string, string[]>;
  streams: Map<string, string[]>;
  restricted: boolean;
}

/** An article lock covers both snapshots. Only change exact reads derived from this author's exclusive graph. */
export class Service {
  constructor(protected readonly publications: Publications) {}

  private async snapshot(
    scope: IArticleScope,
    article: IArticle,
    hidden: boolean,
    previous: boolean,
  ): Promise<IAudience> {
    const { blog, subject } = this.publications;
    const service = blog.articlesToWebsiteBuilderModuleWidgets;
    const [placements, files, links] = await Promise.all([
      this.publications.managedPlacements(article.id),
      this.publications.files(scope.subjectId, article.id),
      this.publications.accessProducts(article.id),
    ]);
    const owners = await this.publications.assertOwnedWidgets(
      scope.profileId,
      placements,
      true,
    );
    const products = linkedProductIds(links);
    const roles =
      hidden || !products.length
        ? []
        : previous
          ? await subject.authorPublicationProducts.revocationRoles(products)
          : [
              ...(
                await this.publications.requireRoles(scope, products)
              ).values(),
            ];
    const owner = await subject.protectedContent.personalRoleId(
      scope.subjectId,
    );
    const privateRoles = [...new Set([owner, ...roles])].sort();
    const reads = new Map<string, string[]>();
    const streams = new Map<string, string[]>();
    const used = new Map<string, boolean>();
    let restricted = products.length > 0;
    for (const placement of placements) {
      const widgetId = placement.websiteBuilderModuleWidgetId;
      const ownerId = owners.get(widgetId);
      if (
        !ownerId ||
        !(await service.isExclusivePlacement(widgetId, {
          route: widgetOwnerRoute,
          id: ownerId,
        }))
      )
        throw new Error("Conflict error. Article Widget is shared");
      const closed = placement.variant === "private";
      restricted ||= closed;
      const audience = closed || hidden ? privateRoles : [];
      reads.set(placementRoute + "/" + placement.id, audience);
      reads.set(widgetRoute + "/" + widgetId, audience);
      const widgets = subject.modules.websiteBuilder.widget;
      const material = await widgets.publicationMaterial(widgetId);
      if (!material) continue;
      for (const path of await widgets.publicationRecordPaths(widgetId))
        reads.set(path, audience);
      for (const id of publicationMaterialFileIds(material)) {
        if (used.has(id) && used.get(id) !== closed)
          throw new Error(
            "Conflict error. Upload a separate file for a different widget audience",
          );
        used.set(id, closed);
      }
    }
    for (const { file, placement } of files) {
      const standalone = placement.variant === "private" && !used.has(file.id);
      restricted ||= standalone;
      const open = !hidden && used.get(file.id) === false;
      if (open && placement.variant === "private")
        throw new Error(
          "Conflict error. A standalone attachment cannot be opened through a widget",
        );
      // A pending upload or discarded widget file must not become a purchase benefit.
      const recipients =
        standalone || used.get(file.id) === true ? privateRoles : [owner];
      const audience = open ? [] : recipients;
      reads.set(filePlacementRoute + "/" + placement.id, audience);
      reads.set(fileRoute + "/" + file.id, audience);
      if (open) reads.set(publicationContentPath(file.id), []);
      streams.set(file.id, recipients);
      used.delete(file.id);
    }
    if (used.size) return articleUnavailable();
    return { placements, owners, reads, streams, restricted };
  }

  async current(
    scope: IArticleScope,
    article: IArticle,
    unchangedWidgetId?: string,
  ) {
    const state = await this.snapshot(
      scope,
      article,
      article.variant === "hidden",
      true,
    );
    const expected = new Map(state.reads);
    for (const [id, roles] of state.streams)
      expected.set(protectedFileContentPath("me", id), roles);
    const grants = this.publications.subject.protectedContent;
    const { permissions, links } = await grants.grants(
      [...expected.keys()],
      ["GET", "HEAD"],
    );
    const byId = new Map<string, Set<string>>();
    for (const link of links) {
      const roles = byId.get(link.permissionId) ?? new Set<string>();
      roles.add(link.roleId);
      byId.set(link.permissionId, roles);
    }
    const seen = new Set<string>();
    for (const row of permissions) {
      const roles = expected.get(row.path);
      const key = row.method + " " + row.path;
      const assigned = byId.get(row.id) ?? new Set<string>();
      // Extra grants on the untouched root do not entitle anyone to new material.
      const unchangedRoot =
        unchangedWidgetId &&
        row.path === widgetRoute + "/" + unchangedWidgetId &&
        roles?.length &&
        roles.every((id) => assigned.has(id));
      if (
        !roles ||
        seen.has(key) ||
        (!unchangedRoot && !isDeepStrictEqual(assigned, new Set(roles)))
      )
        throw new Error(
          "Conflict error. Publication role does not match the existing grants",
        );
      seen.add(key);
    }
    for (const path of expected.keys()) {
      if (
        !seen.has("GET " + path) ||
        state.reads.has(path) === seen.has("HEAD " + path)
      )
        throw new Error(
          "Conflict error. Publication role does not match the existing grants",
        );
    }
    return state;
  }

  async changeStatus(
    scope: IArticleScope,
    article: IArticle,
    hidden: boolean,
    changes: TArticleChanges,
  ) {
    const state = await this.current(scope, article);
    await this.publications.setDraftAccess(scope.subjectId, article.id, hidden);
    return this.apply(scope, article, state, hidden, changes);
  }

  async apply(
    scope: IArticleScope,
    article: IArticle,
    before: IAudience,
    hidden = article.variant === "hidden",
    changes: TArticleChanges = {},
  ) {
    const after = await this.snapshot(scope, article, hidden, false);
    const grants = this.publications.subject.protectedContent;
    const obsolete = [...before.reads.keys()].filter(
      (path) => !after.reads.has(path),
    );
    if (obsolete.length) await grants.removeRecordPermissions(obsolete);
    const groups = new Map<string, { roles: string[]; paths: string[] }>();
    for (const [path, roles] of after.reads) {
      const old = before.reads.get(path);
      if (isDeepStrictEqual(old, roles)) continue;
      if (old)
        for (const id of old)
          if (!roles.includes(id))
            await grants.setRole(path, ["GET"], id, false);
      const key = roles.join(",");
      const group = groups.get(key) ?? { roles, paths: [] };
      group.paths.push(path);
      groups.set(key, group);
    }
    for (const { roles, paths } of groups.values())
      await grants.issueRecordPermissions(paths, roles);
    for (const [fileId, roles] of after.streams) {
      const old = before.streams.get(fileId) ?? [];
      const path = protectedFileContentPath("me", fileId);
      for (const role of old)
        if (!roles.includes(role))
          await grants.setRole(path, ["GET", "HEAD"], role, false);
      for (const role of roles)
        if (!old.includes(role))
          await grants.setRole(path, ["GET", "HEAD"], role, true);
    }
    const metadata = { ...(changes.metadata ?? article.metadata) };
    if (hidden)
      metadata.publicationVisibility = after.restricted ? "private" : "public";
    else delete metadata.publicationVisibility;
    return this.publications.save(scope, {
      ...changes,
      metadata,
      variant: hidden
        ? "hidden"
        : after.restricted
          ? "publication-with-private-content"
          : "default",
    });
  }
}
