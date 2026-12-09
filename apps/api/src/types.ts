import type { Role } from "@reseerve/shared";
import type { Database } from "./db/client";

/** Fonte única de "agora" da API (D-03). Nos testes, um relógio fixo. */
export type Clock = () => Date;

export const systemClock: Clock = () => new Date();

/** Banco ou transação: os serviços aceitam os dois. */
export type DbExecutor = Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

export type ServiceDeps = {
  db: Database;
  clock: Clock;
};

/** Dependências das rotas: as dos serviços + configuração HTTP. */
export type RouteDeps = ServiceDeps & {
  secureCookies: boolean;
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: Role;
};

export type AppEnv = {
  Variables: {
    user: AuthUser | null;
    sessionId: string | null;
  };
};
