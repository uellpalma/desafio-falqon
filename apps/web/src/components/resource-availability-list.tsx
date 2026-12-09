import { RESOURCE_TYPE_LABELS, type Resource } from "@reseerve/shared";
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

type ResourceAvailabilityListProps = {
  resources: Resource[];
  /** Sem intervalo escolhido, não há disponibilidade a mostrar. */
  hasInterval: boolean;
  onBook: (resource: Resource) => void;
};

export function ResourceAvailabilityList({
  resources,
  hasInterval,
  onBook,
}: ResourceAvailabilityListProps) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Recurso</TableHead>
          <TableHead>Tipo</TableHead>
          <TableHead>Capacidade</TableHead>
          <TableHead>Disponibilidade</TableHead>
          <TableHead className="text-right">
            <span className="sr-only">Ações</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {resources.map((resource) => (
          <TableRow key={resource.id}>
            <TableCell>
              <div className="flex flex-col">
                <span className="font-medium">{resource.name}</span>
                {resource.description ? (
                  <span className="truncate text-xs text-muted-foreground">
                    {resource.description}
                  </span>
                ) : null}
              </div>
            </TableCell>
            <TableCell>{RESOURCE_TYPE_LABELS[resource.type]}</TableCell>
            <TableCell>{resource.capacity ?? "—"}</TableCell>
            <TableCell>
              {!hasInterval ? (
                <span className="text-sm text-muted-foreground">Escolha o horário</span>
              ) : resource.available ? (
                <Badge variant="secondary">Disponível</Badge>
              ) : (
                <Badge variant="destructive">Ocupado</Badge>
              )}
            </TableCell>
            <TableCell className="text-right">
              <Button
                size="sm"
                disabled={!hasInterval || !resource.available}
                onClick={() => onBook(resource)}
              >
                Reservar
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
