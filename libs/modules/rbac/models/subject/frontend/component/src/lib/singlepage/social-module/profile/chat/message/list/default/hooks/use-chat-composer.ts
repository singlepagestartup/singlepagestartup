"use client";

import { ChatMessageFormValues, chatMessageFormSchema } from "../schemas";
import type { IChatDialog } from "../interface";
import { OpenRouterReasoningValue, SocialSkill } from "../types";
import { hasKnowledgeMention } from "../utils";
import { ThreadMessagesCache } from "./use-thread-messages-refetch";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@sps/rbac/models/subject/sdk/client";
import {
  RBAC_AI_REACTION_REQUEST_METADATA_KEY,
  storefrontDialogIntent,
  type IAttachedProductDraft,
} from "@sps/rbac/models/subject/sdk/model";
import { PROVIDER_MODEL_SELECTION_METADATA_KEY } from "@sps/rbac/models/subject/sdk/model/src/lib/provider-connections";
import { useCallback, useRef } from "react";
import { useForm } from "react-hook-form";

interface UseChatComposerProps {
  draftKey?: string;
  attachedProduct?: IAttachedProductDraft;
  clearAttachedProduct?: () => void;
  isEmployeeChat?: boolean;
  onEmployeeMessageSaved?: () => void;
  isCustomerWork: boolean;
  clearSelectedSkills: () => void;
  markShouldScrollToBottom: () => void;
  modelId: string;
  reasoning: OpenRouterReasoningValue;
  persistAiReactionRequest: boolean;
  profileSkills: SocialSkill[];
  selectedSkillIds: string[];
  socialModuleChatId: string;
  socialModuleProfileId: string;
  socialModuleThreadId: string;
  subjectId: string;
  threadMessagesCache?: ThreadMessagesCache;
  onSendMessage?: IChatDialog["onSendMessage"];
  onStorefrontCommand?: (command: string) => Promise<boolean>;
}

