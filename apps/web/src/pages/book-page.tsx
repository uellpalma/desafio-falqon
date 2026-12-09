import { RESOURCE_TYPE_LABELS, type Resource, type ResourceType } from "@reseerve/shared";
import { BuildingIcon, SearchXIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { ReservationTimeFields } from "@/components/reservation-time-fields";
import { ResourceAvailabilityList } from "@/components/resource-availability-list";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useLocations } from "@/hooks/use-locations";
import { useNow } from "@/hooks/use-now";
import { useCreateReservation } from "@/hooks/use-reservations";
import { useResources } from "@/hooks/use-resources";
import { formatRange } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/error-messages";
import { emptyTimeSelection, selectionToInterval, type TimeSelection } from "@/lib/slots";

type TypeFilter = ResourceType | "all";

export function BookPage() {
  const now = useNow();
  const locations = useLocations();
  const [chosenLocationId, setChosenLocationId] = useState<string | null>(null);
  const [type, setType] = useState<TypeFilter>("all");
  const [selection, setSelection] = useState<TimeSelection>(emptyTimeSelection);
  const [booking, setBooking] = useState<Resource | null>(null);

  const location =
    locations.data?.find((l) => l.id === chosenLocationId) ?? locations.data?.[0] ?? null;
  const interval = location ? selectionToInterval(selection, location.timezone) : null;

  const resources = useResources(
    {
      locationId: location?.id,
      type: type === "all" ? undefined : type,
      start: interval?.startAt,
      end: interval?.endAt,
    },
    { enabled: Boolean(location) },
  );

  if (locations.isPending) {
    return <Skeleton className="h-64 w-full" />;
  }

  if (!location) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <BuildingIcon />
          </EmptyMedia>
          <EmptyTitle>Nenhum escritório cadastrado</EmptyTitle>
          <EmptyDescription>
            Um admin precisa cadastrar um local e seus recursos antes das primeiras reservas.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <>
      <PageHeader
        title="Reservar"
        description="Escolha o horário e veja o que está livre no escritório."
      />

      <Card>
        <CardHeader>
          <CardTitle>Quando e onde</CardTitle>
          <CardDescription>
            Só aparecem dias úteis e horários futuros dentro do expediente.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="flex flex-wrap items-end gap-4">
              <Field className="w-auto min-w-56">
                <FieldLabel htmlFor="book-location">Local</FieldLabel>
                <SimpleSelect
                  id="book-location"
                  value={location.id}
                  onValueChange={(id) => {
                    setChosenLocationId(id);
                    setSelection(emptyTimeSelection);
                  }}
                  options={(locations.data ?? []).map((l) => ({ value: l.id, label: l.name }))}
                  className="w-full"
                />
              </Field>
              <Field className="w-auto">
                <FieldLabel>Tipo</FieldLabel>
                <ToggleGroup
                  variant="outline"
                  value={[type]}
                  onValueChange={(next) => {
                    const value = next[0] as TypeFilter | undefined;
                    if (value) setType(value);
                  }}
                >
                  <ToggleGroupItem value="all">Todos</ToggleGroupItem>
                  {(Object.keys(RESOURCE_TYPE_LABELS) as ResourceType[]).map((t) => (
                    <ToggleGroupItem key={t} value={t}>
                      {RESOURCE_TYPE_LABELS[t]}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </Field>
            </div>
            <ReservationTimeFields
              value={selection}
              onChange={setSelection}
              hours={location}
              locationName={location.name}
              now={now}
              idPrefix="book"
            />
          </FieldGroup>
        </CardContent>
      </Card>

      {resources.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : resources.isError ? (
        <Alert variant="destructive">
          <AlertDescription>{getErrorMessage(resources.error)}</AlertDescription>
        </Alert>
      ) : resources.data.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SearchXIcon />
            </EmptyMedia>
            <EmptyTitle>Nenhum recurso encontrado</EmptyTitle>
            <EmptyDescription>Não há recursos desse tipo neste local.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ResourceAvailabilityList
          resources={resources.data}
          hasInterval={interval !== null}
          onBook={setBooking}
        />
      )}

      {booking && interval ? (
        <BookResourceDialog
          resource={booking}
          locationName={location.name}
          timeZone={location.timezone}
          interval={interval}
          onClose={() => setBooking(null)}
        />
      ) : null}
    </>
  );
}

function BookResourceDialog({
  resource,
  locationName,
  timeZone,
  interval,
  onClose,
}: {
  resource: Resource;
  locationName: string;
  timeZone: string;
  interval: { startAt: string; endAt: string };
  onClose: () => void;
}) {
  const create = useCreateReservation();
  const [title, setTitle] = useState("");

  const confirm = () =>
    create.mutate(
      { resourceId: resource.id, ...interval, title: title.trim() || null },
      {
        onSuccess: () => {
          toast.success(`${resource.name} reservada.`, {
            description: formatRange(interval.startAt, interval.endAt, timeZone),
          });
          onClose();
        },
      },
    );

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reservar {resource.name}</DialogTitle>
          <DialogDescription>
            {locationName} · {formatRange(interval.startAt, interval.endAt, timeZone)}
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          {create.isError ? (
            <Alert variant="destructive">
              <AlertDescription>{getErrorMessage(create.error, { timeZone })}</AlertDescription>
            </Alert>
          ) : null}
          <Field>
            <FieldLabel htmlFor="book-title">Título (opcional)</FieldLabel>
            <Input
              id="book-title"
              value={title}
              maxLength={120}
              placeholder="Ex.: Planejamento da sprint"
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Voltar
          </Button>
          <Button onClick={confirm} disabled={create.isPending}>
            {create.isPending ? <Spinner data-icon="inline-start" /> : null}
            Confirmar reserva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
