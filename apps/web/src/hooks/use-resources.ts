import {
  type ResourceInput,
  type ResourceType,
  type ResourceUpdate,
  resourceSchema,
  resourceUpdateResponseSchema,
} from "@reseerve/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "@/lib/api";

export const resourcesKey = ["resources"] as const;

export type ResourceFilters = {
  type?: ResourceType;
  locationId?: string;
  /** Com start/end, cada recurso vem com `available` (AC-08). */
  start?: string;
  end?: string;
  includeInactive?: boolean;
};

function toQueryString(filters: ResourceFilters): string {
  const params = new URLSearchParams();
  if (filters.type) params.set("type", filters.type);
  if (filters.locationId) params.set("locationId", filters.locationId);
  if (filters.start && filters.end) {
    params.set("start", filters.start);
    params.set("end", filters.end);
  }
  if (filters.includeInactive) params.set("includeInactive", "true");
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

export function useResources(filters: ResourceFilters, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...resourcesKey, filters],
    queryFn: () => apiFetch(`/resources${toQueryString(filters)}`, z.array(resourceSchema)),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}

export function useCreateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: ResourceInput) =>
      apiFetch("/resources", resourceSchema, { method: "POST", json: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: resourcesKey }),
  });
}

/** AC-07a: desativar devolve quantas reservas futuras continuam válidas. */
export function useUpdateResource() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ResourceUpdate }) =>
      apiFetch(`/resources/${id}`, resourceUpdateResponseSchema, { method: "PATCH", json: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: resourcesKey });
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });
}
