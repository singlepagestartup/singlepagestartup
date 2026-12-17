import type { Service as SourceService } from "@sps/knowledge/models/source/backend/app/api/src/lib/service";
import { getLocalizedAlternativeText } from "@sps/shared-utils/localized-text";
import { Service as MediaService } from "../media";
import { assembleContent, attachmentSnapshot, readUserContext } from "../utils";

type SourceFile = Awaited<ReturnType<SourceService["sourceFiles"]>>[number];
interface IMaterialInput {
  file: SourceFile["file"];
  relation: Pick<SourceFile["relation"], "variant">;
}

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
      const snapshot = attachmentSnapshot(files);
      const content = await this.prepare(sourceId, userContext, files);
      const saved = await this.props.source.saveAnalyzedContent({
        sourceId,
        expectedContentHash: reset.contentHash,
        fileSnapshot: snapshot,
        content,
      });
      if (!saved) continue;
      return saved;
    }
    throw new Error(
      "Conflict error. Knowledge material changed repeatedly during analysis. Retry with the current files and context.",
    );
  }

  async prepare(
    sourceId: string,
    userContext: string,
    files: IMaterialInput[],
  ) {
    const parts: string[] = [];
    for (const { file, relation } of files) {
      try {
        const privateMaterial = ["private-image", "private-material"].includes(
          relation.variant,
        )
          ? await this.props.source.readPrivateMaterial(sourceId, file.id)
          : undefined;
        const title =
          file.adminTitle ||
          getLocalizedAlternativeText(file.alt) ||
          "Материал";
        const description = await this.media.analyze(
          file,
          userContext,
          privateMaterial?.bytes,
        );
        parts.push(`### ${title}\n${description}`);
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
    const overview = materials
      ? await this.media.synthesize(materials, userContext)
      : "";
    return assembleContent(userContext, materials, overview);
  }
}
