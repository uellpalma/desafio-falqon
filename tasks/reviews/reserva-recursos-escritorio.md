# Review: Reserva de Recursos Compartilhados do Escritório

**Slug:** reserva-recursos-escritorio
**PRD:** [tasks/prds/reserva-recursos-escritorio.md](../prds/reserva-recursos-escritorio.md) (local; sem Linear)
**Refinement:** [tasks/refinements/reserva-recursos-escritorio.md](../refinements/reserva-recursos-escritorio.md) (local; sem Linear)
**Data:** 2026-12-09
**Base de comparação:** `git diff main...HEAD` na branch `feature/reserva-recursos-escritorio-tests` (inclui os commits `44b6ecc` api, `32b49e3` web e `69e16c7` testes)
**Veredito:** ⚠️ Conforme com gaps

> Não há integração com o Linear neste ambiente (DEP-05): a spec e o status das tasks vêm dos arquivos locais, e o relatório não foi postado como comentário.

---

## Sumário

- Critérios de aceitação cobertos: **27/27** (4 com alguma cláusula sem asserção)
- Edge cases cobertos: **15/16**
- Decisões arquiteturais seguidas: **9/10** (D-04 parcial)
- Arquivos previstos entregues: **todos**; 1 substituição documentada (`session.test.ts`)
- Tasks marcadas `[x]` com evidência: **34/34**
- Requisitos MUST do PRD com cobertura: **9/9** (RF-01 a RF-08 e RF-01a)
- Gaps: **0** Blocker · **2** Major · **6** Minor · **4** Nit

Execução das suítes nesta base: shared 41, web 39, API 120 (Vitest) e E2E 5 (Playwright), todas passando.

---

## Cobertura por critério de aceitação

Arquivos: API em `apps/api/tests/`, Web em `apps/web/src/`, Shared em `packages/shared/src/rules/`.

