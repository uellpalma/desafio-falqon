import type { Role } from "@reseerve/shared";
import type { ReactNode } from "react";
import { Navigate, Outlet, useLocation } from "react-router";
import { Spinner } from "@/components/ui/spinner";
import { useMe } from "@/hooks/use-auth";

function FullPageSpinner() {
  return (
    <div className="flex min-h-svh items-center justify-center">
      <Spinner className="size-6" />
    </div>
  );
}

/** Exige sessão; sem ela, vai para o login guardando a página de origem. */
export function RequireAuth({ children }: { children?: ReactNode }) {
  const { data: user, isPending } = useMe();
  const location = useLocation();

  if (isPending) return <FullPageSpinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children ?? <Outlet />;
}

/** Exige o papel; quem não tem vai para a página inicial. */
export function RequireRole({ requiredRole }: { requiredRole: Role }) {
  const { data: user } = useMe();
  if (user?.role !== requiredRole) return <Navigate to="/reservar" replace />;
  return <Outlet />;
}

/** Páginas públicas (login): quem já está logado vai direto para o app. */
export function RedirectIfAuthenticated({ children }: { children: ReactNode }) {
  const { data: user, isPending } = useMe();
  if (isPending) return <FullPageSpinner />;
  if (user) return <Navigate to="/reservar" replace />;
  return children;
}
