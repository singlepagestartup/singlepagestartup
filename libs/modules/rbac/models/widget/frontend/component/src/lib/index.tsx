import { IComponentProps } from "./interface";
import { variants } from "./variants";

const savedVariants: Readonly<Record<string, keyof typeof variants>> = {
  "subject-me-crm-module-form-support-ai-chat":
    "subject-me-crm-module-form-request-create",
  "subject-me-authentication-select-method-ai-chat":
    "subject-me-authentication-select-method-default",
  "subject-me-authentication-registration-ai-chat":
    "subject-me-authentication-registration-default",
  "subject-me-authentication-forgot-password-ai-chat":
    "subject-me-authentication-forgot-password-default",
  "subject-me-authentication-reset-password-ai-chat":
    "subject-me-authentication-reset-password-default",
  "framework-service-list": "subject-ecommerce-module-service-list-default",
  "framework-service-detail": "subject-ecommerce-module-service-detail-default",
  "framework-service-consultant":
    "subject-ecommerce-module-service-consultant-default",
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
