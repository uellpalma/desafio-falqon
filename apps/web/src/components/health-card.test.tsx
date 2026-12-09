import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "@/test/render";
import { HealthCard } from "./health-card";

function mockFetch(status: number, body: unknown) {
  return vi.spyOn(globalThis, "fetch").mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

describe("<HealthCard />", () => {
  it("mostra API online quando o health check responde ok", async () => {
    mockFetch(200, {
      status: "ok",
      db: "up",
      uptime: 42,
      timestamp: new Date().toISOString(),
    });

    renderWithQuery(<HealthCard />);

    expect(await screen.findByText("API online")).toBeInTheDocument();
    expect(screen.getByTestId("db-status")).toHaveTextContent("DB ok");
  });

  it("mostra estado degradado quando o banco está fora (503)", async () => {
    mockFetch(503, {
      status: "degraded",
      db: "down",
      uptime: 1,
      timestamp: new Date().toISOString(),
    });

    renderWithQuery(<HealthCard />);

    expect(await screen.findByText("Degradada")).toBeInTheDocument();
    expect(screen.getByTestId("db-status")).toHaveTextContent("DB indisponível");
  });

  it("mostra API offline quando a requisição falha", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    renderWithQuery(<HealthCard />);

    expect(await screen.findByText("API offline")).toBeInTheDocument();
  });
});
