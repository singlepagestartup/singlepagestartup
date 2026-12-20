import type { ReactNode } from "react";
import type { IPlacementsProps } from "./interface";

/** Multiple links can contribute to one visible card, price or action. */
export function Placements({
  module,
  relation,
  variant,
  ids,
  inline,
  children,
}: IPlacementsProps) {
  const Element = inline ? "span" : "div";
  return ids.reduceRight<ReactNode>(
    (child, id) => (
      <Element
        key={id}
        data-module={module}
        data-relation={relation}
        data-variant={variant}
        data-id={id}
        className="contents"
      >
        {child}
      </Element>
    ),
    children,
  );
}
