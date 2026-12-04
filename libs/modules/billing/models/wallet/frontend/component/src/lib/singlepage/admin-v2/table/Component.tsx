import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  return (
    <section className="grid min-w-0 gap-4" aria-label="Wallets">
      <h1 className="text-3xl font-bold tracking-tight">Wallets</h1>
      {props.recordsTable}
    </section>
  );
}
