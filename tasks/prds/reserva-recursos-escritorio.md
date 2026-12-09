# PRD: Reserva de Recursos Compartilhados do Escritório

**Status:** Aprovado
**Data:** 2026-12-09
**Slug:** reserva-recursos-escritorio

---

## 1. Problema e Objetivos

### Contexto

Hoje as salas de reunião, as mesas de hot desk e os equipamentos do escritório (notebooks, projetores, câmeras) são reservados de forma informal, por planilha, chat ou "chegou primeiro, usou". Isso gera reservas duplicadas para o mesmo horário, salas bloqueadas por reservas antigas e equipamentos sem dono rastreável.

O Reseerve centraliza o cadastro desses recursos e as reservas em um único sistema, que garante por regra (e não por combinado entre pessoas) duas coisas: ninguém reserva um horário que já passou e ninguém reserva um recurso que já está ocupado.

### Objetivos

- Zerar as reservas sobrepostas para o mesmo recurso.
- Permitir que um colaborador encontre um recurso livre e conclua a reserva em menos de 1 minuto.
- Dar ao admin uma visão única de recursos e ocupação por local.

### Métricas de sucesso

- **0** reservas conflitantes persistidas no banco, garantido por constraint e verificável por query de auditoria.
- Taxa de respostas `409 RESERVATION_CONFLICT` por tentativa de reserva: acompanhar. Se for alta, a busca por disponibilidade não está ajudando.
- Número de reservas por semana e taxa de cancelamento, como indicadores de adoção.

---

## 2. Usuários e Casos de Uso

### Personas envolvidas

- **Admin**: convida usuários; cadastra e mantém locais (com horário comercial) e recursos; vê, filtra e cancela qualquer reserva.
- **Colaborador** (`member`): entra por convite; busca recursos disponíveis, reserva e gerencia as próprias reservas.

### User stories

- Como **colaborador**, quero **ver quais salas estão livres em um horário**, para **reservar sem tentar e errar**.
- Como **colaborador**, quero **reservar uma mesa para amanhã**, para **garantir onde vou trabalhar**.
- Como **colaborador**, quero **cancelar uma reserva que não vou mais usar**, para **liberar o recurso para outra pessoa**.
- Como **admin**, quero **convidar colaboradores por e-mail**, para **controlar quem tem acesso ao sistema**.
- Como **admin**, quero **cadastrar e desativar recursos por escritório**, para **manter o catálogo fiel à realidade**.
- Como **admin**, quero **ver todas as reservas de um dia/local**, para **entender a ocupação e resolver problemas**.

### Fluxo de convite

1. O admin informa e-mail, nome e papel do novo usuário.
2. O sistema gera um link de convite de uso único, válido por 7 dias.
3. A pessoa abre o link, define a senha e a conta é criada. O link deixa de valer.

### Fluxo principal

1. O colaborador faz login.
2. Escolhe o tipo de recurso (sala, mesa ou equipamento), o local e a data.
3. O sistema mostra os recursos e a disponibilidade no intervalo escolhido, dentro do horário comercial do local.
4. O colaborador escolhe recurso, início e fim (passos de 15 min) e confirma.
5. A API valida as regras de negócio (seção 3.1). Se passar, a reserva é criada como `confirmed`. Se não, retorna o erro específico.
6. A reserva aparece em "Minhas reservas", de onde pode ser editada ou cancelada enquanto não tiver começado.

---

## 3. Requisitos Funcionais

### 3.1 Regras de negócio de reserva

