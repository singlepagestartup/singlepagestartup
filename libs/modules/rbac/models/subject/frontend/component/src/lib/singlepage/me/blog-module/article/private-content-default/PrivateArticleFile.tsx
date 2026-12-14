import { Component as BlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/frontend/component";
import type { IModel as IBlogModuleArticlesToFileStorageModuleFiles } from "@sps/blog/relations/articles-to-file-storage-module-files/sdk/model";
import type { api } from "@sps/rbac/models/subject/sdk/client";
import { FilePreview } from "@sps/ui-adapter";

interface IProps {
  data: IBlogModuleArticlesToFileStorageModuleFiles;
  language: string;
  streamSrc: string;
  metadata: Awaited<ReturnType<typeof api.privateMediaMetadata>>;
  onDownload: (signal?: AbortSignal, maxBytes?: number) => Promise<Blob>;
}

export function PrivateArticleFile(props: IProps) {
  return (
    <BlogModuleArticlesToFileStorageModuleFiles
      isServer={false}
      dataSource="props"
      variant="private"
      data={props.data}
      language={props.language}
    >
      <FilePreview
        name={props.metadata.name}
        mimeType={props.metadata.mimeType}
        language={props.language}
        layout="rail"
        streamSrc={props.streamSrc}
        onDownload={props.onDownload}
      />
    </BlogModuleArticlesToFileStorageModuleFiles>
  );
}
