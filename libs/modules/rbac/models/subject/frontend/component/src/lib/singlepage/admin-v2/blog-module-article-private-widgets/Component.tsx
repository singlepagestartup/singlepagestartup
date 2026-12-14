import { Button } from "@sps/shared-ui-shadcn";
import { ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";
import { labels } from "./labels";

export function Component(props: IComponentPropsExtended) {
  const text = labels(props.language);
  return (
    <section
      aria-label={text.title}
      className="space-y-4 rounded-lg border bg-background p-4"
    >
      <h3 className="text-lg font-semibold">{text.title}</h3>
      <p className="text-sm text-muted-foreground">{text.help}</p>
      {props.loading ? (
        <p role="status">{text.loading}</p>
      ) : props.data ? (
        <ClientComponent
          key={props.blogModuleArticleId}
          articleId={props.blogModuleArticleId}
          language={props.language}
          data={props.data}
        />
      ) : (
        <div className="space-y-2">
          <p role="alert">{text.loadError}</p>
          <Button type="button" variant="outline" onClick={props.reload}>
            {text.retry}
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground">{text.publicHelp}</p>
    </section>
  );
}
