import { purgePrivateFileFixture } from "../purge-fixture";
import { Table as Wallet } from "@sps/billing/models/wallet/backend/repository/database";
import { Table as ArticleWidget } from "@sps/blog/relations/articles-to-website-builder-module-widgets/backend/repository/database";
import { Table as WidgetSlider } from "@sps/website-builder/relations/widgets-to-sliders/backend/repository/database";
import { Table as SliderSlide } from "@sps/website-builder/relations/sliders-to-slides/backend/repository/database";
import { publicationSliderPlacementVariant } from "@sps/blog/relations/articles-to-website-builder-module-widgets/sdk/model";
import { Table as Widget } from "@sps/website-builder/models/widget/backend/repository/database";
import { Table as Article } from "@sps/blog/models/article/backend/repository/database";
import { Table as FileRecord } from "@sps/file-storage/models/file/backend/repository/database";
import {
  type IModel as IFile,
  privatePublicationFileVariant,
  publicPublicationVideoVariant,
  publicPublicationDownloadVariant,
  publicPublicationImageVariant,
  route as fileStorageModuleFileRoute,
} from "@sps/file-storage/models/file/sdk/model";
import { factory } from "@sps/shared-frontend-server-api";
import { Table as SubjectFile } from "@sps/rbac/relations/subjects-to-file-storage-module-files/backend/repository/database";
import { Table as Order } from "@sps/ecommerce/models/order/backend/repository/database";
import { Table as Permission } from "@sps/rbac/models/permission/backend/repository/database";
import { Table as Action } from "@sps/rbac/models/action/backend/repository/database";
import { Table as SubjectProfile } from "@sps/rbac/relations/subjects-to-social-module-profiles/backend/repository/database";
import { Table as PublishedBy } from "@sps/social/relations/profiles-to-blog-module-articles/backend/repository/database";
import { Table as WidgetFile } from "@sps/website-builder/relations/widgets-to-file-storage-module-files/backend/repository/database";
import {
  publicationDivider,
  protectedFileContentPath,
} from "@sps/rbac/models/subject/sdk/model";
import { Table as Profile } from "@sps/social/models/profile/backend/repository/database";
import { undeterminedLanguageCode } from "@sps/shared-utils/localized-text";
import { configureSubjectRecordAccess } from "@sps/rbac/models/subject/backend/app/api/src/lib/bootstrap";
import { Table as Identity } from "@sps/rbac/models/identity/backend/repository/database";
import { Table as Subject } from "@sps/rbac/models/subject/backend/repository/database";
import { Table as SubjectIdentity } from "@sps/rbac/relations/subjects-to-identities/backend/repository/database";
import { Table as SubjectWallet } from "@sps/rbac/relations/subjects-to-billing-module-wallets/backend/repository/database";
import {
  consistencyContext,
  createAppAssembly,
  withConsistencyTransaction,
} from "@sps/shared-backend-api";
import { getDrizzle } from "@sps/shared-backend-database-config";
import {
  and,
  DrizzleQueryError,
  eq,
  gte,
  inArray,
  like,
  or,
  sql,
} from "drizzle-orm";
import { PostgresError } from "postgres";
import {
  cleanAccount,
  cleanPurchase,
  cleanWallet,
  purgeFixtureRecord,
} from "../browser-cleanup";

import { cleanConsultations } from "./consultation-cleanup";

interface IRun {
  consultations?: boolean;
  started: Date;
  guests: Set<string>;
  emails: Set<string>;
  registrationIds: Set<string>;
}

export async function cleanVisitors(run: IRun) {
  try {
    await removeVisitors(run);
  } catch (error) {
    // A final browser request can still be writing consistency generations.
    // Retry once only after PostgreSQL has rolled back the cleanup transaction.
    const cause = error instanceof DrizzleQueryError ? error.cause : error;
    if (!(cause instanceof PostgresError) || cause.code !== "40P01")
      throw error;
    await removeVisitors(run);
  }
}

