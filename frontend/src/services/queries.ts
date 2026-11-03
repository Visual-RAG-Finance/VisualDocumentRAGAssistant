import { QueryClient, useQuery } from "@tanstack/react-query";

import { api, ApiError } from "@/services/api";

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // A 4xx will not change by asking again, so only retry server and network errors.
        retry: (failureCount, error) =>
          !(error instanceof ApiError && error.status < 500) && failureCount < 2,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function useMe() {
  return useQuery({ queryKey: ["me"], queryFn: api.getMe });
}

export function useScope() {
  return useQuery({ queryKey: ["scope"], queryFn: api.getScope });
}

export function useConversations() {
  return useQuery({ queryKey: ["conversations"], queryFn: api.getConversations });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: ["conversation", id],
    queryFn: () => api.getConversation(id!),
    enabled: id !== undefined,
  });
}
