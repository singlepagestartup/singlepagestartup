import { IComponentProps } from "./interface";
import { variants } from "./variants";

const savedVariants: Readonly<Record<string, keyof typeof variants>> = {
  "navbar-ai-chat": "navbar-default",
  "content-ai-chat-registration": "content-authentication-default",
  "content-ai-chat-forgot-password": "content-authentication-default",
  "content-ai-chat-reset-password": "content-authentication-default",
  "content-ai-chat-authentication": "content-authentication-default",
  "content-ai-chat-help": "content-help-default",
};

export function Component(props: IComponentProps) {
  const variant = Object.hasOwn(variants, props.variant)
    ? props.variant
    : savedVariants[props.variant];
  const Comp = variants[variant];

  if (!Comp) {
    return <></>;
  }

  // type guards works on component rendering
  // as any here is required for dynamic import
  // or you can use switch case, but it's not recommended
  return <Comp {...({ ...props, variant } as any)} />;
}
