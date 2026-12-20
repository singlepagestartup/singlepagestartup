import { IComponentProps } from "./interface";
import { variants } from "./variants";

export function Component(props: IComponentProps) {
  if (!Object.hasOwn(variants, (props as any).variant)) {
    return <></>;
  }
  const Comp = variants[(props as any).variant as keyof typeof variants];

  // type guards works on component rendering
  // as any here is required for dynamic import
  // or you can use switch case, but it's not recommended
  return <Comp {...(props as any)} />;
}
