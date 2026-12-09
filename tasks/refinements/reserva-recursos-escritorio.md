# Refinement: Reserva de Recursos Compartilhados do Escritório

**Status:** Draft
**Data:** 2026-12-09
**Slug:** reserva-recursos-escritorio
**PRD:** [tasks/prds/reserva-recursos-escritorio.md](../prds/reserva-recursos-escritorio.md)

> Escopo deste refinement: requisitos **MUST** do PRD (RF-01 a RF-08, RF-01a) e regras RN-01 a RN-10. SHOULD/COULD (RF-09+) ficam para um refinement posterior.
>
> **Fora deste refinement:** gestão de usuários (desativar, remover, trocar papel). A única exceção é a garantia de que o **último admin nunca pode ser removido ou rebaixado** (AC-26), aplicada no banco para valer em qualquer caminho, inclusive SQL manual e futuras telas de gestão.

---

## Parte 1 — Refinamento de Produto

### Critérios de aceitação

> Convenção: "agora" é o relógio do servidor (injetável nos testes). Local de referência: `Escritório SP`, fuso `America/Sao_Paulo`, dias úteis seg–sex, 08:00–18:00. Horários nos cenários estão no fuso do local.

#### Autenticação e convites

#### AC-01: Login com credenciais válidas

```gherkin
Given um usuário "ana@empresa.com" com senha "s3nha-forte"
When ele envia POST /auth/login com essas credenciais
Then a resposta é 200 com { id, name, email, role }
And um cookie de sessão httpOnly é definido
And GET /auth/me com esse cookie retorna o mesmo usuário
```

#### AC-02: Login com credenciais inválidas

```gherkin
Given um usuário "ana@empresa.com"
When ele envia POST /auth/login com a senha errada, ou com um e-mail inexistente
Then a resposta é 401 com código INVALID_CREDENTIALS
And a mensagem não revela se o e-mail existe
```

#### AC-03: Rotas protegidas exigem sessão e papel

```gherkin
Given um visitante sem sessão
When ele chama qualquer rota além de /health, /auth/login e /invitations/accept/*
Then a resposta é 401 com código UNAUTHENTICATED

Given um colaborador (member) autenticado
When ele chama uma rota de gestão (POST /locations, POST /resources, /invitations, GET /reservations)
Then a resposta é 403 com código FORBIDDEN
```

#### AC-04: Admin convida e o convidado cria a conta

```gherkin
Given um admin autenticado
When ele envia POST /invitations com { email: "bia@empresa.com", name: "Bia", role: "member" }
Then a resposta é 201 com o convite e o token em claro (mostrado só nesta resposta); o front monta o link /invite/:token
And o convite aparece em GET /invitations como pendente, expirando em 7 dias

When Bia abre o link e envia POST /invitations/accept/:token com uma senha de 8+ caracteres
Then a conta é criada com o papel "member"
And a resposta já inicia a sessão (cookie definido)
And o mesmo link passa a responder 410 INVITE_INVALID
```

#### AC-05: Convite inválido

```gherkin
Given um convite expirado, revogado, já aceito ou substituído por reenvio
When alguém chama GET ou POST /invitations/accept/:token
Then a resposta é 410 com código INVITE_INVALID

Given já existe usuário com "ana@empresa.com"
When o admin convida "ana@empresa.com"
Then a resposta é 409 com código EMAIL_ALREADY_REGISTERED
```

#### Locais e recursos

#### AC-06: Admin cadastra local com horário comercial

```gherkin
Given um admin autenticado
When ele cria um local { name: "Escritório SP", timezone: "America/Sao_Paulo", businessDays: [1,2,3,4,5], opensAt: "08:00", closesAt: "18:00" }
Then a resposta é 201 e o local aparece em GET /locations
And fuso inválido, closesAt <= opensAt ou horários fora do passo de 15 min retornam 400 VALIDATION_ERROR
```

#### AC-07: Admin cadastra e desativa recurso

```gherkin
Given o local "Escritório SP"
When o admin cria o recurso { type: "room", name: "Sala Ipê", locationId, capacity: 8 }
Then o recurso aparece em GET /resources com isActive = true

When o admin envia PATCH /resources/:id { isActive: false }
Then o recurso continua em GET /resources?includeInactive=true (só para admin)
And não aparece para colaboradores
And novas reservas nele retornam 422 RESOURCE_UNAVAILABLE
```

#### AC-07a: Desativar recurso mantém as reservas futuras

```gherkin
Given "Ipê" tem 2 reservas futuras confirmadas
When o admin desativa "Ipê"
Then a resposta inclui futureReservationsCount = 2
And as 2 reservas continuam "confirmed" e aparecem em "Minhas reservas" dos donos
And os donos podem cancelá-las
And editá-las mantendo "Ipê" retorna 422 RESOURCE_UNAVAILABLE (só é possível movê-las para um recurso ativo)
```

#### AC-08: Busca de recursos com disponibilidade

```gherkin
Given as salas "Ipê" e "Jatobá" no "Escritório SP"
And "Ipê" com reserva confirmada amanhã 10:00–11:00
When o colaborador chama GET /resources?type=room&locationId=…&start=<amanhã 10:30>&end=<amanhã 11:30>
Then "Ipê" vem com available = false
And "Jatobá" vem com available = true
```

#### Reservas — caminho feliz

#### AC-09: Criar reserva válida

```gherkin
Given a sala "Ipê" ativa e livre amanhã (dia útil) 10:00–11:00
When o colaborador envia POST /reservations { resourceId, startAt: amanhã 10:00, endAt: amanhã 11:00, title: "1:1" }
Then a resposta é 201 com a reserva em status "confirmed"
And ela aparece em GET /reservations/me?scope=upcoming
```

#### AC-10: Reservas encadeadas são permitidas

```gherkin
Given "Ipê" reservada amanhã 10:00–11:00
When outro colaborador reserva "Ipê" amanhã 11:00–12:00
Then a resposta é 201
```

#### AC-11: Sem limite de antecedência e sem duração máxima

```gherkin
Given "Ipê" livre em um dia útil daqui a 2 anos
When o colaborador reserva das 08:00 às 18:00 desse dia
Then a resposta é 201
```

#### Reservas — regras de bloqueio

#### AC-12: RN-01 — reserva no passado é rejeitada

```gherkin
Given agora são 14:07 de hoje (dia útil)
When o colaborador tenta reservar hoje das 14:00 às 15:00
Then a resposta é 422 com código RESERVATION_IN_PAST
And nenhuma reserva é criada

When ele tenta reservar ontem das 10:00 às 11:00
Then a resposta é 422 com código RESERVATION_IN_PAST
```

#### AC-13: RN-01 — início exatamente agora é aceito

```gherkin
Given agora são exatamente 14:15:00 de hoje (dia útil)
When o colaborador reserva hoje das 14:15 às 15:00
Then a resposta é 201
```

#### AC-14: RN-02 — conflito com reserva existente é rejeitado

```gherkin
Given "Ipê" reservada amanhã 10:00–11:00
When outro colaborador tenta reservar "Ipê" em qualquer intervalo que se sobreponha (09:30–10:30, 10:15–10:45, 10:30–11:30 ou 09:00–12:00)
Then a resposta é 409 com código RESERVATION_CONFLICT
And o corpo inclui o intervalo ocupado { startAt, endAt }
```

#### AC-15: RN-02 — reserva cancelada libera o horário