| ID        | Regra                                                                                                                                                                                                                                                                                                                                                                     | Resposta em caso de violação                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| **RN-01** | **Não é permitido reservar no passado.** O `start_at` precisa ser maior ou igual ao instante atual do **servidor** (UTC). O relógio e o fuso do cliente nunca são usados para essa decisão.                                                                                                                                                                               | `422 RESERVATION_IN_PAST`                                  |
| **RN-02** | **Não é permitido reservar um recurso já reservado.** Duas reservas com status `confirmed` do mesmo recurso não podem ter intervalos sobrepostos. Os intervalos são semiabertos `[início, fim)`, então reservas encadeadas (10:00–11:00 e 11:00–12:00) são válidas. Reservas `cancelled` não ocupam o horário.                                                            | `409 RESERVATION_CONFLICT`                                 |
| **RN-03** | O intervalo precisa ser válido: `end_at > start_at`, os dois alinhados em múltiplos de 15 min, duração mínima de 15 min.                                                                                                                                                                                                                                                  | `422 INVALID_INTERVAL`                                     |
| **RN-04** | Só recursos ativos podem ser reservados.                                                                                                                                                                                                                                                                                                                                  | `422 RESOURCE_UNAVAILABLE` (inativo) / `404` (inexistente) |
| **RN-05** | Só é possível editar ou cancelar reservas que **ainda não começaram** (`start_at > now`). A edição revalida RN-01 a RN-04 e RN-08, desconsiderando a própria reserva na checagem de conflito.                                                                                                                                                                             | `422 RESERVATION_LOCKED`                                   |
| **RN-06** | O colaborador só edita ou cancela as próprias reservas. O admin pode editar ou cancelar qualquer reserva, mas **também** está sujeito a RN-01 a RN-05 e RN-08 (não há bypass no MVP).                                                                                                                                                                                     | `403 FORBIDDEN`                                            |
| **RN-07** | Datas são armazenadas em `timestamptz` (UTC) e exibidas no fuso horário do local do recurso.                                                                                                                                                                                                                                                                              | —                                                          |
| **RN-08** | **Só é permitido reservar dentro do horário comercial do local.** Início e fim, convertidos para o fuso do local, precisam cair no **mesmo dia**, em um dia útil do local, entre o horário de abertura e o de fechamento (`abertura ≤ início` e `fim ≤ fechamento`). Por consequência, nenhuma reserva atravessa a noite nem dura vários dias, inclusive de equipamentos. | `422 OUTSIDE_BUSINESS_HOURS`                               |
| **RN-09** | **Não há limite de antecedência nem duração máxima.** Qualquer data futura é aceita, e a reserva pode ocupar o expediente inteiro do dia, desde que respeite as demais regras.                                                                                                                                                                                            | —                                                          |
| **RN-10** | **Alterar o horário comercial não é retroativo.** Reservas futuras já confirmadas continuam válidas mesmo que fiquem fora do novo expediente. As novas reservas e as edições seguem o horário vigente, então editar uma dessas reservas exige movê-la para dentro do expediente. Cancelar continua permitido.                                                             | —                                                          |

**Garantia contra concorrência:** a RN-02 é aplicada **no banco de dados** por uma exclusion constraint (seção 4). Duas requisições simultâneas para o mesmo horário nunca resultam em duas reservas: uma é gravada e a outra recebe `409`. A verificação prévia na aplicação existe apenas para devolver uma mensagem amigável e não substitui a constraint.

Todas as respostas de erro seguem o formato `{ "error": { "code": "<CODIGO>", "message": "<texto legível>" } }`. Em `RESERVATION_CONFLICT`, a resposta deve incluir o intervalo já ocupado, quando o solicitante puder vê-lo.

### 3.2 MUST (escopo MVP)

- **RF-01**: Autenticação por e-mail e senha com sessão. Papéis `admin` e `member`. Rotas de gestão exigem `admin`. **Não existe auto-cadastro**: só entra quem foi convidado. O primeiro admin é criado por comando de seed/CLI.
- **RF-01a**: O admin convida usuários informando e-mail, nome e papel. O sistema gera um link de uso único, válido por 7 dias, que o admin copia e envia. Ao abrir o link, a pessoa define a senha e a conta é criada. O admin pode reenviar (gera novo link e invalida o anterior) ou revogar convites pendentes. Convidar um e-mail que já tem conta → `409 EMAIL_ALREADY_REGISTERED`. Link expirado, revogado ou já usado → `410 INVITE_INVALID`.
- **RF-02**: O admin cria, edita e lista locais: nome, fuso horário IANA (ex.: `America/Sao_Paulo`) e horário comercial (dias úteis da semana, abertura e fechamento, iguais para todos os dias úteis). Padrão sugerido: segunda a sexta, 08:00–18:00. Ao salvar uma mudança de horário, a tela informa quantas reservas futuras ficaram fora do novo expediente e oferece a lista (RN-10).
- **RF-03**: O admin cria, edita, lista e ativa ou desativa recursos: tipo (`room` | `desk` | `equipment`), nome, local, descrição e capacidade (opcional, relevante para salas). Recurso com reservas não é excluído, apenas desativado. Desativar não cancela as reservas futuras: elas continuam válidas e a resposta informa quantas são.
- **RF-04**: Listagem de recursos filtrável por tipo e local, com indicação de disponibilidade para um intervalo informado (`GET /resources?type=&locationId=&start=&end=`).
- **RF-05**: Criar reserva informando recurso, início, fim e título opcional, aplicando RN-01 a RN-04 e RN-08.
- **RF-06**: "Minhas reservas" com abas de futuras e passadas. O admin tem uma listagem geral filtrável por local, recurso, usuário e data.
- **RF-07**: Editar uma reserva futura (horário e/ou recurso) aplicando RN-01 a RN-06 e RN-08.
- **RF-08**: Cancelar uma reserva futura (soft cancel: `status = cancelled`, `cancelled_at`), aplicando RN-05 e RN-06. O horário fica livre imediatamente.

