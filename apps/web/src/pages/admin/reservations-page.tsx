import { localDateTimeToInstant, type Reservation } from "@reseerve/shared";
import { CalendarXIcon } from "lucide-react";
import { useState } from "react";
import { PageHeader } from "@/components/page-header";
import { CancelReservationDialog, EditReservationDialog } from "@/components/reservation-dialogs";
import { ReservationsTable } from "@/components/reservations-table";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocations } from "@/hooks/use-locations";
import { useNow } from "@/hooks/use-now";
import { useAllReservations } from "@/hooks/use-reservations";
import { useResources } from "@/hooks/use-resources";
import { todayIn } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/error-messages";

const ALL = "all";
const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

function nextDay(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function AdminReservationsPage() {
  const now = useNow();
  const locations = useLocations();
  const [locationId, setLocationId] = useState(ALL);
  const [resourceId, setResourceId] = useState(ALL);
  const [from, setFrom] = useState(() => todayIn(browserTimeZone));
  const [to, setTo] = useState("");
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [cancelling, setCancelling] = useState<Reservation | null>(null);

  const location = locations.data?.find((l) => l.id === locationId);
  const timeZone = location?.timezone ?? browserTimeZone;
  const resources = useResources(
    { locationId: location?.id, includeInactive: true },
    { enabled: Boolean(location) },
  );

  const reservations = useAllReservations({
    locationId: location?.id,
    resourceId: resourceId === ALL ? undefined : resourceId,
    from: from ? localDateTimeToInstant(from, "00:00", timeZone).toISOString() : undefined,
    to: to ? localDateTimeToInstant(nextDay(to), "00:00", timeZone).toISOString() : undefined,
  });

  return (
    <>
      <PageHeader
        title="Todas as reservas"
        description="Reservas de todos os colaboradores. Como admin, você pode editar ou cancelar as que ainda não começaram."
      />

      <div className="flex flex-wrap items-end gap-4">
        <Field className="w-auto min-w-48">
          <FieldLabel htmlFor="filter-location">Local</FieldLabel>
          <SimpleSelect
            id="filter-location"
            value={locationId}
            onValueChange={(id) => {
              setLocationId(id);
              setResourceId(ALL);
            }}
            options={[
              { value: ALL, label: "Todos os locais" },
              ...(locations.data ?? []).map((l) => ({ value: l.id, label: l.name })),
            ]}
            className="w-full"
          />
        </Field>
        <Field className="w-auto min-w-48" data-disabled={!location || undefined}>
          <FieldLabel htmlFor="filter-resource">Recurso</FieldLabel>
          <SimpleSelect
            id="filter-resource"
            value={resourceId}
            disabled={!location}
            onValueChange={setResourceId}
            options={[
              { value: ALL, label: "Todos os recursos" },
              ...(resources.data ?? []).map((r) => ({ value: r.id, label: r.name })),
            ]}
            className="w-full"
          />
        </Field>
        <Field className="w-auto">
          <FieldLabel htmlFor="filter-from">De</FieldLabel>
          <Input
            id="filter-from"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </Field>
        <Field className="w-auto">
          <FieldLabel htmlFor="filter-to">Até</FieldLabel>
          <Input id="filter-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>

      {reservations.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : reservations.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{getErrorMessage(reservations.error)}</AlertDescription>
        </Alert>
      ) : reservations.data.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarXIcon />
            </EmptyMedia>
            <EmptyTitle>Nenhuma reserva no período</EmptyTitle>
            <EmptyDescription>Ajuste os filtros para ver outras reservas.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ReservationsTable
          reservations={reservations.data}
          now={now}
          showUser
          onEdit={setEditing}
          onCancel={setCancelling}
        />
      )}

      {editing ? (
        <EditReservationDialog reservation={editing} onClose={() => setEditing(null)} />
      ) : null}
      {cancelling ? (
        <CancelReservationDialog reservation={cancelling} onClose={() => setCancelling(null)} />
      ) : null}
    </>
  );
}
