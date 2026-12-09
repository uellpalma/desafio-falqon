import { zodResolver } from "@hookform/resolvers/zod";
import {
  RESOURCE_TYPE_LABELS,
  type Resource,
  type ResourceType,
  resourceInputSchema,
} from "@reseerve/shared";
import { BoxIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { Link } from "react-router";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLocations } from "@/hooks/use-locations";
import { useCreateResource, useResources, useUpdateResource } from "@/hooks/use-resources";
import { getErrorMessage } from "@/lib/error-messages";

const ALL = "all";
const typeOptions = (Object.keys(RESOURCE_TYPE_LABELS) as ResourceType[]).map((t) => ({
  value: t,
  label: RESOURCE_TYPE_LABELS[t],
}));

export function ResourcesPage() {
  const locations = useLocations();
  const [locationId, setLocationId] = useState(ALL);
  const [status, setStatus] = useState<"active" | "all">("all");
  const [formTarget, setFormTarget] = useState<Resource | "new" | null>(null);
  const resources = useResources({
    locationId: locationId === ALL ? undefined : locationId,
    includeInactive: status === "all",
  });
  const update = useUpdateResource();

  const locationName = (id: string) => locations.data?.find((l) => l.id === id)?.name ?? "—";

  // AC-07a: desativar não cancela reservas; avisamos quantas continuam válidas.
  const toggleActive = (resource: Resource) =>
    update.mutate(
      { id: resource.id, input: { isActive: !resource.isActive } },
      {
        onSuccess: ({ resource: updated, futureReservationsCount }) => {
          if (updated.isActive) {
            toast.success(`${updated.name} reativado.`);
          } else {
            toast.success(`${updated.name} desativado.`, {
              description:
                futureReservationsCount > 0
                  ? `${futureReservationsCount} reserva(s) futura(s) continuam válidas. Os donos podem cancelá-las ou movê-las para outro recurso.`
                  : "Nenhuma reserva futura neste recurso.",
            });
          }
        },
        onError: (error) => toast.error(getErrorMessage(error)),
      },
    );

  if (locations.data?.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BoxIcon />
          </EmptyMedia>
          <EmptyTitle>Cadastre um local primeiro</EmptyTitle>
          <EmptyDescription>
            Todo recurso pertence a um local com horário comercial.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Link to="/admin/locais" className={buttonVariants()}>
            Ir para locais
          </Link>
        </EmptyContent>
      </Empty>
    );
  }

  return (
    <>
      <PageHeader
        title="Recursos"
        description="Salas, mesas e equipamentos reserváveis. Recursos desativados não aceitam novas reservas."
        actions={
          <Button onClick={() => setFormTarget("new")}>
            <PlusIcon data-icon="inline-start" />
            Novo recurso
          </Button>
        }
      />

      <div className="flex flex-wrap items-end gap-4">
        <Field className="w-auto min-w-48">
          <FieldLabel htmlFor="resources-location">Local</FieldLabel>
          <SimpleSelect
            id="resources-location"
            value={locationId}
            onValueChange={setLocationId}
            options={[
              { value: ALL, label: "Todos os locais" },
              ...(locations.data ?? []).map((l) => ({ value: l.id, label: l.name })),
            ]}
            className="w-full"
          />
        </Field>
        <Field className="w-auto">
          <FieldLabel>Status</FieldLabel>
          <ToggleGroup
            variant="outline"
            value={[status]}
            onValueChange={(next) => {
              const value = next[0] as "active" | "all" | undefined;
              if (value) setStatus(value);
            }}
          >
            <ToggleGroupItem value="all">Todos</ToggleGroupItem>
            <ToggleGroupItem value="active">Só ativos</ToggleGroupItem>
          </ToggleGroup>
        </Field>
      </div>

      {resources.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : resources.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{getErrorMessage(resources.error)}</AlertDescription>
        </Alert>
      ) : resources.data.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nenhum recurso</EmptyTitle>
            <EmptyDescription>Cadastre a primeira sala, mesa ou equipamento.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Local</TableHead>
              <TableHead>Capacidade</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resources.data.map((resource) => (
              <TableRow key={resource.id}>
                <TableCell className="font-medium">{resource.name}</TableCell>
                <TableCell>{RESOURCE_TYPE_LABELS[resource.type]}</TableCell>
                <TableCell>{locationName(resource.locationId)}</TableCell>
                <TableCell>{resource.capacity ?? "—"}</TableCell>
                <TableCell>
                  {resource.isActive ? (
                    <Badge variant="secondary">Ativo</Badge>
                  ) : (
                    <Badge variant="outline">Desativado</Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setFormTarget(resource)}>
                      Editar
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={update.isPending}
                      onClick={() => toggleActive(resource)}
                    >
                      {resource.isActive ? "Desativar" : "Reativar"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {formTarget ? (
        <ResourceFormDialog
          resource={formTarget === "new" ? null : formTarget}
          locationOptions={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
          onClose={() => setFormTarget(null)}
        />
      ) : null}
    </>
  );
}

function ResourceFormDialog({
  resource,
  locationOptions,
  onClose,
}: {
  resource: Resource | null;
  locationOptions: { value: string; label: string }[];
  onClose: () => void;
}) {
  const create = useCreateResource();
  const update = useUpdateResource();
  const mutation = resource ? update : create;

  const form = useForm({
    resolver: zodResolver(resourceInputSchema),
    defaultValues: {
      locationId: resource?.locationId ?? locationOptions[0]?.value ?? "",
      type: resource?.type ?? "room",
      name: resource?.name ?? "",
      description: resource?.description ?? "",
      capacity: resource?.capacity ?? null,
    },
  });

  const onSubmit = form.handleSubmit((input) => {
    const onSuccess = () => {
      toast.success(resource ? "Recurso atualizado." : "Recurso criado.");
      onClose();
    };
    if (resource) update.mutate({ id: resource.id, input }, { onSuccess });
    else create.mutate(input, { onSuccess });
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{resource ? `Editar ${resource.name}` : "Novo recurso"}</DialogTitle>
          <DialogDescription>
            O horário de reserva segue o horário comercial do local.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
          <FieldGroup>
            {mutation.isError ? (
              <Alert variant="destructive">
                <AlertDescription>{getErrorMessage(mutation.error)}</AlertDescription>
              </Alert>
            ) : null}
            <Controller
              control={form.control}
              name="name"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="resource-name">Nome</FieldLabel>
                  <Input
                    {...field}
                    id="resource-name"
                    placeholder="Ex.: Sala Ipê"
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Field>
                    <FieldLabel htmlFor="resource-type">Tipo</FieldLabel>
                    <SimpleSelect
                      id="resource-type"
                      value={field.value}
                      onValueChange={(v) => field.onChange(v as ResourceType)}
                      options={typeOptions}
                      className="w-full"
                    />
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="locationId"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="resource-location">Local</FieldLabel>
                    <SimpleSelect
                      id="resource-location"
                      value={field.value || null}
                      onValueChange={field.onChange}
                      options={locationOptions}
                      invalid={fieldState.invalid}
                      className="w-full"
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>
            <Controller
              control={form.control}
              name="capacity"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="resource-capacity">Capacidade (opcional)</FieldLabel>
                  <Input
                    id="resource-capacity"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={field.value ?? ""}
                    onChange={(e) =>
                      field.onChange(e.target.value === "" ? null : Number(e.target.value))
                    }
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="description"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="resource-description">Descrição (opcional)</FieldLabel>
                  <Textarea
                    id="resource-description"
                    value={field.value ?? ""}
                    onChange={field.onChange}
                    placeholder="Ex.: TV 55”, videoconferência"
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Voltar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <Spinner data-icon="inline-start" /> : null}
              {resource ? "Salvar" : "Criar recurso"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
