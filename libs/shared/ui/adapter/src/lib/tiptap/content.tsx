"use client";

import type { JSONContent } from "@tiptap/core";
import {
  type ReactNode,
  Fragment,
  createElement,
  forwardRef,
  useEffect,
  useRef,
  useState,
} from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import {
  NEXT_PUBLIC_HOST_SERVICE_URL,
  isExternalArticleLink,
} from "@sps/shared-utils";
import { cn } from "@sps/shared-frontend-client-utils";
import { readRichTextContent } from "@sps/shared-frontend-client-utils/rich-text";
import { Button } from "@sps/shared-ui-shadcn/button";
import { Carousel } from "./carousel";
import { mediaSource, type TResolvePhotoSrc } from "./photo-source";

export const headingStyle =
  "[&_:is(h2,h3,h4,h5)_a]:[font-weight:inherit] [&_:is(h2,h3,h4,h5)_a]:text-inherit [&_:is(h2,h3,h4,h5)_a]:no-underline [&_:is(h2,h3,h4,h5)_a:hover]:underline [&_h5]:font-semibold";

export const articleTitleStyle =
  "text-balance break-words text-3xl font-semibold leading-tight tracking-normal sm:text-4xl lg:text-5xl";

// The same text can appear in the editor, the article or an access-controlled slot.
// Scope typography to rich text so embedded widgets retain their own styles.
export const articleTextStyle = [
  "w-full min-w-0 break-words whitespace-pre-wrap text-sm leading-5 text-foreground lg:text-base lg:leading-6",
  "[&>p]:my-0 [&>:is(h1,h2,h3,h4,h5,h6)]:mt-0 [&>:is(h1,h2,h3,h4,h5,h6)]:mb-3 [&>:is(h1,h2,h3,h4,h5,h6)]:font-semibold",
  "[&>h1]:text-3xl [&>h2]:text-2xl [&>h3]:text-xl [&>h4]:text-lg [&>h5]:text-base [&>h6]:text-sm",
  "[&>:is(p,ul,ol,blockquote)_a]:font-medium [&>:is(p,ul,ol,blockquote)_a]:underline [&>:is(p,ul,ol,blockquote)_a]:underline-offset-2",
  "[&>ul]:list-disc [&>ol]:list-decimal [&>:is(ul,ol)]:ps-6 [&_li>ul]:list-disc [&_li>ol]:list-decimal [&_li>:is(ul,ol)]:ps-6",
  "[&>blockquote]:border-s-2 [&>blockquote]:border-primary/40 [&>blockquote]:ps-4 [&>blockquote]:text-muted-foreground [&>blockquote]:italic",
  "[&>pre]:overflow-x-auto [&>pre]:rounded-lg [&>pre]:bg-muted [&>pre]:p-4 [&>pre]:text-sm [&>hr]:my-4",
].join(" ");

export interface ITipTapContentProps {
  value: string | JSONContent | JSONContent[];
  className?: string;
  typography?: "prose" | "inherit" | "article";
  resolvePhotoSrc?: TResolvePhotoSrc;
  sliders?: Record<number, ReactNode>;
  protectedBlocks?: Record<number, ReactNode>;
  downloads?: Record<string, ReactNode>;
  language?: string;
}

function CopyTextButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => setCopied(false), 2000);
      toast.info("Text copied to clipboard");
    } catch {
      toast.error("Failed to copy text to clipboard");
    }
  }

  return (
    <span className="inline-flex items-center">
      <Button
        type="button"
        onClick={copyText}
        variant="link"
        className="w-fit p-0"
        aria-label={copied ? "Text copied" : "Copy text"}
      >
        {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      </Button>
    </span>
  );
}

function safeHref(value: unknown): string | undefined {
  if (typeof value !== "string" || /[\u0000-\u0020\u007f]/.test(value)) {
    return undefined;
  }

  try {
    const url = new URL(value, "https://relative.invalid");
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol)
      ? value
      : undefined;
  } catch {
    return undefined;
  }
}

function renderMarks(node: JSONContent, article: boolean): ReactNode {
  let content: ReactNode = typeof node.text === "string" ? node.text : "";

  for (const mark of Array.isArray(node.marks) ? node.marks : []) {
    if (!mark || typeof mark !== "object") continue;

    switch (mark.type) {
      case "bold":
        content = <strong>{content}</strong>;
        break;
      case "italic":
        content = <em>{content}</em>;
        break;
      case "underline":
        content = <u>{content}</u>;
        break;
      case "strike":
        content = <s>{content}</s>;
        break;
      case "code":
        content = <code>{content}</code>;
        break;
      case "link": {
        const href = safeHref(mark.attrs?.href);
        if (!href) break;
        const external =
          article && isExternalArticleLink(href, NEXT_PUBLIC_HOST_SERVICE_URL);
        const target =
          external || (!article && mark.attrs?.target === "_blank")
            ? "_blank"
            : undefined;
        const storedRel =
          typeof mark.attrs?.rel === "string"
            ? mark.attrs.rel.split(/\s+/)
            : [];
        const rel = Array.from(
          new Set([
            ...storedRel.filter((value) =>
              [
                "nofollow",
                "sponsored",
                "ugc",
                "noopener",
                "noreferrer",
              ].includes(value),
            ),
            ...(target ? ["noopener", "noreferrer"] : []),
            ...(external ? ["nofollow"] : []),
          ]),
        ).join(" ");
        content = (
          <a href={href} target={target} rel={rel || undefined}>
            {content}
          </a>
        );
        break;
      }
    }
  }

  return content;
}

