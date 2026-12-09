import type { Reservation } from "@reseerve/shared";
import { CalendarXIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { PageHeader } from "@/components/page-header";
import { CancelReservationDialog, EditReservationDialog } from "@/components/reservation-dialogs";
import { ReservationsTable } from "@/components/reservations-table";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useNow } from "@/hooks/use-now";
import { useMyReservations } from "@/hooks/use-reservations";
import { getErrorMessage } from "@/lib/error-messages";

type Scope = "upcoming" | "past";

export function MyReservationsPage() {
  const [scope, setScope] = useState<Scope>("upcoming");
  const [editing, setEditing] = useState<Reservation | null>(null);
  const [cancelling, setCancelling] = useState<Reservation | null>(null);

  return (
    <>
      <PageHeader
        title="Minhas reservas"
        description="Reservas que ainda não começaram podem ser editadas ou canceladas."
        actions={
          <Link to="/reservar" className={buttonVariants()}>
            Nova reserva
          </Link>
        }
      />
      <Tabs value={scope} onValueChange={(value) => setScope(value as Scope)}>
        <TabsList>
          <TabsTrigger value="upcoming">Próximas</TabsTrigger>
          <TabsTrigger value="past">Passadas</TabsTrigger>
        </TabsList>
        <TabsContent value="upcoming">
          <ReservationList scope="upcoming" onEdit={setEditing} onCancel={setCancelling} />
        </TabsContent>
        <TabsContent value="past">
          <ReservationList scope="past" />
        </TabsContent>
      </Tabs>

      {editing ? (
        <EditReservationDialog reservation={editing} onClose={() => setEditing(null)} />
      ) : null}
      {cancelling ? (
        <CancelReservationDialog reservation={cancelling} onClose={() => setCancelling(null)} />
      ) : null}
    </>
  );
}

function ReservationList({
  scope,
  onEdit,
  onCancel,
}: {
  scope: Scope;
  onEdit?: (reservation: Reservation) => void;
  onCancel?: (reservation: Reservation) => void;
}) {
  const now = useNow();
  const reservations = useMyReservations(scope);

  if (reservations.isPending) return <Skeleton className="h-40 w-full" />;
  if (reservations.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{getErrorMessage(reservations.error)}</AlertDescription>
      </Alert>
    );
  }
  if (reservations.data.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <CalendarXIcon />
          </EmptyMedia>
          <EmptyTitle>
            {scope === "upcoming" ? "Nenhuma reserva por vir" : "Nenhuma reserva passada"}
          </EmptyTitle>
          <EmptyDescription>
            {scope === "upcoming"
              ? "Quando você reservar uma sala, mesa ou equipamento, ela aparece aqui."
              : "Seu histórico de reservas aparece aqui."}
          </EmptyDescription>
        </EmptyHeader>
        {scope === "upcoming" ? (
          <EmptyContent>
            <Link to="/reservar" className={buttonVariants({ variant: "outline" })}>
              Reservar agora
            </Link>
          </EmptyContent>
        ) : null}
      </Empty>
    );
  }

  return (
    <ReservationsTable
      reservations={reservations.data}
      now={now}
      onEdit={onEdit}
      onCancel={onCancel}
    />
  );
}