### 3.3 SHOULD (importante mas pode esperar)

- **RF-09**: Visão de agenda/timeline por recurso para um dia, mostrando os blocos ocupados.
- **RF-10**: Envio automático do link de convite por e-mail, em vez de o admin copiar e enviar.

### 3.4 COULD (nice-to-have)

- **RF-11**: E-mail de confirmação e de cancelamento.
- **RF-12**: Reservas recorrentes (ex.: toda segunda, 10:00–11:00).
- **RF-13**: Check-in, com liberação automática por no-show.
- **RF-14**: Filtro por comodidades da sala (TV, videoconferência).

### 3.5 Fora de escopo

- Multi-tenant (várias empresas). O sistema atende uma única empresa com um ou mais escritórios.
- SSO (Google/Microsoft) e auto-cadastro.
- Gestão de usuários: desativar, remover ou trocar papel (exceto a proteção do último admin).
- Reservas fora do horário comercial ou que atravessam vários dias.
- Limite de antecedência para reservas.
- Calendário de feriados e horário comercial diferente por dia da semana.
- Duração máxima de reserva.
- Fluxo de aprovação de reservas.
- Integração com Google Calendar ou Outlook.
- App mobile nativo.

---

## 4. Considerações Técnicas

### Autenticação e permissões

- Middleware de sessão no Hono e middleware `requireRole('admin')` nas rotas de gestão.
- Autenticação própria, sem bibliotecas de auth de terceiros: hash de senha com `node:crypto` (scrypt) e sessões em tabela com cookie `httpOnly`.

### Modelo de dados (Drizzle, `apps/api/src/db/schema/`)

- **`users`**: `id` uuid, `name`, `email` (unique), `password_hash`, `role` enum (`admin` | `member`), `created_at`.
- **`invitations`**: `id`, `email`, `name`, `role`, `token_hash` (o token em claro nunca é guardado), `expires_at`, `accepted_at` nulo, `revoked_at` nulo, `invited_by` FK `users`, `created_at`. Índice único parcial em `email` para convites pendentes.
- **`locations`**: `id`, `name`, `timezone`, `business_days` (`smallint[]`, 0 = domingo … 6 = sábado), `opens_at` e `closes_at` (`time`, no fuso do local), `created_at`. `CHECK (closes_at > opens_at)`.
- **`resources`**: `id`, `location_id` FK, `type` enum (`room` | `desk` | `equipment`), `name`, `description`, `capacity` int nulo, `is_active` bool (default `true`), `created_at`.
- **`reservations`**: `id`, `resource_id` FK, `user_id` FK, `title` nulo, `start_at` e `end_at` (`timestamptz`), `status` enum (`confirmed` | `cancelled`), `cancelled_at` nulo, `created_at`.
  - `CHECK (end_at > start_at)`
  - `EXCLUDE USING gist (resource_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'confirmed')`. Exige `CREATE EXTENSION IF NOT EXISTS btree_gist`, em migration SQL customizada.
  - Índice em `(user_id, start_at)` para "Minhas reservas".
- A RN-08 (horário comercial) fica na camada de aplicação, porque depende do fuso e da configuração do local.
- A RN-01 fica na camada de aplicação. Um `CHECK` com `now()` seria reavaliado de forma imprevisível e impediria atualizar reservas antigas, como no cancelamento.

### Multi-tenancy

- Não se aplica. O escopo de dados é por `location_id` apenas para filtragem, não para isolamento.

### Contratos compartilhados

- Schemas Zod em `packages/shared/src/` (`location.ts`, `resource.ts`, `reservation.ts`) usados pela API para validar entrada e saída, e pelo Web via `apiFetch` (`apps/web/src/lib/api.ts`) e `zodResolver`.
- O schema compartilhado valida RN-03 (`end > start`, passo de 15 min). No front, a checagem de "não é passado" é só UX: a autoridade é sempre a API.
- Os códigos de erro (`RESERVATION_IN_PAST`, `RESERVATION_CONFLICT` etc.) são exportados como constantes do `@reseerve/shared`.

### API

