import { cn } from "@sps/shared-frontend-client-utils";
import { Component as BlogModuleArticle } from "@sps/blog/models/article/frontend/component";
import { Component as EcommerceModuleProduct } from "@sps/ecommerce/models/product/frontend/component";
import { Component as Profile } from "@sps/social/models/profile/frontend/component";
import { getLocalizedPlainText } from "../plain-text";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
  const name =
    props.data.title?.[props.language] ||
    props.data.title?.en ||
    (ru ? "Автор" : "Author");
  const subtitle = getLocalizedPlainText(props.data.subtitle, props.language);
  const description = getLocalizedPlainText(
    props.data.description,
    props.language,
  );
  const articleIds = props.data.articles.map(({ id }) => id);
  const productIds = props.data.products.map(({ id }) => id);
  const noArticles = (
    <p className="text-sm text-muted-foreground">
      {ru ? "Статей пока нет." : "No articles yet."}
    </p>
  );
  const noProjects = (
    <p className="text-sm text-muted-foreground">
      {ru ? "Публичных проектов пока нет." : "No public projects yet."}
    </p>
  );
  return (
    <section
      data-module="social"
      data-model="profile"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(
        "space-y-8 rounded-2xl border border-border bg-card p-6 sm:p-8",
        props.className,
      )}
    >
      <header className="space-y-4">
        <div className="flex min-w-0 items-center gap-4">
          <span
            aria-hidden="true"
            className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full bg-muted text-lg font-semibold text-muted-foreground"
          >
            {name
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")}
            <Profile
              isServer={props.isServer}
              variant="chat-profile-avatar"
              dataSource="props"
              data={{ id: props.data.id, title: props.data.title }}
              file={props.data.avatar}
              language={props.language}
              className="absolute inset-0 size-full"
              fallback={<></>}
            />
          </span>
          <div className="min-w-0">
            <h1 className="break-words text-2xl font-semibold tracking-tight sm:text-3xl">
              {name}
            </h1>
            {subtitle ? (
              <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
        </div>
        {description ? (
          <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </header>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{ru ? "Статьи" : "Articles"}</h2>
        {articleIds.length ? (
          <BlogModuleArticle
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "id", method: "inArray", value: articleIds },
                    { column: "variant", method: "ne", value: "hidden" },
                  ],
                },
              },
            }}
          >
            {({ data }) => {
              const byId = new Map(
                data?.map((article) => [article.id, article]),
              );
              return byId.size ? (
                <div className="grid items-stretch gap-5 sm:grid-cols-2">
                  {articleIds.map((id) => {
                    const article = byId.get(id);
                    return article ? (
                      <BlogModuleArticle
                        key={id}
                        isServer={props.isServer}
                        variant="default"
                        dataSource="props"
                        data={article}
                        language={props.language}
                      />
                    ) : null;
                  })}
                </div>
              ) : (
                noArticles
              );
            }}
          </BlogModuleArticle>
        ) : (
          noArticles
        )}
      </section>
      <section className="space-y-4">
        <h2 className="text-xl font-semibold">{ru ? "Проекты" : "Projects"}</h2>
        {productIds.length ? (
          <EcommerceModuleProduct
            language={props.language}
            isServer={props.isServer}
            variant="find"
            apiProps={{
              params: {
                filters: {
                  and: [
                    { column: "id", method: "inArray", value: productIds },
                    { column: "variant", method: "ne", value: "hidden" },
                  ],
                },
              },
            }}
          >
            {({ data }) => {
              const byId = new Map(
                data?.map((product) => [product.id, product]),
              );
              return byId.size ? (
                <div className="grid items-stretch gap-5 sm:grid-cols-2">
                  {productIds.map((id) => {
                    const product = byId.get(id);
                    return product ? (
                      <EcommerceModuleProduct
                        key={id}
                        isServer={props.isServer}
                        variant="default"
                        dataSource="props"
                        data={product}
                        language={props.language}
                      />
                    ) : null;
                  })}
                </div>
              ) : (
                noProjects
              );
            }}
          </EcommerceModuleProduct>
        ) : (
          noProjects
        )}
      </section>
    </section>
  );
}
