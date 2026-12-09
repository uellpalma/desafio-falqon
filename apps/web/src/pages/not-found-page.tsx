import { Link } from "react-router";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";

export function NotFoundPage() {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>Página não encontrada</EmptyTitle>
        <EmptyDescription>O endereço que você abriu não existe.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/reservar" className={buttonVariants({ variant: "outline" })}>
          Voltar para reservas
        </Link>
      </EmptyContent>
    </Empty>
  );
}
