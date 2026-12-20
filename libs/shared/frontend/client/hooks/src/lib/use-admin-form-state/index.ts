"use client";

import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
} from "react";
import type { UseMutationResult } from "@tanstack/react-query";

interface IAdminFormUpdate {
  id: string;
  onSuccess: (record: { id: string }) => void;
  onError: (error: Error) => void;
}

export const AdminFormUpdateContext = createContext<IAdminFormUpdate | null>(
  null,
);

export function useGetAdminFormState(props: {
  createEntity: UseMutationResult<any, any, any>;
  updateEntity: UseMutationResult<any, any, any>;
}) {
  const [status, setStatus] = useState<
    "idle" | "pending" | "success" | "error"
  >("idle");
  const update = props.updateEntity;
  const listener = useContext(AdminFormUpdateContext);
  // Follow the owning form's mutation, without replacing its callbacks or
  // listening to unrelated writes in the query cache.
  const reportUpdate = useEffectEvent(() => {
    if (!listener || listener.id !== update.variables?.id) return;
    if (update.isSuccess) listener.onSuccess(update.data);
    if (update.isError) listener.onError(update.error);
  });

  useEffect(() => {
    reportUpdate();
  }, [update.status, update.variables]);

  useEffect(() => {
    if (props.createEntity.isPending || props.updateEntity.isPending) {
      setStatus("pending");
      return;
    }

    const success =
      props.createEntity.isSuccess || props.updateEntity.isSuccess;
    if (!success && !props.createEntity.isError && !props.updateEntity.isError)
      return;
    setStatus(success ? "success" : "error");
    const timeout = setTimeout(() => setStatus("idle"), 5000);
    return () => clearTimeout(timeout);
  }, [
    props.createEntity.isPending,
    props.createEntity.isSuccess,
    props.createEntity.isError,
    props.updateEntity.isPending,
    props.updateEntity.isSuccess,
    props.updateEntity.isError,
  ]);

  return {
    status,
  };
}
