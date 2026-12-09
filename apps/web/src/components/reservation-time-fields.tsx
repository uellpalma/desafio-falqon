import type { BusinessHours } from "@reseerve/shared";
import { CalendarIcon } from "lucide-react";
import { useState } from "react";
import { ptBR } from "react-day-picker/locale";
import { SimpleSelect } from "@/components/simple-select";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  dateStringToPickerDate,
  formatDate,
  pickerDateToDateString,
  timeZoneOffsetLabel,
  todayIn,
} from "@/lib/datetime";
import { endOptions, isSelectableDay, startOptions, type TimeSelection } from "@/lib/slots";

type ReservationTimeFieldsProps = {
  value: TimeSelection;
  onChange: (value: TimeSelection) => void;
  hours: BusinessHours;
  locationName: string;
  now: Date;
  idPrefix?: string;
};

/**
 * Data, início e fim no fuso do local (AC-25): dias passados, não úteis ou sem horário
 * restante ficam desabilitados; só aparecem horários do expediente, em passos de 15 min,
 * a partir de agora.
 */
export function ReservationTimeFields({
  value,
  onChange,
  hours,
  locationName,
  now,
  idPrefix = "reservation",
}: ReservationTimeFieldsProps) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const starts = value.date ? startOptions(value.date, hours, now) : [];
  const ends = value.date && value.start ? endOptions(value.date, hours, value.start) : [];
  const today = todayIn(hours.timezone, now);

  return (
    <FieldGroup className="gap-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field>
          <FieldLabel htmlFor={`${idPrefix}-date`}>Data</FieldLabel>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger
              render={
                <Button
                  id={`${idPrefix}-date`}
                  variant="outline"
                  className="justify-start font-normal"
                />
              }
            >
              <CalendarIcon data-icon="inline-start" />
              {value.date ? formatDate(`${value.date}T12:00:00Z`, "UTC") : "Escolha o dia"}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                locale={ptBR}
                selected={value.date ? dateStringToPickerDate(value.date) : undefined}
                defaultMonth={dateStringToPickerDate(value.date ?? today)}
                startMonth={dateStringToPickerDate(today)}
                disabled={(day) => !isSelectableDay(pickerDateToDateString(day), hours, now)}
                onSelect={(day) => {
                  if (!day) return;
                  onChange({ date: pickerDateToDateString(day), start: null, end: null });
                  setCalendarOpen(false);
                }}
              />
            </PopoverContent>
          </Popover>
        </Field>

        <Field data-disabled={!value.date || undefined}>
          <FieldLabel htmlFor={`${idPrefix}-start`}>Início</FieldLabel>
          <SimpleSelect
            id={`${idPrefix}-start`}
            value={value.start}
            placeholder="--:--"
            disabled={!value.date}
            options={starts.map((s) => ({ value: s, label: s }))}
            onValueChange={(start) => {
              const keepEnd = value.end !== null && value.end > start;
              onChange({ ...value, start, end: keepEnd ? value.end : null });
            }}
          />
        </Field>

        <Field data-disabled={!value.start || undefined}>
          <FieldLabel htmlFor={`${idPrefix}-end`}>Fim</FieldLabel>
          <SimpleSelect
            id={`${idPrefix}-end`}
            value={value.end}
            placeholder="--:--"
            disabled={!value.start}
            options={ends.map((s) => ({ value: s, label: s }))}
            onValueChange={(end) => onChange({ ...value, end })}
          />
        </Field>
      </div>
      <FieldDescription>
        Horários de {locationName}, no fuso {hours.timezone} ({timeZoneOffsetLabel(hours.timezone)}
        ). Expediente das {hours.opensAt} às {hours.closesAt}.
      </FieldDescription>
    </FieldGroup>
  );
}
