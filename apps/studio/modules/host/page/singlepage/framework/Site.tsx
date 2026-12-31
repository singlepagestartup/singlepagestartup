import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import { Component as RbacModuleSubject } from "../../../../rbac/subject";
import { resolveFrameworkLink } from "./navigation";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import type { IFrameworkPageViewProps } from "./interface";
import { Icon, kit } from "./primitives";
import {
  websiteAssets,
  parseCodeFrameworkWebsite,
  type ICodeFrameworkWebsiteContent,
} from "./content";
import siteText from "./page.md?raw";

export const siteStyles = {
  focus:
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[hsl(var(--foreground))]",
  display: "[font-family:var(--font-default)] font-semibold tracking-normal",
  muted: "text-[hsl(var(--muted-foreground))]",
};

interface IPreviewLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string;
  resolveLink?: IFrameworkPageViewProps["resolveLink"];
}

/** Story navigation resolves local page routes; external resources retain their URLs. */
export function PreviewLink({
  href,
  resolveLink = resolveFrameworkLink,
  children,
  ...props
}: IPreviewLinkProps) {
  const destination = resolveLink?.(href) ?? href;
  return (
    <a
      {...props}
      {...(typeof destination === "string"
        ? { href: destination }
        : destination)}
    >
      {children}
    </a>
  );
}

interface ISiteShellProps {
  children: ReactNode;
  mainId?: string;
  skipLink?: ReactNode;
  content?: ICodeFrameworkWebsiteContent;
  resolveLink?: IFrameworkPageViewProps["resolveLink"];
  active?: "framework" | "services" | "modules" | "blog" | "tokens";
  acquisition?: boolean;
  lang?: "en" | "ru";
}

