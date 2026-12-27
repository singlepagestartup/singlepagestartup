import { cn } from "@sps/shared-frontend-client-utils";
import { publicPublicationImagePath } from "@sps/file-storage/models/file/sdk/model";
import { NEXT_PUBLIC_API_SERVICE_URL } from "@sps/shared-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const src = publicPublicationImagePath(props.data.id);
  if (src !== `/public${props.data.file}`) return null;
  return (
    <img
      data-module="file-storage"
      data-model="file"
      data-id={props.data.id}
      data-variant={props.variant}
      src={`${NEXT_PUBLIC_API_SERVICE_URL}${src}`}
      alt={props.data.alt?.[props.language] ?? ""}
      width={props.data.width ?? undefined}
      height={props.data.height ?? undefined}
      loading="lazy"
      draggable={false}
      className={cn(
        "m-0 size-full object-contain",
        props.data.className,
        props.className,
      )}
    />
  );
}