```gherkin
Given "Ipê" tinha reserva amanhã 10:00–11:00, depois cancelada
When outro colaborador reserva "Ipê" amanhã 10:00–11:00
Then a resposta é 201
```

#### AC-16: RN-02 — concorrência

```gherkin
Given "Ipê" livre amanhã 10:00–11:00
When dois colaboradores enviam POST /reservations para esse intervalo ao mesmo tempo
Then exatamente uma requisição recebe 201
And a outra recebe 409 RESERVATION_CONFLICT
And existe exatamente uma reserva confirmada nesse intervalo
```

#### AC-17: RN-03 — intervalo inválido

```gherkin
When o colaborador envia endAt <= startAt, horários fora do passo de 15 min (ex.: 10:10) ou com segundos
Then a resposta é 422 com código INVALID_INTERVAL
```

#### AC-18: RN-08 — fora do horário comercial

```gherkin
Given o "Escritório SP" funciona seg–sex 08:00–18:00
When o colaborador tenta reservar
  | caso                     | intervalo                         |
  | antes da abertura        | 07:45–09:00 de um dia útil         |
  | depois do fechamento     | 17:00–18:15 de um dia útil         |
  | dia não útil             | sábado 10:00–11:00                 |
  | atravessando a noite     | seg 17:00 – ter 09:00              |
Then a resposta é 422 com código OUTSIDE_BUSINESS_HOURS
And o horário é avaliado no fuso do local, não em UTC
```

#### Gestão de reservas

#### AC-19: Editar reserva futura

```gherkin
Given a colaboradora Ana tem "Ipê" amanhã 10:00–11:00
When ela envia PATCH /reservations/:id { startAt: amanhã 10:30, endAt: amanhã 11:30 }
Then a resposta é 200 com o novo intervalo
And a própria reserva não conta como conflito
And mover para um recurso ou horário ocupado retorna 409 RESERVATION_CONFLICT
```

#### AC-20: RN-05 — reserva iniciada ou encerrada fica bloqueada

```gherkin
Given uma reserva cujo startAt <= agora
When o dono ou um admin tenta editá-la ou cancelá-la
Then a resposta é 422 com código RESERVATION_LOCKED
```

#### AC-21: Cancelar reserva

```gherkin
Given Ana tem uma reserva futura
When ela envia POST /reservations/:id/cancel
Then a resposta é 200 com status "cancelled" e cancelledAt preenchido
And cancelar de novo retorna 200 sem alterar cancelledAt (idempotente)
```

#### AC-22: RN-06 — propriedade das reservas

```gherkin
Given Bia (member) e uma reserva futura de Ana
When Bia tenta editar ou cancelar essa reserva
Then a resposta é 403 com código FORBIDDEN

When um admin edita ou cancela essa reserva
Then a operação é aceita
And o admin continua sujeito a RN-01, RN-02, RN-03, RN-04, RN-05 e RN-08
```

#### AC-23: Minhas reservas e listagem geral

```gherkin
Given Ana tem reservas futuras, passadas e canceladas
When ela chama GET /reservations/me?scope=upcoming
Then vêm apenas as reservas com endAt > agora, em ordem crescente de startAt (canceladas aparecem marcadas)
When ela chama GET /reservations/me?scope=past
Then vêm as reservas com endAt <= agora, em ordem decrescente

Given um admin
When ele chama GET /reservations?locationId=&resourceId=&userId=&from=&to=
Then vêm as reservas de todos os usuários que atendem aos filtros
```

#### AC-24: RN-10 — mudança de horário comercial não é retroativa

```gherkin
Given "Ipê" reservada na próxima segunda 17:00–18:00
When o admin altera o "Escritório SP" para fechar às 17:00
Then a resposta de PUT /locations/:id inclui reservationsOutsideHours = 1
And GET /locations/:id/reservations-outside-hours lista essa reserva
And a reserva continua "confirmed"
And uma nova reserva na mesma faixa retorna 422 OUTSIDE_BUSINESS_HOURS
And editar essa reserva sem trazê-la para o expediente retorna 422 OUTSIDE_BUSINESS_HOURS
And cancelá-la retorna 200
```

#### Interface

#### AC-25: Formulário de reserva guia o usuário

```gherkin
Given o colaborador na tela de reserva de "Ipê"
When ele abre o seletor de data e hora
Then datas passadas e dias não úteis do local ficam desabilitados
And só são oferecidos horários entre a abertura e o fechamento, em passos de 15 min, a partir de agora
And os horários são exibidos no fuso do local, com o fuso indicado na tela

When a API responde 409 ou 422
Then uma mensagem em português específica do código aparece, sem fechar o formulário
```

#### Integridade

#### AC-26: O último admin não pode ser removido nem rebaixado

```gherkin
Given existe exatamente um usuário com role "admin"
When qualquer operação no banco tenta excluir esse usuário ou mudar o role dele para "member"
Then a operação falha e nada é alterado
And, se a operação vier da API, a resposta é 409 com código LAST_ADMIN

Given existem dois admins
When um deles é rebaixado
Then a operação é aceita

Given existem dois admins
When duas transações tentam rebaixar um admin diferente cada uma, ao mesmo tempo
Then exatamente uma é aceita e sobra um admin
```

### Edge cases e cenários de erro

- **EC-01**: `startAt` no passado e `endAt` no futuro (reserva "em andamento") — **Comportamento esperado:** 422 `RESERVATION_IN_PAST`.
- **EC-02**: o usuário monta o formulário às 13:59 e envia às 14:01 para 14:00 — **Comportamento esperado:** 422 `RESERVATION_IN_PAST`. A UI exibe a mensagem e atualiza os horários disponíveis.
- **EC-03**: datas enviadas sem offset/`Z` — **Comportamento esperado:** 400 `VALIDATION_ERROR`. Só são aceitas strings ISO 8601 com offset.
- **EC-04**: dia de transição de horário de verão em um local com DST (ex.: `America/New_York`) — **Comportamento esperado:** a validação de horário comercial usa a hora local real e os testes cobrem o dia da transição. `America/Sao_Paulo` não tem DST hoje, mas a regra não pode depender disso.
- **EC-05**: o admin altera o **fuso** de um local com reservas futuras — **Comportamento esperado:** mesmo tratamento de RN-10: as reservas continuam válidas e entram na contagem `reservationsOutsideHours`.
- **EC-06**: editar uma reserva trocando para um recurso de outro local — **Comportamento esperado:** vale o horário comercial do **novo** local.
- **EC-07**: editar uma reserva cancelada — **Comportamento esperado:** 422 `RESERVATION_LOCKED`.
- **EC-08**: `resourceId` inexistente, ou id de reserva inexistente ao editar/cancelar — **Comportamento esperado:** 404 `RESOURCE_NOT_FOUND` / 404 `RESERVATION_NOT_FOUND`. A reserva de outro usuário retorna 403 nas ações de editar e cancelar. Não existe rota de consulta de reserva por id (as listagens já filtram pelo dono).
- **EC-09**: desativar um recurso com reservas futuras — **Comportamento esperado:** as reservas existentes continuam válidas, como em RN-10, e a resposta informa `futureReservationsCount` (AC-07a). Reativar o recurso não altera nada nas reservas.
- **EC-10**: reenvio de convite — **Comportamento esperado:** gera um novo token e invalida o anterior (`revoked_at`), sem criar uma segunda linha pendente para o mesmo e-mail.
- **EC-11**: duas pessoas aceitam convites diferentes para o mesmo e-mail ao mesmo tempo — **Comportamento esperado:** o `unique` de `users.email` garante uma única conta; a segunda recebe 409 `EMAIL_ALREADY_REGISTERED`.
- **EC-12**: e-mail com maiúsculas e espaços — **Comportamento esperado:** normalizado (trim + lowercase) no convite e no login.
- **EC-13**: sessão expirada (7 dias sem uso) ou após logout — **Comportamento esperado:** 401 `UNAUTHENTICATED`. O front redireciona para o login.
- **EC-14**: requisição mutável vinda de outra origem — **Comportamento esperado:** bloqueada pelo middleware `csrf()` do Hono (403).
- **EC-15**: erro do Postgres `23P01` (exclusion) que escapa da checagem prévia por corrida — **Comportamento esperado:** mapeado para 409 `RESERVATION_CONFLICT`, nunca 500.
- **EC-16**: listagem de disponibilidade sem `start`/`end` — **Comportamento esperado:** retorna os recursos sem o campo `available`. Informar apenas um dos dois retorna 400.

