import Link from "next/link";
import { internationalization } from "@sps/shared-configuration";
import { Categories } from "./Categories";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const language =
    internationalization.languages.find(({ code }) => code === props.language)
      ?.code ?? "en";
  const ru = language === "ru";
  if (!props.authenticated || !props.data)
    return (
      <div className="mx-auto max-w-3xl space-y-4 rounded-2xl border border-border bg-card p-6">
        <h2 className="text-xl font-semibold">
          {ru
            ? "Войдите, чтобы опубликовать статью"
            : "Sign in to publish an article"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {ru
            ? "Статья будет связана с вашим социальным профилем."
            : "Your article will be linked to your social profile."}
        </p>
        <Link
          href={`/${encodeURIComponent(language)}/rbac/subject/authentication/select-method`}
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-5 font-semibold text-primary-foreground"
        >
          {ru ? "Войти" : "Sign in"}
        </Link>
      </div>
    );
  return (
    <Categories
      key={props.data.id}
      isServer={false}
      variant={props.variant}
      language={language}
      className={props.className}
      data={props.data}
      authenticated
    />
  );
}
