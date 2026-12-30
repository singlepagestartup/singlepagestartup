import { useId } from "react";
import type { WorkspaceLinkResolver } from "../../../utils/pages";
import type { BlockPage, PageBlock } from "../../../utils/products/blocks";
import { Icon, kit, SquareImage } from "../interface-kit/primitives";
import {
  ActivityTimeline,
  ComparisonChart,
  FilteredList,
  Metrics,
} from "../interface-kit/ReportBlocks";
import { blockStyles } from "./styles";

const inset = {
  compact: "px-4 @[30rem]/page:px-5 @[50rem]/page:px-6",
  comfortable: "px-4 @[30rem]/page:px-6 @[50rem]/page:px-8",
};
const title =
  "text-2xl leading-tight font-semibold tracking-tight @[34rem]/page:text-3xl";
const copy = `text-sm leading-[1.6] ${kit.muted}`;

function ActionLink({
  block,
  resolveLink,
}: {
  block: Extract<PageBlock, { type: "hero" | "contact" }>;
  resolveLink?: WorkspaceLinkResolver;
}) {
  const destination = resolveLink?.(block.href) ?? block.href;
  return (
    <a
      {...(typeof destination === "string"
        ? { href: destination }
        : destination)}
      className={
        block.type === "hero"
          ? `${kit.button} w-fit hover:brightness-95 active:brightness-90 ${blockStyles.onDark}`
          : `${kit.plain} hover:underline`
      }
    >
      {block.action}
      <Icon
        name={block.href.startsWith("mailto:") ? "envelope" : "arrow-right"}
        size={16}
      />
    </a>
  );
}

function Content({
  density,
  block,
  resolveLink,
}: {
  density: keyof typeof inset;
  block: Exclude<PageBlock, { type: "navigation" }>;
  resolveLink?: WorkspaceLinkResolver;
}) {
  const padding = `${inset[density]} ${density === "compact" ? "py-4 @[30rem]/page:py-5" : "py-6 @[30rem]/page:py-8"}`;
  switch (block.type) {
    case "hero":
      return (
        <div className="grid items-stretch bg-[var(--workspace-brand-primary)] text-[var(--workspace-brand-on-primary)] @[38rem]/page:grid-cols-[1.2fr_1fr]">
          <div
            className={`flex flex-col items-start justify-center gap-6 ${padding}`}
          >
            <div className="grid gap-3">
              <h4 className="max-w-[19ch] text-3xl leading-[1.08] font-semibold tracking-tight text-balance @[44rem]/page:text-[2.5rem] @[56rem]/page:text-5xl">
                {block.title}
              </h4>
              <p className="max-w-prose text-base leading-6 text-[var(--workspace-brand-muted-on-primary)]">
                {block.description}
              </p>
            </div>
            <ActionLink block={block} resolveLink={resolveLink} />
          </div>
          <div className="relative aspect-[5/3] @[38rem]/page:aspect-auto @[38rem]/page:min-h-80">
            <SquareImage
              src={block.image}
              alt={block.alt}
              className="absolute inset-0 h-full"
            />
          </div>
        </div>
      );
    case "steps":
      return (
        <div className={padding}>
          <h4 className={title}>{block.title}</h4>
          <ol className="mt-6 grid gap-6 @[37rem]/page:grid-cols-3">
            {block.items.map((item, index) => (
              <li
                key={index}
                className="grid grid-cols-[auto_1fr] content-start gap-x-3 gap-y-2 @[37rem]/page:grid-cols-1"
              >
                <span
                  aria-hidden="true"
                  className="row-span-2 grid size-8 place-items-center rounded-full bg-[var(--workspace-brand-background)] text-sm font-semibold tabular-nums @[37rem]/page:row-span-1 @[37rem]/page:mb-1"
                >
                  {index + 1}
                </span>
                <p className="font-semibold">{item.title}</p>
                <p className={copy}>{item.description}</p>
              </li>
            ))}
          </ol>
        </div>
      );
    case "faq":
      return (
        <div
          className={`grid gap-6 @[44rem]/page:grid-cols-[1fr_2fr] ${padding}`}
        >
          <h4 className={title}>{block.title}</h4>
          <dl className="grid gap-5">
            {block.items.map((item, index) => (
              <div key={index} className="grid gap-1.5">
                <dt className="font-semibold">{item.title}</dt>
                <dd className={copy}>{item.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      );
    case "contact":
      return (
        <div
          className={`flex flex-wrap items-center justify-between gap-4 bg-[var(--workspace-brand-background)] ${padding}`}
        >
          <div className="grid gap-1">
            <h4 className="font-semibold">{block.title}</h4>
            <p className={copy}>{block.description}</p>
          </div>
          <ActionLink block={block} resolveLink={resolveLink} />
        </div>
      );
    case "heading":
      return (
        <div className={`grid gap-1.5 ${padding}`}>
          <h4 className={title}>{block.title}</h4>
          <p className={copy}>{block.description}</p>
        </div>
      );
    case "metrics":
      return (
        <div className={padding}>
          <Metrics {...block} />
        </div>
      );
    case "chart":
      return (
        <div className={padding}>
          <ComparisonChart {...block} />
        </div>
      );
    case "timeline":
      return (
        <div className={padding}>
          <ActivityTimeline {...block} />
        </div>
      );
    case "records":
      return (
        <div className={padding}>
          <FilteredList {...block} />
        </div>
      );
  }
}

/** Both Workspace Design and the selected product render the same page. */
export function PageBlocks({
  page,
  resolveLink,
}: {
  page: BlockPage;
  resolveLink?: WorkspaceLinkResolver;
}) {
  const id = useId();
  const density = page.density ?? "comfortable";
  const links = page.blocks.flatMap(({ type, title }, index) =>
    ["navigation", "hero", "heading"].includes(type)
      ? []
      : [{ title, id: `${id}-block-${index}` }],
  );
  return (
    <div
      data-density={density}
      data-block-page
      className="@container/page min-w-0 divide-y divide-[var(--workspace-brand-line)] bg-[var(--workspace-brand-surface)] text-[var(--workspace-brand-foreground)] [overflow-wrap:anywhere]"
    >
      {page.blocks.map((block, index) => (
        <div
          key={`${index}-${block.type}`}
          data-page-block={block.type}
          id={`${id}-block-${index}`}
          tabIndex={-1}
          className="scroll-mt-6 outline-none"
        >
          {block.type === "navigation" ? (
            <div
              className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-4 ${inset[density]}`}
            >
              <p className="flex items-center gap-2 text-lg font-semibold tracking-tight">
                <Icon name="squares-four" size={20} className={kit.muted} />
                {block.title}
              </p>
              {links.length > 0 && (
                <nav
                  aria-label={block.title}
                  className="flex flex-wrap items-center gap-x-5 gap-y-1"
                >
                  {links.map((link) => (
                    <a
                      key={link.id}
                      href={`#${link.id}`}
                      onClick={(event) => {
                        if (
                          event.ctrlKey ||
                          event.metaKey ||
                          event.shiftKey ||
                          event.altKey
                        )
                          return;
                        const section = document.getElementById(link.id);
                        if (!section) return;
                        event.preventDefault();
                        section.focus({ preventScroll: true });
                        section.scrollIntoView({ block: "start" });
                      }}
                      className={`${kit.plain} hover:underline`}
                    >
                      {link.title}
                    </a>
                  ))}
                </nav>
              )}
            </div>
          ) : (
            <Content
              density={density}
              block={block}
              resolveLink={resolveLink}
            />
          )}
        </div>
      ))}
    </div>
  );
}