### Dependências e pré-requisitos

- **DEP-01**: Extensão `btree_gist` no Postgres 17 — **Status:** existe ✅ (contrib da imagem `postgres:17-alpine`; trusted extension) — **Responsável:** migration custom (T-05)
- **DEP-02**: Decisão sobre a autenticação (PRD Q1) — **Status:** decidida ✅ — implementação própria, sem bibliotecas de auth de terceiros (D-01)
- **DEP-03**: Novas dependências: `date-fns` + `@date-fns/tz` (shared), `react-router` (web) e componentes shadcn `calendar`, `popover`, `select`, `dialog`, `table`, `tabs`, `sonner`, `badge` (já existe) — **Status:** criadas ✅ — **Responsável:** T-06 / T-18
- **DEP-04**: Isolamento de dados no E2E. Hoje o Playwright sobe a API apontando para o banco de dev — **Status:** a criar ⚠️ — **Responsável:** T-32
- **DEP-05**: Sincronização com o Linear (Project / Issues) — **Status:** bloqueada ❌ (sem integração com o Linear neste ambiente; `.claude/skills/_shared/linear-sync.md` não existe). Não bloqueia a implementação: o refinement fica local.

---

## Parte 2 — Refinamento Técnico

### Decisões de arquitetura

#### D-01: Autenticação própria com sessões em tabela ✅ confirmada

- **Decisão:** implementar auth sem bibliotecas de terceiros (sem Better Auth, Lucia, Passport etc.), só com `node:crypto` e os helpers de cookie do próprio Hono. Senha com `scrypt` do `node:crypto` (N=2^15, r=8, p=1; salt de 16 bytes por usuário; comparação com `timingSafeEqual`). Login com e-mail inexistente compara contra um hash fixo, para o tempo de resposta não revelar contas. Sessão com token aleatório de 32 bytes em cookie `httpOnly; SameSite=Lax; Secure` (em produção), guardado no banco apenas como hash SHA-256. Validade de 7 dias, renovada quando faltar menos da metade.
- **Alternativas consideradas:** Better Auth (completo, mas o fluxo só por convite exige desligar o signup e contornar a criação de usuários e o esquema de tabelas dele); JWT stateless (logout e revogação ficam difíceis).
- **Tradeoff:** cerca de 150 linhas de código nosso, sem dependência nativa, totalmente testável com `app.request()` e alinhado ao fluxo de convite. Em troca, assumimos a manutenção (rate limit de login fica como melhoria futura).

#### D-02: Conflito garantido por exclusion constraint + checagem prévia

- **Decisão:** `EXCLUDE USING gist (resource_id WITH =, tstzrange(start_at, end_at, '[)') WITH &&) WHERE (status = 'confirmed')` em migration SQL custom (`drizzle-kit generate --custom`), já que o Drizzle não modela `EXCLUDE`. O serviço faz um `SELECT` prévio de sobreposição só para devolver o intervalo ocupado na resposta, e o handler de erros mapeia `23P01` → 409.
- **Alternativas consideradas:** só checagem na aplicação (tem corrida); `SELECT … FOR UPDATE` / advisory lock por recurso (mais código, mais fácil de errar).
- **Tradeoff:** a garantia fica no banco e cobre qualquer caminho de escrita, incluindo a edição: ao fazer UPDATE da própria linha, ela não conflita consigo mesma.

#### D-03: Relógio injetável

- **Decisão:** `AppDeps.clock: Clock` (tipo `() => Date` e default `systemClock`, ambos em `src/types.ts`), repassado aos serviços via `ServiceDeps`. RN-01, RN-05 e os escopos `upcoming/past` usam esse relógio, nunca `now()` do SQL.
- **Alternativas consideradas:** `vi.useFakeTimers()` nos testes; `now()` do Postgres.
- **Tradeoff:** testes determinísticos sem mexer em timers globais (que atrapalham o driver `postgres`), e uma única fonte de tempo (PRD R3).

#### D-04: Regras de domínio puras em `@reseerve/shared`

- **Decisão:** `isValidReservationInterval()`, `isInPast()`, `hasStarted()`, `intervalsOverlap()`, `isWithinBusinessHours()` e `listDaySlots()`, mais os helpers de fuso `toLocalDateString()`, `toLocalTimeString()`, `localDateTimeToInstant()` e `isBusinessDay()`, como funções puras em `packages/shared`, com `@date-fns/tz` (`TZDate`) para a conversão de fuso. A API usa essas funções como autoridade; o Web usa as mesmas (via `apps/web/src/lib/slots.ts`) para oferecer só datas e horários válidos no calendário e nos selects, então o formulário de reserva não tem validação própria: uma combinação inválida não pode ser montada, e o que mudar entre a escolha e o envio (EC-02) é recusado pela API e exibido pelo código do erro.
- **Alternativas consideradas:** `Temporal` (não está estável no Node 22 sem flag); `Intl.DateTimeFormat` manual (frágil em DST); regras duplicadas no front.
- **Tradeoff:** uma dependência pequena a mais, mas a regra de horário comercial vira uma única implementação testada nos dois lados.

#### D-05: Schemas de request só de forma; regras de negócio no serviço

- **Decisão:** o helper `validate()` (`src/lib/validate.ts`, sobre o `zValidator`) valida só a forma (tipos, ISO com offset, uuid) e responde 400 `VALIDATION_ERROR` com `details: [{ path, message }]`. As regras RN-01 a RN-10 rodam no serviço e lançam `DomainError(code, status)` (422/409/403/404). Ordem de checagem em create/update: existência e propriedade → `RESERVATION_LOCKED` (update) → recurso ativo → `INVALID_INTERVAL` → `RESERVATION_IN_PAST` → `OUTSIDE_BUSINESS_HOURS` → conflito.
- **Alternativas consideradas:** colocar as regras em `refine` dos schemas Zod da API (tudo viraria 400 e não daria para usar o relógio injetado).
- **Tradeoff:** códigos HTTP e de erro exatamente como no PRD, com ordem previsível para testes e mensagens.

#### D-06: Formato de erro unificado

- **Decisão:** todas as respostas de erro passam a ser `{ error: { code, message, details? } }`, incluindo o 404 genérico e o 500. O `onError` usa `toDomainError()` (`src/lib/errors.ts`) para converter `DomainError`, `HTTPException` e erros do Postgres (`23P01` → `RESERVATION_CONFLICT`, `P0001 LAST_ADMIN` → `LAST_ADMIN`, `23505` em `users_email_unique` → `EMAIL_ALREADY_REGISTERED`). Os códigos ficam em `packages/shared/src/errors.ts` (`ERROR_CODES` + `errorResponseSchema`). O `ApiError` do Web expõe `code`.
- **Alternativas consideradas:** manter `{ error: "string" }` e criar outro formato só para o domínio.
- **Tradeoff:** quebra o contrato atual de 404 (o teste `health.test.ts` precisa ser atualizado), mas o front passa a ter um único caminho de tratamento.

