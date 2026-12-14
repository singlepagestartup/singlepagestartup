import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const ru = props.language === "ru";
  return (
    <>
      {props.widgets}
      {props.loading && (
        <p role="status" className="text-sm text-muted-foreground">
          {ru ? "Проверяем доступ к файлам…" : "Checking file access…"}
        </p>
      )}
      {props.error && (
        <p role="alert" className="text-sm text-muted-foreground">
          {ru ? "Не удалось загрузить файлы" : "Files could not be loaded"}
        </p>
      )}
      {props.files}
    </>
  );
}
