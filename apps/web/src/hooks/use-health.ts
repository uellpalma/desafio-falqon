import { healthResponseSchema } from "@reseerve/shared";
import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";

export const healthQueryKey = ["health"] as const;

export function useHealth() {
  return useQuery({
    queryKey: healthQueryKey,
    // 503 ainda traz um corpo válido (status "degraded")
    queryFn: () => apiFetch("/health", healthResponseSchema, { acceptStatus: [503] }),
    refetchInterval: 15_000,
  });
}
