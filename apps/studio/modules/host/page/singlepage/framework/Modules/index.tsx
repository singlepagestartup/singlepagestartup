"use client";

import { useState } from "react";
import type { IFrameworkPageViewProps } from "../interface";
import { Icon, kit } from "../primitives";
import { SiteShell, PreviewLink, siteStyles as styles } from "../Site";
import {
  filterModules,
  parseModules,
  parseModulesPage,
  readModuleSlug,
} from "./content";
import sourceText from "./page.md?raw";
import SocialGuide from "./SocialGuide";
import ModuleArticle from "./ModuleArticle";
import BusinessGuide from "./BusinessGuide";
import ModuleVisual from "./ModuleVisual";

interface IModulesPageProps extends IFrameworkPageViewProps {
  defaultSlug?: string;
  interactiveGuide?: boolean;
  showFilters?: boolean;
}

export default function ModulesPage({
  text,
  navigationHref,
  resolveLink,
  defaultSlug,
  interactiveGuide = false,
  showFilters = false,
}: IModulesPageProps = {}) {
  const [group, setGroup] = useState("");
  const [query, setQuery] = useState("");
  const copy = parseModulesPage(text ?? sourceText);
  const labels = copy.labels;
  const modules = parseModules(text ?? sourceText);
  const slug = readModuleSlug(navigationHref) ?? defaultSlug;
  const selected = modules.find((item) => item.id === slug);
  const visible = showFilters ? filterModules(modules, group, query) : modules;
  if (selected && !interactiveGuide)
    return (
      <SiteShell
        active="modules"
        resolveLink={resolveLink}
        lang="ru"
        acquisition
      >
        <ModuleArticle
          entry={selected}
          copy={copy}
          modules={modules}
          resolveLink={resolveLink}
        />
      </SiteShell>
    );
  if (selected?.id === "social")
    return <SocialGuide copy={copy.social} resolveLink={resolveLink} />;
  return (
    <SiteShell active="modules" resolveLink={resolveLink} lang="ru" acquisition>
      {slug ? (
        selected ? (
          <BusinessGuide
            key={selected.id}
            module={selected}
            guide={copy.guides[selected.id]}
            modules={modules}
            labels={labels}
            resolveLink={resolveLink}
          />
        ) : (
          <div className="mx-auto max-w-7xl px-5 py-16 @3xl:px-8">
            <h1 className={`text-3xl ${styles.display}`}>
              {labels["missing-title"]}
            </h1>
            <p className={`mt-4 ${styles.muted}`}>
              {labels["missing-description"]}
            </p>
            <PreviewLink
              href="/framework/modules"
              resolveLink={resolveLink}
              className={`${kit.button} mt-6`}
            >
              {labels["all-modules"]}
            </PreviewLink>
          </div>
        )
      ) : (
        <div id="framework-modules">
          <header className="mx-auto max-w-7xl px-5 pt-12 @3xl:px-8">
            <h1
              className={`text-balance text-4xl font-semibold leading-tight @4xl:text-6xl ${styles.display}`}
            >
              Модули Code Framework
            </h1>
            <div className="mt-16 max-w-3xl @3xl:mt-24">
              <p
                className={`text-xs font-medium uppercase tracking-widest ${styles.muted}`}
              >
                {showFilters
                  ? copy.introduction.paragraphs[0]
                  : "Функции для вашего бизнеса"}
              </p>
              <h2 className={`mt-3 text-3xl ${styles.display}`}>
                {copy.introduction.title}
              </h2>
              <p className={`mt-3 max-w-lg leading-6 ${styles.muted}`}>
                Выберите модуль и посмотрите, какие задачи он решает, как
                работает в продукте и что можно добавить позже.
              </p>
            </div>
            {showFilters && (
              <div className="mt-4">
                <div className="max-w-2xl">
                  <label htmlFor="module-search" className="sr-only">
                    {labels.search}
                  </label>
                  <div className="flex items-center gap-3 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted))] px-4 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[hsl(var(--foreground))]">
                    <Icon name="magnifying-glass" size={20} />
                    <input
                      id="module-search"
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder={labels["search-placeholder"]}
                      className="min-h-12 w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-[hsl(var(--muted-foreground))]"
                    />
                  </div>
                </div>
                <div
                  role="group"
                  aria-label={labels.groups}
                  className="mt-5 flex flex-wrap gap-2"
                >
                  {["", ...new Set(modules.map((item) => item.group))].map(
                    (name) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={name === group}
                        onClick={() => setGroup(name)}
                        className={name === group ? kit.button : kit.secondary}
                      >
                        {name || labels["all-modules"]}
                      </button>
                    ),
                  )}
                </div>
              </div>
            )}
          </header>
          <section
            className="mx-auto max-w-7xl px-5 py-8 @3xl:px-8 @3xl:py-10"
            aria-label={labels["all-modules"]}
          >
            <p
              role="status"
              aria-live="polite"
              className={`sr-only text-sm ${styles.muted}`}
            >
              {labels.results} {visible.length}
            </p>
            <div className="grid gap-5 @2xl:grid-cols-2 @5xl:grid-cols-4">
              {visible.map((item) => (
                <PreviewLink
                  key={item.id}
                  href={`/framework/modules/${item.id}`}
                  resolveLink={resolveLink}
                  className={`group flex flex-col min-w-0 overflow-hidden rounded-2xl border border-[hsl(var(--border))] bg-white transition-colors hover:border-[hsl(var(--foreground))] ${styles.focus}`}
                >
                  <div className="min-h-40 p-4">
                    <ModuleVisual
                      moduleId={item.id}
                      scene={copy.guides[item.id]?.scenes[0]}
                      compact
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col p-4">
                    <h2
                      className={`mt-2 text-base leading-snug ${styles.display}`}
                    >
                      {item.id === "social"
                        ? copy.social.hero.title
                        : copy.guides[item.id]?.article.title || item.name}
                    </h2>
                    <p
                      className={`mt-1 flex-1 text-base leading-6 ${styles.muted}`}
                    >
                      {item.responsibility}
                    </p>
                    {showFilters && (
                      <span className="mt-5 flex items-center justify-between gap-3 text-sm font-semibold">
                        {labels["explore-module"]}
                        <span className="rounded-full bg-[hsl(var(--primary))] p-2 transition-colors group-hover:bg-[hsl(var(--foreground))] group-hover:text-white">
                          <Icon name="arrow-right" size={20} />
                        </span>
                      </span>
                    )}
                  </div>
                </PreviewLink>
              ))}
            </div>
            {!visible.length && (
              <div className="rounded-3xl border border-[hsl(var(--border))] bg-white p-8">
                <h2 className="text-xl font-semibold">{labels.empty}</h2>
                <p
                  className={`mt-3 max-w-xl text-sm leading-7 ${styles.muted}`}
                >
                  {labels["empty-help"]}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setGroup("");
                  }}
                  className={`${kit.button} mt-5`}
                >
                  {labels.reset}
                </button>
              </div>
            )}
          </section>
          <section className="bg-[hsl(var(--foreground))] text-white">
            <div className="mx-auto grid max-w-7xl gap-8 px-5 py-12 @3xl:px-8 @3xl:py-16 @4xl:grid-cols-2">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-[hsl(var(--primary))]">
                  {labels["composition-eyebrow"]}
                </p>
                <h2 className={`mt-4 text-3xl leading-tight ${styles.display}`}>
                  {copy.composition.title}
                </h2>
                <p className="mt-5 text-base leading-8 text-[hsl(var(--default-muted-foreground))]">
                  {copy.composition.paragraphs[0]}
                </p>
              </div>
              <div className="rounded-2xl border border-white/20 p-6">
                <h3 className="text-xl font-semibold leading-snug">
                  {copy.preparation.title}
                </h3>
                <p className="mt-4 text-sm leading-7 text-[hsl(var(--default-muted-foreground))]">
                  {copy.preparation.paragraphs[0]}
                </p>
                <PreviewLink
                  href={labels["register-href"]}
                  resolveLink={resolveLink}
                  className={`${kit.button} mt-6`}
                >
                  {labels["prepare-action"]}
                  <Icon name="arrow-right" size={20} />
                </PreviewLink>
              </div>
            </div>
          </section>
        </div>
      )}
    </SiteShell>
  );
}
