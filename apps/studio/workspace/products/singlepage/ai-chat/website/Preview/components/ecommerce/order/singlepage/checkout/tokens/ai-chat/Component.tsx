"use client";

import { useAIChatProjectHref } from "../../../../../../rbac/subject/singlepage/account/Account";
import type { IAIChatServicePageContent } from "../../../../../../website-builder/widget/singlepage/content/ai-chat/content";
export interface ITokensProps {
  variant?: "checkout-tokens-ai-chat";
  copy?: IAIChatServicePageContent;
}
import defaultCopy from "./content.json";

export function Component({
  variant = "checkout-tokens-ai-chat",
  copy = defaultCopy,
}: ITokensProps = {}) {
  const { sections, labels } = copy;
  const projectHref = useAIChatProjectHref();
  return (
    <main
      data-module="ecommerce"
      data-model="order"
      data-variant={variant}
      className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8"
    >
      <header className="space-y-3">
        <h1 className="text-3xl font-semibold">{sections.hero.title}</h1>
        <p>{sections.hero.paragraphs[0]}</p>
      </header>
      <div className="grid gap-4 @[800px]:grid-cols-3">
        {[sections.deposit, sections.exchange, sections.work].map((section) => (
          <section
            key={section.title}
            className="space-y-3 rounded-md border bg-card p-5"
          >
            <h2 className="text-xl font-semibold">{section.title}</h2>
            {section.paragraphs.map((text) => (
              <p key={text}>{text}</p>
            ))}
          </section>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <a
          className="rounded-md bg-primary px-4 py-3 font-medium text-primary-foreground"
          href={labels["wallet-href"]}
        >
          {labels.wallet}
        </a>
        <a
          className="rounded-md border px-4 py-3 font-medium"
          href={labels["services-href"]}
        >
          {labels.services}
        </a>
        <a
          className="rounded-md border px-4 py-3 font-medium"
          href={projectHref}
        >
          Вернуться в проект
        </a>
      </div>
    </main>
  );
}
