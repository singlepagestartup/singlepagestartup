import { IComponentProps } from "./interface";
import { variants } from "./variants";

export function Component(props: IComponentProps) {
  const variant = props.variant;
  const Comp =
    variants[variant] ??
    (String(variant) === "navbar-ai-chat"
      ? variants["navbar-default"]
      : undefined);

  if (!Comp) {
    return <></>;
  }

  // type guards works on component rendering
  // as any here is required for dynamic import
  // or you can use switch case, but it's not recommended
  return <Comp {...(props as any)} />;
}
