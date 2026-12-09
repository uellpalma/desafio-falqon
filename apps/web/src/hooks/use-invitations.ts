import {
  type AcceptInvitationInput,
  type InvitationInput,
  invitationCreatedSchema,
  invitationPreviewSchema,
  invitationSchema,
  userSchema,
} from "@reseerve/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { apiFetch, apiSend } from "@/lib/api";
import { meQueryKey } from "@/lib/query-client";

const invitationsKey = ["invitations"] as const;

/** Link público do convite: o token só existe na resposta de criar/reenviar. */
export function invitationLink(token: string): string {
  return `${window.location.origin}/invite/${token}`;
}

export function useInvitations() {
  return useQuery({
    queryKey: invitationsKey,
    queryFn: () => apiFetch("/invitations", z.array(invitationSchema)),
  });
}

export function useCreateInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: InvitationInput) =>
      apiFetch("/invitations", invitationCreatedSchema, { method: "POST", json: input }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationsKey }),
  });
}

export function useResendInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/invitations/${id}/resend`, invitationCreatedSchema, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationsKey }),
  });
}

export function useRevokeInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiSend(`/invitations/${id}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: invitationsKey }),
  });
}

export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: ["invitation-preview", token],
    queryFn: () => apiFetch(`/invitations/accept/${token}`, invitationPreviewSchema),
    retry: false,
  });
}

export function useAcceptInvitation(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AcceptInvitationInput) =>
      apiFetch(`/invitations/accept/${token}`, userSchema, { method: "POST", json: input }),
    onSuccess: (user) => {
      queryClient.clear();
      queryClient.setQueryData(meQueryKey, user);
    },
  });
}
