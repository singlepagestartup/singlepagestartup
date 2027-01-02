"use client";
import { getLocalizedText } from "@sps/shared-utils/localized-text";

import { ContextMeter } from "./ContextMeter";
import { ChatCommandPicker } from "./ChatCommandPicker";
import {
  SelectedComposerPills,
  type SelectedComposerFile,
} from "./SelectedComposerPills";
import {
  storefrontChatCommands,
  attachedProductDraftKey,
  attachedProductDraftSchema,
  type IAttachedProductDraft,
  storefrontDialogIntent,
} from "@sps/rbac/models/subject/sdk/model";
import { useChatTyping } from "../hooks/use-chat-typing";
import { useChatComposer } from "../hooks/use-chat-composer";
import { ThreadMessagesCache } from "../hooks/use-thread-messages-refetch";
import type {
  IChatModelControls,
  KnowledgeChatCommand,
  SocialSkill,
} from "../types";
import type { IChatDialog } from "../interface";
import {
  filterSkillMentionOptions,
  getKnowledgeCommandMatch,
  getSkillMentionMatch,
  hasKnowledgeMention,
  knowledgeChatCommands,
  knowledgeMentionOption,
  shouldShowKnowledgeMentionOption,
} from "../utils";
import type { ICustomerWorkView } from "@sps/rbac/models/subject/sdk/model";
import { Form } from "@sps/shared-ui-shadcn";
import { cn } from "@sps/shared-frontend-client-utils";
import { ModelPicker } from "@sps/ui-adapter";
import { useSearchParams } from "next/navigation";
import { Package, Paperclip, Send, X } from "lucide-react";
import { Controller, useWatch } from "react-hook-form";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";

interface ComposerProps {
  messageInput?: Partial<NonNullable<ICustomerWorkView["messageInput"]>>;
  stageSkills?: ICustomerWorkView["stageSkills"];
  storefrontNavigation?: boolean;
  navigating?: boolean;
  onStorefrontCommand?: (command: string) => Promise<boolean>;
  loadingMessageInput?: boolean;
  isEmployeeChat?: boolean;
  hasAssignedAgent?: boolean;
  onEmployeeMessageSaved?: () => void;
  isCustomerWork: boolean;
  canUseKnowledge: boolean;
  clearSelectedSkills: () => void;
  isArtificialIntelligenceOpponent: boolean;
  isSkillOptionsLoading: boolean;
  language: string;
  /**
   * Stable callback-ref bridge to the timeline boundary: marks that the next
   * timeline render should scroll to bottom. No message-array props cross the
   * composer boundary (issue #195).
   */
  markShouldScrollToBottom: () => void;
  modelControls?: IChatModelControls;
  onRemoveSelectedSkill: (skillId: string) => void;
  onSkillSelect: (skill: SocialSkill) => void;
  profileSkills: SocialSkill[];
  /** Lets the shell focus the textarea (e.g. after a skill is saved). */
  registerFocusComposerTextArea: (focus: () => void) => void;
  selectedSkillIds: string[];
  selectedSkills: SocialSkill[];
  socialModuleChatId: string;
  socialModuleProfileId: string;
  socialModuleThreadId: string;
  subjectId: string;
  syncSelectedSkillsToDescription: (description?: string | null) => void;
  threadMessagesCache?: ThreadMessagesCache;
  dialog?: Pick<IChatDialog, "onSendMessage" | "isSending">;
}

/**
 * Composer boundary (issue #195): owns the message form and the single create
 * mutation. AI reaction intent is persisted with that message and all
 * orchestration stays on the backend. Keystrokes, submit pending-state flips,
 * and the create-success cache append stay inside this component — the chat
 * shell and timeline never rerender because of composer activity.
 */
export function Composer(props: ComposerProps) {
  const searchParams = useSearchParams();
  const entryId = !props.dialog && searchParams?.get("question");
  const key = attachedProductDraftKey(
    props.subjectId,
    props.socialModuleChatId,
    props.socialModuleThreadId,
    entryId || "",
  );
  return (
    <ThreadComposer key={key} {...props} draftKey={entryId ? key : undefined} />
  );
}

