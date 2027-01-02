import type { IComponentProps } from "./interface";
import { ChatDefault as ClientComponent } from "./ClientComponent";

export type { IComponentVariantProps } from "./interface";

export function ChatDefault(props: IComponentProps = {}) {
  return <ClientComponent variant={props.variant} language={props.language} />;
}
