/** Exercise the CLI modules against session-local copies of the connected SPS schema. */
import { dump } from "../../../../../src/db/dump";
import { applyRecords } from "../../../../../src/db/seed";
import {
  consistencyContext,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import {
  getDrizzle,
  getPostgresClient,
} from "@sps/shared-backend-database-config";
import { sql, getTableName, eq } from "drizzle-orm";
import { route as widgetRoute } from "@sps/website-builder/models/widget/sdk/model";
import { Table as Widget } from "@sps/website-builder/models/widget/backend/repository/database";
import { Table as HostWidget } from "@sps/host/models/widget/backend/repository/database";
import { Table as RbacWidget } from "@sps/rbac/models/widget/backend/repository/database";
import { Configuration as RbacWidgetConfiguration } from "@sps/rbac/models/widget/backend/app/api/src/lib/configuration";
import { Repository as RbacWidgetRepository } from "@sps/rbac/models/widget/backend/app/api/src/lib/repository";
import { Table as RbacPlacement } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { route as rbacPlacementRoute } from "@sps/rbac/relations/widgets-to-website-builder-module-widgets/sdk/model";
import { Table as External } from "@sps/host/relations/widgets-to-external-widgets/backend/repository/database";
import { Repository as ExternalRepository } from "@sps/host/relations/widgets-to-external-widgets/backend/app/api/src/lib/repository";
import { Configuration as ExternalConfiguration } from "@sps/host/relations/widgets-to-external-widgets/backend/app/api/src/lib/configuration";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { Table as Category } from "@sps/blog/models/category/backend/repository/database";
import { Configuration as CategoryConfiguration } from "@sps/blog/models/category/backend/app/api/src/lib/configuration";
import { Repository as CategoryRepository } from "@sps/blog/models/category/backend/app/api/src/lib/repository";
import { Table as CategoryArticle } from "@sps/blog/relations/categories-to-articles/backend/repository/database";
import { Configuration as CategoryArticleConfiguration } from "@sps/blog/relations/categories-to-articles/backend/app/api/src/lib/configuration";
import { Repository as CategoryArticleRepository } from "@sps/blog/relations/categories-to-articles/backend/app/api/src/lib/repository";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as Author } from "@sps/rbac/relations/subjects-to-blog-module-articles/backend/repository/database";
import { Configuration as LinkConfiguration } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/configuration";
import { Repository as LinkRepository } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/app/api/src/lib/repository";
import { Table as Link } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import assert from "node:assert/strict";
import { readFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { Table as Role } from "@sps/rbac/models/role/backend/repository/database";
import { Table as Grant } from "@sps/rbac/relations/roles-to-permissions/backend/repository/database";
import { randomUUID } from "node:crypto";

const directory = process.argv[2];
assert.ok(directory && process.env.NODE_ENV === "test");
const db = getDrizzle({});
const rollback = new Error("Rollback isolated import");
try {
  await withConsistencyTransaction(db, async () => {
    const tx = consistencyContext.getStore()!.database;
    const tables = await tx.execute(
      sql`SELECT table_name FROM information_schema.columns WHERE table_schema='public' AND column_name='deleted_at' ORDER BY table_name`,
    );
    assert.ok(tables.length >= 213);
    for (const { table_name } of tables) {
      const name = sql.identifier(table_name);
      await tx.execute(
        sql`CREATE TEMP TABLE ${name} (LIKE public.${name} INCLUDING ALL) ON COMMIT DROP`,
      );
    }
    for (const table of [
      Widget,
      Article,
      Category,
      CategoryArticle,
      Link,
      HostWidget,
      RbacWidget,
      RbacPlacement,
      Permission,
      Role,
      Grant,
      External,
      Subject,
      Author,
    ]) {
      const [mode] = await tx.execute(
        sql`select to_regclass(${getTableName(table)})<>to_regclass(${"public." + getTableName(table)}) as isolated`,
      );
      assert.equal(mode.isolated, true);
    }
    const slug = "issue603-" + randomUUID();
    const [article] = await tx.insert(Article).values({ slug }).returning();
    const [category] = await tx.insert(Category).values({ slug }).returning();
    const [assignment] = await tx
      .insert(CategoryArticle)
      .values({
        articleId: article.id,
        categoryId: category.id,
      })
      .returning();
    const [subject] = await tx.insert(Subject).values({ slug }).returning();
    const [author] = await tx
      .insert(Author)
      .values({
        subjectId: subject.id,
        blogModuleArticleId: article.id,
      })
      .returning();
    const [widget] = await tx
      .insert(Widget)
      .values({
        slug,
        variant: "content-protected-rich",
        description: { en: "private-test" },
      })
      .returning();
    const [link] = await tx
      .insert(Link)
      .values({
        articleId: article.id,
        websiteBuilderModuleWidgetId: widget.id,
        variant: "private",
      })
      .returning();
    const [container] = await tx
      .insert(HostWidget)
      .values({ slug })
      .returning();
    const [account] = await tx.insert(RbacWidget).values({ slug }).returning();
    const [content] = await tx
      .insert(RbacPlacement)
      .values({ widgetId: account.id, websiteBuilderModuleWidgetId: widget.id })
      .returning();
    const [permission] = await tx
      .insert(Permission)
      .values({ path: rbacPlacementRoute + "/" + content.id })
      .returning();
    const [accountPlacement] = await tx
      .insert(External)
      .values({
        widgetId: container.id,
        externalModule: "rbac",
        externalWidgetId: account.id,
      })
      .returning();
    const [placement] = await tx
      .insert(External)
      .values({
        widgetId: container.id,
        externalModule: "website-builder",
        externalWidgetId: widget.id,
      })
      .returning();
    const external = new ExternalRepository(new ExternalConfiguration());
    const [role] = await tx
      .insert(Role)
      .values({ slug, title: slug })
      .returning();
    const [grant] = await tx
      .insert(Grant)
      .values({ roleId: role.id, permissionId: permission.id })
      .returning();
    const trash = await tx
      .insert(Permission)
      .values([
        { method: "GET", path: widgetRoute + "/trash/" + widget.id },
        { method: "DELETE", path: widgetRoute + "/trash/" + widget.id },
        {
          method: "POST",
          path: widgetRoute + "/trash/" + widget.id + "/restore",
        },
      ])
      .returning();
    const trashGrants = await tx
      .insert(Grant)
      .values(trash.map(({ id }) => ({ roleId: role.id, permissionId: id })))
      .returning();
    const image = await dump(directory);
    const widgetJSON = JSON.parse(
      await readFile(
        join(directory, "website-builder.model.widget", widget.id + ".json"),
        "utf8",
      ),
    );
    assert.equal(widgetJSON.variant, widget.variant);
    assert.deepEqual(widgetJSON.description, widget.description);
    assert.equal(widgetJSON.deletedAt, null);

    assert.ok(Object.keys(image.entities).length > 0);
    assert.equal(Object.hasOwn(image.entities, "rbac.model.subject"), false);
    assert.equal(
      image.entities["rbac.relation.subjects-to-blog-module-articles"],
      1,
    );
    assert.equal(image.entities["analytic.model.widget"], 0);
    assert.equal(image.entities["website-builder.model.widget"], 1);
    assert.equal(
      image.entities[
        "blog.relation.articles-to-website-builder-module-widgets"
      ],
      1,
    );
    const configuration = new LinkConfiguration();
    delete configuration.repository.recordRoute;
    const links = new LinkRepository(configuration);
    const categoryConfig = new CategoryConfiguration();
    const assignmentConfig = new CategoryArticleConfiguration();
    delete categoryConfig.repository.recordRoute;
    delete assignmentConfig.repository.recordRoute;
    const categories = new CategoryRepository(categoryConfig);
    const assignments = new CategoryArticleRepository(assignmentConfig);
    const hiddenAssignment = await assignments.delete({ id: assignment.id });
    const hiddenCategory = await categories.delete({ id: category.id });
    const hidden = await links.delete({ id: link.id });
    await dump(directory + "-hidden");
    await categories.restore({
      id: category.id,
      deletedAt: hiddenCategory.deletedAt.toISOString(),
    });
    await assignments.restore({
      id: assignment.id,
      deletedAt: hiddenAssignment.deletedAt.toISOString(),
    });
    await links.restore({
      id: link.id,
      deletedAt: hidden.deletedAt.toISOString(),
    });
    await dump(directory + "-restored");
    await tx
      .delete(CategoryArticle)
      .where(eq(CategoryArticle.id, assignment.id));
    await tx.delete(Category).where(eq(Category.id, category.id));
    await tx.delete(Author).where(eq(Author.id, author.id));
    await tx.delete(Subject).where(eq(Subject.id, subject.id));
    await tx.delete(External).where(eq(External.id, placement.id));
    await tx.delete(External).where(eq(External.id, accountPlacement.id));
    for (const entry of trashGrants)
      await tx.delete(Grant).where(eq(Grant.id, entry.id));
    for (const entry of trash)
      await tx.delete(Permission).where(eq(Permission.id, entry.id));
    await tx.delete(Grant).where(eq(Grant.id, grant.id));
    await tx.delete(Role).where(eq(Role.id, role.id));
    await tx.delete(Permission).where(eq(Permission.id, permission.id));
    await tx.delete(RbacPlacement).where(eq(RbacPlacement.id, content.id));
    await tx.delete(RbacWidget).where(eq(RbacWidget.id, account.id));
    await tx.delete(HostWidget).where(eq(HostWidget.id, container.id));
    await tx.delete(Link).where(eq(Link.id, link.id));
    await tx.delete(Widget).where(eq(Widget.id, widget.id));
    await tx.delete(Article).where(eq(Article.id, article.id));
    const [target] = await tx
      .insert(Widget)
      .values({ slug, updatedAt: new Date(0) })
      .returning();
    assert.notEqual(widget.id, target.id);
    // The enabled authorship link requires a local Subject. A failed transfer
    // must not import that disabled model or leave earlier writes in place.
    await assert.rejects(
      withConsistencyTransaction(tx, () => applyRecords(directory)),
      /Missing endpoint .*subjectId/,
    );
    assert.deepEqual(await tx.select().from(Widget), [target]);
    for (const table of [
      Article,
      Category,
      CategoryArticle,
      Link,
      HostWidget,
      RbacWidget,
      RbacPlacement,
      Permission,
      Role,
      Grant,
      External,
      Subject,
      Author,
    ]) {
      assert.deepEqual(await tx.select().from(table), []);
    }
    const [localSubject] = await tx
      .insert(Subject)
      .values({
        id: subject.id,
        slug: slug + "-local",
      })
      .returning();
    // A missing role assignment must not turn a restricted permission public.
    const assignmentFile = join(
      directory,
      "rbac.relation.roles-to-permissions",
      grant.id + ".json",
    );
    await rename(assignmentFile, assignmentFile + ".removed");
    await assert.rejects(
      withConsistencyTransaction(tx, () => applyRecords(directory)),
      /permission audience changed/,
    );
    assert.deepEqual(await tx.select().from(Permission), []);
    assert.deepEqual(await tx.select().from(Widget), [target]);
    await rename(assignmentFile + ".removed", assignmentFile);
    for (let i = 0; i < 2; ++i) {
      const totals = await applyRecords(directory);
      assert.equal(totals.rows, 20);
      assert.deepEqual(
        new Set(await tx.select().from(Grant)),
        new Set([grant, ...trashGrants]),
      );
      assert.deepEqual(
        new Set(await tx.select().from(Permission)),
        new Set([
          permission,
          ...trash.map((entry) => ({
            ...entry,
            path: entry.path.replace(widget.id, target.id),
          })),
        ]),
      );
      assert.deepEqual(await tx.select().from(RbacPlacement), [
        { ...content, websiteBuilderModuleWidgetId: target.id },
      ]);
      assert.deepEqual(await tx.select().from(Subject), [localSubject]);
      assert.deepEqual(await tx.select().from(Author), [author]);
      assert.equal(totals.remapped, 1);
      assert.equal(totals.entities, Object.keys(image.entities).length);
      const [row] = await tx.select().from(Widget);
      assert.equal(row.variant, "content-protected-rich");
      assert.equal(row.description.en, "private-test");
      const rows = await tx.select().from(Link);
      assert.equal(rows.length, 1);
      assert.equal(rows[0].websiteBuilderModuleWidgetId, target.id);
      assert.equal(rows[0].variant, "private");
    }
    // A Host placement chooses its second endpoint by module and has no SQL FK.
    const mapped = await external.findFirstByField("id", placement.id);
    assert.ok(mapped);
    assert.equal(mapped.externalWidgetId, target.id);
    const accountLink = await external.findFirstByField(
      "id",
      accountPlacement.id,
    );
    assert.equal(accountLink?.externalWidgetId, account.id);
    await tx
      .update(Widget)
      .set({ deletedAt: new Date() })
      .where(eq(Widget.id, target.id));
    assert.equal(await external.count(), 1);
    assert.equal(
      (await external.findFirstByField("id", accountPlacement.id))
        ?.externalWidgetId,
      account.id,
    );
    assert.equal(await external.findFirstByField("id", mapped.id), undefined);
    assert.equal(await external.count({ params: { deleted: "only" } }), 0);
    await tx
      .update(Widget)
      .set({ deletedAt: null })
      .where(eq(Widget.id, target.id));
    assert.equal(await external.count(), 2);
    // An older retry must never reopen a link. The newer restore may do so.
    for (const [suffix, expected] of [
      ["-hidden", 0],
      ["", 0],
      ["-restored", 1],
    ] as const) {
      const summary = await applyRecords(directory + suffix);
      assert.equal(summary.deleted, 3 * (1 - expected));
      for (const [repository, id] of [
        [links, link.id],
        [categories, category.id],
        [assignments, assignment.id],
      ] as const) {
        assert.equal(await repository.count(), expected);
        assert.equal(
          await repository.count({ params: { deleted: "only" } }),
          1 - expected,
        );
        const row = await repository.findFirstByField(
          "id",
          id,
          expected ? undefined : "only",
        );
        assert.equal(row.id, id);
        assert.equal(Boolean(row.deletedAt), !expected);
      }
    }
    // The Host link has no SQL foreign key. Destroy must not leave the
    // next JSON dump pointing to a missing widget.
    const accountConfig = new RbacWidgetConfiguration();
    delete accountConfig.repository.recordRoute;
    const accounts = new RbacWidgetRepository(accountConfig);
    const removedWidget = await accounts.delete({ id: account.id });
    const version = {
      id: account.id,
      deletedAt: removedWidget.deletedAt.toISOString(),
    };
    await assert.rejects(
      accounts.destroy({ ...version, confirm: true }),
      /Conflict error.*dependent links/,
    );
    assert.equal(await external.count(), 1);
    await accounts.restore(version);
    assert.equal(await external.count(), 2);
    console.log(
      JSON.stringify({
        tables: tables.length,
        entities: Object.keys(image.entities).length,
        widgetId: target.id,
        sourceId: widget.id,
      }),
    );
    throw rollback;
  });
  throw new Error("Missing rollback");
} catch (error) {
  if (error !== rollback) throw error;
} finally {
  await getPostgresClient().end();
}
process.exit(0);