// Only new guests observed in the test contexts are eligible, including after logout.
// An unexpected existing account must never be treated as a test fixture.
async function removeVisitors({
  started,
  guests,
  emails,
  registrationIds,
  consultations,
}: IRun) {
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const orders: string[] = [];
  const accounts: string[] = [];
  await withConsistencyTransaction(database, async () => {
    const db = consistencyContext.getStore()?.database;
    if (!db) throw new Error("Missing browser cleanup transaction");
    const visitors = await db
      .select({ id: Subject.id, createdAt: Subject.createdAt })
      .from(Subject)
      .where(inArray(Subject.id, [...guests]));
    for (const { id, createdAt } of visitors) {
      const identities = await db
        .select({ id: Identity.id, email: Identity.email })
        .from(SubjectIdentity)
        .innerJoin(Identity, eq(SubjectIdentity.identityId, Identity.id))
        .where(eq(SubjectIdentity.subjectId, id));
      if (
        createdAt < started ||
        identities.length > 1 ||
        identities.some((row) => !row.email || !emails.has(row.email))
      ) {
        throw new Error(
          "Refusing to remove a visitor outside this browser run",
        );
      }
      if (consultations) await cleanConsultations(id, started);
      const wallets = await db
        .select({ id: SubjectWallet.billingModuleWalletId })
        .from(SubjectWallet)
        .where(eq(SubjectWallet.subjectId, id));
      orders.push(...(await cleanPurchase(subjects, id)));
      accounts.push(...wallets.map((wallet) => wallet.id));
      for (const wallet of wallets) await cleanWallet(wallet.id);
      await cleanAccount(subjects, { id, identityId: identities[0]?.id });
    }
    // Consumed codes retain only a rate key, so match the exact challenges
    // issued to this run's generated accounts instead of searching by email.
    await db
      .delete(Action)
      .where(
        and(
          inArray(Action.id, [...registrationIds]),
          gte(Action.createdAt, started),
          eq(
            sql<string>`${Action.payload}->>'type'`,
            "password-registration-code",
          ),
        ),
      );
  });
  const leftovers = await Promise.all([
    database.$count(Subject, inArray(Subject.id, [...guests])),
    database.$count(Identity, inArray(Identity.email, [...emails])),
    database.$count(Order, inArray(Order.id, orders)),
    database.$count(Wallet, inArray(Wallet.id, accounts)),
    database.$count(Action, inArray(Action.id, [...registrationIds])),
  ]);
  if (leftovers.some((count) => count > 0)) {
    throw new Error(
      "Browser run left visitors, registration codes, identities, orders or wallets in the database",
    );
  }
}

// The avatar is public. Remove only this run's upload, never a shared default image.
export async function cleanAvatar(
  subjectId: string,
  name: string,
  api: string,
) {
  const database = getDrizzle({});
  if (
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(api) ||
    !process.env.RBAC_SECRET_KEY
  ) {
    throw new Error("Avatar cleanup requires the local browser API");
  }
  // The local storage provider resolves public/ from the API server's directory.
  const fileStorageModuleFileApi = factory<IFile>({
    host: api,
    route: fileStorageModuleFileRoute,
    options: {
      headers: { "X-RBAC-SECRET-KEY": process.env.RBAC_SECRET_KEY },
      redirect: "error",
    },
  });
  const uploaded = eq(
    sql<string>`${FileRecord.alt}->>${undeterminedLanguageCode}`,
    name,
  );
  const profiles = await database
    .select({ id: Profile.id })
    .from(SubjectProfile)
    .innerJoin(Profile, eq(Profile.id, SubjectProfile.socialModuleProfileId))
    .where(
      and(
        eq(SubjectProfile.subjectId, subjectId),
        eq(Profile.slug, `subject-${subjectId}`),
      ),
    );
  for (const { id } of profiles) {
    const files = await database
      .select({ id: FileRecord.id, deletedAt: FileRecord.deletedAt })
      .from(FileRecord)
      .where(
        and(
          eq(FileRecord.adminTitle, `Social Module Profile Avatar: ${id}`),
          uploaded,
        ),
      );
    for (const { id, deletedAt } of files) {
      const version =
        deletedAt ?? (await fileStorageModuleFileApi.delete({ id })).deletedAt;
      if (!version) throw new Error("Avatar cleanup requires a deleted File");
      await fileStorageModuleFileApi.destroy({
        id,
        deletedAt: version,
        confirm: true,
      });
    }
    await database
      .delete(Action)
      .where(
        and(
          eq(Action.variant, "profile-avatar-update"),
          eq(sql<string>`${Action.payload}->>'profileId'`, id),
        ),
      );
  }
  if (await database.$count(FileRecord, uploaded)) {
    throw new Error("The browser run left an avatar upload behind");
  }
}

export async function cleanPrivateFiles(
  subjects: ReturnType<typeof configureSubjectRecordAccess>,
  files: Pick<typeof FileRecord.$inferSelect, "id" | "variant">[],
) {
  if (!files.length) return;
  const paths = files.map((file) => protectedFileContentPath("me", file.id));
  for (const file of files) {
    await purgePrivateFileFixture(subjects.modules.fileStorage.file, file);
  }
  if (
    await getDrizzle({}).$count(Permission, inArray(Permission.path, paths))
  ) {
    throw new Error("Browser cleanup left permissions on a test file");
  }
}

