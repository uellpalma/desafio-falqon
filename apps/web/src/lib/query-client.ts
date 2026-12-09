import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { isApiError } from "./api";

export const meQueryKey = ["me"] as const;

export function createQueryClient() {
  // EC-13: qualquer 401 (sessão expirada ou encerrada) zera o usuário; as guardas de rota
  // redirecionam para o login.
  const onError = (error: unknown) => {
    if (isApiError(error, "UNAUTHENTICATED")) client.setQueryData(meQueryKey, null);
  };

  const client: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: false,
        // erros 4xx são definitivos; só repete falhas de rede e 5xx
        retry: (failureCount, error) =>
          failureCount < 1 && !(isApiError(error) && error.status < 500),
      },
    },
  });

  return client;
}
