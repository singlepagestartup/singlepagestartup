import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { IAgentProfileProps, IAgentPickerProps } from "./interface";

export { ProjectAgentPicker, Select } from "./ClientComponent";
export { knowledgeAgent } from "./fixtures";

export function Component(props: IComponentProps) {
  return (
    <ClientComponent
      variant={props.variant}
      onClose={props.onClose}
      agent={props.agent}
      knowledge={props.knowledge}
      knowledgeCount={props.knowledgeCount}
      skills={props.skills}
      skillsCount={props.skillsCount}
    />
  );
}
