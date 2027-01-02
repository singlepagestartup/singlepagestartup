import englishCopy from "./content.en.json";
import type { IComponentProps } from "./interface";
import { Component as ClientComponent } from "./ClientComponent";

export type { ILoginCopy, ILoginProps, ILoginErrors } from "./interface";

export function Component(props: IComponentProps = {}) {
  return (
    <ClientComponent
      variant={props.variant}
      language={props.language}
      alternatives={props.alternatives}
      copy={props.copy ?? (props.language === "en" ? englishCopy : undefined)}
      onSuccess={props.onSuccess}
    />
  );
}