#### D-07: Camadas na API — rotas → serviços (funções) → Drizzle

- **Decisão:** `routes/*.ts` (Hono, validação e autorização) chamam `services/*.ts`, que são funções `(deps, input)` com `deps = { db, clock }`. Sem classes e sem repositórios. As rotas seguem o padrão `xxxRoutes(deps)` de `routes/health.ts`.
- **Alternativas consideradas:** lógica direto nas rotas; camada de repositório.
- **Tradeoff:** o serviço é testável e reaproveitado (edit e create compartilham as validações) sem cerimônia extra.

#### D-08: Roteamento no Web com `react-router` e guarda por papel

- **Decisão:** `react-router` em modo declarativo, com layout autenticado (`RequireAuth`) e sub-árvore `/admin` (`RequireRole admin`). A sessão vem de `useMe()` (TanStack Query em `/auth/me`). As chamadas continuam via proxy `/api` (mesma origem), então o cookie funciona sem CORS com credenciais.
- **Alternativas consideradas:** TanStack Router (tipagem melhor, mais setup); sem roteador (inviável com o número de telas).
- **Tradeoff:** a opção mais conhecida e simples para o volume de telas do MVP.

#### D-09: Relatório de RN-10 calculado na aplicação

- **Decisão:** ao salvar um local (`PUT /locations/:id`, substituição completa), o serviço carrega as reservas `confirmed` futuras dos recursos do local e filtra com `isWithinBusinessHours()` usando a nova configuração. A resposta traz a contagem e o endpoint `/reservations-outside-hours` traz a lista.
- **Alternativas consideradas:** SQL com `AT TIME ZONE` (duplicaria a regra do D-04); coluna materializada `outside_hours`.
- **Tradeoff:** O(n) nas reservas futuras do local, aceitável no volume de um escritório e sem uma segunda implementação da regra.

#### D-10: Proteção do último admin por trigger no banco

- **Decisão:** trigger `BEFORE UPDATE OF role OR DELETE ON users` que, quando a linha afetada é um admin deixando de ser admin, obtém `pg_advisory_xact_lock` fixo, conta os admins restantes e, se não sobrar nenhum, lança `RAISE EXCEPTION … USING ERRCODE = 'P0001', MESSAGE = 'LAST_ADMIN'`. O `toDomainError()` da API mapeia essa mensagem para 409 `LAST_ADMIN`.
- **Alternativas consideradas:** checagem só no serviço (não protege SQL manual nem futuras rotas e tem corrida); `CHECK` constraint (não enxerga outras linhas).
- **Tradeoff:** como não há telas de gestão de usuários neste escopo, a proteção precisa morar no banco para ter efeito. O lock consultivo serializa as remoções concorrentes de admins, um custo irrelevante porque a operação é rara.

### Impacto em arquivos

#### Novos arquivos

**Shared (`packages/shared/src/`)**

- `errors.ts` — `ERROR_CODES`, `errorResponseSchema`, tipo `ErrorCode`
- `auth.ts` — `loginInputSchema`, `userSchema`, `roleSchema`
- `invitation.ts` — `invitationInputSchema`, `invitationSchema` (status `pending`/`expired`), `invitationCreatedSchema` (com `token`), `invitationPreviewSchema`, `acceptInvitationInputSchema`
- `location.ts` — `locationSchema`, `locationInputSchema` (businessDays, opensAt/closesAt `HH:mm` em passo de 15 min, timezone IANA), `locationUpdateResponseSchema`, `isValidTimeZone`
- `resource.ts` — `resourceSchema`, `resourceInputSchema`, `resourceUpdateSchema`, `resourceUpdateResponseSchema`, `resourceTypeSchema`, `resourceListQuerySchema`, `RESOURCE_TYPE_LABELS`
- `reservation.ts` — `reservationSchema` (com `resource`, `location` e `user` aninhados, para a UI exibir nome e fuso sem outra chamada), `reservationInputSchema`, `reservationUpdateSchema`, `myReservationsQuerySchema`, `reservationListQuerySchema`, `reservationConflictDetailsSchema`
- `rules/reservation-rules.ts` — `isValidReservationInterval`, `isInPast`, `hasStarted`, `intervalsOverlap`, `SLOT_MINUTES = 15`
- `rules/business-hours.ts` — `isWithinBusinessHours(interval, hours)`, `listDaySlots(date, hours)` (o front filtra os horários passados), `isBusinessDay`, `toLocalDateString`, `toLocalTimeString`, `localDateTimeToInstant`, `weekdayOf`
- `rules/*.test.ts` — testes unitários das regras

**API (`apps/api/`)**

- `src/db/schema/auth.ts` — `users`, `sessions`, `invitations`, enum `role`
- `src/db/schema/booking.ts` — `locations`, `resources`, `reservations`, enums `resource_type` e `reservation_status`
- `drizzle/0000_auth_and_booking.sql` — migration gerada das tabelas, incluindo o `CHECK (end_at > start_at)` e o `CHECK (closes_at > opens_at)`
- `drizzle/0001_reservations_no_overlap.sql` — custom: `CREATE EXTENSION btree_gist` e a constraint `reservations_no_overlap` (`EXCLUDE`)
- `drizzle/0002_last_admin_guard.sql` — custom: função `prevent_last_admin_removal()` e trigger `users_prevent_last_admin_removal`
- `src/lib/errors.ts` — `DomainError`, `toDomainError()`, `findPgError()` e corpos de erro padrão
- `src/lib/validate.ts` — `validate()`: `zValidator` com erro 400 `VALIDATION_ERROR` no formato da API
- `src/lib/password.ts` — `hashPassword` e `verifyPassword` (scrypt)
- `src/lib/session.ts` — `createSession`, `validateSession`, `revokeSession`, helpers de cookie
- `src/lib/tokens.ts` — geração de token aleatório e `sha256`
- `src/middleware/auth.ts` — `loadSession`, `requireAuth`, `requireRole`
- `src/types.ts` — `Clock` e `systemClock`, `ServiceDeps`, `RouteDeps` (+ `secureCookies`), `DbExecutor`, `AuthUser`, `AppEnv` (Variables: `user`, `sessionId`)
- `src/services/auth.ts`, `invitations.ts`, `locations.ts`, `resources.ts`, `reservations.ts`
- `src/routes/auth.ts`, `invitations.ts`, `locations.ts`, `resources.ts`, `reservations.ts`
- `src/scripts/create-admin.ts` — CLI do primeiro admin
- `tests/helpers.ts` — truncate, factories, `loginAs()`, `fixedClock()`
- `tests/auth.test.ts`, `invitations.test.ts`, `last-admin.test.ts`, `locations.test.ts`, `resources.test.ts`, `reservations.test.ts`
- `src/lib/password.test.ts` — hash e verificação de senha
- `src/scripts/prepare-db.ts` — cria o banco de `DATABASE_URL` se não existir e aplica as migrations (`db:prepare`)

**Web (`apps/web/src/`)**