export function SiteShell({
  children,
  mainId,
  skipLink,
  resolveLink,
  active,
  acquisition = false,
  lang = "ru",
  content: suppliedContent,
}: ISiteShellProps) {
  const content = suppliedContent ?? parseCodeFrameworkWebsite(siteText);
  const labels = content.labels;
  const repositoryHref =
    content.handoff.links.find(({ href }) =>
      href.startsWith("https://github.com/"),
    )?.href ?? "https://github.com/singlepagestartup/singlepagestartup";
  const groups = [
    {
      title: labels["footer-build"],
      links: content.footer.links.filter(
        ({ href }) => href.startsWith("/framework") || href.includes("#readme"),
      ),
    },
    {
      title: labels["footer-prepare"],
      links: content.footer.links.filter(
        ({ href }) =>
          href === "/ecommerce" || href.includes("/authentication/"),
      ),
    },
    {
      title: labels["footer-learn"],
      links: content.footer.links.filter(
        ({ href }) =>
          !href.startsWith("/framework") &&
          !href.includes("#readme") &&
          href !== "/ecommerce" &&
          !href.includes("/authentication/"),
      ),
    },
  ];
  const navigation = [
    {
      id: "framework",
      text: labels["navigation-framework"],
      href: "/framework",
    },
    {
      id: "services",
      text: lang === "ru" ? "Услуги" : "Services",
      href: "/framework/services",
    },
    {
      id: "modules",
      text: labels["navigation-foundation"],
      href: "/framework/modules",
    },
    { id: "blog", text: labels["navigation-blog"], href: "/blog" },
  ];
  return (
    <div
      data-sps-theme="singlepage"
      data-framework-site
      lang={lang}
      className="@container min-w-0 bg-[hsl(var(--muted))] text-[hsl(var(--foreground))] antialiased [font-family:var(--font-default)]"
    >
      {lang === "ru" ? (
        <WebsiteBuilderModuleWidget
          variant="navbar-default"
          language="ru"
          activeHref={
            active === "blog"
              ? "/blog"
              : active === "modules"
                ? "/framework/modules"
                : active === "services"
                  ? "/framework/services"
                  : "/"
          }
          catalog
          subjectAccount={
            <RbacModuleSubject
              variant="me-account"
              language="ru"
              signedIn={false}
            />
          }
        />
      ) : (
        <header className="border-b border-[hsl(var(--border))] bg-[hsl(var(--card))]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 @3xl:px-8">
            <PreviewLink
              href="/framework"
              resolveLink={resolveLink}
              aria-label={`SinglePageStartup — ${labels["navigation-framework"]}`}
              className={`inline-flex min-h-11 items-center ${siteStyles.focus}`}
            >
              <img
                src={websiteAssets.logo.src}
                alt="SinglePageStartup"
                width={192}
                height={42}
                className="h-auto w-44 max-w-full"
              />
            </PreviewLink>
            <nav
              aria-label={labels["navigation-label"]}
              className={`${acquisition ? "hidden @4xl:flex" : "flex"} flex-wrap items-center gap-x-5 gap-y-2 text-sm`}
            >
              {navigation.map((item) => (
                <PreviewLink
                  key={item.id}
                  href={item.href}
                  resolveLink={resolveLink}
                  aria-current={active === item.id ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center rounded-md py-2 ${active === item.id ? "font-semibold" : siteStyles.muted} hover:text-[hsl(var(--foreground))] ${siteStyles.focus}`}
                >
                  {item.text}
                </PreviewLink>
              ))}
              {!acquisition ? (
                <a
                  href={repositoryHref}
                  target="_blank"
                  rel="noreferrer"
                  className={`${kit.button} gap-2`}
                >
                  <Icon name="github-logo" size={20} />
                  {labels["navigation-code"]}
                  <span className="sr-only"> ({labels["github-hint"]})</span>
                </a>
              ) : null}
            </nav>
            {acquisition ? (
              <div className="flex items-center gap-2 @4xl:hidden">
                <PreviewLink
                  href={content.hero.links[0].href}
                  resolveLink={resolveLink}
                  className={kit.button}
                >
                  {content.hero.links[0].text}
                  <Icon name="arrow-right" size={20} />
                </PreviewLink>
                <details className="relative">
                  <summary
                    aria-label={labels["navigation-menu"]}
                    className={`flex min-h-11 cursor-pointer list-none items-center rounded-xl border border-[hsl(var(--border))] px-3 ${siteStyles.focus}`}
                  >
                    <Icon name="list" />
                  </summary>
                  <nav
                    aria-label={labels["navigation-mobile-label"]}
                    className="absolute right-0 top-full z-20 mt-2 grid min-w-48 rounded-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-3 shadow-lg"
                  >
                    {navigation.map((item) => (
                      <PreviewLink
                        key={item.id}
                        href={item.href}
                        resolveLink={resolveLink}
                        className={`rounded-lg px-3 py-3 text-sm ${siteStyles.focus}`}
                      >
                        {item.text}
                      </PreviewLink>
                    ))}
                  </nav>
                </details>
              </div>
            ) : null}
          </div>
        </header>
      )}
      {skipLink}
      <main
        id={mainId}
        tabIndex={skipLink ? -1 : undefined}
        className={skipLink ? "outline-none" : undefined}
      >
        {children}
      </main>
      <footer className="border-t border-[hsl(var(--border))] bg-[hsl(var(--card))]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 @xl:grid-cols-2 @3xl:grid-cols-[1.5fr_1fr_1fr_1fr] @3xl:px-8">
          <div>
            <PreviewLink
              href="/framework"
              resolveLink={resolveLink}
              className={`inline-flex min-h-11 items-center ${siteStyles.focus}`}
            >
              <img
                src={websiteAssets.logo.src}
                alt="SinglePageStartup"
                width={176}
                height={38}
                className="h-auto w-44"
              />
            </PreviewLink>
            <p
              className={`mt-3 max-w-xs text-sm leading-6 ${siteStyles.muted}`}
            >
              {content.footer.paragraphs[0]}
            </p>
          </div>
          {groups.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className="text-sm font-semibold">{group.title}</p>
              <ul className="mt-3 space-y-1">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <PreviewLink
                      href={link.href}
                      resolveLink={resolveLink}
                      {...(link.href.startsWith("https:")
                        ? { target: "_blank", rel: "noreferrer" }
                        : {})}
                      className={`inline-flex min-h-11 items-center rounded-md text-sm ${siteStyles.muted} hover:text-[hsl(var(--foreground))] ${siteStyles.focus}`}
                    >
                      {link.text}
                      {link.href.startsWith("https:") ? (
                        <span className="sr-only">
                          {" "}
                          ({labels["external-link-hint"]})
                        </span>
                      ) : null}
                    </PreviewLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </footer>
    </div>
  );
}
