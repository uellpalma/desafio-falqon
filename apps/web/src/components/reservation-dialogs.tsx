import type { Reservation } from "@reseerve/shared";
import { toast } from "sonner";
import { ReservationForm } from "@/components/reservation-form";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { useLocations } from "@/hooks/use-locations";
import { useCancelReservation, useUpdateReservation } from "@/hooks/use-reservations";
import { useResources } from "@/hooks/use-resources";
import { formatRange } from "@/lib/datetime";
import { getErrorMessage } from "@/lib/error-messages";
import { intervalToSelection } from "@/lib/slots";

/** Editar horário, recurso (do mesmo local) e título. A API revalida todas as regras (RN-05). */
export function EditReservationDialog({
  reservation,
  onClose,
}: {
  reservation: Reservation;
  onClose: () => void;
}) {
  const locations = useLocations();
  const resources = useResources({ locationId: reservation.location.id });
  const update = useUpdateReservation();
  const location = locations.data?.find((l) => l.id === reservation.location.id);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar reserva</DialogTitle>
          <DialogDescription>
            {reservation.resource.name} ·{" "}
            {formatRange(reservation.startAt, reservation.endAt, reservation.location.timezone)}
          </DialogDescription>
        </DialogHeader>
        {!location || !resources.data ? (
          <Skeleton className="h-48 w-full" />
        ) : (
          <ReservationForm
            location={location}
            resources={resources.data}
            defaultValues={{
              resourceId: reservation.resource.isActive ? reservation.resource.id : null,
              selection: intervalToSelection(
                reservation.startAt,
                reservation.endAt,
                reservation.location.timezone,
              ),
              title: reservation.title ?? "",
            }}
            submitLabel="Salvar alterações"
            isPending={update.isPending}
            error={update.error}
            onCancel={onClose}
            onSubmit={(values) =>
              update.mutate(
                { id: reservation.id, input: values },
                {
                  onSuccess: () => {
                    toast.success("Reserva atualizada.");
                    onClose();
                  },
                },
              )
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

export function CancelReservationDialog({
  reservation,
  onClose,
}: {
  reservation: Reservation;
  onClose: () => void;
}) {
  const cancel = useCancelReservation();

  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Cancelar esta reserva?</AlertDialogTitle>
          <AlertDialogDescription>
            {reservation.resource.name} ·{" "}
            {formatRange(reservation.startAt, reservation.endAt, reservation.location.timezone)}. O
            horário fica livre para outras pessoas.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {cancel.isError ? (
          <p className="text-sm text-destructive">{getErrorMessage(cancel.error)}</p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel>Manter</AlertDialogCancel>
          <Button
            variant="destructive"
            disabled={cancel.isPending}
            onClick={() =>
              cancel.mutate(reservation.id, {
                onSuccess: () => {
                  toast.success("Reserva cancelada.");
                  onClose();
                },
              })
            }
          >
            {cancel.isPending ? <Spinner data-icon="inline-start" /> : null}
            Cancelar reserva
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
