import { Component as RbacModuleWidget } from "../../../../rbac/widget";
import { companies } from "../../../../rbac/widget/singlepage/subject-me-crm-module-store-workspace/fixture";
import { demoWorkflows } from "../../../../crm/shared/demo-workflows";
import { WorkspacePage } from "../shared/WorkspacePage";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language = "ru",
  empty,
  state,
  longValues,
}: IComponentProps = {}) {
  const businesses = companies.map((company, index) => ({
    ...company,
    title:
      longValues && index === 0
        ? "North · Архитектурное бюро и мастерская реставрации предметов интерьера и световых инсталляций"
        : language === "en"
          ? ["North Workshop", "Prisma Studio"][index] || company.title
          : company.title,
  }));
  return (
    <WorkspacePage
      variant={variant}
      language={language}
      path="/crm/workspace"
      title={language === "en" ? "Companies" : "Компании"}
      state={state}
    >
      <RbacModuleWidget
        key={JSON.stringify([language, empty, longValues])}
        variant="subject-me-crm-module-store-workspace"
        language={language}
        companies={empty ? [] : businesses}
        workflows={demoWorkflows}
      />
    </WorkspacePage>
  );
}