| AC     | Resumo                              | Evidência                                                                                                                  | Status                                          |
| ------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| AC-01  | Login válido                        | `auth.test.ts` › "faz login e retorna o usuário com cookie de sessão httpOnly (AC-01)"                                     | ✅                                              |
| AC-02  | Login inválido sem revelar e-mail   | `auth.test.ts` › "rejeita senha errada e e-mail inexistente com a mesma resposta (AC-02)"                                  | ✅                                              |
| AC-03  | Rotas exigem sessão e papel         | `auth.test.ts` › "rotas protegidas (AC-03)" (401 em 6 rotas, 403 em 5)                                                     | ✅                                              |
| AC-04  | Convite e aceite                    | `invitations.test.ts` › "convite e aceite (AC-04)"; E2E `reservation-flow.spec.ts`                                         | ✅                                              |
| AC-05  | Convite inválido                    | `invitations.test.ts` › "convite inválido (AC-05)" (usado, expirado, revogado, substituído, inexistente, e-mail com conta) | ✅                                              |
| AC-06  | Cadastro de local                   | `locations.test.ts` › "cadastro de locais (AC-06)" (+ 7 validações 400)                                                    | ✅                                              |
| AC-07  | Cadastro e desativação de recurso   | `resources.test.ts` › "cadastro de recursos (AC-07)"; 422 em recurso inativo em "desativar mantém…"                        | ✅                                              |
| AC-07a | Desativar mantém reservas futuras   | `resources.test.ts` › "desativar mantém as reservas futuras (AC-07a / EC-09)"                                              | ✅                                              |
| AC-08  | Disponibilidade por intervalo       | `resources.test.ts` › "disponibilidade (AC-08 / EC-16)"                                                                    | ✅                                              |
| AC-09  | Criar reserva válida                | `reservations.test.ts` › "cria reserva válida… (AC-09)"; presença em `/me` coberta em "listagens (AC-23)"                  | ✅                                              |
| AC-10  | Encadeadas permitidas               | `reservations.test.ts` › "aceita reservas encadeadas… (AC-10)"                                                             | ✅                                              |
| AC-11  | Sem antecedência nem duração máxima | `reservations.test.ts` › "aceita qualquer antecedência e o expediente inteiro (AC-11)"                                     | ✅                                              |
| AC-12  | Passado rejeitado                   | `reservations.test.ts` › "rejeita %s com 422 RESERVATION_IN_PAST (AC-12)"                                                  | ⚠️ não afirma "nenhuma reserva é criada" (m-03) |
| AC-13  | Início == agora aceito              | `reservations.test.ts` › "aceita início exatamente igual a agora (AC-13)"                                                  | ✅                                              |
| AC-14  | Conflito com intervalo ocupado      | `reservations.test.ts` › "rejeita sobreposição quando %s… (AC-14)" (5 formas + `details`)                                  | ✅                                              |
| AC-15  | Cancelada libera o horário          | `reservations.test.ts` › "reserva cancelada libera o horário (AC-15)"                                                      | ✅                                              |
| AC-16  | Concorrência                        | `reservations.test.ts` › "requisições simultâneas… exatamente uma vence (AC-16)" (5 paralelas × 3 dias)                    | ✅                                              |
| AC-17  | Intervalo inválido                  | `reservations.test.ts` › "rejeita %s com 422 INVALID_INTERVAL (AC-17)"                                                     | ✅                                              |
| AC-18  | Fora do horário comercial           | `reservations.test.ts` › "RN-08 — horário comercial (AC-18)" (5 casos, meia-noite, fuso NY)                                | ✅                                              |
| AC-19  | Editar reserva futura               | `reservations.test.ts` › "editar reserva (AC-19)"                                                                          | ✅                                              |
| AC-20  | Iniciada/encerrada bloqueada        | `reservations.test.ts` › "reservas bloqueadas (AC-20 / RN-05)"                                                             | ⚠️ cláusula "ou um admin" sem teste (m-01)      |
| AC-21  | Cancelar idempotente                | `reservations.test.ts` › "cancela e é idempotente"                                                                         | ⚠️ não prova que `cancelledAt` não muda (m-02)  |
| AC-22  | Propriedade                         | `reservations.test.ts` › "propriedade (AC-22 / RN-06)"                                                                     | ✅                                              |
| AC-23  | Listagens                           | `reservations.test.ts` › "listagens (AC-23)" (upcoming, past, isolamento, filtros admin)                                   | ✅                                              |
| AC-24  | RN-10 não retroativa                | `locations.test.ts` › "mudança de horário não é retroativa (AC-24 / RN-10)"                                                | ✅                                              |
| AC-25  | Formulário guia o usuário           | `reservation-form.test.tsx` (calendário, inícios, 409/422 inline), `lib/slots.test.ts`, E2E 409 inline                     | ⚠️ "fuso indicado na tela" sem asserção (m-04)  |
| AC-26  | Último admin                        | `last-admin.test.ts` (rebaixar, excluir, dois admins, concorrência, mapeamento 409)                                        | ✅                                              |

## Cobertura por edge case

| EC    | Resumo                             | Evidência                                                                                                          | Status                                               |
| ----- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------- |
| EC-01 | Reserva "em andamento"             | `reservations.test.ts` › "em andamento… (EC-01)"                                                                   | ✅                                                   |
| EC-02 | Horário passa com o form aberto    | —                                                                                                                  | ❌ Sem teste (M-01)                                  |
| EC-03 | Datas sem offset                   | `reservations.test.ts` › "rejeita datas sem offset… (EC-03)"                                                       | ✅                                                   |
| EC-04 | Dia de DST                         | `business-hours.test.ts` › "dia de início do horário de verão em America/New_York (EC-04)"                         | ✅                                                   |
| EC-05 | Mudança de fuso                    | `locations.test.ts` › "mudança de fuso também entra na contagem (EC-05)"                                           | ✅                                                   |
| EC-06 | Trocar para recurso de outro local | `reservations.test.ts` › "…vale o horário do novo local (EC-06)"                                                   | ✅                                                   |
| EC-07 | Editar cancelada                   | `reservations.test.ts` › "reserva cancelada não pode ser editada (EC-07)"                                          | ✅                                                   |
| EC-08 | Recurso/reserva inexistente        | `reservations.test.ts` › "recurso inexistente → 404 (EC-08)", "reserva inexistente → 404"                          | ⚠️ cláusula de GET por id sem rota (m-05)            |
| EC-09 | Desativar com reservas futuras     | `resources.test.ts` (contagem, reativar não altera)                                                                | ✅                                                   |
| EC-10 | Reenvio de convite                 | `invitations.test.ts` › "reenviar gera novo token… (EC-10)"                                                        | ✅                                                   |
| EC-11 | Aceites simultâneos, mesmo e-mail  | `invitations.test.ts` › "…conta criada por outro caminho → 409 (EC-11)", "dois aceites simultâneos do mesmo token" | ✅ (texto do EC descreve cenário impossível, n-04)   |
| EC-12 | E-mail normalizado                 | `auth.test.ts` (EC-12), `invitations.test.ts` (EC-12)                                                              | ✅                                                   |
| EC-13 | Sessão expirada / logout           | `auth.test.ts` › "expira após 7 dias", "logout encerra a sessão"                                                   | ⚠️ redirecionamento do front no 401 sem teste (m-06) |
| EC-14 | CSRF                               | `auth.test.ts` › "CSRF (EC-14)"                                                                                    | ✅                                                   |
| EC-15 | `23P01` vira 409                   | `reservations.test.ts` › "a constraint do banco barra a sobreposição… (EC-15)"                                     | ✅                                                   |
| EC-16 | Disponibilidade sem start/end      | `resources.test.ts` › "sem start/end…", "só start ou só end → 400"                                                 | ✅                                                   |

