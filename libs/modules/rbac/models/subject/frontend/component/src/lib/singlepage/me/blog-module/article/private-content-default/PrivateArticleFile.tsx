import { Component as BlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component";
import { type IModel as IBlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type { IModel as IFileStorageModuleFile } from "@sps/file-storage/models/file/sdk/model";
import { FilePreview } from "@sps/ui-adapter";

interface IProps {
  inline?: boolean;
  data: IBlogModuleArticlesToFileStorageModuleFiles;
  language: string;
  publicSrc?: string;
  streamSrc?: string;
  metadata: Pick<IFileStorageModuleFile, "id" | "adminTitle" | "mimeType">;
  onDownload: (signal?: AbortSignal, maxBytes?: number) => Promise<Blob>;
}

export function PrivateArticleFile(props: IProps) {
  const download = props.data.variant === "publication-private-download";
  return (
    <BlogModuleArticlesToFileStorageModuleFiles
      isServer={false}
      dataSource="props"
      variant="private"
      data={props.data}
      language={props.language}
    >
      <div
        data-module="file-storage"
        data-model="file"
        data-id={props.metadata.id}
        data-variant="private"
        className="contents"
      >
        <FilePreview
          name={props.metadata.adminTitle}
          mimeType={props.metadata.mimeType}
          language={props.language}
          availability={download ? "download-only" : undefined}
          layout={download ? "row" : props.inline ? "inline" : "rail"}
          src={props.publicSrc}
          streamSrc={props.streamSrc}
          videoPlaybackOnly={!props.publicSrc && !download}
          onDownload={
            props.publicSrc && !download ? undefined : props.onDownload
          }
        />
      </div>
    </BlogModuleArticlesToFileStorageModuleFiles>
  );
}