- `router.tsx` — rotas em português (`/reservar`, `/minhas-reservas`, `/admin/{reservas,recursos,locais,convites}`), `/login`, `/invite/:token` e 404
- `components/route-guards.tsx` — `RequireAuth`, `RequireRole` (prop `requiredRole`), `RedirectIfAuthenticated`
- `components/app-layout.tsx` — navegação (Reservar, Minhas reservas, menu Admin) e menu do usuário com logout
- `components/page-header.tsx` — título, descrição e ações da página
- `components/reservation-time-fields.tsx` — data (calendário com dias fora do expediente desabilitados), início e fim no fuso do local
- `components/reservation-form.tsx` — recurso + horário + título; usado no diálogo de edição
- `components/reservation-dialogs.tsx` — `EditReservationDialog` e `CancelReservationDialog` (AlertDialog)
- `components/reservations-table.tsx` — tabela compartilhada por Minhas reservas, admin e relatório RN-10
- `components/resource-availability-list.tsx`
- `components/simple-select.tsx` — wrapper do `Select` do Base UI com `items`
- `lib/error-messages.ts` — código → mensagem pt-BR; no 409 acrescenta o intervalo ocupado
- `lib/datetime.ts` — formatação no fuso do local
- `lib/slots.ts` — opções de início e fim a partir de `listDaySlots`, sem horários passados
- `hooks/use-auth.ts`, `use-invitations.ts`, `use-locations.ts`, `use-resources.ts`, `use-reservations.ts`, `use-now.ts`
- `pages/login-page.tsx`, `accept-invite-page.tsx`, `book-page.tsx`, `my-reservations-page.tsx`, `not-found-page.tsx`
- `pages/admin/invitations-page.tsx`, `locations-page.tsx`, `resources-page.tsx`, `reservations-page.tsx`
- `components/ui/*` — shadcn: `calendar`, `popover`, `select`, `dialog`, `alert-dialog`, `table`, `tabs`, `sonner`, `dropdown-menu`, `textarea`, `alert`, `empty`, `spinner`, `toggle`, `toggle-group`
- `components/reservation-form.test.tsx`, `pages/my-reservations-page.test.tsx`, `lib/api.test.ts`, `lib/slots.test.ts`, `lib/query-client.test.tsx`

**E2E**

- `apps/e2e/tests/reservation-flow.spec.ts`
- `apps/e2e/tests/support.ts` — login, convite, montagem do cenário pela API e seleção de horário
- `apps/e2e/global-setup.ts` — cria um admin novo por execução pelo CLI `admin:create`
- `apps/e2e/env.ts` — portas e URL do banco do E2E

#### Arquivos modificados

- `packages/shared/src/index.ts` — reexporta os novos módulos
- `packages/shared/package.json` — `date-fns`, `@date-fns/tz`
- `apps/api/src/db/schema/index.ts` — reexporta `auth` e `booking`
- `apps/api/src/app.ts` — `AppDeps.clock` e `AppDeps.secureCookies`, CORS com `credentials`, middlewares `csrf()` e `loadSession`, registro das rotas, `notFound`/`onError` no novo formato
- `apps/api/src/index.ts` — liga `secureCookies` quando `NODE_ENV === "production"` (o relógio usa o default `systemClock`)
- `apps/api/package.json` — script `admin:create`
- `apps/api/tests/health.test.ts` — expectativa do 404 no novo formato
- `apps/web/src/App.tsx` — `RouterProvider` + `Toaster`; o `HealthCard` sai da home (o componente e o teste dele continuam)
- `apps/web/src/lib/api.ts` — `ApiError` com `code` e `details` a partir de `errorResponseSchema`, `apiSend` para respostas sem corpo, `isApiError()`; sempre envia JSON; `credentials: "same-origin"`
- `apps/web/src/lib/query-client.ts` — 401 `UNAUTHENTICATED` em qualquer query/mutation zera o usuário em cache (volta ao login); sem retry em 4xx
- `apps/web/package.json` — `react-router`, `react-day-picker`, `sonner`, `next-themes`, `date-fns`
- `apps/e2e/playwright.config.ts` — `globalSetup`, `locale: pt-BR` e banco do E2E (`db:prepare` antes de subir a API)
- `apps/e2e/tests/health.spec.ts` — a home agora leva ao login; passa a cobrir health, redirecionamento, login com senha errada e logout
- `apps/e2e/tsconfig.json` — inclui `env.ts` e `global-setup.ts`
- `apps/api/vitest.config.ts` — `fileParallelism: false` (as suítes compartilham o banco)
- `apps/api/package.json` — script `db:prepare`
- `.env.example`, `turbo.json` — `E2E_DATABASE_URL`
- `README.md` — seção "Primeiro admin" (comando `admin:create`)

### Diferenças em relação ao refinement original (bloco Backend)

O corpo deste documento já foi atualizado para refletir o que foi implementado. Esta seção resume o que mudou e por quê.

| Item                   | Original                                                           | Implementado                                                                                                            | Motivo                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Edição de local        | `PATCH /locations/:id`                                             | `PUT /locations/:id` (substituição completa)                                                                            | O horário comercial é validado como um todo (fechamento > abertura); um patch parcial exigiria mesclar e revalidar.                                                                 |
| Detalhe de local       | —                                                                  | `GET /locations/:id` (auth)                                                                                             | Necessário para a tela de reserva obter fuso e horário do local.                                                                                                                    |
| Resposta do convite    | "link de convite"                                                  | convite + `token`; o front monta `/invite/:token`                                                                       | A API não conhece a URL pública do front.                                                                                                                                           |
| Relógio                | `src/lib/clock.ts`                                                 | `Clock` e `systemClock` em `src/types.ts`                                                                               | Evitar um arquivo só com um tipo e uma função.                                                                                                                                      |
| Cookie `Secure`        | variável `SESSION_COOKIE_SECURE` em `env.ts`                       | `AppDeps.secureCookies`, ligado com `NODE_ENV === "production"`                                                         | Uma variável a menos; nos testes o valor vem pelas deps.                                                                                                                            |
| Erros                  | `toErrorResponse()`                                                | `toDomainError()` + `errorBody()`                                                                                       | Separar a conversão (testável) da serialização. Também mapeia `23505` em `users_email_unique` → 409 `EMAIL_ALREADY_REGISTERED` (EC-11).                                             |
| Validação              | `zValidator` direto                                                | helper `validate()` em `src/lib/validate.ts`                                                                            | Padronizar o 400 `VALIDATION_ERROR` com `details` em todas as rotas.                                                                                                                |
| Regras puras           | `validateReservationInterval`, `listDaySlots(date, location, now)` | `isValidReservationInterval` (boolean), `hasStarted`, `intervalsOverlap`, `listDaySlots(date, hours)` + helpers de fuso | O serviço escolhe o código de erro; o front filtra os horários passados, para a lista de slots não depender do relógio.                                                             |
| Formato da reserva     | não especificado                                                   | `resource`, `location` (com `timezone`) e `user` aninhados                                                              | A UI exibe nome do recurso e horário no fuso do local sem chamadas extras.                                                                                                          |
| Migrations             | `XXXX_reservations_exclusion.sql`, `XXXX_last_admin_guard.sql`     | `0000_auth_and_booking.sql`, `0001_reservations_no_overlap.sql`, `0002_last_admin_guard.sql`                            | Nomes reais; os `CHECK` de intervalo e de horário ficaram no schema Drizzle (migration 0000).                                                                                       |
| `.env.example`         | novas variáveis                                                    | sem mudança                                                                                                             | Nenhuma variável nova foi necessária.                                                                                                                                               |
| Disponibilidade (T-14) | `EXISTS` com `tstzrange &&`                                        | `NOT EXISTS` em SQL cru com nomes qualificados e datas ISO                                                              | Bug pego no smoke test: em campos de `select` o Drizzle omite a tabela das colunas (o `id` da subconsulta apontava para `reservations`) e o driver não serializa `Date` em `sql```. |

