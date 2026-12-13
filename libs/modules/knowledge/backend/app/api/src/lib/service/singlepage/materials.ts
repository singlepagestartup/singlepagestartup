import type { Service as SourceService } from "@sps/knowledge/models/source/backend/app/api/src/lib/service";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { Service as MediaService } from "../media";
import { assembleContent, readUserContext } from "../utils";

export interface MaterialServiceProps {
  source: SourceService;
  media?: MediaService;
}

export class Service {
  private media: MediaService;
  constructor(private props: MaterialServiceProps) {
    this.media =
      props.media ||
      new MediaService({
        readFile: (file) => props.source.readFileBytes(file),
      });
  }

  async rebuild(sourceId: string) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const source = await this.props.source.findSourceById(sourceId);
      if (!source) return;
      const userContext = readUserContext(source.content);
      const reset = await this.props.source.invalidateFileContent(
        sourceId,
        userContext,
        source.contentHash,
      );
      if (!reset) continue;
      const files = await this.props.source.sourceFiles(sourceId);
      const snapshot = this.fileSnapshot(files);
      const parts: string[] = [];
      for (const { file, relation } of files) {
        try {
          const privateMaterial = [
            "private-image",
            "private-material",
          ].includes(relation.variant)
            ? await this.props.source.readPrivateMaterial(sourceId, file.id)
            : undefined;
          const title =
            file.adminTitle ||
            getLocalizedAlternativeText(file.alt) ||
            "Материал";
          parts.push(
            `### ${title}\n${await this.media.analyze(file, userContext, privateMaterial?.bytes)}`,
          );
        } catch (error) {
          if (
            this.props.media &&
            error instanceof Error &&
            /^(Permission|Conflict|Validation) error\./.test(error.message)
          ) {
            throw error;
          }
          throw new Error(
            `Knowledge file analysis failed for ${file.adminTitle || file.id}: ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
      const materials = parts.join("\n\n");
      let overview;
      if (materials) {
        overview = await this.media.synthesize(materials, userContext);
      } else {
        overview = "";
      }
      const saved = await this.props.source.saveAnalyzedContent({
        sourceId,
        expectedContentHash: reset.contentHash,
        fileSnapshot: snapshot,
        content: assembleContent(userContext, materials, overview),
      });
      if (!saved) continue;
      return saved;
    }
    throw new Error(
      "Conflict error. Knowledge material changed repeatedly during analysis. Retry with the current files and context.",
    );
  }

  private fileSnapshot(
    files: Awaited<ReturnType<SourceService["sourceFiles"]>>,
  ) {
    return JSON.stringify(
      files.map(({ relation, file }) => [
        relation.id,
        relation.fileStorageModuleFileId,
        relation.orderIndex,
        file.updatedAt,
      ]),
    );
  }
}
