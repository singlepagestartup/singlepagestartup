import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { WorkspacePage } from "../shared/WorkspacePage";
import { resolveFrameworkLink } from "../framework/navigation";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  state,
  view = "list",
  empty,
  longValues,
}: IComponentProps = {}) {
  const deposit = resolveFrameworkLink("/ecommerce");
  const href = typeof deposit === "string" ? deposit : deposit.href;
  return (
    <WorkspacePage
      variant={variant}
      path="/rbac/subjects/billing-module/wallets"
      title={language === "ru" ? "Личные счета" : "Personal accounts"}
      language={language}
      state={state}
    >
      <RbacModuleWidget
        variant="subject-me-wallet-accounts"
        language={language}
        empty={empty}
        longValues={longValues}
        view={view}
        depositHref={
          language === "en" ? href.replace(/--default$/, "--english") : href
        }
        linkTarget={typeof deposit === "string" ? "_self" : deposit.target}
      />
    </WorkspacePage>
  );
}
