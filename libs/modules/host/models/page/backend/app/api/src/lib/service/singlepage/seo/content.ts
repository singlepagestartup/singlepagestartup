import type {
  IResolvedPage,
  ISeoCoverSource,
} from "@sps/host/models/page/sdk/model";
import type { ISeoImage } from "@sps/host/models/metadata/sdk/model";
import { api as pagesToFileStorageModuleFilesApi } from "@sps/host/relations/pages-to-file-storage-module-files/sdk/server";
import { api as fileStorageModuleFileApi } from "@sps/file-storage/models/file/sdk/server";

import {
  NEXT_PUBLIC_API_SERVICE_URL,
  MetadataMaskError,
  metadataPathValue,
  type IMetadataReference,
} from "@sps/shared-utils";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import {
  authorRouteParam,
  type Service as RoutingService,
  type IRouteRecord,
} from "@sps/host/models/page/backend/app/api/src/lib/service/singlepage/routing";
import { absoluteHttpUrl, decodeRouteValue, plainText } from "./utils";

export function fileImage(
  file: IRouteRecord,
  language: string,
): ISeoImage | undefined {
  if (
    typeof file.file !== "string" ||
    file.file.startsWith("private:") ||
    file.privateDigest ||
    file.variant === "publication-protected" ||
    file.variant === "protected" ||
    typeof file.mimeType !== "string" ||
    !file.mimeType.startsWith("image/")
  )
    return;
  const url = absoluteHttpUrl(
    file.file.startsWith("/") ? "/public" + file.file : file.file,
    NEXT_PUBLIC_API_SERVICE_URL.replace(/\/$/, "") + "/public/",
  );
  if (!url) return;
  const alt = getLocalizedAlternativeText(file.alt, language);
  return {
    url,
    ...(typeof file.width === "number" && file.width > 0
      ? { width: file.width }
      : {}),
    ...(typeof file.height === "number" && file.height > 0
      ? { height: file.height }
      : {}),
    ...(alt !== undefined ? { alt } : {}),
  };
}

export interface IPageCover {
  image: ISeoImage;
  source: ISeoCoverSource;
}

/** Read the Page's own cover through the same guest SDK scope as public SEO. */
export async function pageCover(
  pageId: string,
  language: string,
): Promise<IPageCover | undefined> {
  const options = {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  } as const;
  const links = await pagesToFileStorageModuleFilesApi
    .find({
      options,
      params: {
        filters: {
          and: [
            { column: "pageId", method: "eq", value: pageId },
            { column: "variant", method: "eq", value: "cover" },
          ],
        },
        orderBy: {
          and: [
            { column: "orderIndex", method: "asc" },
            { column: "id", method: "asc" },
          ],
        },
      },
    })
    .catch((error: unknown) => {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        [401, 403].includes(Number(error.status))
      ) {
        return [];
      }
      throw error;
    });
  if (!links) {
    throw new Error("Page cover links are unavailable");
  }
  for (const link of links) {
    try {
      // An exact ID collection read tracks the File dependency even when
      // guest scope currently hides the record. The SDK hydrates readable
      // detail records and omits denied ones from metadata-only collections.
      const files = await fileStorageModuleFileApi.find({
        params: {
          filters: {
            and: [
              {
                column: "id",
                method: "eq",
                value: link.fileStorageModuleFileId,
              },
            ],
          },
        },
        options,
      });
      if (!files) {
        throw new Error("Page cover file response is unavailable");
      }
      const file = files.find(
        (record) => record.id === link.fileStorageModuleFileId,
      );
      if (!file) {
        continue;
      }
      const image = fileImage(file, language);
      if (image) {
        return {
          image,
          source: { kind: "page", fileId: file.id, relationId: link.id },
        };
      }
    } catch (error) {
      if (
        error &&
        typeof error === "object" &&
        "status" in error &&
        [401, 403, 404].includes(Number(error.status))
      ) {
        continue;
      }
      throw error;
    }
  }
  return undefined;
}

