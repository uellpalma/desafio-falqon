import type { Location, Resource } from "@reseerve/shared";
import { type FormEvent, useState } from "react";
import { ReservationTimeFields } from "@/components/reservation-time-fields";
import { SimpleSelect } from "@/components/simple-select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useNow } from "@/hooks/use-now";
import { getErrorMessage } from "@/lib/error-messages";
import { selectionToInterval, type TimeSelection } from "@/lib/slots";

export type ReservationFormValues = {
  resourceId: string;
  startAt: string;
  endAt: string;
  title: string | null;
};

type ReservationFormProps = {
  location: Location;
  resources: Resource[];
  defaultValues: { resourceId: string | null; selection: TimeSelection; title: string };
  submitLabel: string;
  isPending: boolean;
  /** Erro da última tentativa: o formulário continua aberto e mostra a mensagem (AC-25). */
  error: unknown;
  onSubmit: (values: ReservationFormValues) => void;
  onCancel?: () => void;
};

export function ReservationForm({
  location,
  resources,
  defaultValues,
  submitLabel,
  isPending,
  error,
  onSubmit,
  onCancel,
}: ReservationFormProps) {
  const now = useNow();
  const [resourceId, setResourceId] = useState(defaultValues.resourceId);
  const [selection, setSelection] = useState(defaultValues.selection);
  const [title, setTitle] = useState(defaultValues.title);

  const interval = selectionToInterval(selection, location.timezone);
  const canSubmit = Boolean(resourceId && interval) && !isPending;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!resourceId || !interval) return;
    onSubmit({ resourceId, ...interval, title: title.trim() || null });
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <FieldGroup>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>
              {getErrorMessage(error, { timeZone: location.timezone })}
            </AlertDescription>
          </Alert>
        ) : null}
        <Field>
          <FieldLabel htmlFor="reservation-resource">Recurso</FieldLabel>
          <SimpleSelect
            id="reservation-resource"
            value={resourceId}
            onValueChange={setResourceId}
            options={resources.map((r) => ({ value: r.id, label: r.name }))}
            placeholder="Escolha o recurso"
            className="w-full"
          />
        </Field>
        <ReservationTimeFields
          value={selection}
          onChange={setSelection}
          hours={location}
          locationName={location.name}
          now={now}
        />
        <Field>
          <FieldLabel htmlFor="reservation-title">Título (opcional)</FieldLabel>
          <Input
            id="reservation-title"
            value={title}
            maxLength={120}
            placeholder="Ex.: 1:1 com a equipe"
            onChange={(e) => setTitle(e.target.value)}
          />
        </Field>
      </FieldGroup>
      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel}>
            Voltar
          </Button>
        ) : null}
        <Button type="submit" disabled={!canSubmit}>
          {isPending ? <Spinner data-icon="inline-start" /> : null}
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
