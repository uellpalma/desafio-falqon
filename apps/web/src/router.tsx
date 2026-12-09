import { createBrowserRouter, Navigate } from "react-router";
import { AppLayout } from "@/components/app-layout";
import { RedirectIfAuthenticated, RequireAuth, RequireRole } from "@/components/route-guards";
import { AcceptInvitePage } from "@/pages/accept-invite-page";
import { InvitationsPage } from "@/pages/admin/invitations-page";
import { LocationsPage } from "@/pages/admin/locations-page";
import { AdminReservationsPage } from "@/pages/admin/reservations-page";
import { ResourcesPage } from "@/pages/admin/resources-page";
import { BookPage } from "@/pages/book-page";
import { LoginPage } from "@/pages/login-page";
import { MyReservationsPage } from "@/pages/my-reservations-page";
import { NotFoundPage } from "@/pages/not-found-page";

export const routes = [
  {
    path: "/login",
    element: (
      <RedirectIfAuthenticated>
        <LoginPage />
      </RedirectIfAuthenticated>
    ),
  },
  { path: "/invite/:token", element: <AcceptInvitePage /> },
  {
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <Navigate to="/reservar" replace /> },
      { path: "reservar", element: <BookPage /> },
      { path: "minhas-reservas", element: <MyReservationsPage /> },
      {
        path: "admin",
        element: <RequireRole requiredRole="admin" />,
        children: [
          { index: true, element: <Navigate to="/admin/reservas" replace /> },
          { path: "reservas", element: <AdminReservationsPage /> },
          { path: "recursos", element: <ResourcesPage /> },
          { path: "locais", element: <LocationsPage /> },
          { path: "convites", element: <InvitationsPage /> },
        ],
      },
      { path: "*", element: <NotFoundPage /> },
    ],
  },
];

export function createRouter() {
  return createBrowserRouter(routes);
}