## Decisões arquiteturais

| D    | Decisão                                                  | Evidência                                                                                                                                            | Status                                    |
| ---- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| D-01 | Auth própria, scrypt, sessão em tabela                   | `lib/password.ts` (N=2^15, `timingSafeEqual`, hash fixo), `lib/session.ts` (SHA-256, 7 dias, renovação), sem libs de auth em `apps/api/package.json` | ✅                                        |
| D-02 | EXCLUDE + checagem prévia                                | `drizzle/0001_reservations_no_overlap.sql`, `services/reservations.ts` `assertNoConflict`, `toDomainError` 23P01                                     | ✅                                        |
| D-03 | Relógio injetável                                        | `types.ts` `Clock`; serviços usam `clock()`; nenhum `now()` em SQL de `services/`                                                                    | ✅                                        |
| D-04 | Regras puras no shared, usadas pela API e pelo Web       | `packages/shared/src/rules/*`; Web usa em `lib/slots.ts`                                                                                             | ⚠️ sem `superRefine` no formulário (M-02) |
| D-05 | Forma no `validate()`, regras no serviço, ordem definida | `lib/validate.ts` (`details: [{ path, message }]`); `assertCanModify` → `assertBookingRules` → `assertNoConflict`                                    | ✅                                        |
| D-06 | Erro unificado                                           | `lib/errors.ts`, `packages/shared/src/errors.ts`, `ApiError.code` em `apps/web/src/lib/api.ts`                                                       | ✅                                        |
| D-07 | Rotas → serviços (funções) → Drizzle                     | `routes/*.ts` `xxxRoutes(deps)`, `services/*.ts` funções `(deps, input)`                                                                             | ✅                                        |
| D-08 | react-router com guardas por papel                       | `router.tsx`, `components/route-guards.tsx`, `useMe()`                                                                                               | ✅ (n-01)                                 |
| D-09 | RN-10 calculada na aplicação                             | `services/locations.ts` `futureReservationsOutside`                                                                                                  | ✅                                        |
| D-10 | Trigger de último admin                                  | `drizzle/0002_last_admin_guard.sql`, `toDomainError` P0001                                                                                           | ✅                                        |

## Impacto em arquivos

### Previstos e entregues

- ✅ Shared: `errors.ts`, `auth.ts`, `invitation.ts`, `location.ts`, `resource.ts`, `reservation.ts`, `rules/reservation-rules.ts`, `rules/business-hours.ts`, `rules/*.test.ts`
- ✅ API: schema `auth.ts`/`booking.ts`, migrations `0000`–`0002`, `lib/{errors,validate,password,session,tokens}.ts`, `middleware/auth.ts`, `types.ts`, 5 serviços, 5 rotas, `scripts/create-admin.ts`, `scripts/prepare-db.ts`, `tests/helpers.ts` e 6 suítes de integração, `src/lib/password.test.ts`
- ✅ Web: `router.tsx`, 9 componentes de domínio, `lib/{error-messages,datetime,slots}.ts`, 6 hooks, 5 páginas + 4 páginas admin, 15 componentes shadcn, 4 arquivos de teste
- ✅ E2E: `global-setup.ts`, `env.ts`, `tests/reservation-flow.spec.ts`, `tests/support.ts`, `playwright.config.ts`, `tests/health.spec.ts`
- ✅ Modificados: `shared/index.ts`, `api/app.ts`, `api/index.ts`, `api/package.json`, `api/vitest.config.ts`, `web/App.tsx`, `web/lib/api.ts`, `web/lib/query-client.ts`, `README.md`, `.env.example`, `turbo.json`

