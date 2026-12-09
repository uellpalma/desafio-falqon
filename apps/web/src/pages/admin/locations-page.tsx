import { zodResolver } from "@hookform/resolvers/zod";
import { type Location, locationInputSchema, type Reservation } from "@reseerve/shared";
import { BuildingIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { CancelReservationDialog } from "@/components/reservation-dialogs";
import { ReservationsTable } from "@/components/reservations-table";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  useCreateLocation,
  useLocations,
  useReservationsOutsideHours,
  useUpdateLocation,
} from "@/hooks/use-locations";
import { useNow } from "@/hooks/use-now";
import { timeZoneOffsetLabel, WEEKDAY_LABELS } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/error-messages";

const TIME_OPTIONS = Array.from({ length: 96 }, (_, i) => {
  const value = `${String(Math.floor(i / 4)).padStart(2, "0")}:${String((i % 4) * 15).padStart(2, "0")}`;
  return { value, label: value };
});

// Segunda primeiro, como no calendário comercial brasileiro.
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

function formatDays(days: number[]): string {
  return WEEK_ORDER.filter((d) => days.includes(d))
    .map((d) => WEEKDAY_LABELS[d])
    .join(", ");
}

export function LocationsPage() {
  const locations = useLocations();
  const [formTarget, setFormTarget] = useState<Location | "new" | null>(null);
  const [outsideFor, setOutsideFor] = useState<Location | null>(null);

  return (
    <>
      <PageHeader
        title="Locais"
        description="Escritórios com fuso e horário comercial. Reservas só são aceitas dentro do expediente."
        actions={
          <Button onClick={() => setFormTarget("new")}>
            <PlusIcon data-icon="inline-start" />
            Novo local
          </Button>
        }
      />

      {locations.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : locations.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{getErrorMessage(locations.error)}</AlertDescription>
        </Alert>
      ) : locations.data.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BuildingIcon />
            </EmptyMedia>
            <EmptyTitle>Nenhum local</EmptyTitle>
            <EmptyDescription>Cadastre o primeiro escritório para começar.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nome</TableHead>
              <TableHead>Fuso</TableHead>
              <TableHead>Dias úteis</TableHead>
              <TableHead>Expediente</TableHead>
              <TableHead className="text-right">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {locations.data.map((location) => (
              <TableRow key={location.id}>
                <TableCell className="font-medium">{location.name}</TableCell>
                <TableCell>
                  {location.timezone}{" "}
                  <span className="text-muted-foreground">
                    ({timeZoneOffsetLabel(location.timezone)})
                  </span>
                </TableCell>
                <TableCell>{formatDays(location.businessDays)}</TableCell>
                <TableCell>
                  {location.opensAt}–{location.closesAt}
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => setOutsideFor(location)}>
                      Fora do expediente
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setFormTarget(location)}>
                      Editar
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {formTarget ? (
        <LocationFormDialog
          location={formTarget === "new" ? null : formTarget}
          onClose={() => setFormTarget(null)}
          onOutsideHours={setOutsideFor}
        />
      ) : null}
      {outsideFor ? (
        <OutsideHoursDialog location={outsideFor} onClose={() => setOutsideFor(null)} />
      ) : null}
    </>
  );
}

function LocationFormDialog({
  location,
  onClose,
  onOutsideHours,
}: {
  location: Location | null;
  onClose: () => void;
  onOutsideHours: (location: Location) => void;
}) {
  const create = useCreateLocation();
  const update = useUpdateLocation();
  const mutation = location ? update : create;
  const timeZoneOptions = useMemo(
    () => Intl.supportedValuesOf("timeZone").map((tz) => ({ value: tz, label: tz })),
    [],
  );

  const form = useForm({
    resolver: zodResolver(locationInputSchema),
    defaultValues: {
      name: location?.name ?? "",
      timezone: location?.timezone ?? "America/Sao_Paulo",
      businessDays: location?.businessDays ?? [1, 2, 3, 4, 5],
      opensAt: location?.opensAt ?? "08:00",
      closesAt: location?.closesAt ?? "18:00",
    },
  });

  const onSubmit = form.handleSubmit((input) => {
    if (!location) {
      create.mutate(input, {
        onSuccess: () => {
          toast.success("Local criado.");
          onClose();
        },
      });
      return;
    }
    // RN-10: a mudança não cancela reservas; avisamos e mostramos as que ficaram de fora.
    update.mutate(
      { id: location.id, input },
      {
        onSuccess: ({ location: saved, reservationsOutsideHours }) => {
          onClose();
          if (reservationsOutsideHours > 0) {
            toast.warning(
              `${reservationsOutsideHours} reserva(s) futura(s) ficaram fora do novo expediente.`,
              { description: "Elas continuam válidas. Revise a lista para decidir caso a caso." },
            );
            onOutsideHours(saved);
          } else {
            toast.success("Local atualizado.");
          }
        },
      },
    );
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{location ? `Editar ${location.name}` : "Novo local"}</DialogTitle>
          <DialogDescription>
            {location
              ? "Mudanças de horário ou fuso não cancelam reservas já feitas."
              : "Defina onde fica o escritório e quando ele aceita reservas."}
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
                  <FieldLabel htmlFor="location-name">Nome</FieldLabel>
                  <Input
                    {...field}
                    id="location-name"
                    placeholder="Ex.: Escritório SP"
                    aria-invalid={fieldState.invalid}
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="timezone"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel htmlFor="location-timezone">Fuso horário</FieldLabel>
                  <SimpleSelect
                    id="location-timezone"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={timeZoneOptions}
                    invalid={fieldState.invalid}
                    className="w-full"
                  />
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="businessDays"
              render={({ field, fieldState }) => (
                <Field data-invalid={fieldState.invalid || undefined}>
                  <FieldLabel>Dias úteis</FieldLabel>
                  <ToggleGroup
                    multiple
                    variant="outline"
                    value={field.value.map(String)}
                    onValueChange={(days) => field.onChange(days.map(Number))}
                  >
                    {WEEK_ORDER.map((day) => (
                      <ToggleGroupItem key={day} value={String(day)}>
                        {WEEKDAY_LABELS[day]}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                  <FieldError errors={[fieldState.error]} />
                </Field>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <Controller
                control={form.control}
                name="opensAt"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="location-opens">Abertura</FieldLabel>
                    <SimpleSelect
                      id="location-opens"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={TIME_OPTIONS}
                      invalid={fieldState.invalid}
                      className="w-full"
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
              <Controller
                control={form.control}
                name="closesAt"
                render={({ field, fieldState }) => (
                  <Field data-invalid={fieldState.invalid || undefined}>
                    <FieldLabel htmlFor="location-closes">Fechamento</FieldLabel>
                    <SimpleSelect
                      id="location-closes"
                      value={field.value}
                      onValueChange={field.onChange}
                      options={TIME_OPTIONS}
                      invalid={fieldState.invalid}
                      className="w-full"
                    />
                    <FieldError errors={[fieldState.error]} />
                  </Field>
                )}
              />
            </div>
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Voltar
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? <Spinner data-icon="inline-start" /> : null}
              {location ? "Salvar" : "Criar local"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** RN-10: reservas futuras mantidas fora do expediente atual; o admin decide caso a caso. */
function OutsideHoursDialog({ location, onClose }: { location: Location; onClose: () => void }) {
  const now = useNow();
  const outside = useReservationsOutsideHours(location.id);
  const [cancelling, setCancelling] = useState<Reservation | null>(null);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Reservas fora do expediente · {location.name}</DialogTitle>
          <DialogDescription>
            Expediente atual: {formatDays(location.businessDays)}, {location.opensAt}–
            {location.closesAt}.
          </DialogDescription>
        </DialogHeader>
        {outside.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : outside.isError ? (
          <Alert variant="destructive">
            <AlertDescription>{getErrorMessage(outside.error)}</AlertDescription>
          </Alert>
        ) : outside.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Todas as reservas futuras estão dentro do expediente.
          </p>
        ) : (
          <>
            <Alert>
              <TriangleAlertIcon />
              <AlertTitle>Essas reservas continuam válidas</AlertTitle>
              <AlertDescription>
                Mudanças de horário não são retroativas. Cancele as que não fazem mais sentido.
              </AlertDescription>
            </Alert>
            <ReservationsTable
              reservations={outside.data}
              now={now}
              showUser
              onCancel={setCancelling}
            />
          </>
        )}
        {cancelling ? (
          <CancelReservationDialog
            reservation={cancelling}
            onClose={() => {
              setCancelling(null);
              outside.refetch();
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
