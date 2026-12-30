import { ChatWorkspace } from "./ClientComponent";
import { variant, type IComponentProps } from "./interface";

export function Component({ language, empty, state }: IComponentProps = {}) {
  return (
    <ChatWorkspace
      variant={variant}
      language={language}
      empty={empty}
      state={state}
    />
  );
}
