import { IComponentPropsExtended } from "./interface";
import { cn } from "@sps/shared-frontend-client-utils";
import { Component as KnowledgeModuleSource } from "@sps/knowledge/models/source/frontend/component";

export function Component(props: IComponentPropsExtended) {
  return (
    <div
      data-module="social"
      data-relation="profiles-to-knowledge-module-sources"
      data-id={props.data.id}
      data-variant={props.variant}
      className={cn("w-full flex flex-col", props.className)}
    >
      <KnowledgeModuleSource
        language={props.language}
        variant="find-by-id"
        isServer={props.isServer}
        id={props.data.knowledgeModuleSourceId}
      >
        {({ data: entity }) =>
          entity ? (
            <KnowledgeModuleSource
              key={entity.id}
              isServer={props.isServer}
              variant={entity.variant as any}
              data={entity}
              language={props.language}
            />
          ) : null
        }
      </KnowledgeModuleSource>
    </div>
  );
}
