import { zodResolver } from "@hookform/resolvers/zod";
import {
  type Invitation,
  type InvitationCreated,
  type InvitationInput,
  invitationInputSchema,
  type Role,
} from "@reseerve/shared";
import { CopyIcon, MailIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  invitationLink,
  useCreateInvitation,
  useInvitations,
  useResendInvitation,
  useRevokeInvitation,
} from "@/hooks/use-invitations";
import { formatDateTime } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/error-messages";

const ROLE_LABELS: Record<Role, string> = { admin: "Admin", member: "Colaborador" };

export function InvitationsPage() {
  const invitations = useInvitations();
  const resend = useResendInvitation();
  const [created, setCreated] = useState<InvitationCreated | null>(null);
  const [revoking, setRevoking] = useState<Invitation | null>(null);

  return (
    <>
      <PageHeader
        title="Convites"
        description="O acesso é só por convite. O link vale por 7 dias e só pode ser usado uma vez."
      />

      <InviteForm onCreated={setCreated} />

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-lg font-semibold">Convites em aberto</h2>
        {invitations.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : invitations.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{getErrorMessage(invitations.error)}</AlertDescription>
          </Alert>
        ) : invitations.data.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <MailIcon />
              </EmptyMedia>
              <EmptyTitle>Nenhum convite pendente</EmptyTitle>
              <EmptyDescription>Convites aceitos ou revogados saem desta lista.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Pessoa</TableHead>
                <TableHead>Papel</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Expira em</TableHead>
                <TableHead className="text-right">
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {invitations.data.map((invitation) => (
                <TableRow key={invitation.id}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">{invitation.name}</span>
                      <span className="text-xs text-muted-foreground">{invitation.email}</span>
                    </div>
                  </TableCell>
                  <TableCell>{ROLE_LABELS[invitation.role]}</TableCell>
                  <TableCell>
                    {invitation.status === "pending" ? (
                      <Badge variant="secondary">Pendente</Badge>
                    ) : (
                      <Badge variant="outline">Expirado</Badge>
                    )}
                  </TableCell>
                  <TableCell>{formatDateTime(invitation.expiresAt)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={resend.isPending}
                        onClick={() =>
                          resend.mutate(invitation.id, {
                            onSuccess: setCreated,
                            onError: (error) => toast.error(getErrorMessage(error)),
                          })
                        }
                      >
                        Gerar novo link
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setRevoking(invitation)}>
                        Revogar
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>

      {created ? <InviteLinkDialog invitation={created} onClose={() => setCreated(null)} /> : null}
      {revoking ? (
        <RevokeInvitationDialog invitation={revoking} onClose={() => setRevoking(null)} />
      ) : null}
    </>
  );
}

function InviteForm({ onCreated }: { onCreated: (invitation: InvitationCreated) => void }) {
  const create = useCreateInvitation();
  const form = useForm<InvitationInput>({
    resolver: zodResolver(invitationInputSchema),
    defaultValues: { name: "", email: "", role: "member" },
  });

  const onSubmit = form.handleSubmit((input) =>
    create.mutate(input, {
      onSuccess: (invitation) => {
        form.reset();
        onCreated(invitation);
      },
    }),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Convidar pessoa</CardTitle>
        <CardDescription>
          Gere o link e envie para a pessoa. Convidar de novo o mesmo e-mail invalida o link
          anterior.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate>
          <FieldGroup>
            {create.isError ? (
              <Alert variant="destructive">
                <AlertDescription>{getErrorMessage(create.error)}</AlertDescription>
              </Alert>
            ) : null}
            <div className="grid items-start gap-4 sm:grid-cols-[1fr_1fr_auto_auto]">
              <Controller
                control={form.control}
                name="name"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="invite-name">Nome</FieldLabel>
                    <Input {...field} id="invite-name" aria-invalid={fieldState.invalid} />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="email"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="invite-email">E-mail</FieldLabel>
                    <Input
                      {...field}
                      id="invite-email"
                      type="email"
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="role"
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="invite-role">Papel</FieldLabel>
                    <SimpleSelect
                      id="invite-role"
                      value={field.value}
                      onValueChange={(v) => field.onChange(v as Role)}
                      options={[
                        { value: "member", label: ROLE_LABELS.member },
                        { value: "admin", label: ROLE_LABELS.admin },
                      ]}
                    />
                  </Field>
                )}
              />
              <Field>
                <FieldLabel className="invisible">Enviar</FieldLabel>
                <Button type="submit" disabled={create.isPending}>
                  {create.isPending ? <Spinner data-icon="inline-start" /> : null}
                  Gerar convite
                </Button>
              </Field>
            </div>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function InviteLinkDialog({
  invitation,
  onClose,
}: {
  invitation: InvitationCreated;
  onClose: () => void;
}) {
  const link = invitationLink(invitation.token);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado.");
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convite para {invitation.name}</DialogTitle>
          <DialogDescription>
            Envie este link para {invitation.email}. Ele só é mostrado agora, vale até{" "}
            {formatDateTime(invitation.expiresAt)} e funciona uma única vez.
          </DialogDescription>
        </DialogHeader>
        <Field>
          <FieldLabel htmlFor="invite-link">Link do convite</FieldLabel>
          <Input id="invite-link" value={link} readOnly onFocus={(e) => e.target.select()} />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
          <Button onClick={copy}>
            <CopyIcon data-icon="inline-start" />
            Copiar link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RevokeInvitationDialog({
  invitation,
  onClose,
}: {
  invitation: Invitation;
  onClose: () => void;
}) {
  const revoke = useRevokeInvitation();
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revogar o convite de {invitation.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            O link enviado para {invitation.email} deixa de funcionar imediatamente.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {revoke.isError ? (
          <p className="text-sm text-destructive">{getErrorMessage(revoke.error)}</p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Manter</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={revoke.isPending}
            onClick={() =>
              revoke.mutate(invitation.id, {
                onSuccess: () => {
                  toast.success("Convite revogado.");
                  onClose();
                },
              })
            }
          >
            {revoke.isPending ? <Spinner data-icon="inline-start" /> : null}
            Revogar
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
