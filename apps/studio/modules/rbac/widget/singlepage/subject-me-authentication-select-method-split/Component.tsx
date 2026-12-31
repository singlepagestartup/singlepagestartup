import { Component as Subject } from "../../../subject";
import { Component as WebsiteBuilderModuleWidget } from "../../../../website-builder/widget";
import type { IComponentProps } from "./interface";
export function Component(props: IComponentProps = {}) {
  return (
    <div
      data-module="rbac"
      data-model="widget"
      data-variant="subject-me-authentication-select-method-split"
    >
      <WebsiteBuilderModuleWidget
        variant="content-authentication-split"
        language={props.language}
        content={props.copy?.content}
      >
        <Subject
          variant={
            props.emailOnly
              ? "me-authentication-email-and-password-authentication-form-card"
              : "me-authentication-select-method-card"
          }
          language={props.language}
          copy={props.copy?.form}
          onSuccess={props.onSuccess}
        />
      </WebsiteBuilderModuleWidget>
    </div>
  );
}
