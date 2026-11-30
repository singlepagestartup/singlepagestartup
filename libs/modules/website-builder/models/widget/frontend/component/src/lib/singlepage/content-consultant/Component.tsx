import { cn } from "@sps/shared-frontend-client-utils";
import { Component as ClientComponent } from "./ClientComponent";
import type { IComponentPropsExtended } from "./interface";

export function Component(props: IComponentPropsExtended) {
  const language = props.language ?? "en";
  const ru = language === "ru";
  const title =
    props.data.title?.[language] ||
    props.data.title?.en ||
    (ru ? "Консультант" : "Consultant");
  const description =
    props.data.description?.[language] ||
    props.data.description?.en ||
    (ru
      ? "Консультации, услуги и ваши заказы."
      : "Consultations, services and your orders.");

  return (
    <div
      id={props.data.anchor || undefined}
      data-module="website-builder"
      data-model="widget"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn(props.data.className, props.className)}
    >
      <ClientComponent
        title={title}
        description={description}
        closeLabel={ru ? "Закрыть панель" : "Close panel"}
      >
        {props.children}
      </ClientComponent>
    </div>
  );
}
