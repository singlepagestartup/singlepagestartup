"use client";

import type { IFrameworkPageViewProps } from "../interface";
import { kit } from "../primitives";
import { PreviewLink, SiteShell } from "../Site";
import sourceText from "./page.md?raw";
import { parseTokenPage } from "./content";

export default function Tokens({
  text,
  resolveLink,
}: IFrameworkPageViewProps = {}) {
  const content = parseTokenPage(text ?? sourceText);
  return (
    <SiteShell active="tokens" resolveLink={resolveLink}>
      <div className="mx-auto grid w-full max-w-6xl gap-8 px-5 py-12">
        <header className="max-w-3xl space-y-3">
          <h1 className="text-4xl font-semibold">{content.hero.title}</h1>
          <p className="text-muted-foreground">{content.hero.paragraphs[0]}</p>
        </header>
        <div className="grid items-stretch gap-4 @3xl:grid-cols-3">
          {[content.deposit, content.exchange, content.work].map((section) => (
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
          <PreviewLink
            resolveLink={resolveLink}
            href={content.labels["wallet-href"]}
            className={kit.button}
          >
            {content.labels.wallet}
          </PreviewLink>
          <PreviewLink
            resolveLink={resolveLink}
            href={content.labels["services-href"]}
            className={kit.secondary}
          >
            {content.labels.services}
          </PreviewLink>
        </div>
      </div>
    </SiteShell>
  );
}
