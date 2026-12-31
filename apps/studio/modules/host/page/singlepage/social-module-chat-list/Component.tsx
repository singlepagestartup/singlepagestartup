import { ChatWorkspace } from "./ClientComponent";
import { variant, type IComponentProps } from "./interface";

export function Component({
  language,
  empty,
  state,
  conversation,
  denied,
}: IComponentProps = {}) {
  return (
    <ChatWorkspace
      variant={variant}
      language={language}
      empty={empty}
      state={state}
      key={JSON.stringify([language, empty, conversation, denied])}
      conversation={conversation}
      denied={denied}
    />
  );
}
