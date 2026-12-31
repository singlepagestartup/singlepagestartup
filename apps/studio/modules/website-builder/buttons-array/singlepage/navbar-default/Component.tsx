import type { IComponentProps, INavbarButtonsProps } from "./interface";
export type { INavbarButtonsProps } from "./interface";
import { Component as Button } from "../../../button/index";

const defaultLinks = [
  { label: "Framework", href: "/framework", story: "framework" },
  {
    label: "Modules",
    href: "/framework/modules",
    story: "framework-module-find",
  },
  { label: "Blog", href: "/blog", story: "blog-module-article-find" },
  {
    label: "Tokens",
    href: "/ecommerce",
    story: "ecommerce-module-token-find",
  },
  {
    label: "AI agent services",
    href: "/framework/services",
    story: "framework-service-list",
  },
];
export function Component({
  variant = "navbar-default",
  activeHref = "/",
  catalog,
  language,
  orientation = "horizontal",
  onNavigate,
}: IComponentProps = {}) {
  const links =
    language === "ru"
      ? [
          { label: "Главная", href: "/", story: "framework" },
          {
            label: "Модули",
            href: "/framework/modules",
            story: "framework-module-find",
          },
          { label: "Блог", href: "/blog", story: "blog-module-article-find" },
          ...(catalog && orientation === "horizontal"
            ? []
            : [
                {
                  label: catalog ? "Каталог агентов" : "Услуги",
                  href: "/framework/services",
                  story: "framework-service-list",
                },
              ]),
        ]
      : defaultLinks;
  return (
    <nav
      aria-label="Primary"
      data-ds-block="website-builder.buttons-array.navbar-default"
      className={`flex min-w-0 gap-1 ${orientation === "vertical" ? "flex-col" : "items-center"}`}
      data-module="website-builder"
      data-model="buttons-array"
      data-variant={variant}
    >
      {links.map((link) => (
        <Button
          key={link.href}
          variant="navigation"
          label={link.label}
          href={
            link.story
              ? `/?path=/story/modules-host-models-page-singlepage-${link.story}--default`
              : link.href
          }
          target={link.story ? "_top" : undefined}
          selected={link.href === activeHref}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}
