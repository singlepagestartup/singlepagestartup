import type {
  IComponentProps,
  IAuthenticationPresentationProps,
  IAuthenticationContent,
  IAuthenticationContentProps,
} from "./interface";
export type {
  IAuthenticationContent,
  IAuthenticationContentProps,
} from "./interface";

import { Component as SharedIcon } from "../../../../../../shared/icon";
import type { ReactNode } from "react";
import Markdown from "markdown-to-jsx";

import type IconGlyphs from "../../../../../../shared/icon/singlepage/phosphor/icons.json";
import defaultContent from "./content.json";
import englishContent from "./content.en.json";

function Paragraphs({ paragraphs }: { paragraphs: string[] }) {
  return (
    <div className="space-y-3 text-sm leading-6 text-muted-foreground [&_a]:font-medium [&_a]:text-foreground [&_a]:underline [&_a]:underline-offset-4">
      {paragraphs.map((paragraph, index) => (
        <div key={index}>
          <Markdown options={{ disableParsingRawHTML: true }}>
            {paragraph}
          </Markdown>
        </div>
      ))}
    </div>
  );
}

export function AuthenticationPresentation({
  variant = "content-authentication-split",
  language,
  content = language === "en" ? englishContent : defaultContent,
  children,
  media = "cover",
  asideIcon = "question",
}: IAuthenticationPresentationProps) {
  return (
    <section
      data-module="website-builder"
      data-model="widget"
      data-variant={variant}
      className="@container mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8 lg:py-10"
    >
      <div className="grid min-w-0 items-start gap-8 @[760px]:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
        <div className="min-w-0">
          <div className="mb-6 max-w-2xl @[760px]:mb-8">
            <div className="mb-4 h-1 w-10 rounded-full bg-primary text-primary-foreground" />
            <h1 className="text-3xl font-semibold leading-tight tracking-tight @[640px]:text-4xl">
              {content.intro.title}
            </h1>
            <div className="mt-3 [&_div]:text-base">
              <Paragraphs paragraphs={content.intro.paragraphs} />
            </div>
          </div>
          {children}
        </div>
        <aside className="hidden min-w-0 flex-col gap-6 @[760px]:flex">
          {(media === "cover"
            ? content.images.slice(0, 1)
            : content.images
          ).map((image, index) => (
            <div key={image.src} className="min-w-0">
              <img
                src={image.src}
                alt={image.alt}
                data-asset-id={image.assetId}
                width={1254}
                height={1254}
                loading={index ? "lazy" : "eager"}
                className="block aspect-square w-full rounded-2xl object-cover"
              />
              {(media === "cover" || index === content.images.length - 1) && (
                <section className="relative z-10 mx-4 -mt-16 rounded-2xl border border-border bg-card p-5 shadow-lg shadow-black/5">
                  {content.aside.title && (
                    <h2 className="flex items-center gap-3 text-xl font-semibold">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                        <SharedIcon variant="phosphor" name={asideIcon} />
                      </span>
                      {content.aside.title}
                    </h2>
                  )}
                  <div className={content.aside.title ? "mt-3" : undefined}>
                    <Paragraphs paragraphs={content.aside.paragraphs} />
                  </div>
                </section>
              )}
            </div>
          ))}
        </aside>
      </div>
    </section>
  );
}

export function Component(props: IComponentProps = {}) {
  return (
    <AuthenticationPresentation
      variant="content-authentication-split"
      language={props.language}
      content={props.content}
      media={props.media}
      asideIcon={props.asideIcon}
    >
      {props.children}
    </AuthenticationPresentation>
  );
}
