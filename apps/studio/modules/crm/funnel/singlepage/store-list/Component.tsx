import { variant, type IComponentProps } from "./interface";
import { StoreRows } from "../../../../shared/record-table/StoreRows";
import { GitBranch, Plus } from "lucide-react";
import { settingsFormStyles as styles } from "@sps/shared-ui-shadcn/form/styles";
export function Component({ data: { crm }, en, navigate }: IComponentProps) {
  return (
    <div
      data-module="crm"
      data-model="funnel"
      data-variant={variant}
      data-ds-block="crm.funnel.store-list"
      className="min-w-0"
    >
      {" "}
      <StoreRows
        icon={GitBranch}
        en={en}
        record={{ variant, module: "crm", model: "funnel" }}
        title={en ? "Funnels" : "Воронки"}
        label={en ? "Funnel" : "Воронка"}
        valueLabel={en ? "Stages" : "Этапы"}
        empty={en ? "No funnels yet." : "У магазина пока нет воронок."}
        rows={crm.workflows.map((workflow) => ({
          id: workflow.id,
          title: workflow.title,
          hint: workflow.goal,
          value: workflow.stages.filter((stage) => !stage.archived).length,
          open: () => navigate("funnelEdit", workflow.id),
        }))}
        action={
          <button
            type="button"
            className={styles.primary}
            onClick={() => navigate("funnelCreate")}
          >
            <Plus aria-hidden />
            {en ? "New funnel" : "Новая воронка"}
          </button>
        }
      />
    </div>
  );
}
