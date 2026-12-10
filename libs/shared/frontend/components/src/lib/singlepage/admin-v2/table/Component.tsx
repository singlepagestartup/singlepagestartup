import { IComponentProps, IComponentPropsExtended } from "./interface";

export function Component<M extends { id?: string }, V>(
  props: Omit<IComponentPropsExtended<M, V, IComponentProps<M, V>>, "data"> & {
    data: readonly M[];
  },
) {
  return props.children;
}
