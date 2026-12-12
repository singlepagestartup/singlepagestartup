import type { IComponentProps } from "./interface";
import { variants } from "./variants";

export function Component(props: IComponentProps) {
  if (!Object.hasOwn(variants, props.variant)) {
    return <></>;
  }

  const Variant = variants[props.variant];
  // The registry selects the component corresponding to the props' discriminator.
  return <Variant {...(props as any)} />;
}