**Comportamentos definidos durante a implementação:**

- Editar uma reserva revalida **todas** as regras com os valores finais, mesmo que só o título mude. Assim, uma reserva mantida por RN-10 ou num recurso desativado só pode ser editada se for movida para um horário e recurso válidos; cancelar continua permitido (AC-24, AC-07a).
- Um member que tenta cancelar uma reserva **já cancelada** de outra pessoa recebe 403, e não o 200 idempotente.
- Criar um convite para um e-mail com convite aberto revoga o anterior e emite um novo, como no reenvio (EC-10).
- `GET /invitations` lista os convites abertos com `status` `pending` ou `expired`.

### Diferenças em relação ao refinement original (bloco Frontend)

| Item                 | Original                                                             | Implementado                                                                                                            | Motivo                                                                                                              |
| -------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Rotas                | não especificadas                                                    | em português: `/reservar`, `/minhas-reservas`, `/admin/reservas`, `/admin/recursos`, `/admin/locais`, `/admin/convites` | A interface é toda em pt-BR. `/invite/:token` ficou em inglês por ser o link enviado e montado pelo front.          |
| Guardas              | em `router.tsx`                                                      | `components/route-guards.tsx`, prop `requiredRole`                                                                      | `role` como prop dispara a regra de a11y do Biome (`useValidAriaRole`).                                             |
| `ReservationForm`    | um formulário para criar e editar                                    | criar: filtros da página (data/início/fim) + diálogo de confirmação por recurso; editar: `ReservationForm`              | Na tela Reservar o horário vem antes do recurso (a lista mostra a disponibilidade); na edição o recurso pode mudar. |
| Campos de horário    | dentro do form                                                       | `ReservationTimeFields` + `lib/slots.ts`, compartilhados pelos dois fluxos                                              | Mesma regra de slots (expediente, passo de 15 min, sem horários passados) nos dois lugares.                         |
| Tabela de reservas   | uma por página                                                       | `ReservationsTable` única (Minhas reservas, admin, relatório RN-10)                                                     | Mesmo layout e mesmas ações; `canModify` esconde editar/cancelar quando a reserva começou ou foi cancelada.         |
| Sessão expirada      | não especificado                                                     | 401 global no `QueryCache`/`MutationCache` limpa `me` e as guardas levam ao `/login`                                    | Evita tratar 401 em cada tela.                                                                                      |
| Componentes shadcn   | `calendar`, `popover`, `select`, `dialog`, `table`, `tabs`, `sonner` | + `alert-dialog`, `dropdown-menu`, `textarea`, `alert`, `empty`, `spinner`, `toggle`, `toggle-group`                    | Confirmação de cancelar/revogar, menu do usuário e Admin, estados vazios e seleção de dias úteis.                   |
| Base dos componentes | Radix (assumido)                                                     | Base UI (estilo `base-nova` do projeto)                                                                                 | É o que o `components.json` já usava: `render` em vez de `asChild` e `Select` com `items`.                          |

**Comportamentos definidos durante a implementação:**

- O calendário desabilita dias passados e dias fora de `businessDays` do local; a lista de início já remove os horários que passaram (no fuso do local), e a de fim começa 15 min após o início e vai até o fechamento.
- Todos os horários aparecem no fuso do local com o offset (ex.: "America/Sao_Paulo (GMT-3)"), independentemente do fuso do navegador.
- No 409, o alerta inline mostra o intervalo ocupado retornado em `details` ("ocupado das 15:30 às 16:30"), tanto ao reservar quanto ao editar.
- Desativar um recurso mostra no toast quantas reservas futuras continuam válidas; em Minhas reservas, essas reservas exibem "recurso desativado".
- Salvar um local que deixa reservas fora do expediente mostra um aviso e abre o relatório RN-10, de onde o admin pode cancelar cada uma.
- O link de convite é exibido uma única vez, no diálogo após gerar ou reenviar, com botão de copiar.

### Diferenças em relação ao refinement original (bloco Testes)

| Item                   | Original                         | Implementado                                                                                                 | Motivo                                                                                                                                          |
| ---------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Relógio de teste       | `fixedClock(iso)`                | `fixedClock(iso)` com `set()` e `advance()`                                                                  | Expiração e renovação de sessão, convite expirado e reserva que começa durante o teste precisam mover o relógio.                                |
| Helpers da API         | truncate, factories, `loginAs()` | + `createTestApp()` com `get/post/put/patch/del`, `useTestDatabase()`, `insertReservation()` e `slot()`      | `insertReservation()` grava sem passar pelas regras, para montar reservas passadas, em andamento ou fora do expediente.                         |
| Paralelismo da API     | não especificado                 | arquivos em série (`fileParallelism: false`)                                                                 | Todas as suítes usam o mesmo banco e limpam as tabelas antes de cada teste.                                                                     |
| Sessão                 | `session.test.ts` unitário       | coberta em `auth.test.ts` (hash do token, expiração, renovação, logout); `password.test.ts` unitário         | A sessão depende do banco e do cookie; o teste pela rota cobre o comportamento real.                                                            |
| Regras de slots no Web | dentro do teste do form          | `lib/slots.test.ts` (puro) + `reservation-form.test.tsx` (calendário, selects, 409 inline)                   | A lógica de AC-25 é pura e fica mais clara testada direto; o teste de componente confere que a UI a usa.                                        |
| Banco do E2E           | `DATABASE_URL` no `webServer`    | banco `reseerve_e2e` criado e migrado por `db:prepare` no comando do `webServer`                             | No Playwright o `webServer` sobe **antes** do `globalSetup`; sem o banco pronto, o `/health` responderia 503 e o servidor nunca ficaria pronto. |
| Admin do E2E           | `globalSetup` cria o admin       | `globalSetup` chama o CLI `admin:create` com e-mail único e senha aleatória                                  | Exercita o mesmo caminho do README e não exige limpar o banco entre execuções.                                                                  |
| Cenário do E2E         | segundo usuário vê o conflito    | Caio abre o diálogo antes de Bia confirmar; ao confirmar, vê o 409 inline com o intervalo e depois "Ocupado" | Cobre a corrida real que a UI precisa tratar (AC-16 + AC-25), não só a disponibilidade.                                                         |
| Local do E2E           | —                                | aberto todos os dias, reserva para amanhã às 10:00                                                           | O teste não depende do dia da semana nem da hora em que roda.                                                                                   |
| `health.spec.ts`       | mantido                          | reescrito                                                                                                    | A home deixou de mostrar o `HealthCard` e redireciona para o login.                                                                             |

**Cobertura que ficou de fora:**

- Fluxos admin de locais, recursos e convites (reenviar, revogar) só têm teste de integração na API; no E2E, apenas o convite.

**Ajustes após o spec-review** (`tasks/reviews/reserva-recursos-escritorio.md`):

