import { TipTap } from "@sps/shared-ui-shadcn";
import { cn } from "@sps/shared-frontend-client-utils";
import type { IComponentPropsExtended } from "./interface";

export function Component({
  data,
  language,
  className,
  variant,
}: IComponentPropsExtended) {
  const locale = [language, "en", "ru"].find(
    (code) => data.description?.[code],
  );
  if (!locale) return null;
  const title = data.title?.[locale];
  const subtitle = data.subtitle?.[locale];
  const description = data.description?.[locale];
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-id={data.id}
      data-variant={variant}
      className={cn(
        "min-w-0 space-y-4 break-words rounded-3xl border border-border bg-card p-5 sm:p-8",
        data.className,
        className,
      )}
    >
      {title ? <h2 className="text-2xl font-semibold">{title}</h2> : null}
      {subtitle ? (
        <TipTap value={subtitle} className="text-muted-foreground" />
      ) : null}
      {description ? <TipTap value={description} /> : null}
    </section>
  );
}
