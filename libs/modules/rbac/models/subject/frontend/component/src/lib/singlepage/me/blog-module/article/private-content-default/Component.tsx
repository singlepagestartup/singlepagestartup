import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
  return (
    <>
      {props.widgets}
      {props.loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {ru ? "Проверяем доступ…" : "Checking access…"}
        </p>
      )}
      {props.files}
    </>
  );
}
