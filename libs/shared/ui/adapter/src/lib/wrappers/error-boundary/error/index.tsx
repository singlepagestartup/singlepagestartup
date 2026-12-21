import { variants as singlepage } from "./singlepage";
import { variants as startup } from "./startup";
import { ErrorBoundaryState } from "..";

export interface IError extends ErrorBoundaryState {
  variant: "simple";
}

const variants = {
  ...singlepage,
  ...startup,
};

export default function Error(props: IError) {
  const Comp = variants[props.variant as keyof typeof variants];

  if (!Comp) {
    return <></>;
  }

  return <Comp {...props} />;
}
