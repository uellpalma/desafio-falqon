import { hasStarted, RESOURCE_TYPE_LABELS, type Reservation } from "@reseerve/shared";
import { PencilIcon, XIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatRange } from "@/lib/datetime";

type ReservationsTableProps = {
  reservations: Reservation[];
  now: Date;
  showUser?: boolean;
  onEdit?: (reservation: Reservation) => void;
  onCancel?: (reservation: Reservation) => void;
};

/** RN-05: só reservas confirmadas que ainda não começaram podem ser editadas ou canceladas. */
export function canModify(reservation: Reservation, now: Date): boolean {
  return reservation.status === "confirmed" && !hasStarted(new Date(reservation.startAt), now);
}

export function ReservationsTable({
  reservations,
  now,
  showUser = false,
  onEdit,
  onCancel,
}: ReservationsTableProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Quando</TableHead>
          <TableHead>Recurso</TableHead>
          {showUser ? <TableHead>Quem</TableHead> : null}
          <TableHead>Título</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {reservations.map((reservation) => {
          const editable = canModify(reservation, now);
          const resourceInactive =
            !reservation.resource.isActive && reservation.status === "confirmed";
          return (
            <TableRow key={reservation.id}>
              <TableCell>
                <div className="flex flex-col">
                  <span>
                    {formatRange(
                      reservation.startAt,
                      reservation.endAt,
                      reservation.location.timezone,
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground">{reservation.location.name}</span>
                </div>
              </TableCell>
              <TableCell>
                <div className="flex flex-col">
                  <span>{reservation.resource.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {RESOURCE_TYPE_LABELS[reservation.resource.type]}
                    {resourceInactive ? " · recurso desativado" : ""}
                  </span>
                </div>
              </TableCell>
              {showUser ? (
                <TableCell>
                  <div className="flex flex-col">
                    <span>{reservation.user.name}</span>
                    <span className="text-xs text-muted-foreground">{reservation.user.email}</span>
                  </div>
                </TableCell>
              ) : null}
              <TableCell className="max-w-48 truncate">{reservation.title ?? "—"}</TableCell>
              <TableCell>
                {reservation.status === "cancelled" ? (
                  <Badge variant="outline">Cancelada</Badge>
                ) : (
                  <Badge variant="secondary">Confirmada</Badge>
                )}
              </TableCell>
              <TableCell>
                <div className="flex justify-end gap-1">
                  {onEdit && editable ? (
                    <Button variant="ghost" size="sm" onClick={() => onEdit(reservation)}>
                      <PencilIcon data-icon="inline-start" />
                      Editar
                    </Button>
                  ) : null}
                  {onCancel && editable ? (
                    <Button variant="ghost" size="sm" onClick={() => onCancel(reservation)}>
                      <XIcon data-icon="inline-start" />
                      Cancelar
                    </Button>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
