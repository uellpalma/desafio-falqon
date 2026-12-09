# Reseerve

Boilerplate fullstack em monorepo (pnpm + Turborepo).

| Camada | Stack                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| API    | Node 22, [Hono](https://hono.dev), [Drizzle ORM](https://orm.drizzle.team), PostgreSQL, Zod                |
| Web    | React 19, Vite, Tailwind CSS v4, [shadcn/ui](https://ui.shadcn.com), TanStack Query, react-hook-form + Zod |
| Testes | Vitest (unit/integração), Playwright (e2e)                                                                 |
| Infra  | Docker Compose (Postgres), Biome (lint/format)                                                             |

## Estrutura

```
apps/
  api/      Hono + Drizzle (porta 3333)
  web/      React + Vite + shadcn (porta 5173)
  e2e/      Playwright
packages/
  shared/   schemas Zod e tipos compartilhados entre API e Web
  tsconfig/ configurações base de TypeScript
docker/     scripts de inicialização do Postgres
```

O pacote `@reseerve/shared` é a fonte única dos contratos: a API usa os schemas para validar
entrada e saída, e o front usa os mesmos schemas para validar respostas (`apiFetch`) e formulários
(`zodResolver`).

## Pré-requisitos

- Node 22 (`nvm use`)
- pnpm via corepack: `corepack enable`
- Docker

## Primeiros passos

```bash
cp .env.example .env
pnpm install
pnpm db:up          # sobe o Postgres (cria os bancos reseerve e reseerve_test)
pnpm db:migrate     # aplica as migrations
pnpm dev            # API em :3333 e Web em :5173
```

Abra http://localhost:5173. O card "Status da API" consulta `GET /health`, que verifica a conexão com o banco.

### Primeiro admin

Não existe auto-cadastro: os usuários entram por convite de um admin. Crie o primeiro admin pela CLI:

```bash
pnpm --filter @reseerve/api admin:create --email admin@empresa.com --name "Admin"
```

A senha (mínimo de 8 caracteres) é pedida no terminal ou lida de `ADMIN_PASSWORD`. O banco impede
remover ou rebaixar o último admin.

> Se uma porta já estiver em uso na sua máquina, ajuste `POSTGRES_PORT`, `PORT` ou `WEB_PORT`
> no `.env` (lembre de alinhar `DATABASE_URL` e `CORS_ORIGIN`).

## Scripts

| Comando                       | Descrição                                                |
| ----------------------------- | -------------------------------------------------------- |
| `pnpm dev`                    | API (`tsx watch`) e Web (`vite`) em paralelo             |
| `pnpm build`                  | build de produção (`apps/api/dist`, `apps/web/dist`)     |
| `pnpm test`                   | Vitest em todos os pacotes                               |
| `pnpm test:e2e`               | Playwright (sobe API e Web sozinho nas portas 3334/5174) |
| `pnpm typecheck`              | `tsc --noEmit` em todos os pacotes                       |
| `pnpm lint` / `pnpm lint:fix` | Biome (lint + format + organize imports)                 |
| `pnpm db:up` / `pnpm db:down` | sobe/derruba o Postgres                                  |
| `pnpm db:generate`            | gera migration a partir de `apps/api/src/db/schema`      |
| `pnpm db:migrate`             | aplica migrations                                        |
| `pnpm db:studio`              | abre o Drizzle Studio                                    |

Para rodar em um pacote só: `pnpm --filter @reseerve/api test`.

## Banco de dados

1. Crie/edite tabelas em `apps/api/src/db/schema/` e reexporte em `index.ts`.
2. `pnpm db:generate` gera o SQL em `apps/api/drizzle/`.
3. `pnpm db:migrate` aplica no banco de desenvolvimento.

Os testes da API usam o banco `reseerve_test` (`DATABASE_URL_TEST`); as migrations são aplicadas
automaticamente antes da suíte (`apps/api/tests/global-setup.ts`).

O E2E usa um banco próprio, `reseerve_e2e` (`E2E_DATABASE_URL`). Ele é criado e migrado pelo
`pnpm --filter @reseerve/api db:prepare` antes de a API subir, então não precisa de passo manual.

## Testes

- **API**: `app.request()` do Hono contra o banco de teste, sem subir servidor. Use os helpers de
  `apps/api/tests/helpers.ts`: `createTestApp(fixedClock(...))` para controlar o "agora",
  `loginAs(api, role)` para obter o cookie de sessão, as factories (`createLocation`,
  `createResource`, `insertReservation`) e `useTestDatabase()`, que limpa as tabelas antes de cada
  teste. Os arquivos rodam em série porque compartilham o banco.
- **Shared**: testes unitários das regras puras em `packages/shared/src/rules/*.test.ts`, incluindo
  fusos e o dia de início do horário de verão em `America/New_York`.
- **Web**: Testing Library + jsdom; use `renderWithQuery()` de `src/test/render.tsx` e
  `vi.useFakeTimers({ toFake: ["Date"] })` para fixar o "agora" das telas de reserva.
- **E2E**: `apps/e2e/tests`. Cada execução cria um admin novo (`global-setup.ts`) e cada teste usa
  nomes e e-mails únicos, então não é preciso limpar o banco. Na primeira vez, instale o browser:
  `pnpm --filter @reseerve/e2e exec playwright install chromium`.

## shadcn/ui

Adicione componentes a partir de `apps/web`:

```bash
cd apps/web && pnpm dlx shadcn@latest add dialog
```

Os componentes ficam em `apps/web/src/components/ui` (excluídos do Biome para não divergir do upstream).
Para formulários, use `Field`/`FieldGroup` (componente `field`) com `react-hook-form` + `zodResolver`.
