# Reseerve

Boilerplate fullstack em monorepo (pnpm + Turborepo).

| Camada | Stack                                                                                                      |
| ------ | ---------------------------------------------------------------------------------------------------------- |
| API    | Node 22, [Hono](https://hono.dev), [Drizzle ORM](https://orm.drizzle.team), PostgreSQL, Zod                |
| Web    | React 19, Vite, Tailwind CSS v4, [shadcn/ui](https://ui.shadcn.com), TanStack Query, react-hook-form + Zod |
| Testes | Vitest (unit/integração), Playwright (e2e)                                                                 |
| Infra  | Docker Compose (Postgres), Biome (lint/format)                                                             |

## Feature: reserva de recursos do escritório

A `main` contém só o boilerplate, o PRD e o refinement da feature:

- PRD: [`tasks/prds/reserva-recursos-escritorio.md`](tasks/prds/reserva-recursos-escritorio.md)
- Refinement: [`tasks/refinements/reserva-recursos-escritorio.md`](tasks/refinements/reserva-recursos-escritorio.md)

A implementação já está pronta na branch `develop`. Se quiser só ver a feature funcionando, pule para
[Ver a versão implementada](#ver-a-versão-implementada-develop).

### Prompt para implementar o refinement

Para reproduzir a implementação com o Claude Code a partir da `main`, abra uma sessão na raiz do
repositório e use o prompt abaixo. Ele aciona a skill `spec-implementation`
(`.claude/skills/spec-implementation`). Como este repositório não usa Linear, o prompt indica o
arquivo local como fonte da spec.

```text
Implemente o refinement tasks/refinements/reserva-recursos-escritorio.md usando a skill
spec-implementation. Não há integração com o Linear neste repositório: use o arquivo local do
refinement como fonte da spec e marque as tasks como [x] no próprio arquivo conforme concluir.

Siga o breakdown em blocos, com checkpoint entre eles, cada um em sua branch a partir da develop
(gitflow em .claude/rules/gitflow.mdc):
1. Backend (T-01 a T-16 e T-34) em feature/reserva-recursos-escritorio
2. Frontend (T-17 a T-26) em feature/reserva-recursos-escritorio-web
3. Testes (T-27 a T-33) em feature/reserva-recursos-escritorio-tests

Respeite as decisões de arquitetura (D-XX) e os critérios de aceitação (AC-XX / EC-XX) do
refinement. Ao fim de cada bloco, rode pnpm typecheck, pnpm lint e pnpm test e me mostre o
resultado antes de seguir para o próximo.
```

Depois da implementação, a conformidade com a spec pode ser auditada com a skill `spec-review`
(prompt: `Faça o spec review de reserva-recursos-escritorio contra o refinement local`). O
relatório gerado está em `tasks/reviews/reserva-recursos-escritorio.md`, na `develop`.

### Ver a versão implementada (develop)

```bash
git fetch origin
git checkout develop

cp .env.example .env    # a develop adiciona E2E_DATABASE_URL; se já tinha .env, copie essa variável
pnpm install
pnpm db:up              # sobe o Postgres
pnpm db:migrate         # aplica as migrations da feature
pnpm --filter @reseerve/api admin:create --email admin@empresa.com --name "Admin"
pnpm dev                # API em :3333 e Web em :5173
```

Abra http://localhost:5173 e entre com o admin criado (a senha é pedida no terminal pelo
`admin:create`, ou lida de `ADMIN_PASSWORD`). A partir dele você cadastra locais e recursos, convida
colaboradores e faz reservas. Os demais usuários entram pelo link de convite.

Para rodar as suítes na `develop`:

```bash
pnpm test               # Vitest: shared, api e web
pnpm --filter @reseerve/e2e exec playwright install chromium   # só na primeira vez
pnpm test:e2e           # Playwright
```

O README da `develop` documenta o restante (primeiro admin, banco do E2E e helpers de teste).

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

## Testes

- **API**: `app.request()` do Hono contra o banco de teste, sem subir servidor. `createApp()` recebe
  as dependências (ex.: `db`), o que facilita testar cenários de falha.
- **Web**: Testing Library + jsdom; use `renderWithQuery()` de `src/test/render.tsx`.
- **E2E**: `apps/e2e/tests`. Na primeira vez, instale o browser: `pnpm --filter @reseerve/e2e exec playwright install chromium`.

## shadcn/ui

Adicione componentes a partir de `apps/web`:

```bash
cd apps/web && pnpm dlx shadcn@latest add dialog
```

Os componentes ficam em `apps/web/src/components/ui` (excluídos do Biome para não divergir do upstream).
Para formulários, use `Field`/`FieldGroup` (componente `field`) com `react-hook-form` + `zodResolver`.