function ThreadComposer(props: ComposerProps & { draftKey?: string }) {
  const { draftKey } = props;
  const typing = useChatTyping(props);
  const ru = props.language === "ru";
  const allowFileInput =
    !props.loadingMessageInput && props.messageInput?.attachments !== false;
  const keyboardHintId = useId();
  const keyboardHint = ru
    ? "Enter — отправить. Shift+Enter — новая строка."
    : "Enter to send. Shift+Enter for a new line.";
  const { modelControls } = props;
  const [attachedProduct, setAttachedProduct] =
    useState<IAttachedProductDraft>();
  const [draftLoaded, setDraftLoaded] = useState(!draftKey);
  useEffect(() => {
    if (draftKey) {
      try {
        const raw = sessionStorage.getItem(draftKey);
        const product =
          raw && attachedProductDraftSchema.safeParse(JSON.parse(raw)).data;
        setAttachedProduct(product || undefined);
      } catch {
        setAttachedProduct(undefined);
      }
      setDraftLoaded(true);
    }
  }, [draftKey]);
  function clearAttachedProduct() {
    if (draftKey) {
      sessionStorage.removeItem(draftKey);
      sessionStorage.removeItem(draftKey + ":send");
      setAttachedProduct(undefined);
    }
  }
  const composer = useChatComposer({
    isCustomerWork: props.isCustomerWork,
    attachedProduct,
    clearAttachedProduct,
    draftKey,
    isEmployeeChat: props.isEmployeeChat,
    onEmployeeMessageSaved: props.onEmployeeMessageSaved,
    subjectId: props.subjectId,
    socialModuleProfileId: props.socialModuleProfileId,
    socialModuleChatId: props.socialModuleChatId,
    socialModuleThreadId: props.socialModuleThreadId,
    clearSelectedSkills: props.clearSelectedSkills,
    markShouldScrollToBottom: props.markShouldScrollToBottom,
    modelId: modelControls?.selectedModelId ?? "auto",
    reasoning: modelControls?.selectedReasoning ?? "auto",
    persistAiReactionRequest:
      props.isArtificialIntelligenceOpponent && !props.isEmployeeChat,
    profileSkills: props.profileSkills,
    selectedSkillIds: props.selectedSkillIds,
    threadMessagesCache: props.threadMessagesCache,
    onSendMessage: props.dialog?.onSendMessage,
    onStorefrontCommand: props.onStorefrontCommand,
  });

  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissedText, setDismissedText] = useState<string>();
  const pickerId = useId();

  // Reactive form subscriptions live HERE, at the lowest component that needs
  // them, so composer keystrokes rerender only the composer - never the
  // message timeline (issue #195 rerender isolation). useWatch (not
  // form.watch) is mandatory: form.watch re-renders the useForm host
  // component.
  const description = useWatch({
    control: composer.form.control,
    name: "description",
  });
  const selectedFiles = useWatch({
    control: composer.form.control,
    name: "files",
  });

  useEffect(() => {
    props.registerFocusComposerTextArea(composer.focusComposerTextArea);
  }, [composer.focusComposerTextArea, props.registerFocusComposerTextArea]);

  // Keeps selected skills in sync with typed /skill commands. The skill-selection
  // state lives in the shell, but its setter bails out when nothing changed,
  // so plain typing does not rerender the shell.
  useEffect(() => {
    if (!props.isEmployeeChat)
      props.syncSelectedSkillsToDescription(description);
  }, [
    description,
    props.isEmployeeChat,
    props.syncSelectedSkillsToDescription,
  ]);

  const fileSequence = useRef(0);
  const fileIds = useRef(new WeakMap<File, string>());

  function isFileArray(files: unknown[]): files is File[] {
    return (
      typeof File !== "undefined" &&
      files.every((file) => {
        return file instanceof File;
      })
    );
  }

  function isStringArray(files: unknown[]): files is string[] {
    return files.every((file) => {
      return typeof file === "string";
    });
  }

  const selectedFileItems = useMemo<SelectedComposerFile[]>(() => {
    if (!Array.isArray(selectedFiles)) {
      return [];
    }

    return selectedFiles.map((file, index) => {
      return {
        id:
          typeof file === "string"
            ? `stored:${index}:${file}`
            : (fileIds.current.get(file) ?? `local:${index}`),
        name: typeof file === "string" ? file : file.name,
        file: typeof file === "string" ? undefined : file,
      };
    });
  }, [selectedFiles]);
  const isSending =
    props.navigating ||
    (props.dialog?.isSending ?? composer.createMessage.isPending);
  const allowAttachments =
    allowFileInput && draftLoaded && !attachedProduct && !isSending;
  const [draggingFiles, setDraggingFiles] = useState(false);
  const dragDepth = useRef(0);

  function appendFiles(list: FileList | null) {
    if (!allowAttachments || !list?.length) return;
    const added = Array.from(list);
    for (const file of added) {
      if (!fileIds.current.has(file)) {
        fileIds.current.set(file, `local-file-${++fileSequence.current}`);
      }
    }
    const current = composer.form.getValues("files");
    composer.form.setValue(
      "files",
      current && isFileArray(current) ? [...current, ...added] : added,
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );
  }

  // During dragover browsers expose the types, but the file bytes are only available on drop.
  function captureFiles(event: DragEvent<HTMLFormElement>) {
    if (
      !event.dataTransfer.types.includes("Files") &&
      !event.dataTransfer.files.length
    )
      return false;
    // Keep file drops out of the browser's navigation and the attachment reorder handlers.
    event.preventDefault();
    event.stopPropagation();
    return true;
  }

  function endFileDrag() {
    dragDepth.current = 0;
    setDraggingFiles(false);
  }

  const canSubmit =
    (Boolean(description?.trim()) || selectedFileItems.length > 0) &&
    (!modelControls?.isSelectionUnavailable ||
      (props.storefrontNavigation &&
        !attachedProduct &&
        !selectedFileItems.length &&
        storefrontDialogIntent(description ?? ""))) &&
    draftLoaded &&
    !(
      attachedProduct &&
      (!description?.trim() || selectedFileItems.length > 0)
    ) &&
    !isSending;

  const slash = getKnowledgeCommandMatch(description);
  const mention = getSkillMentionMatch(description);
  const match = slash ?? mention;
  const prefix = slash ? "/" : "@";
  const query = match?.query.toLowerCase() ?? "";
  const canNavigate = Boolean(props.dialog || props.storefrontNavigation);
  const atStart = match && !description?.slice(0, match.startIndex).trim();
  const options: KnowledgeChatCommand[] = [];
  if (slash && canNavigate && atStart && !selectedFileItems.length) {
    for (const command of storefrontChatCommands) {
      options.push({
        value: `/${command.command}`,
        title: ru ? command.ru : command.en,
      });
    }
  }
  if (match) {
    for (const skill of props.stageSkills ?? []) {
      options.push({
        value: `${prefix}${skill.slug}`,
        title: skill.title || skill.slug,
      });
    }
    if (props.canUseKnowledge && slash) options.push(...knowledgeChatCommands);
    if (
      props.canUseKnowledge &&
      mention &&
      shouldShowKnowledgeMentionOption(description)
    ) {
      options.push({
        value: "@knowledge",
        title: knowledgeMentionOption.title,
      });
    }
  }
  const commands = options.filter(
    ({ value, title }) =>
      value.slice(1).toLowerCase().includes(query) ||
      title.toLowerCase().includes(query),
  );
  const skills =
    props.canUseKnowledge && match
      ? filterSkillMentionOptions(props.profileSkills, description)
      : [];
  const count = commands.length + skills.length;
  const pickerOpen = Boolean(
    match &&
    (props.canUseKnowledge || props.stageSkills || canNavigate) &&
    dismissedText !== description,
  );
  const isKnowledgeSearchSelected =
    props.canUseKnowledge && hasKnowledgeMention(description);
  const optionSignature = [
    ...commands.map(({ value }) => value),
    ...skills.map(({ id }) => id),
  ].join(":");
  useEffect(() => {
    setActiveIndex(0);
  }, [prefix, optionSignature]);

  function insertCommand(value: string) {
    if (!match) return;
    const token = hasKnowledgeMention(description)
      ? value.replace(/^@knowledge\s+/i, "")
      : value;
    composer.form.setValue(
      "description",
      `${(description ?? "").slice(0, match.startIndex)}${token} `,
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );
    composer.focusComposerTextArea();
  }

  function selectSkill(skill: SocialSkill) {
    props.onSkillSelect(skill);
    insertCommand(`${prefix}${skill.slug}`);
  }

  function removeKnowledgeMention() {
    const currentDescription = composer.form.getValues("description") || "";
    const nextDescription = currentDescription
      .replace(/(^|\s)@knowledge(?=\s|$)\s*/i, "$1")
      .replace(/(^|\s)\/knowledge(?=\s|$)\s*/i, "$1")
      .replace(/\s{2,}/g, " ")
      .trimStart();

    composer.form.setValue("description", nextDescription, {
      shouldDirty: true,
      shouldValidate: true,
    });
    composer.focusComposerTextArea();
  }

  function removeSelectedSkill(skillId: string) {
    const skill = props.profileSkills.find((item) => {
      return item.id === skillId;
    });

    if (skill) {
      const currentDescription = composer.form.getValues("description") || "";
      const escapedSlug = skill.slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const nextDescription = currentDescription
        .replace(
          new RegExp(`(^|\\s)[@/]${escapedSlug}(?=\\s|$)\\s*`, "i"),
          "$1",
        )
        .replace(/\s{2,}/g, " ")
        .trimStart();

      composer.form.setValue("description", nextDescription, {
        shouldDirty: true,
        shouldValidate: true,
      });
    }

    props.onRemoveSelectedSkill(skillId);
    composer.focusComposerTextArea();
  }

  const removeSelectedFile = useCallback(
    (fileId: string) => {
      const index = selectedFileItems.findIndex((item) => item.id === fileId);
      const files = composer.form.getValues("files");
      if (index < 0 || !files) return;
      const nextFiles = files.filter((_, itemIndex) => itemIndex !== index);
      const nextValue = nextFiles.length
        ? isFileArray(nextFiles) || isStringArray(nextFiles)
          ? nextFiles
          : undefined
        : undefined;

      composer.form.setValue("files", nextValue, {
        shouldDirty: true,
        shouldValidate: true,
      });

      if (composer.fileInputRef.current) {
        composer.fileInputRef.current.value = "";
      }
    },
    [composer.fileInputRef, composer.form, selectedFileItems],
  );

  const reorderSelectedFile = useCallback(
    (fileId: string, targetId: string) => {
      const from = selectedFileItems.findIndex((item) => item.id === fileId);
      const to = selectedFileItems.findIndex((item) => item.id === targetId);
      const files = composer.form.getValues("files");
      if (from < 0 || to < 0 || from === to || !files) return;
      const nextFiles = [...files];
      const [moved] = nextFiles.splice(from, 1);
      nextFiles.splice(to, 0, moved);
      if (isFileArray(nextFiles) || isStringArray(nextFiles)) {
        composer.form.setValue("files", nextFiles, {
          shouldDirty: true,
          shouldValidate: true,
        });
      }
    },
    [composer.form, selectedFileItems],
  );

  function onComposerTextareaKeyDown(
    event: KeyboardEvent<HTMLTextAreaElement>,
  ) {
    if (event.nativeEvent.isComposing) return;
    if (pickerOpen && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setDismissedText(description);
      return;
    }
    if (pickerOpen && count && !event.shiftKey) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActiveIndex((index) => (index + step + count) % count);
        return;
      }
      const option = commands[activeIndex];
      const skill = skills[activeIndex - commands.length];
      const exact = option?.value ?? (skill && `${prefix}${skill.slug}`);
      if (
        event.key === "Tab" ||
        (event.key === "Enter" &&
          match?.query.toLowerCase() !== exact?.slice(1).toLowerCase())
      ) {
        event.preventDefault();
        if (option) insertCommand(option.insertValue ?? option.value);
        else if (skill) selectSkill(skill);
        return;
      }
    }

    if (event.key !== "Enter" || event.shiftKey) {
      return;
    }

    event.preventDefault();
    if (!canSubmit) return;
    typing.stop();
    void composer.form.handleSubmit(composer.onSubmit)();
  }

  const showModelPicker =
    modelControls &&
    (modelControls.mode === "assistant" ||
      modelControls.modelGroups.some(({ models }) => models.length) ||
      modelControls.isSelectionUnavailable);

  return (
    <Form {...composer.form}>
      <form
        className="max-h-[75%] min-w-0 shrink-0 overflow-y-auto border-t border-border p-4"
        onDragEnterCapture={(event) => {
          if (!captureFiles(event)) return;
          dragDepth.current++;
          if (dragDepth.current === 1) setDraggingFiles(true);
        }}
        onDragOverCapture={(event) => {
          if (!captureFiles(event)) return;
          event.dataTransfer.dropEffect = allowAttachments ? "copy" : "none";
        }}
        onDragLeaveCapture={() => {
          if (dragDepth.current > 0 && --dragDepth.current === 0) endFileDrag();
        }}
        onDropCapture={(event) => {
          if (!captureFiles(event)) return;
          endFileDrag();
          appendFiles(event.dataTransfer.files);
        }}
        onSubmit={composer.form.handleSubmit(async (data) => {
          if (canSubmit) {
            typing.stop();
            await composer.onSubmit(data);
          }
        })}
      >
        {pickerOpen && (
          <ChatCommandPicker
            id={pickerId}
            activeIndex={activeIndex}
            commands={commands}
            language={props.language}
            onSelect={(option) =>
              insertCommand(option.insertValue ?? option.value)
            }
            onSkillSelect={selectSkill}
            skills={skills}
            prefix={prefix}
          />
        )}
        <input
          disabled={!allowAttachments}
          ref={composer.fileInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            appendFiles(event.currentTarget.files);
            event.currentTarget.value = "";
          }}
        />
        {attachedProduct && composer.createMessage.isError && (
          <p role="alert" className="mb-2 text-sm text-destructive">
            {ru
              ? "Не удалось отправить вопрос с товаром. Попробуйте ещё раз или уберите товар."
              : "Couldn't send the product question. Try again or remove the product."}
          </p>
        )}
        <div className="relative min-w-0 rounded-2xl border border-border p-3">
          {draggingFiles && allowAttachments && (
            <div
              role="status"
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-primary bg-background/95 p-3 text-center text-sm font-medium"
            >
              <Paperclip aria-hidden="true" className="size-4 shrink-0" />
              {ru
                ? "Отпустите файлы, чтобы прикрепить"
                : "Drop files to attach"}
            </div>
          )}
          {attachedProduct && (
            <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-lg border border-border bg-muted px-2 py-1 text-sm">
              <Package className="size-4 shrink-0" aria-hidden="true" />
              <span className="break-words">
                {[
                  getLocalizedText(
                    attachedProduct.title,
                    props.language,
                    props.language === "ru" ? "Товар" : "Product",
                  ),
                  attachedProduct.configurationKey,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <button
                type="button"
                disabled={isSending}
                onClick={clearAttachedProduct}
                className="rounded p-1 hover:bg-background focus-visible:outline-ring"
                aria-label={ru ? "Убрать товар" : "Remove product"}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
          <SelectedComposerPills
            files={selectedFileItems}
            isKnowledgeSearchSelected={isKnowledgeSearchSelected}
            skills={props.selectedSkills}
            language={props.language}
            onRemoveKnowledgeSearch={removeKnowledgeMention}
            onRemoveFile={removeSelectedFile}
            onReorderFile={reorderSelectedFile}
            onRemoveSkill={removeSelectedSkill}
          />
          <span id={keyboardHintId} className="sr-only">
            {keyboardHint}
          </span>
          <Controller
            name="description"
            control={composer.form.control}
            render={({ field }) => (
              <textarea
                {...field}
                ref={(element) => {
                  field.ref(element);
                  composer.textareaRef.current = element;
                }}
                aria-label={ru ? "Сообщение" : "Message"}
                aria-describedby={keyboardHintId}
                aria-controls={pickerOpen ? pickerId : undefined}
                aria-autocomplete="list"
                placeholder={keyboardHint}
                maxLength={props.messageInput?.maxTextLength}
                rows={props.dialog ? 2 : 4}
                className={cn(
                  "field-sizing-content max-h-[min(50dvh,480px)] w-full resize-y rounded-lg bg-transparent text-base leading-6 outline-none placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                  props.dialog ? "min-h-12" : "min-h-[min(8rem,50dvh)]",
                )}
                onChange={(event) => {
                  setDismissedText(undefined);
                  field.onChange(event);
                  typing.input(event.currentTarget.value);
                }}
                onBlur={() => {
                  field.onBlur();
                  typing.stop();
                }}
                onKeyDown={onComposerTextareaKeyDown}
              />
            )}
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {allowFileInput && !attachedProduct && (
              <button
                type="button"
                disabled={!allowAttachments}
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-md text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                onClick={() => composer.fileInputRef.current?.click()}
              >
                <Paperclip className="size-4" aria-hidden="true" />
                {ru ? "Прикрепить файлы" : "Attach files"}
              </button>
            )}
            <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
              {(props.isEmployeeChat ||
                props.isArtificialIntelligenceOpponent ||
                props.hasAssignedAgent) && (
                <ContextMeter
                  subjectId={props.subjectId}
                  socialModuleChatId={props.socialModuleChatId}
                  socialModuleThreadId={props.socialModuleThreadId}
                  socialModuleProfileId={props.socialModuleProfileId}
                  language={props.language}
                  models={modelControls}
                />
              )}
              {modelControls?.fixedModelLabel && (
                <span className="text-xs text-muted-foreground opacity-75">
                  {modelControls.fixedModelLabel}
                  {modelControls.fixedModelReasoning &&
                    ` · ${modelControls.fixedModelReasoning.label.toLowerCase()}`}
                </span>
              )}
              {showModelPicker && !modelControls.fixedModelLabel && (
                <ModelPicker
                  key={props.socialModuleThreadId}
                  {...modelControls}
                  language={props.language}
                  modelLabel={
                    props.isCustomerWork || props.isEmployeeChat
                      ? ru
                        ? "Модель ответа"
                        : "Reply model"
                      : ru
                        ? "Выбрать модель OpenRouter"
                        : "Select OpenRouter model"
                  }
                  autoLabel={
                    props.isCustomerWork || props.isEmployeeChat
                      ? ru
                        ? props.isEmployeeChat
                          ? "Модель сотрудника"
                          : "Модель этапа"
                        : props.isEmployeeChat
                          ? "Employee default"
                          : "Stage default"
                      : ru
                        ? "Авто"
                        : "Auto"
                  }
                  reasoningControlLabel={
                    props.isCustomerWork || props.isEmployeeChat
                      ? undefined
                      : ru
                        ? "Выбрать режим рассуждения OpenRouter"
                        : "Select OpenRouter thinking"
                  }
                  showModelDescription={
                    props.isCustomerWork || props.isEmployeeChat
                  }
                />
              )}
              <button
                type="submit"
                className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                disabled={!canSubmit}
                aria-label={ru ? "Отправить сообщение" : "Send message"}
              >
                <Send className="size-4" aria-hidden="true" />
                {isSending
                  ? ru
                    ? "Отправляем…"
                    : "Sending…"
                  : ru
                    ? "Отправить"
                    : "Send"}
              </button>
            </div>
          </div>
        </div>
      </form>
    </Form>
  );
}
