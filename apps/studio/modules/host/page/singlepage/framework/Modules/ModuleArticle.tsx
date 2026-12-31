import type { IFrameworkPageViewProps } from "../interface";
import { ContentsLink } from "../Blog/components";
import { PreviewLink, siteStyles } from "../Site";
import type {
  IFrameworkModule,
  IModulesPageContent,
  IModuleCopySection,
} from "./content";
import ModuleVisual from "./ModuleVisual";

interface IModuleArticleProps {
  entry: IFrameworkModule;
  modules: IFrameworkModule[];
  copy: IModulesPageContent;
  resolveLink?: IFrameworkPageViewProps["resolveLink"];
}
export default function ModuleArticle({
  entry,
  modules,
  copy,
  resolveLink,
}: IModuleArticleProps) {
  const guide = copy.guides[entry.id];
  const social = entry.id === "social";
  const article = social ? copy.social.hero : guide.article;
  const sections: IModuleCopySection[] = social
    ? [
        "cases",
        "structure",
        "models",
        "components",
        "connections",
        "build",
        "start",
        "sources",
      ].map((key) => copy.social[key])
    : [
        ...article.items.map((item) => ({
          title: item.title,
          paragraphs: [item.text],
          items: [],
        })),
        guide.example,
        ...guide.scenes.map((scene) => ({
          title: scene.label,
          paragraphs: [scene.title, scene.description, ...scene.rows],
          items: [],
        })),
        guide.related,
        guide.technical,
        guide.task,
      ];
  const headings = sections.filter((section) => section?.title);
  return (
    <div className="mx-auto grid max-w-7xl gap-8 px-4 py-8 @3xl:px-8 @3xl:py-12">
      <header className="max-w-3xl">
        <PreviewLink
          href="/framework/modules"
          resolveLink={resolveLink}
          className={`text-sm font-medium hover:underline ${siteStyles.focus}`}
        >
          Модули фреймворка
        </PreviewLink>
        <h1
          className={`mt-6 text-balance text-3xl leading-tight @2xl:text-4xl @4xl:text-5xl ${siteStyles.display}`}
        >
          {article.title}
        </h1>
        <p className={`mt-4 leading-7 ${siteStyles.muted}`}>
          {entry.responsibility}
        </p>
      </header>
      <div className="grid min-w-0 items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_19rem] @4xl:gap-10">
        <article className="grid min-w-0 gap-8 [overflow-wrap:anywhere]">
          <div className="aspect-square overflow-hidden rounded-2xl bg-card [&_img]:max-h-none">
            <ModuleVisual moduleId={entry.id} scene={guide.scenes[0]} />
          </div>
          <p className="rounded-2xl border border-border bg-card p-6 leading-7 @3xl:p-8">
            {entry.description}
          </p>
          {article.paragraphs.slice(social ? 1 : 0).map((text) => (
            <p key={text} className="px-4 leading-7">
              {text}
            </p>
          ))}
          {headings.map((section, i) => (
            <section
              key={section.title}
              id={"part-" + i}
              tabIndex={-1}
              className="grid scroll-mt-24 gap-4 px-4 leading-7"
            >
              <h2 className="text-2xl font-semibold leading-tight tracking-tight">
                {section.title}
              </h2>
              {section.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
              {section.items.map((item) => {
                const related =
                  section === guide.related &&
                  modules.find((other) => other.id === item.title);
                return (
                  <div className="grid gap-1" key={item.title}>
                    {related ? (
                      <PreviewLink
                        href={"/framework/modules/" + related.id}
                        resolveLink={resolveLink}
                        className={`font-semibold underline underline-offset-4 ${siteStyles.focus}`}
                      >
                        {related.responsibility}
                      </PreviewLink>
                    ) : (
                      <h3 className="font-semibold">{item.title}</h3>
                    )}
                    <p>{item.text}</p>
                  </div>
                );
              })}
            </section>
          ))}
        </article>
        <aside className="order-first rounded-2xl border border-border bg-card p-5 @4xl:sticky @4xl:top-24 @4xl:order-last">
          <h2 className="text-sm font-semibold">В этой статье</h2>
          <nav
            aria-label="В этой статье"
            className={`mt-2 [&_a]:py-1 [&_a]:underline [&_a]:underline-offset-4 ${siteStyles.muted}`}
          >
            {headings.map((section, i) => (
              <ContentsLink key={section.title} href={"#part-" + i}>
                {section.title}
              </ContentsLink>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  );
}
