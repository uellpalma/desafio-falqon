import { ChevronDownIcon, LogOutIcon } from "lucide-react";
import { NavLink, Outlet, useNavigate } from "react-router";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLogout, useMe } from "@/hooks/use-auth";

const memberLinks = [
  { to: "/reservar", label: "Reservar" },
  { to: "/minhas-reservas", label: "Minhas reservas" },
];

const adminLinks = [
  { to: "/admin/reservas", label: "Todas as reservas" },
  { to: "/admin/recursos", label: "Recursos" },
  { to: "/admin/locais", label: "Locais" },
  { to: "/admin/convites", label: "Convites" },
];

function navClass({ isActive }: { isActive: boolean }) {
  return buttonVariants({ variant: isActive ? "secondary" : "ghost", size: "sm" });
}

export function AppLayout() {
  const { data: user } = useMe();
  const logout = useLogout();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-svh flex-col">
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center gap-4 px-4 py-3">
          <NavLink to="/reservar" className="font-heading text-lg font-semibold tracking-tight">
            Reseerve
          </NavLink>
          <nav className="flex flex-1 items-center gap-1">
            {memberLinks.map((link) => (
              <NavLink key={link.to} to={link.to} className={navClass}>
                {link.label}
              </NavLink>
            ))}
            {user?.role === "admin" ? (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
                  Admin
                  <ChevronDownIcon data-icon="inline-end" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  <DropdownMenuGroup>
                    {adminLinks.map((link) => (
                      <DropdownMenuItem key={link.to} onClick={() => navigate(link.to)}>
                        {link.label}
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </nav>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" />}>
              {user?.name}
              <ChevronDownIcon data-icon="inline-end" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuGroup>
                <DropdownMenuLabel className="flex flex-col gap-1">
                  <span className="truncate">{user?.email}</span>
                  <Badge variant="secondary">
                    {user?.role === "admin" ? "Admin" : "Colaborador"}
                  </Badge>
                </DropdownMenuLabel>
              </DropdownMenuGroup>
              <DropdownMenuSeparator />
              <DropdownMenuGroup>
                <DropdownMenuItem
                  onClick={() => logout.mutate(undefined, { onSettled: () => navigate("/login") })}
                >
                  <LogOutIcon />
                  Sair
                </DropdownMenuItem>
              </DropdownMenuGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
