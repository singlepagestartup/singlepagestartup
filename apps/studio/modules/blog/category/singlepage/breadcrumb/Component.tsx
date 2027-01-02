import { variant, type IComponentProps } from "./interface";
export function Component({ id, href, target, title }: IComponentProps) {
  return (
    <a
      data-module="blog"
      data-model="category"
      data-variant={variant}
      data-ds-block="blog.category.breadcrumb"
      data-id={id}
      href={href}
      target={target}
      className="inline-flex min-h-11 items-center rounded-lg hover:text-foreground hover:underline"
    >
      {title}
    </a>
  );
}
