import { keepPreviousData, QueryClient, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { api, ApiError, type DocumentFilters } from "@/services/api";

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

export function usePublicConfig() {
  return useQuery({ queryKey: ["config"], queryFn: api.getConfig });
}

export function useAdminUsers() {
  return useQuery({ queryKey: ["admin-users"], queryFn: api.getAdminUsers });
}

export function useScope() {
  return useQuery({ queryKey: ["scope"], queryFn: api.getScope });
}

export function useConversations() {
  return useQuery({ queryKey: ["conversations"], queryFn: api.getConversations });
}

export function useCollections() {
  return useQuery({ queryKey: ["collections"], queryFn: api.getCollections });
}

export function useCollection(id: string | null) {
  return useQuery({
    queryKey: ["collection", id],
    queryFn: () => api.getCollection(id!),
    enabled: id !== null,
  });
}

export function useConversation(id: string | undefined) {
  return useQuery({
    queryKey: ["conversation", id],
    queryFn: () => api.getConversation(id!),
    enabled: id !== undefined,
  });
}

const PROCESSING_POLL_MS = 3000;

export function useDocuments(filters: DocumentFilters) {
  return useQuery({
    queryKey: ["documents", filters],
    queryFn: () => api.getDocuments(filters),
    // Keeps the current rows on screen while a new search or filter loads.
    placeholderData: keepPreviousData,
    refetchInterval: (query) =>
      query.state.data?.items.some(
        (document) => document.status === "uploaded" || document.status === "processing",
      )
        ? PROCESSING_POLL_MS
        : false,
  });
}

export function useDocument(id: string | undefined) {
  return useQuery({
    queryKey: ["document", id],
    queryFn: () => api.getDocument(id!),
    enabled: id !== undefined,
  });
}

/**
 * Loads a page image with the Bearer token, which a plain <img> can't send, and returns a URL
 * that an <img> can show. The URL is released when the page changes or the component goes away.
 */
export function usePageImage(documentId: string, pageNumber: number) {
  const query = useQuery({
    queryKey: ["page-image", documentId, pageNumber],
    queryFn: () => api.getPageImage(documentId, pageNumber),
  });
  const { data } = query;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!data) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(data);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [data]);

  return { url, query };
}
