"use client";
import { api } from "@sps/host/models/page/sdk/server";
import {
  route,
  clientHost,
  type IIndexingCheck,
  type IIndexingPagesInput,
  type IIndexingSubmitInput,
} from "@sps/host/models/page/sdk/model";
import { queryClient } from "@sps/shared-frontend-client-api";
import { authorization } from "@sps/shared-frontend-client-utils";
import { useQuery, useMutation } from "@tanstack/react-query";

const indexingCheckKey = [route + "/indexing/check"];
function indexingOptions(signal?: AbortSignal) {
  return {
    host: clientHost,
    options: { headers: authorization.headers(), signal },
  };
}
export function indexingCheck() {
  return useQuery({
    queryKey: indexingCheckKey,
    queryFn: ({ signal }) => api.indexingCheck(indexingOptions(signal)),
    enabled: false,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
export function indexingScan() {
  return useMutation({
    mutationKey: [route + "/indexing/scan"],
    mutationFn: () => api.indexingScan(indexingOptions()),
    onSuccess: (scan) => {
      queryClient.setQueryData<IIndexingCheck>(indexingCheckKey, (previous) =>
        previous ? { ...previous, scan } : previous,
      );
    },
    gcTime: 0,
    retry: false,
  });
}
export function indexingPageFind({ params }: { params: IIndexingPagesInput }) {
  return useQuery({
    queryKey: [route + "/indexing/pages", params],
    queryFn: ({ signal }) =>
      api.indexingPageFind({ ...indexingOptions(signal), params }),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
export function indexingSubmit() {
  return useMutation({
    mutationKey: [route + "/indexing/submit"],
    mutationFn: ({ data }: { data: IIndexingSubmitInput }) =>
      api.indexingSubmit({ ...indexingOptions(), data }),
    gcTime: 0,
    retry: false,
  });
}
