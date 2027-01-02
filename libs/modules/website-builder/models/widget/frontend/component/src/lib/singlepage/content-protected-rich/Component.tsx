import { TipTap } from "@sps/shared-ui-shadcn";
import { cn } from "@sps/shared-frontend-client-utils";
import { MaterialView } from "./ClientComponent";
import {
  variant,
  type IComponentPropsExtended,
  type IPublicationSectionProps,
} from "./interface";

export function Component(props: IComponentPropsExtended) {
  const { language, className, media } = props;
  const preview = props.dataSource === "draft";
  const data = preview ? props.draft : props.data;
  const locale =
    [language, "en", "ru"].find((code) => data.description?.[code]) ??
    [language, "en", "ru"].find((code) => data.title?.[code]) ??
    language;
  return (
    <PublicationSection
      language={language}
      id={preview ? undefined : props.data.id}
      preview={preview}
      title={data.title?.[locale]}
      subtitle={data.subtitle?.[locale]}
      description={data.description?.[locale]}
      className={cn(preview ? undefined : props.data.className, className)}
      material={preview ? props.draft.material : props.material}
      media={media}
    />
  );
}

/** The live reader and an unpublished draft share layout, typography and controls. */
export function PublicationSection(props: IPublicationSectionProps) {
  if (!props.title && !props.description && !props.material && !props.subtitle)
    return null;
  const material = props.material ? (
    <MaterialView
      language={props.language}
      material={props.material}
      subtitle={props.subtitle}
      media={props.media}
      preview={props.preview}
    />
  ) : null;
  return (
    <section
      {...(props.id && {
        "data-module": "website-builder",
        "data-model": "widget",
        "data-id": props.id,
        "data-variant": variant,
      })}
      className={cn(
        "@container min-w-0 space-y-5 break-words [overflow-wrap:anywhere]",
        props.className,
      )}
    >
      {props.title && (
        <h2 className="text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
          {props.title}
        </h2>
      )}
      {props.subtitle && props.material?.kind !== "media" && (
        <TipTap
          typography="article"
          value={props.subtitle}
          className="text-muted-foreground"
        />
      )}
      {props.description && (
        <div className="min-w-0 rounded-3xl border border-border bg-card p-5 break-words sm:p-8 [&>div>:first-child]:mt-0 [&>div>:last-child]:mb-0 [&_pre]:max-w-full [&_pre]:overflow-x-auto">
          <TipTap value={props.description} typography="article" />
        </div>
      )}
      {material}
    </section>
  );
}