export function useChatComposer(props: UseChatComposerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const lastSend = useRef<
    | {
        threadId: string;
        offerId?: string;
        text: string;
        files: ChatMessageFormValues["files"];
        modelId: string;
        reasoning: OpenRouterReasoningValue;
        id: string;
      }
    | undefined
  >(undefined);
  const form = useForm<ChatMessageFormValues>({
    resolver: zodResolver(chatMessageFormSchema),
    defaultValues: {
      description: "",
    },
  });
  const socialCreateMessage =
    api.socialModuleProfileFindByIdChatFindByIdThreadFindByIdMessageCreate({
      id: props.subjectId,
      socialModuleProfileId: props.socialModuleProfileId,
      socialModuleChatId: props.socialModuleChatId,
      socialModuleThreadId: props.socialModuleThreadId,
    });
  const focusComposerTextArea = useCallback(() => {
    window.requestAnimationFrame(() => {
      const textarea = textareaRef.current;

      if (!textarea) {
        return;
      }

      textarea.focus();
      textarea.selectionStart = textarea.value.length;
      textarea.selectionEnd = textarea.value.length;
    });
  }, []);

  async function onSubmit(data: ChatMessageFormValues) {
    props.markShouldScrollToBottom();
    if (props.onSendMessage) {
      const files =
        data.files?.filter((file): file is File => typeof file !== "string") ??
        [];
      if (await props.onSendMessage(data.description, files)) {
        resetComposer();
      }
      return;
    }
    if (
      !props.attachedProduct &&
      props.onStorefrontCommand &&
      !data.files?.length &&
      storefrontDialogIntent(data.description)
    ) {
      if (await props.onStorefrontCommand(data.description.trim()))
        resetComposer();
      return;
    }
    const appliedSkillIds = [...props.selectedSkillIds];
    const isKnowledgeSearchSelected =
      !props.isCustomerWork && hasKnowledgeMention(data.description);
    const product = props.attachedProduct;
    const messageMetadata = {
      ...(product && {
        attachedProduct: {
          storeId: product.storeId,
          productId: product.productId,
          offerId: product.offerId,
        },
      }),
      ...(props.isCustomerWork || props.isEmployeeChat
        ? {
            [PROVIDER_MODEL_SELECTION_METADATA_KEY]: {
              modelId: props.modelId,
              ...(props.reasoning !== "auto" && { reasoning: props.reasoning }),
            },
          }
        : {}),
      ...(appliedSkillIds.length
        ? {
            socialSkillMentions: appliedSkillIds.map((skillId) => {
              const skill = props.profileSkills.find((item) => {
                return item.id === skillId;
              });

              return {
                skillId,
                slug: skill?.slug || null,
              };
            }),
          }
        : {}),
      ...(isKnowledgeSearchSelected
        ? {
            knowledgeMention: {
              slug: "knowledge",
              useKnowledgeSearch: true,
            },
          }
        : {}),
      ...(props.persistAiReactionRequest
        ? {
            [RBAC_AI_REACTION_REQUEST_METADATA_KEY]: {
              version: 1,
              modelId: props.modelId,
              reasoning: props.reasoning,
              skillIds: appliedSkillIds,
              useKnowledgeSearch: isKnowledgeSearchSelected,
            },
          }
        : {}),
    };
    const hasMessageMetadata = Object.keys(messageMetadata).length > 0;

    if (socialCreateMessage.isPending) return;
    const deduplicate =
      props.isCustomerWork || props.isEmployeeChat || Boolean(product);
    if (
      deduplicate &&
      (lastSend.current?.threadId !== props.socialModuleThreadId ||
        lastSend.current.text !== data.description ||
        lastSend.current.offerId !== product?.offerId ||
        lastSend.current.modelId !== props.modelId ||
        lastSend.current.reasoning !== props.reasoning ||
        lastSend.current.files?.length !== data.files?.length ||
        data.files?.some(
          (file, index) => file !== lastSend.current?.files?.[index],
        ))
    ) {
      let id: string = crypto.randomUUID();
      if (product && props.draftKey) {
        // Preserve the request key across a refresh while delivery is uncertain.
        const retryKey = props.draftKey + ":send";
        const signature = JSON.stringify([
          product.offerId,
          data.description,
          props.modelId,
          props.reasoning,
        ]);
        const saved = sessionStorage.getItem(retryKey);
        if (saved) {
          const previous = JSON.parse(saved);
          if (
            previous.signature === signature &&
            typeof previous.id === "string"
          ) {
            id = previous.id;
          }
        }
        sessionStorage.setItem(retryKey, JSON.stringify({ id, signature }));
      }
      lastSend.current = {
        threadId: props.socialModuleThreadId,
        text: data.description,
        offerId: product?.offerId,
        files: data.files,
        modelId: props.modelId,
        reasoning: props.reasoning,
        id,
      };
    }

    socialCreateMessage.mutate(
      {
        id: props.subjectId,
        socialModuleProfileId: props.socialModuleProfileId,
        socialModuleChatId: props.socialModuleChatId,
        socialModuleThreadId: props.socialModuleThreadId,
        data: {
          description: data.description,
          ...(deduplicate && lastSend.current
            ? { sourceSystemId: lastSend.current.id }
            : {}),
          files: data.files,
          ...(hasMessageMetadata
            ? {
                metadata: messageMetadata,
              }
            : {}),
        },
      },
      {
        onSuccess(createdMessage) {
          // Targeted append (exact server response) instead of a full
          // invalidation - the timeline gains one row without refetching.
          // WS topic invalidation remains the background consistency check.
          if (createdMessage?.id) {
            props.threadMessagesCache?.append(createdMessage);
          } else {
            props.threadMessagesCache?.refetch();
          }
          props.onEmployeeMessageSaved?.();
          props.clearAttachedProduct?.();
          lastSend.current = undefined;
          resetComposer();
        },
      },
    );
  }

  function resetComposer() {
    form.reset({
      description: "",
      files: undefined,
    });
    props.clearSelectedSkills();

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  return {
    createMessage: socialCreateMessage,
    fileInputRef,
    focusComposerTextArea,
    form,
    onSubmit,
    resetComposer,
    textareaRef,
  };
}