### Previstos e ausentes

- ⚠️ `apps/api/src/lib/session.test.ts` (Estratégia de testes) — substituído pelos testes de sessão em `apps/api/tests/auth.test.ts`; a troca está documentada em "Diferenças… (bloco Testes)". Não conta como gap.

### Entregues sem previsão

- ⚠️ `apps/api/drizzle/meta/*.json` — artefatos gerados pelo `drizzle-kit`. Esperados, sem ação.

## Tasks do refinement

Sem Linear: o status vem das caixas `[x]` do refinement.

| Bloco    | Tasks             | Evidência                                                                                                 | Conclusão |
| -------- | ----------------- | --------------------------------------------------------------------------------------------------------- | --------- |
| Backend  | T-01 a T-16, T-34 | migrations, schema, serviços, rotas, CLI e smoke de 40 cenários; hoje cobertos pelas suítes de integração | ✅ 17/17  |
| Frontend | T-17 a T-26       | páginas, hooks e componentes listados acima; verificação manual no navegador; testes de componente e E2E  | ✅ 10/10  |
| Testes   | T-27 a T-33       | `tests/helpers.ts`, suítes da API, testes do shared e do Web, E2E                                         | ✅ 7/7    |

## Requisitos do PRD

| RF                    | Evidência                                                            | Status         |
| --------------------- | -------------------------------------------------------------------- | -------------- |
| RF-01 / RF-01a        | `auth.test.ts`, `invitations.test.ts`, CLI `admin:create`, E2E       | ✅             |
| RF-02                 | `locations.test.ts`; tela de locais com aviso e relatório RN-10      | ✅             |
| RF-03                 | `resources.test.ts`; sem rota de exclusão                            | ✅             |
| RF-04                 | `resources.test.ts` › disponibilidade                                | ✅             |
| RF-05 / RF-07 / RF-08 | `reservations.test.ts`                                               | ✅             |
| RF-06                 | `reservations.test.ts` › listagens; `my-reservations-page.test.tsx`  | ✅             |
| RF-09, RF-10 (SHOULD) | fora do escopo deste refinement, por decisão registrada no cabeçalho | ℹ️ informativo |
| RF-11 a RF-14 (COULD) | —                                                                    | ℹ️ informativo |

## Gaps

### Blocker

Nenhum.

### Major

- **M-01**: EC-02 sem teste. Esperado: com o formulário aberto enquanto o horário escolhido passa, a API devolve 422 `RESERVATION_IN_PAST`, a UI mostra a mensagem e atualiza os horários disponíveis. Hoje só há evidência indireta: a API rejeita (AC-12), a mensagem existe (`api.test.ts`) e `useNow` atualiza a cada 30 s, mas nenhum teste exercita a atualização. Sugestão: teste de componente com `vi.useFakeTimers()` avançando o relógio além de um slot e verificando que ele some das opções de início.
- **M-02**: D-04 seguida em parte. A decisão diz que o Web usa as regras puras "no `superRefine` do formulário"; o `ReservationForm` não usa schema Zod (é `useState`), e combinações inválidas são evitadas por construção (calendário e selects limitados por `lib/slots.ts`, que usa as funções do shared). Sugestão: atualizar o texto de D-04 com o mecanismo real (opções restritas + API como autoridade). O comportamento já está coberto por `slots.test.ts` e `reservation-form.test.tsx`.

### Minor

