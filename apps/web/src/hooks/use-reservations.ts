import {
  type ReservationInput,
  type ReservationListQuery,
  type ReservationUpdate,
  reservationSchema,
} from "@reseerve/shared";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch } from "@/lib/api";
import { resourcesKey } from "./use-resources";

export const reservationsKey = ["reservations"] as const;

export function useMyReservations(scope: "upcoming" | "past") {
  return useQuery({
    queryKey: [...reservationsKey, "me", scope],
    queryFn: () => apiFetch(`/reservations/me?scope=${scope}`, z.array(reservationSchema)),
  });
}

export function useAllReservations(filters: ReservationListQuery) {
  const params = new URLSearchParams(
    Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])),
  ).toString();
  return useQuery({
    queryKey: [...reservationsKey, "all", filters],
    queryFn: () =>
      apiFetch(`/reservations${params ? `?${params}` : ""}`, z.array(reservationSchema)),
    placeholderData: keepPreviousData,
  });
}

/** Reservas mudam a disponibilidade dos recursos: invalida as duas listas. */
function useInvalidateBookings() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: reservationsKey });
    queryClient.invalidateQueries({ queryKey: resourcesKey });
  };
}

export function useCreateReservation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: (input: ReservationInput) =>
      apiFetch("/reservations", reservationSchema, { method: "POST", json: input }),
    onSettled: invalidate,
  });
}

export function useUpdateReservation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ReservationUpdate }) =>
      apiFetch(`/reservations/${id}`, reservationSchema, { method: "PATCH", json: input }),
    onSettled: invalidate,
  });
}

export function useCancelReservation() {
  const invalidate = useInvalidateBookings();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/reservations/${id}/cancel`, reservationSchema, { method: "POST" }),
    onSettled: invalidate,
  });
}
