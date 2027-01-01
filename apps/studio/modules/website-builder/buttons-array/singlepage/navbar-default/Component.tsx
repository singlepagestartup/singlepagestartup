import type { IComponentProps, INavbarButtonsProps } from "./interface";
export type { INavbarButtonsProps } from "./interface";
import { Component as Button } from "../../../button/index";

const defaultLinks = [
  { label: "Framework", href: "/framework", story: "framework--default" },
  { label: "Blog", href: "/blog", story: "blog-module-article-find--default" },
  {
    label: "Add funds",
    href: "/ecommerce",
    story: "ecommerce-module-product-slug--deposit",
  },
  {
    label: "Services",
    href: "/framework/services",
    story: "ecommerce-module-product-find--default",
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
          { label: "Главная", href: "/", story: "framework--default" },
          {
            label: "Блог",
            href: "/blog",
            story: "blog-module-article-find--default",
          },
          ...(catalog && orientation === "horizontal"
            ? []
            : [
                {
                  label: catalog ? "Каталог агентов" : "Услуги",
                  href: "/framework/services",
                  story: "ecommerce-module-product-find--default",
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
              ? `/?path=/story/modules-host-models-page-singlepage-${link.story}`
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
