import type { User } from "@reseerve/shared";
import { MutationObserver, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { RequireAuth } from "@/components/route-guards";
import { ApiError, apiFetch } from "./api";
import { createQueryClient, meQueryKey } from "./query-client";

const ana: User = {
  id: "8f0c4a62-0000-4000-8000-000000000001",
  name: "Ana",
  email: "ana@empresa.com",
  role: "member",
};

const unauthenticated = () =>
  new ApiError(401, { error: { code: "UNAUTHENTICATED", message: "Faça login para continuar." } });

/** Tela protegida que dispara uma query; a API responde 401. */
function Protected() {
  const data = useQuery({
    queryKey: ["reservas"],
    queryFn: () => apiFetch("/reservations/me", z.array(z.unknown())),
  });
  return <p>{data.isPending ? "Carregando reservas" : "Reservas"}</p>;
}

describe("createQueryClient — sessão expirada (EC-13)", () => {
  it("um 401 em qualquer query zera o usuário em cache", async () => {
    const client = createQueryClient();
    client.setQueryData(meQueryKey, ana);

    await client
      .fetchQuery({ queryKey: ["qualquer"], queryFn: () => Promise.reject(unauthenticated()) })
      .catch(() => {});

    expect(client.getQueryData(meQueryKey)).toBeNull();
  });

  it("um 401 em mutation também zera o usuário", async () => {
    const client = createQueryClient();
    client.setQueryData(meQueryKey, ana);

    await new MutationObserver(client, { mutationFn: () => Promise.reject(unauthenticated()) })
      .mutate()
      .catch(() => {});

    expect(client.getQueryData(meQueryKey)).toBeNull();
  });

  it("outros erros não mexem na sessão", async () => {
    const client = createQueryClient();
    client.setQueryData(meQueryKey, ana);
    const forbidden = new ApiError(403, {
      error: { code: "FORBIDDEN", message: "Acesso negado." },
    });

    await client
      .fetchQuery({ queryKey: ["admin"], queryFn: () => Promise.reject(forbidden) })
      .catch(() => {});

    expect(client.getQueryData(meQueryKey)).toEqual(ana);
  });

  it("a tela protegida volta para o login quando a API responde 401", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify(unauthenticated().body), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }),
    );
    const client = createQueryClient();
    client.setQueryData(meQueryKey, ana);

    const router = createMemoryRouter(
      [
        { path: "/login", element: <p>Tela de login</p> },
        { element: <RequireAuth />, children: [{ path: "/", element: <Protected /> }] },
      ],
      { initialEntries: ["/"] },
    );
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("Tela de login")).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: "/" });
  });
});
