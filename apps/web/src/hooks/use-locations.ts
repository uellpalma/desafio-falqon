import {
  type LocationInput,
  locationSchema,
  locationUpdateResponseSchema,
  reservationSchema,
} from "@reseerve/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "@/lib/api";

export const locationsKey = ["locations"] as const;

export function useLocations() {
  return useQuery({
    queryKey: locationsKey,
    queryFn: () => apiFetch("/locations", z.array(locationSchema)),
  });
}

export function useCreateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: LocationInput) =>
      apiFetch("/locations", locationSchema, { method: "POST", json: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: locationsKey }),
  });
}

/** RN-10: a resposta traz quantas reservas futuras ficaram fora do novo horário. */
export function useUpdateLocation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: LocationInput }) =>
      apiFetch(`/locations/${id}`, locationUpdateResponseSchema, { method: "PUT", json: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: locationsKey });
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });
}

export function useReservationsOutsideHours(locationId: string | null) {
  return useQuery({
    queryKey: [...locationsKey, locationId, "outside-hours"],
    queryFn: () =>
      apiFetch(`/locations/${locationId}/reservations-outside-hours`, z.array(reservationSchema)),
    enabled: locationId !== null,
  });
}