- **m-01**: AC-20 pede que "o dono **ou um admin**" receba `RESERVATION_LOCKED`; só o dono é testado. Adicionar a chamada do admin no mesmo teste.
- **m-02**: AC-21 pede que o segundo cancelamento não altere `cancelledAt`, mas o relógio fica parado entre as chamadas, então o teste passaria mesmo se o valor fosse regravado. Avançar o relógio antes do segundo cancelamento.
- **m-03**: AC-12 pede "nenhuma reserva é criada"; o teste só verifica o 422. Afirmar que `/reservations/me` continua vazio.
- **m-04**: AC-25 pede o fuso indicado na tela; `reservation-form.test.tsx` não verifica o texto "no fuso America/Sao_Paulo (GMT-3)" (só conferido manualmente).
- **m-05**: EC-08 descreve "reserva de outro usuário buscada por id por um member → 404", mas não existe `GET /reservations/:id`. Remover a cláusula do refinement ou criar a rota.
- **m-06**: EC-13 inclui "o front redireciona para o login"; o tratamento global de 401 em `lib/query-client.ts` não tem teste (o E2E cobre só o logout). Teste do `createQueryClient` com uma query que responde 401 e verifica `me = null`.

### Nit

- **n-01**: D-08 fala em "modo declarativo"; o router usa `createBrowserRouter` (modo data, sem loaders). Ajustar o texto.
- **n-02**: DEP-04 ainda diz "a criar ⚠️ — Responsável: T-32"; foi resolvida na T-33 (banco `reseerve_e2e`).
- **n-03**: O refinement continua com `Status: Draft`; após esta revisão, pode virar `Implementado`.
- **n-04**: EC-11 descreve dois convites abertos para o mesmo e-mail, o que o índice único parcial `invitations_open_email_unique` impede. Reescrever o EC com os cenários que de fato existem (conta criada por outro caminho; aceite simultâneo do mesmo token), que já estão testados.

## Recomendações

1. **M-01** — Teste de componente do EC-02 com relógio avançando.
2. **M-02** — Atualizar o texto de D-04 com o mecanismo usado no Web.
3. **m-01, m-02, m-03** — Completar as asserções em `reservations.test.ts` (admin em AC-20, relógio em AC-21, nenhuma reserva em AC-12).
4. **m-04, m-06** — Asserção do fuso no `reservation-form.test.tsx` e teste do 401 global no `query-client`.
5. **m-05, n-01 a n-04** — Ajustes de texto no refinement (EC-08, EC-11, D-08, DEP-04, Status).

## Correções aplicadas (2026-12-09)

| Gap  | Correção                                                                                                                                                            | Evidência                                                                                                 |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| M-01 | Teste do EC-02: o formulário fica aberto, o tick do `useNow` roda um minuto depois e o horário que passou some dos inícios. Conferido que o teste falha sem o tick. | `apps/web/src/components/reservation-form.test.tsx` › "remove dos inícios o horário que acabou de passar" |
| M-02 | Texto de D-04 descreve o mecanismo real no Web (opções restritas por `lib/slots.ts` e API como autoridade).                                                         | `tasks/refinements/reserva-recursos-escritorio.md` › D-04                                                 |
| m-01 | Admin também recebe `RESERVATION_LOCKED` ao editar e cancelar reserva iniciada.                                                                                     | `reservations.test.ts` › "…nem pelo admin"                                                                |
| m-02 | Relógio avança 1 h antes do segundo cancelamento; a resposta continua igual.                                                                                        | `reservations.test.ts` › "cancela e é idempotente, sem alterar cancelledAt"                               |
| m-03 | Afirma que nenhuma reserva foi gravada após o 422.                                                                                                                  | `reservations.test.ts` › "rejeita %s com 422 RESERVATION_IN_PAST (AC-12)"                                 |
| m-04 | Afirma o texto com fuso, offset e expediente.                                                                                                                       | `reservation-form.test.tsx` › "indica o fuso e o expediente do local"                                     |
| m-05 | EC-08 reescrito: não há rota de consulta de reserva por id.                                                                                                         | `tasks/refinements/reserva-recursos-escritorio.md` › EC-08                                                |
| m-06 | 401 global em query e mutation zera a sessão; a guarda leva ao login. Conferido que os testes falham sem o tratamento.                                              | `apps/web/src/lib/query-client.test.tsx`                                                                  |

Os Nits (n-01 a n-04) continuam abertos.