- EC-02: `reservation-form.test.tsx` mantém o formulário aberto, dispara o tick do `useNow` um minuto depois e confere que o horário que passou some dos inícios.
- EC-13: `lib/query-client.test.tsx` cobre o 401 global em query e mutation e o redirecionamento da guarda para o login.
- AC-12, AC-20, AC-21 e AC-25: asserções que faltavam (nenhuma reserva criada no passado; admin também recebe `RESERVATION_LOCKED`; segundo cancelamento não altera `cancelledAt`; fuso indicado no formulário).
- Texto de D-04 (mecanismo real no Web) e de EC-08 (não há rota de consulta de reserva por id).

### Breakdown em tasks

#### Backend

- [x] **T-01**: Formato de erro unificado: `ERROR_CODES` + `errorResponseSchema` no shared, `DomainError` + mapeamento de `23P01`/`HTTPException`/404/500 na API, atualização de `health.test.ts` — Arquivos: `packages/shared/src/errors.ts`, `apps/api/src/lib/errors.ts`, `apps/api/src/app.ts`, `apps/api/tests/health.test.ts` — Depende de: —
- [x] **T-02**: Relógio injetável em `AppDeps` e tipos `AppEnv`/`ServiceDeps` — Arquivos: `apps/api/src/types.ts`, `apps/api/src/app.ts`, `apps/api/src/index.ts` — Depende de: T-01
- [x] **T-03**: Schema Drizzle de auth (`users`, `sessions`, `invitations`, enum `role`; índice único parcial de convite pendente por e-mail) — Arquivos: `apps/api/src/db/schema/auth.ts`, `schema/index.ts` — Depende de: —
- [x] **T-04**: Schema Drizzle de booking (`locations` com `business_days smallint[]`, `opens_at`/`closes_at time`, CHECK; `resources`; `reservations` + índice `(user_id, start_at)`) e geração da migration — Arquivos: `apps/api/src/db/schema/booking.ts`, `schema/index.ts`, `apps/api/drizzle/*` — Depende de: T-03
- [x] **T-05**: Migration custom: `btree_gist`, `EXCLUDE` e `CHECK (end_at > start_at)` em `reservations` — Arquivo: `apps/api/drizzle/0001_reservations_no_overlap.sql` — Depende de: T-04
- [x] **T-06**: Schemas Zod de contrato (auth, invitation, location, resource, reservation) e reexports — Arquivos: `packages/shared/src/{auth,invitation,location,resource,reservation}.ts`, `index.ts` — Depende de: T-01
- [x] **T-07**: Regras puras: `isValidReservationInterval`, `isInPast`, `hasStarted`, `isWithinBusinessHours`, `listDaySlots` e helpers de fuso com `@date-fns/tz` — Arquivos: `packages/shared/src/rules/*.ts`, `packages/shared/package.json` — Depende de: T-06
- [x] **T-08**: Senha e sessão: `scrypt`, tokens, criar/validar/renovar/revogar sessão, cookie — Arquivos: `apps/api/src/lib/{password,session,tokens}.ts` — Depende de: T-03
- [x] **T-09**: Middlewares `loadSession`, `requireAuth`, `requireRole` e `csrf()` no app, e helper `validate()` — Arquivos: `apps/api/src/middleware/auth.ts`, `apps/api/src/lib/validate.ts`, `app.ts` — Depende de: T-02, T-08
- [x] **T-10**: Rotas de auth: `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` (e-mail normalizado, erro genérico) — Arquivos: `apps/api/src/services/auth.ts`, `routes/auth.ts`, `app.ts` — Depende de: T-06, T-09
- [x] **T-11**: CLI do primeiro admin (`pnpm --filter @reseerve/api admin:create --email --name`, senha via prompt ou env) — Arquivos: `apps/api/src/scripts/create-admin.ts`, `apps/api/package.json`, `README.md` — Depende de: T-08
- [x] **T-34**: Proteção do último admin: migration custom com a trigger e mapeamento de `LAST_ADMIN` → 409 em `toDomainError()` — Arquivos: `apps/api/drizzle/0002_last_admin_guard.sql`, `apps/api/src/lib/errors.ts`, `packages/shared/src/errors.ts` — Depende de: T-01, T-03
- [x] **T-12**: Convites: criar, listar pendentes, reenviar, revogar (admin); validar e aceitar o token (público), com criação do usuário e sessão em transação — Arquivos: `apps/api/src/services/invitations.ts`, `routes/invitations.ts`, `app.ts` — Depende de: T-10
- [x] **T-13**: Locais: listar e detalhar (auth), criar e editar com `PUT` (admin), contagem RN-10 na resposta do `PUT` e `GET /locations/:id/reservations-outside-hours` — Arquivos: `apps/api/src/services/locations.ts`, `routes/locations.ts`, `app.ts` — Depende de: T-07, T-09
- [x] **T-14**: Recursos: listar com filtros e `available` (`NOT EXISTS` com sobreposição `start_at < fim AND end_at > início`), `includeInactive` só para admin, detalhe, criar e editar (admin), com `futureReservationsCount` na resposta do PATCH — Arquivos: `apps/api/src/services/resources.ts`, `routes/resources.ts`, `app.ts` — Depende de: T-13
- [x] **T-15**: Serviço de reservas: `createReservation`, `updateReservation`, `cancelReservation`, `listMyReservations`, `listReservations` com a ordem de regras de D-05 e a checagem prévia de conflito — Arquivo: `apps/api/src/services/reservations.ts` — Depende de: T-05, T-07, T-14
- [x] **T-16**: Rotas de reservas: `POST /reservations`, `GET /reservations/me`, `GET /reservations` (admin), `PATCH /reservations/:id`, `POST /reservations/:id/cancel` — Arquivos: `apps/api/src/routes/reservations.ts`, `app.ts` — Depende de: T-15

#### Frontend

- [x] **T-17**: `apiFetch` com `ApiError.code` e mapa de mensagens pt-BR — Arquivos: `apps/web/src/lib/api.ts`, `lib/error-messages.ts` — Depende de: T-01
- [x] **T-18**: Adicionar `react-router` e os componentes shadcn (`calendar`, `popover`, `select`, `dialog`, `table`, `tabs`, `sonner`) — Arquivos: `apps/web/package.json`, `apps/web/src/components/ui/*` — Depende de: —
- [x] **T-19**: Roteamento, layout, `useMe`/login/logout e guardas `RequireAuth`/`RequireRole` — Arquivos: `apps/web/src/router.tsx`, `main.tsx`, `App.tsx`, `components/app-layout.tsx`, `hooks/use-auth.ts`, `pages/login-page.tsx` — Depende de: T-10, T-17, T-18
- [x] **T-20**: Tela de aceite de convite (`/invite/:token`) — Arquivo: `apps/web/src/pages/accept-invite-page.tsx`, `hooks/use-invitations.ts` — Depende de: T-12, T-19
- [x] **T-21**: Admin: convites (form, tabela de pendentes, copiar link, reenviar, revogar) — Arquivo: `apps/web/src/pages/admin/invitations-page.tsx` — Depende de: T-20
- [x] **T-22**: Admin: locais com o form de horário comercial e aviso RN-10 (contagem + lista) — Arquivos: `apps/web/src/pages/admin/locations-page.tsx`, `hooks/use-locations.ts` — Depende de: T-13, T-19
- [x] **T-23**: Admin: recursos (criar, editar, ativar/desativar, filtro por tipo e local) — Arquivos: `apps/web/src/pages/admin/resources-page.tsx`, `hooks/use-resources.ts` — Depende de: T-14, T-22
- [x] **T-24**: Reservar: filtros tipo/local/data, lista com disponibilidade e `ReservationForm` (slots de `listDaySlots`, fuso do local, erros 409/422 inline) — Arquivos: `apps/web/src/pages/book-page.tsx`, `components/reservation-form.tsx`, `components/resource-availability-list.tsx`, `hooks/use-reservations.ts`, `lib/datetime.ts` — Depende de: T-16, T-23
- [x] **T-25**: Minhas reservas: abas Próximas/Passadas, editar (dialog com `ReservationForm`), cancelar com confirmação no UI (sem `window.confirm`) — Arquivo: `apps/web/src/pages/my-reservations-page.tsx` — Depende de: T-24
- [x] **T-26**: Admin: todas as reservas com filtros e ação de cancelar — Arquivo: `apps/web/src/pages/admin/reservations-page.tsx` — Depende de: T-25