- Rotas em `apps/api/src/routes/` (`auth`, `invitations`, `locations`, `resources`, `reservations`) seguindo o padrão de `health.ts` e registradas em `createApp()` (`apps/api/src/app.ts`).
- O erro de exclusion do Postgres (SQLSTATE `23P01`) é mapeado para `409 RESERVATION_CONFLICT` em um handler central de erros.
- A lógica de criar e editar reservas fica em um serviço de domínio (ex.: `services/reservations.ts`), com o relógio injetável (`now()` como dependência) para testes determinísticos.

### Web

- Hooks TanStack Query no estilo de `apps/web/src/hooks/use-health.ts`.
- Componentes shadcn: `field`, `dialog`, `calendar`, `select`, `table`, `sonner` (feedback de erro 409/422).
- Inputs de data e hora desabilitam horários passados, dias não úteis e horários fora do expediente do local, e sugerem apenas múltiplos de 15 min.
- Tela pública de aceite de convite (`/invite/:token`) para definir a senha.

### Testes

- **API (Vitest + `app.request()` no banco `reseerve_test`)**:
  - reserva no passado → 422; reserva começando "agora" → 201
  - sobreposição total, parcial e contida → 409
  - reservas encadeadas (fim = início) → 201
  - reserva cancelada não bloqueia o horário
  - duas criações concorrentes no mesmo horário → exatamente uma 201 e uma 409
  - editar ou cancelar reserva já iniciada → 422; reserva de outro usuário → 403
  - antes da abertura, depois do fechamento, em dia não útil ou atravessando a noite → 422 `OUTSIDE_BUSINESS_HOURS`; exatamente de abertura a fechamento → 201
  - horário comercial avaliado no fuso do local, não em UTC (ex.: local em `America/Sao_Paulo`)
  - reserva para daqui a 2 anos → 201 (sem limite de antecedência); reserva do expediente inteiro → 201 (sem duração máxima)
  - admin reduz o horário comercial → reserva futura fora do novo expediente continua `confirmed`; nova reserva no mesmo horário → 422; editar essa reserva sem trazê-la para o expediente → 422; cancelá-la → 200
  - convite: aceite válido cria conta; link expirado, revogado ou reutilizado → 410; e-mail já cadastrado → 409; rota de convite exige admin
- **E2E (Playwright)**: admin convida → convidado define senha → reserva sala → outro usuário tenta o mesmo horário → vê erro de conflito.

### Migrações e backfill

- Não há dados existentes. Seed opcional com um local, alguns recursos e um admin, para desenvolvimento.

---

## 5. Riscos e Questões em Aberto

### Riscos

- **R1**: Erros de fuso horário ou horário de verão gerando reservas no horário errado. Mitigação: armazenar em UTC, converter no front com o fuso do local e incluir testes com transição de DST.
- **R2**: Reservas "fantasma" (a pessoa reserva e não usa) ocupando salas. Mitigação: métrica de cancelamento agora e check-in/no-show (RF-13) depois.
- **R3**: Divergência de relógio entre a API e o banco na RN-01. Mitigação: usar uma única fonte de tempo, o `now()` do servidor da aplicação injetado no serviço, e manter NTP nos hosts.

- **R4**: Reservas mantidas fora do expediente após uma mudança de horário (RN-10) podem ocupar o recurso num horário em que o escritório está fechado. Mitigação: aviso com a lista dessas reservas para o admin decidir caso a caso.
- **R5**: Sem calendário de feriados, colaboradores podem reservar em dias em que o escritório estará fechado. Mitigação: o admin cancela essas reservas manualmente. Reavaliar se virar problema recorrente.
- **R6**: Vazamento de link de convite. Mitigação: token aleatório guardado só como hash, uso único, expiração de 7 dias e revogação pelo admin.

### Decisões registradas

- Acesso só por convite do admin, sem auto-cadastro.
- Sem limite de antecedência e sem duração máxima para reservas.
- Reservas restritas ao horário comercial do local. Por isso não existem reservas de vários dias, nem para equipamentos.
- Um único horário comercial por local, igual para todos os dias úteis, sem calendário de feriados.
- Mudar o horário comercial não cancela reservas existentes (RN-10).
- Sem limite de reservas de mesa por colaborador por dia: valem só as regras de conflito e de horário.

- Autenticação implementada no próprio projeto, sem bibliotecas de terceiros.
- Desativar um recurso não cancela as reservas futuras dele: elas continuam válidas e o admin recebe a contagem.
- Gestão de usuários (desativar, remover, trocar papel) fica fora do MVP. Exceção: o sistema garante que o último admin nunca seja removido nem rebaixado.

### Questões em aberto

- Nenhuma no momento.
