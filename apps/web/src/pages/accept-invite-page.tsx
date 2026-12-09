import { zodResolver } from "@hookform/resolvers/zod";
import { passwordSchema } from "@reseerve/shared";
import { MailXIcon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useAcceptInvitation, useInvitationPreview } from "@/hooks/use-invitations";
import { getErrorMessage } from "@/lib/error-messages";

const acceptFormSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    path: ["confirm"],
    message: "As senhas não conferem",
  });
type AcceptForm = z.infer<typeof acceptFormSchema>;

export function AcceptInvitePage() {
  const { token = "" } = useParams();
  const navigate = useNavigate();
  const preview = useInvitationPreview(token);
  const accept = useAcceptInvitation(token);

  const form = useForm<AcceptForm>({
    resolver: zodResolver(acceptFormSchema),
    defaultValues: { password: "", confirm: "" },
  });

  const onSubmit = form.handleSubmit(({ password }) =>
    accept.mutate(
      { password },
      {
        onSuccess: (user) => {
          toast.success(`Bem-vindo(a), ${user.name}!`);
          navigate("/reservar", { replace: true });
        },
      },
    ),
  );

  if (preview.isError) {
    return (
      <main className="flex min-h-svh items-center justify-center p-6">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <MailXIcon />
            </EmptyMedia>
            <EmptyTitle>Convite inválido</EmptyTitle>
            <EmptyDescription>{getErrorMessage(preview.error)}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link to="/login" className={buttonVariants({ variant: "outline" })}>
              Ir para o login
            </Link>
          </EmptyContent>
        </Empty>
      </main>
    );
  }

  return (
    <main className="flex min-h-svh items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-heading text-xl">Criar sua conta</CardTitle>
          <CardDescription>
            {preview.isPending ? (
              <Skeleton className="h-4 w-48" />
            ) : (
              <>
                Olá, {preview.data.name}. Defina uma senha para {preview.data.email}.
              </>
            )}
          </CardDescription>
        </CardHeader>
        <form onSubmit={onSubmit} noValidate>
          <CardContent>
            <FieldGroup>
              {accept.isError ? (
                <Alert variant="destructive">
                  <AlertDescription>{getErrorMessage(accept.error)}</AlertDescription>
                </Alert>
              ) : null}
              <Controller
                control={form.control}
                name="password"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="password">Senha</FieldLabel>
                    <Input
                      {...field}
                      id="password"
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="confirm"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="confirm">Confirme a senha</FieldLabel>
                    <Input
                      {...field}
                      id="confirm"
                      type="password"
                      autoComplete="new-password"
                      aria-invalid={fieldState.invalid}
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </FieldGroup>
          </CardContent>
          <CardFooter className="mt-6">
            <Button
              type="submit"
              className="w-full"
              disabled={accept.isPending || preview.isPending}
            >
              {accept.isPending ? <Spinner data-icon="inline-start" /> : null}
              Criar conta e entrar
            </Button>
          </CardFooter>
        </form>
      </Card>
    </main>
  );
}