#### Testes

- [x] **T-27**: Infra de teste da API: `truncate` entre testes, factories, `loginAs(role)` retornando o cookie, `fixedClock(iso)` — Arquivo: `apps/api/tests/helpers.ts` — Depende de: T-10
- [x] **T-28**: Unit das regras puras (intervalo, passado, horário comercial em `America/Sao_Paulo` e `America/New_York` no dia de DST, slots) — Arquivos: `packages/shared/src/rules/*.test.ts` — Depende de: T-07
- [x] **T-29**: Integração de auth, convites e último admin (AC-01 a AC-05, AC-26, EC-10 a EC-14) — Arquivos: `apps/api/tests/auth.test.ts`, `invitations.test.ts`, `last-admin.test.ts` — Depende de: T-12, T-27, T-34
- [x] **T-30**: Integração de locais e recursos (AC-06 a AC-08, AC-07a, AC-24, EC-05, EC-09, EC-16) — Arquivos: `apps/api/tests/locations.test.ts`, `resources.test.ts` — Depende de: T-14, T-27
- [x] **T-31**: Integração de reservas (AC-09 a AC-23, EC-01, EC-03, EC-06 a EC-08, EC-15), incluindo concorrência — Arquivo: `apps/api/tests/reservations.test.ts` — Depende de: T-16, T-27
- [x] **T-32**: Testes de componente do Web (AC-25: slots desabilitados, erro 409 inline; cancelar em Minhas reservas; `ApiError.code`) — Arquivos: `apps/web/src/components/reservation-form.test.tsx`, `pages/my-reservations-page.test.tsx`, `lib/api.test.ts` — Depende de: T-25
- [x] **T-33**: E2E: `globalSetup` cria o admin; fluxo convidar → aceitar → reservar → segundo usuário vê o conflito. Dados isolados por e-mails únicos por execução e banco dedicado via `DATABASE_URL` no `webServer` — Arquivos: `apps/e2e/global-setup.ts`, `apps/e2e/tests/reservation-flow.spec.ts`, `apps/e2e/playwright.config.ts` — Depende de: T-26

### Estratégia de testes

#### Testes de integração da API (Vitest + `app.request()`, banco `reseerve_test`)

Setup comum: `createApp({ db, clock: fixedClock("2027-03-10T14:07:00-03:00"), … })` (quarta-feira), `truncate` em `beforeEach`, factories e cookie de `loginAs()`.

- `auth.test.ts` › "faz login e retorna o usuário" — **AC-01**
- `auth.test.ts` › "rejeita senha errada e e-mail inexistente com a mesma resposta" — **AC-02**, **EC-12**
- `auth.test.ts` › "exige sessão e papel admin" — **AC-03**, **EC-13**, **EC-14**
- `invitations.test.ts` › "admin convida e convidado aceita" — **AC-04**
- `invitations.test.ts` › "token expirado/revogado/usado → 410; e-mail existente → 409" — **AC-05**, **EC-10**, **EC-11**
- `locations.test.ts` › "cria local e valida horário/fuso" — **AC-06**
- `locations.test.ts` › "mudança de horário/fuso não é retroativa e reporta contagem" — **AC-24**, **EC-05**
- `resources.test.ts` › "cria, desativa e esconde de members" — **AC-07**
- `resources.test.ts` › "desativar mantém reservas futuras e informa a contagem" — **AC-07a**, **EC-09**
- `last-admin.test.ts` › "bloqueia DELETE e rebaixamento do último admin; permite com dois; concorrência deixa um" — **AC-26** (via `db` direto, sem rota). Também verifica que o erro do Postgres vira 409 `LAST_ADMIN` em `toDomainError()`
- `resources.test.ts` › "calcula disponibilidade no intervalo" — **AC-08**, **EC-16**
- `reservations.test.ts` › "cria reserva válida / encadeada / longe no futuro / expediente inteiro" — **AC-09**, **AC-10**, **AC-11**
- `reservations.test.ts` › "rejeita passado; aceita início == agora" — **AC-12**, **AC-13**, **EC-01**
- `reservations.test.ts` › "rejeita as quatro formas de sobreposição com 409 e intervalo ocupado" — **AC-14**
- `reservations.test.ts` › "cancelada libera o horário" — **AC-15**
- `reservations.test.ts` › "duas criações concorrentes → um 201 e um 409" — **AC-16**, **EC-15**
- `reservations.test.ts` › "intervalo inválido e datas sem offset" — **AC-17**, **EC-03**
- `reservations.test.ts` › "fora do horário comercial (tabela de casos)" — **AC-18**
- `reservations.test.ts` › "edita, ignora a si mesma, troca de local" — **AC-19**, **EC-06**
- `reservations.test.ts` › "bloqueia edição/cancelamento após início e de canceladas" — **AC-20**, **EC-07**
- `reservations.test.ts` › "cancelamento idempotente" — **AC-21**
- `reservations.test.ts` › "member não altera reserva alheia; admin altera mas segue as regras" — **AC-22**, **EC-08**
- `reservations.test.ts` › "listagens me (upcoming/past) e admin com filtros" — **AC-23**

#### Unit tests

- `packages/shared/src/rules/business-hours.test.ts` — limites exatos de abertura e fechamento, sábado, virada de dia, conversão de fuso, dia de DST em `America/New_York` (**EC-04**). Sem mocks: funções puras.
- `packages/shared/src/rules/reservation-rules.test.ts` — passo de 15 min, segundos, `end <= start`, `isInPast` com o "agora" exato.
- `apps/api/src/lib/password.test.ts` / `session.test.ts` — hash e verificação; token guardado só como hash; expiração e renovação com relógio fixo.

#### Testes de componente (Web, Testing Library + `renderWithQuery`)

- `reservation-form.test.tsx` — **AC-25**: datas passadas e dias não úteis desabilitados; horários só dentro do expediente; mensagem do 409 aparece sem fechar o form (`fetch` mockado).
- `my-reservations-page.test.tsx` — abas e cancelamento atualizando a lista.

#### Cenários críticos

- **Concorrência (AC-16)** — Razão: é a promessa central do produto ("zero reservas sobrepostas"); uma regressão aqui é silenciosa.
- **Passado com relógio do servidor (AC-12/13, EC-01/02)** — Razão: é a regra pedida explicitamente; o erro clássico é confiar no relógio do cliente ou no fuso errado.
- **Horário comercial no fuso do local (AC-18, EC-04)** — Razão: bugs de fuso passam nos testes em UTC e quebram em produção.
- **Token de convite de uso único (AC-04/05)** — Razão: é a porta de entrada do sistema; uma falha aqui permite criar contas indevidas.
- **Último admin (AC-26)** — Razão: como só o admin convida, perder o último admin trava a empresa fora do sistema, e só daria para recuperar via CLI ou banco.
