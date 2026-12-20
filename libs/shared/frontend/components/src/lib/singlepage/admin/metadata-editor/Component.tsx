import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentProps } from "./interface";

export function Component({
  value,
  showSeo,
  language,
  onChange,
  onValidityChange,
}: IComponentProps) {
  return (
    <ClientComponent
      value={value}
      showSeo={showSeo}
      language={language}
      onChange={onChange}
      onValidityChange={onValidityChange}
    />
  );
}
