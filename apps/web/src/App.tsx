import { HealthCard } from "@/components/health-card";

export function App() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">Reseerve</h1>
        <p className="text-muted-foreground">Hono · Drizzle · React · Vite · shadcn/ui</p>
      </div>
      <HealthCard />
    </main>
  );
}
