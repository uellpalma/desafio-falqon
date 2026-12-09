---
name: spec-implementation
description: Implementa uma spec refinada do Afileasy/dindo-api a partir das sub-issues no Linear (mapeadas em `tasks/.linear-map.json` sob `<slug>`), executando o breakdown em blocos (Backend → Frontend → Testes) com checkpoint entre eles e atualizando status das sub-issues conforme avança. Invoque APENAS quando o usuário pedir explicitamente para "implementar", "executar o refinement", "codar a feature", "começar a implementação", "executar o spec", "vamos codar isso", "implementa essa spec", "rodar o breakdown". Não dispare em pedidos genéricos de codar algo sem refinement sincronizado — sem sub-issues no Linear, sugira rodar `feature-refinement` primeiro. Requer entrada com `parent_issue_id` e `sub_issues` em `tasks/.linear-map.json`.
origin: project
---

# Spec Implementation

Executa a implementação de uma feature do Afileasy/dindo-api a partir de uma spec refinada **já sincronizada no Linear** (Issue principal + sub-issues, mapeadas em `tasks/.linear-map.json`). Trabalha **em blocos** (Backend → Frontend → Testes), com checkpoint humano entre eles e progresso rastreado **diretamente no status das sub-issues do Linear**.

Fecha o ciclo `prd-generator` → `feature-refinement` → **`spec-implementation`** → `spec-review`.

Protocolo de leitura/escrita no Linear: `.claude/skills/_shared/linear-sync.md`.

## Quando usar

- Já existe `tasks/refinements/<slug>.md` aprovado, com Gherkin + breakdown técnico + tasks ordenadas.
- O usuário pediu explicitamente para iniciar a implementação.
- O escopo está estável (sem `TBD` crítico, sem `D-XX` em aberto).

**Quando NÃO usar:**

- Não existe refinement → use `feature-refinement` primeiro.
- O refinement tem TBDs críticos, decisões pendentes ou ACs vagos → volte para refinamento.
- Bug fix ou ajuste pontual → vá direto, sem ritual.
- Refatoração técnica pura sem mudança de produto → use plan mode.

## Fluxo de trabalho

### 1. Localizar a spec (Linear é source of truth)

1. Se o usuário citou um slug, leia `tasks/.linear-map.json` e localize a entrada:
   - **Sem entrada**: refinement ainda não foi sincronizado. Pare e ofereça rodar `feature-refinement` (ou sincronizar um draft existente em `tasks/refinements/<slug>.md`).
   - **Com `project_id` mas sem `parent_issue_id`**: PRD existe mas refinement não foi sincronizado. Mesmo tratamento.
   - **Com `parent_issue_id` e `sub_issues` populadas**: vá em frente.
2. Se há conversa em continuidade, confirme: "Implementar `<slug>` (Issue `<identifier>` no Linear), certo?".
3. Carregue o contexto:
   - `mcp__linear-server__get_issue` na issue principal — captura description completa (Gherkin, decisões, edge cases).
   - `mcp__linear-server__get_project` no Project — captura o PRD para entender o porquê.
   - Sub-issues: use os IDs do mapa, ou `list_issues` filtrando por `parentId`.
4. Se a description da issue principal tiver `TBD` ou `D-XX` sem decisão, **pare** e peça para completar antes — não invente decisões durante a implementação.

### 2. Carregar convenções do território

A partir da seção "Impacto em arquivos" do refinement, identifique quais subdiretórios serão tocados e leia o `CLAUDE.md` específico de cada um quando existir:

- [app/CLAUDE.md](app/CLAUDE.md) — Multi-tenancy, Action classes, valores monetários em cents.
- [app/Http/CLAUDE.md](app/Http/CLAUDE.md) — Dual auth (web/promoter/api), middleware, controllers.
- [routes/CLAUDE.md](routes/CLAUDE.md) — Mapa dos arquivos de rota, portal white-label.
- [resources/js/CLAUDE.md](resources/js/CLAUDE.md) — Frontend (Inertia/React), `shared/`, `DataTable`.
- [tests/CLAUDE.md](tests/CLAUDE.md) — Pest, factories, multi-tenancy em testes.

Isso evita violar convenções locais (ex: Action vs Service, `HasOrganizationRoles`, portal white-label).

### 3. Lista de tasks vem do Linear, não de arquivo local

**Não gere `tasks/todo.md`** — as sub-issues do Linear (mapeadas em `tasks/.linear-map.json` sob `<slug>.sub_issues`) são a lista de tasks canônica.

Antes do primeiro bloco, anuncie ao usuário: "Lendo tasks do Linear: N sub-issues sob `<identifier>` (X Backend, Y Frontend, Z Testes)". Liste os títulos das sub-issues por bloco — sem criar arquivo local.

Se precisar de um espelho transiente durante a sessão para sua própria referência, escreva mentalmente; **não persista em disco**.

### 4. Executar bloco a bloco

Ordem padrão: **Backend → Frontend → Testes** (ou a ordem dos blocos do refinement, se diferente). Para cada bloco:

1. **Anuncie** quais tasks vão entrar (IDs + títulos curtos).
2. **Confirme** com o usuário em uma pergunta única antes de começar — não interrogue de novo se já está claro.
3. **Execute** as tasks na ordem definida:
   - **Ao começar cada task**: marque a sub-issue como `In Progress` no Linear via `mcp__linear-server__save_issue` (usando `state_ids.in_progress` do `_config`; protocolo em `.claude/skills/_shared/linear-sync.md`, seção C).
   - Use Write/Edit/Read para arquivos. Use `vendor/bin/sail artisan make:*` com `--no-interaction` para artefatos Laravel.
   - Respeite os padrões do projeto:
     - Action classes (não Service) para lógica multi-step.
     - Toda tabela nova com `organization_id` salvo justificativa explícita.
     - Dinheiro em centavos (integer) no banco; conversão só no boundary.
     - Inertia v3 + React 19 + shadcn no frontend; pages em `resources/js/Pages/`.
     - Auth guard correto por task (`web` / `promoter` / `api`).
   - **Ao concluir cada task**: marque a sub-issue como `Done` no Linear imediatamente — não em batch.
4. **Verifique** ao final do bloco:
   - PHP tocado → `vendor/bin/sail bin pint --dirty --format agent`.
   - Bloco de Testes → `vendor/bin/sail artisan test --compact --filter=<arquivo>`.
   - Frontend → avise o usuário para rodar `vendor/bin/sail npm run dev` se ainda não estiver rodando.
5. **Resuma** o bloco:
   - Links clicáveis para arquivos criados/modificados.
   - Status das verificações (pint OK, testes X/X passando).
   - **Adicione comentário breve na Issue principal do Linear** via `mcp__linear-server__save_comment` (issueId = `parent_issue_id`): "Bloco `<Backend|Frontend|Testes>` concluído. Tasks fechadas: T-XX..T-YY. Verificações: pint OK / testes X/X passando."
   - **Sugestão** de mensagem de commit no padrão do projeto (`feat(domain): ...`, `refactor(ui): ...`).
   - **Não execute o commit.** Espere o usuário pedir.
6. **Aguarde checkpoint** antes do próximo bloco. Se o usuário corrigir algo durante a revisão, aplique e considere registrar a lição em `tasks/lessons.md` (ver passo 6).

### 5. Bloco de testes

Mesmo que o refinement coloque testes no final do breakdown, este é o bloco onde **todos os ACs viram cobertura real**:

- Para cada `AC-XX`, escreva pelo menos um teste Pest. O nome do teste deve referenciar o AC (ex: `it_calculates_promoter_tier_when_threshold_reached` cobrindo `AC-03`).
- Edge cases (`EC-XX`) também viram testes — pelo menos um por EC.
- Cálculos monetários: asserções em centavos (integer), nunca em float/string.
- Multi-tenancy: testes que criam recurso setam `organization_id`; inclua ao menos **um teste de leak cross-org** quando a feature lê/lista dados.
- Use factories existentes antes de montar models à mão.

Rode `vendor/bin/sail artisan test --compact --filter=<arquivo>` ao final. **Falha de teste é blocker** — não passe adiante, investigue causa raiz. Não comente teste pra fazer passar.

### 6. Encerramento

Quando todos os blocos estiverem concluídos:

1. Resumo final: ACs cobertos por teste, tasks fechadas, arquivos criados/modificados.
2. **Adicione comentário final na Issue principal do Linear** com o resumo. **Não mude o status da issue principal automaticamente** — isso fica para o `spec-review` decidir após auditoria.
3. Sugestão final de commit (ou de PR, se foi a feature inteira) — sem executar.
4. Pergunte se há algo que mereça virar lição em `tasks/lessons.md`:
   - Padrão de erro recorrente.
   - Decisão do refinement que se mostrou frágil na prática.
   - Convenção do projeto que você descobriu durante a implementação.
5. **Sugira invocar `spec-review`** para auditar conformidade contra a spec antes de fechar a feature.

## Princípios de qualidade

- **Um bloco por vez.** Não pule pra Frontend antes do Backend estar verde. Não escreva testes antes da implementação existir.
- **Atualize status da sub-issue imediatamente.** `In Progress` ao começar, `Done` ao concluir — nunca em batch. O Linear é a fonte da verdade do progresso.
- **Notas de implementação vão para o Linear, não para arquivo local.** Decisões tomadas durante a execução que não estavam no refinement viram comentário na issue principal — não persista em disco.
- **Não invente arquitetura.** O refinement decidiu — siga. Se notar problema, pare e fale com o usuário; não improvise contornos.
- **Pint antes de fechar bloco.** Toda mudança PHP passa por `vendor/bin/sail bin pint --dirty --format agent`.
- **Testes verdes são blocker.** Falha de teste interrompe o fluxo — investigue causa raiz, nunca comente/skip teste pra prosseguir.
- **Sugestão de commit, não execução.** A skill oferece a mensagem; o usuário decide quando commitar.
- **Multi-tenancy e centavos sempre.** Toda tabela nova tem `organization_id`; todo campo monetário é integer em cents.
- **Honestidade sobre desvios.** Se algo do refinement não bate com o código real, pare antes de implementar contornos. Atualize o refinement primeiro, retome depois.
- **Cada AC vira teste com nome rastreável.** Se um AC não tem teste correspondente no bloco de Testes, está faltando.