// A failed upload can leave the introduction published. A successful cascade
// archives the file, so cleanup must find the original bytes in either state.
export async function cleanPublication(
  subjectId: string,
  title: string,
  name?: string,
  sections: string[] = [],
) {
  const database = getDrizzle({});
  const subjects = configureSubjectRecordAccess(createAppAssembly());
  const publications = subjects.authorPublications;
  const names = name ? [name, "inline-" + name] : [];
  const { profiles } = await publications.workspace({ subjectId });
  for (const { id: profileId } of profiles) {
    const scope = { subjectId, profileId };
    const { articles } = await publications.workspace(scope);
    for (const article of articles) {
      if (article.title.ru === title) {
        await publications.delete({ ...scope, articleId: article.id });
      }
    }
    // The author may already have removed the publication through the UI.
    // The workspace hides it, but ownership survives until physical cleanup.
    const removed = await database
      .select({ id: Article.id, deletedAt: Article.deletedAt })
      .from(PublishedBy)
      .innerJoin(Article, eq(PublishedBy.blogModuleArticleId, Article.id))
      .where(
        and(
          eq(PublishedBy.profileId, profileId),
          eq(Article.adminTitle, title),
        ),
      );
    for (const article of removed) {
      if (!article.deletedAt) throw new Error("Missing deleted publication");
      const slides = await database
        .select({
          widget: WidgetSlider.widgetId,
          slider: WidgetSlider.sliderId,
          slide: SliderSlide.slideId,
        })
        .from(ArticleWidget)
        .innerJoin(
          WidgetSlider,
          eq(WidgetSlider.widgetId, ArticleWidget.websiteBuilderModuleWidgetId),
        )
        .innerJoin(SliderSlide, eq(SliderSlide.sliderId, WidgetSlider.sliderId))
        .where(
          and(
            eq(ArticleWidget.articleId, article.id),
            eq(ArticleWidget.variant, publicationSliderPlacementVariant),
          ),
        );
      const media = await database
        .select({ id: FileRecord.id, deletedAt: FileRecord.deletedAt })
        .from(FileRecord)
        .where(
          or(
            and(
              eq(FileRecord.variant, publicPublicationDownloadVariant),
              like(
                FileRecord.slug,
                "publication-download-" + article.id + "-%",
              ),
            ),
            and(
              eq(FileRecord.variant, publicPublicationVideoVariant),
              like(FileRecord.slug, `publication-video-${article.id}-%`),
            ),
            and(
              eq(FileRecord.variant, publicPublicationImageVariant),
              like(FileRecord.slug, `publication-image-${article.id}-%`),
            ),
          ),
        );
      const widgets = await database
        .select({
          id: Widget.id,
          description: Widget.description,
          file: FileRecord.adminTitle,
        })
        .from(ArticleWidget)
        .innerJoin(
          Widget,
          eq(ArticleWidget.websiteBuilderModuleWidgetId, Widget.id),
        )
        .leftJoin(WidgetFile, eq(WidgetFile.widgetId, Widget.id))
        .leftJoin(
          FileRecord,
          eq(WidgetFile.fileStorageModuleFileId, FileRecord.id),
        )
        .where(eq(ArticleWidget.articleId, article.id));
      await withConsistencyTransaction(database, async () => {
        // A replaced cover has no active placement. Limit this cleanup assembly
        // to the media owned by this test article, including detached uploads.
        const files = subjects.modules.fileStorage.file;
        files.configurePublicationImageScope({
          ...subjects.repository.publicationImageScope(),
          condition: inArray(
            FileRecord.id,
            media.map(({ id }) => id),
          ),
        });
        for (const item of media) {
          item.deletedAt ??= (await files.delete({ id: item.id })).deletedAt;
        }
        await subjects.modules.blog.article.destroy({
          id: article.id,
          deletedAt: article.deletedAt!.toISOString(),
          confirm: true,
        });
        for (const kind of ["widget", "slider", "slide"] as const) {
          for (const id of new Set(slides.map((row) => row[kind]))) {
            await purgeFixtureRecord(subjects.modules.websiteBuilder[kind], id);
          }
        }
        for (const item of media) {
          if (!item.deletedAt)
            throw new Error("Expected an archived publication file");
          await files.destroy({
            id: item.id,
            deletedAt: item.deletedAt.toISOString(),
            confirm: true,
          });
        }
        // This author's uniquely named test article also has a photo and a divider.
        for (const widget of widgets) {
          if (
            (widget.file && names.includes(widget.file)) ||
            widget.description?.ru === publicationDivider ||
            sections.some((text) => widget.description?.ru?.includes(text))
          ) {
            await purgeFixtureRecord(
              subjects.modules.websiteBuilder.widget,
              widget.id,
            );
          }
        }
      });
    }
  }
  const files = await database
    .select({ id: FileRecord.id, variant: FileRecord.variant })
    .from(SubjectFile)
    .innerJoin(
      FileRecord,
      eq(SubjectFile.fileStorageModuleFileId, FileRecord.id),
    )
    .where(
      and(
        eq(SubjectFile.subjectId, subjectId),
        inArray(FileRecord.adminTitle, names),
        eq(FileRecord.variant, privatePublicationFileVariant),
      ),
    );
  await cleanPrivateFiles(subjects, files);
  if (
    (await database.$count(Article, eq(Article.adminTitle, title))) ||
    (await database.$count(FileRecord, inArray(FileRecord.adminTitle, names)))
  ) {
    throw new Error(
      "The browser run left a publication or its attachment behind",
    );
  }
}