/** Values are read only when referenced by the selected Page's Metadata masks. */
export function createMetadataContext(
  page: IResolvedPage,
  language: string,
  routing: RoutingService,
  routeRecords?: ReadonlyMap<string, IRouteRecord>,
) {
  const roots = new Map<string, Promise<IRouteRecord | undefined>>();
  const reads = new Map<string, Promise<IRouteRecord[]>>();
  const images = new Map<string, ISeoImage>();
  const authorId = routing.usesPublicAuthorRoute(page)
    ? decodeRouteValue(page.routeParams?.[authorRouteParam] ?? "")
    : undefined;
  const authorSource = "social.profiles";
  let publicAuthor: ReturnType<RoutingService["publicAuthor"]> | undefined;
  function readPublicAuthor() {
    return (publicAuthor ??= authorId
      ? routing.publicAuthor(authorId)
      : Promise.resolve(null));
  }
  roots.set("host.pages", Promise.resolve(page as unknown as IRouteRecord));
  async function read(
    name: string,
    column: string,
    value: string,
    many = false,
  ) {
    const key = name + ":" + column + ":" + value + ":" + many;
    if (!reads.has(key))
      reads.set(
        key,
        (async () => {
          try {
            if (authorId && name === authorSource) {
              if (many || column !== "id") {
                throw new MetadataMaskError(
                  "Unavailable public author metadata source",
                );
              }
              const author = await (value === authorId
                ? readPublicAuthor()
                : routing.publicAuthor(value));
              return author ? [{ ...author }] : [];
            }
            if (many) {
              const records = await routing.all(name, {
                filters: { and: [{ column, method: "eq", value }] },
              });
              return records;
            }
            const record = await routing.resolve(name, column, value);
            return record;
          } catch (error) {
            if (
              error &&
              typeof error === "object" &&
              "status" in error &&
              [401, 403, 404].includes(Number(error.status))
            )
              throw new MetadataMaskError(
                "Unavailable public metadata source: " + name,
              );
            throw error;
          }
        })(),
      );
    return reads.get(key)!;
  }
  async function root(name: string) {
    if (roots.has(name)) return roots.get(name);
    const key = Object.keys(page.routeParams || {}).find(
      (key) => key.startsWith(name + ".") && !key.includes(":"),
    );
    if (!key) throw new MetadataMaskError("No route context for " + name);
    const resolved = routeRecords?.get(key);
    if (resolved) {
      return resolved;
    }
    const field = key.slice(name.length + 1);
    const value = decodeRouteValue(page.routeParams[key]!);
    const promise = read(name, field, value).then((records) => {
      if (records.length !== 1)
        throw new MetadataMaskError(
          "Metadata reference must select one record",
        );
      return records[0];
    });
    roots.set(name, promise);
    return promise;
  }
  async function traverse(
    source: string,
    records: IRouteRecord[],
    chain: string[],
  ) {
    let current = source;
    for (const name of chain) {
      let relation: ReturnType<RoutingService["relation"]>;
      try {
        relation = routing.relation(name, current);
      } catch {
        throw new MetadataMaskError(
          "Unavailable or ambiguous relation: " + name,
        );
      }
      const linked: IRouteRecord[] = [];
      for (const record of records) {
        for (const link of await read(
          name,
          relation.sourceKey,
          record.id,
          true,
        )) {
          // Inline media and private attachments are never article covers.
          if (
            current === "blog.articles" &&
            name === "blog.articles-to-file-storage-module-files" &&
            link.variant !== "default"
          )
            continue;
          const id = link[relation.targetKey];
          if (typeof id === "string")
            linked.push(...(await read(relation.target, "id", id)));
        }
      }
      records = [
        ...new Map(linked.map((record) => [record.id, record])).values(),
      ];
      current = relation.target;
    }
    return { source: current, records };
  }
  return {
    async resolve(reference: IMetadataReference) {
      if (authorId && reference.source === authorSource) {
        const author = await readPublicAuthor();
        if (
          reference.relations.length === 1 &&
          reference.relations[0] ===
            "social.profiles-to-file-storage-module-files" &&
          reference.target === "file-storage.files" &&
          reference.path.length === 1 &&
          reference.path[0] === "file"
        ) {
          const image = author?.avatar
            ? fileImage({ ...author.avatar }, language)
            : undefined;
          if (image) images.set(image.url, image);
          return image?.url;
        }
        if (reference.relations.length) {
          throw new MetadataMaskError(
            "Unavailable public author metadata relation",
          );
        }
        const value = metadataPathValue(author, reference.path, language);
        return typeof value === "string" ? plainText(value) : value;
      }
      const entity = await root(reference.source);
      if (!entity)
        throw new MetadataMaskError("No route context for " + reference.source);
      const { source, records } = await traverse(
        reference.source,
        [entity],
        reference.relations,
      );
      if (source !== reference.target || records.length > 1)
        throw new MetadataMaskError(
          "Metadata reference must select one matching record",
        );
      if (!records.length) return undefined;
      if (reference.path[0] === "file") {
        const image = fileImage(records[0], language);
        if (image) images.set(image.url, image);
        return image?.url;
      }
      if (
        source === "blog.articles" &&
        reference.path.length === 1 &&
        ["title", "subtitle"].includes(reference.path[0])
      ) {
        const field = reference.path[0] === "title" ? "title" : "description";
        const article = records[0];
        const text = (path: string[], locale: string) => {
          const value = metadataPathValue(article, path, locale);
          return typeof value === "string" ? plainText(value) : undefined;
        };
        const seoPath = ["metadata", "seo", field];
        const local = text(seoPath, language) || text(reference.path, language);
        // The article reader uses English when there is no translated heading.
        // Never mix an English teaser into a translated article with an empty subtitle.
        if (local || language === "en" || text(["title"], language))
          return local;
        if (!text(["title"], "en")) return undefined;
        return text(seoPath, "en") || text(reference.path, "en");
      }
      const value = metadataPathValue(records[0], reference.path, language);
      return typeof value === "string" ? plainText(value) : value;
    },
    resolvedImage(url: string) {
      return images.get(url);
    },
    async metadataImage(entity: IRouteRecord) {
      const { records } = await traverse(
        "host.metadata",
        [entity],
        ["host.metadata-to-file-storage-module-files"],
      );
      return records.map((record) => fileImage(record, language)).find(Boolean);
    },
    setMetadata(entity: IRouteRecord) {
      roots.set("host.metadata", Promise.resolve(entity));
    },
  };
}