function renderNode(
  node: JSONContent,
  options: Pick<
    ITipTapContentProps,
    | "typography"
    | "resolvePhotoSrc"
    | "sliders"
    | "language"
    | "protectedBlocks"
    | "downloads"
  >,
  depth = 0,
): ReactNode {
  if (!node || typeof node !== "object" || depth > 100) return null;
  const { resolvePhotoSrc, sliders, language, protectedBlocks, downloads } =
    options;
  if (node.type === "text")
    return renderMarks(node, options.typography === "article");

  const children = Array.isArray(node.content)
    ? node.content.map((child, index) => (
        <Fragment key={index}>{renderNode(child, options, depth + 1)}</Fragment>
      ))
    : null;

  switch (node.type) {
    case "doc":
      return children;
    case "paragraph":
      return <p>{children?.length ? children : <br />}</p>;
    case "heading": {
      const level = Number(node.attrs?.level);
      return createElement(
        `h${Number.isInteger(level) && level >= 1 && level <= 6 ? level : 2}`,
        null,
        children,
      );
    }
    case "bulletList":
      return <ul>{children}</ul>;
    case "orderedList": {
      const start = Number(node.attrs?.start);
      return (
        <ol
          start={Number.isSafeInteger(start) && start > 1 ? start : undefined}
        >
          {children}
        </ol>
      );
    }
    case "listItem":
      return <li>{children}</li>;
    case "blockquote":
      return <blockquote>{children}</blockquote>;
    case "codeBlock": {
      const language = node.attrs?.language;
      return (
        <pre>
          <code
            className={
              typeof language === "string" && /^[\w-]+$/.test(language)
                ? `language-${language}`
                : undefined
            }
          >
            {children}
          </code>
        </pre>
      );
    }
    case "hardBreak":
      return <br />;
    case "horizontalRule":
      return <hr />;
    case "protectedBlock": {
      const index = node.attrs?.orderIndex;
      return depth === 1 &&
        Number.isInteger(index) &&
        protectedBlocks &&
        Object.hasOwn(protectedBlocks, index) ? (
        <div data-article-reader="" className="not-prose my-6 min-w-0">
          {protectedBlocks[index]}
        </div>
      ) : null;
    }
    case "download": {
      const src = node.attrs?.src;
      return depth === 1 &&
        typeof src === "string" &&
        downloads &&
        Object.hasOwn(downloads, src) ? (
        <div className="not-prose my-5 min-w-0">{downloads[src]}</div>
      ) : null;
    }
    case "slider": {
      const position = node.attrs?.orderIndex;
      if (
        Number.isInteger(position) &&
        sliders &&
        Object.hasOwn(sliders, position)
      ) {
        return sliders[position];
      }
      return resolvePhotoSrc && Array.isArray(node.attrs?.photos) ? (
        <Carousel
          photos={node.attrs.photos}
          resolvePhotoSrc={resolvePhotoSrc}
          language={language}
        />
      ) : null;
    }
    case "video": {
      const src = mediaSource(node.attrs?.src, "video", resolvePhotoSrc);
      return src ? (
        <video
          src={src}
          controls
          playsInline
          preload="metadata"
          className="not-prose mx-auto my-5 max-h-[60vh] w-full rounded-xl object-contain"
        />
      ) : null;
    }
    case "image": {
      const src = mediaSource(node.attrs?.src, "image", resolvePhotoSrc);
      if (!src) return null;
      const alt = typeof node.attrs?.alt === "string" ? node.attrs.alt : "";
      const caption = options.typography === "article" && alt.trim();
      const image = (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          className={cn(
            "not-prose mx-auto max-h-[60vh] w-full rounded-xl object-contain",
            !caption && "my-5",
          )}
        />
      );
      return caption ? (
        <figure className="not-prose my-5">
          {image}
          <figcaption className="mt-2 text-sm leading-5 text-muted-foreground">
            {caption}
          </figcaption>
        </figure>
      ) : (
        image
      );
    }
    case "copyButton":
      return (
        <CopyTextButton
          text={typeof node.attrs?.text === "string" ? node.attrs.text : ""}
        />
      );
    default:
      return children;
  }
}

/** Read-only content is identical on the server and during hydration. */
export const TipTapContent = forwardRef<HTMLDivElement, ITipTapContentProps>(
  function TipTapContent(
    {
      value,
      className,
      typography = "prose",
      resolvePhotoSrc,
      sliders,
      protectedBlocks,
      downloads,
      language,
    },
    ref,
  ) {
    const content =
      typeof value === "string" ? (readRichTextContent(value) ?? value) : value;

    return (
      <div
        ref={ref}
        className={cn(
          typography === "article"
            ? articleTextStyle
            : typography === "inherit"
              ? "space-y-1 wrap-break-word [&_a]:underline [&_a]:underline-offset-2 [&_blockquote]:border-s [&_blockquote]:ps-3 [&_ol]:list-decimal [&_ol]:ps-5 [&_pre]:whitespace-pre-wrap [&_ul]:list-disc [&_ul]:ps-5"
              : "w-full prose mx-auto focus:outline-hidden",
          headingStyle,
          className,
        )}
      >
        {typeof content === "string" ? (
          <p>{content}</p>
        ) : Array.isArray(content) ? (
          content.map((node, index) => (
            <Fragment key={index}>
              {renderNode(node, {
                typography,
                resolvePhotoSrc,
                sliders,
                language,
                protectedBlocks,
                downloads,
              })}
            </Fragment>
          ))
        ) : (
          renderNode(content, {
            typography,
            resolvePhotoSrc,
            sliders,
            language,
            protectedBlocks,
            downloads,
          })
        )}
      </div>
    );
  },
);
