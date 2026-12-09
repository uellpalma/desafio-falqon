import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useHealth } from "@/hooks/use-health";

export function HealthCard() {
  const { data, isPending, isError, isFetching, refetch } = useHealth();

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle>Status da API</CardTitle>
        <CardDescription>GET /health</CardDescription>
        <CardAction>
          {isPending ? (
            <Skeleton className="h-5 w-20" />
          ) : isError ? (
            <Badge variant="destructive">API offline</Badge>
          ) : data.status === "ok" ? (
            <Badge>API online</Badge>
          ) : (
            <Badge variant="secondary">Degradada</Badge>
          )}
        </CardAction>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">
            Não foi possível conectar à API. Verifique se ela está rodando.
          </p>
        ) : (
          <dl className="grid grid-cols-2 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Banco de dados</dt>
            <dd data-testid="db-status">{data.db === "up" ? "DB ok" : "DB indisponível"}</dd>
            <dt className="text-muted-foreground">Uptime</dt>
            <dd>{Math.floor(data.uptime)}s</dd>
            <dt className="text-muted-foreground">Verificado em</dt>
            <dd>{new Date(data.timestamp).toLocaleTimeString("pt-BR")}</dd>
          </dl>
        )}
      </CardContent>
      <CardFooter>
        <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
          {isFetching ? "Verificando…" : "Verificar novamente"}
        </Button>
      </CardFooter>
    </Card>
  );
}
