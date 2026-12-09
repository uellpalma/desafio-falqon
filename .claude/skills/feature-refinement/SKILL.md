---
name: feature-refinement
description: Refinamento duplo (produto + técnico) de uma feature do Afileasy/dindo-api, transformando PRD ou descrição livre em critérios de aceitação Gherkin, edge cases, decisões arquiteturais, impacto em arquivos e breakdown executável de tasks. Invoque APENAS quando o usuário pedir explicitamente para "refinar", "refinement", "refino", "grooming", "detalhar para implementação", "quebrar em tasks", "breakdown técnico", "preparar para codar". Não dispare em pedidos genéricos de planejamento — esses pertencem ao `prd-generator` (planejamento de feature) ou ao plan mode (estratégia de execução). Funciona a partir de um PRD existente em `tasks/prds/` ou de descrição em texto livre.
origin: project
---

# Feature Refinement

Refinamento duplo — **produto + técnico** — de uma feature do Afileasy/dindo-api. Pega o "o quê" e o "porquê" (PRD ou descrição livre) e produz **critérios testáveis e tasks executáveis** prontos para virarem código.

## Quando usar

- Já existe clareza sobre o quê construir, e o próximo passo é detalhar **como** validar e **como** executar.
- O usuário menciona explicitamente: "refinar", "refino", "refinement", "grooming", "breakdown técnico", "quebrar em tasks", "detalhar para implementação", "preparar para codar".
- Antes de gerar `tasks/todo.md` ou abrir o editor.

**Quando NÃO usar:**

- Feature ainda em estado de "ideia" sem problema/personas claros → use `prd-generator` primeiro.
- Bug fix ou ajuste pontual → vá direto.
- Refatoração de código existente sem mudança de produto → use plan mode.
- Pedido genérico de "planejar" sem indicação clara de que é fase de detalhamento.

## Fluxo de trabalho

### 1. Localizar a fonte

O **Linear é a source of truth dos PRDs**. Arquivos em `tasks/prds/` são drafts ainda não sincronizados. Para localizar o PRD:

1. **Se o usuário citou um slug** (ex: "refina o promoter-tier-system"):
   - Procure primeiro em `tasks/.linear-map.json` por `<slug>.project_id`. Se existir, leia o Project no Linear via `mcp__linear-server__get_project` — esse é o PRD canônico.
   - Se não há entrada no mapa mas existe `tasks/prds/<slug>.md`, o PRD ainda não foi sincronizado. **Pare e ofereça** rodar a sincronização do PRD antes (volta para `prd-generator`).
2. **Se a conversa indica continuidade** com um PRD recente, confirme: "Refinando `<slug>`, certo?".
3. **Se não há PRD em nenhum dos lugares**, peça uma descrição em texto livre. Se a descrição mostrar que problema/personas/objetivos estão vagos, **sugira rodar `prd-generator` antes** em vez de refinar em cima de base instável.

### 2. Entrevista mínima

Faça **apenas o que ainda falta** após ler o PRD/descrição, numa única chamada `AskUserQuestion`. Possíveis perguntas:

- **Comportamentos críticos** — Quais 3-5 cenários de uso são os mais importantes de garantir?
- **Edge cases conhecidos** — Algum cenário de erro ou borda que você já tem em mente?
- **Restrições técnicas** — Existe algo da arquitetura atual que limita as escolhas (ex: precisa usar fila X, integrar com Y)?
- **Profundidade do breakdown** — Quer tasks no nível de arquivo (`criar app/Actions/CalculateTierAction.php`) ou de bloco lógico (`implementar lógica de cálculo de tier`)? **Default: nível de arquivo.**

Pule perguntas cuja resposta já está clara.

### 3. Gerar o refinamento (draft local)

Crie `tasks/refinements/<slug>.md` como **draft temporário** usando exatamente o template abaixo. Crie o diretório se não existir.

Avise o usuário que este é draft de iteração: após aprovação, vira **Issue principal + sub-issues no Linear** e o arquivo local será removido.

Para o slug, **reuse o do PRD** quando houver — facilita o linking. Sem PRD, gere kebab-case descritivo.

**Use proativamente o contexto do projeto** (já em `CLAUDE.md`) para preencher:

- **Padrões aplicáveis**: Action classes (não Service) para lógica multi-step; `DataTable` + `useTableQuery` para listagens; `HasOrganizationRoles` para permissões; `IdentifyPortalCampaign` + `PortalLayout` no portal white-label.
- **Auth guard**: `web` (admin), `promoter`, `api` — defina por task.
- **Multi-tenancy**: toda nova tabela com `organization_id` (raras exceções justificadas).
- **Dinheiro em centavos**: integer no banco, conversão apenas no boundary de input/output.
- **Stack frontend**: Inertia v3 + React 19 + Tailwind v4 + shadcn (Radix). Pages em `resources/js/Pages/`.
- **Testes**: Pest (`vendor/bin/sail artisan make:test --pest`), feature tests por padrão.

### 4. Apresentar e refinar

Após criar o arquivo:

1. Mostre o caminho como link clicável.
2. Resumo em 2-3 linhas: quantos critérios de aceitação, quantas tasks no breakdown, principais decisões arquiteturais.
3. Faça até **3 perguntas pontuais** sobre lacunas/decisões ambíguas que você percebeu.

Itere editando o arquivo. Em rodadas seguintes, mostre apenas o que mudou.

### 5. Após aprovação — sincronizar com Linear

Quando o refinement estiver aprovado:

1. Pergunte (`AskUserQuestion`): "Sincronizar com Linear agora? (Issue principal + N sub-issues serão criadas)".
2. Se **Sim**:
   - Siga o protocolo em `.claude/skills/_shared/linear-sync.md`, seção **B. `feature-refinement` → cria Issue principal + todas as sub-issues**.
   - Cria a Issue principal no Project (já existente do PRD) com Gherkin/decisões/edge cases na descrição.
   - Cria **uma sub-issue por task** do breakdown, na ordem Backend → Frontend → Testes, com `parentId` apontando para a Issue principal.
   - Registra `parent_issue_id` e todas as `sub_issues[T-XX]` em `tasks/.linear-map.json`.
   - **Apaga** `tasks/refinements/<slug>.md` (era draft).
   - Reporta URL da Issue principal e contagem de sub-issues.
3. Se **Ainda não**: mantém draft local; avise que pode sincronizar depois com "sincroniza o refinement `<slug>`".

### 6. Próximos passos

Sugira (sem fazer automaticamente):

- Invocar `spec-implementation` para começar a executar as tasks (lerá as sub-issues do Linear).

## Template do Refinamento

Use exatamente esta estrutura.

```markdown
# Refinement: <Nome da Feature>

**Status:** Draft
**Data:** <YYYY-MM-DD>
**Slug:** <kebab-case-slug>
**PRD:** [tasks/prds/<slug>.md](tasks/prds/<slug>.md) | N/A

---

## Parte 1 — Refinamento de Produto

### Critérios de aceitação

Use Gherkin. Um cenário por comportamento observável testável.

#### AC-01: <título curto do cenário>

```gherkin
Given <pré-condição relevante do sistema>
And <outra pré-condição se necessário>
When <ação do usuário ou sistema>
Then <resultado observável esperado>
And <outro resultado se necessário>
```

#### AC-02: <próximo cenário>

```gherkin
Given ...
When ...
Then ...
```

### Edge cases e cenários de erro

Casos que **não são o caminho feliz** mas precisam ter comportamento definido.

- **EC-01**: <descrição do cenário de borda> — **Comportamento esperado:** <o que o sistema faz>
- **EC-02**: <input inválido / estado inesperado> — **Comportamento esperado:** <validação / mensagem / fallback>

### Dependências e pré-requisitos

O que precisa estar pronto/disponível **antes** de começar esta feature.

- **DEP-01**: <dependência> — **Status:** existe ✅ | a criar ⚠️ | bloqueada ❌ — **Responsável:** <quem>
- **DEP-02**: ...

---

## Parte 2 — Refinamento Técnico

### Decisões de arquitetura

Decisões não-óbvias com tradeoff explícito. Decisões óbvias (ex: "usar Eloquent") podem ficar fora.

#### D-01: <tema da decisão>

- **Decisão:** <o que foi escolhido>
- **Alternativas consideradas:** <outras opções avaliadas>
- **Tradeoff:** <por que essa venceu — performance, simplicidade, alinhamento com padrões existentes>

#### D-02: ...

### Impacto em arquivos

#### Novos arquivos

- `app/Actions/<Domain>/<X>Action.php` — <propósito em uma linha>
- `database/migrations/YYYY_MM_DD_HHMMSS_<descrição>.php` — <o que cria/altera>
- `app/Models/<X>.php` — <relações principais>
- `resources/js/Pages/<Domain>/<X>.tsx` — <página Inertia + propósito>
- `tests/Feature/<X>Test.php` — <feature coberta>

#### Arquivos modificados

- `app/Models/<X>.php` — <nova relação / coluna / método>
- `routes/web.php` — <novas rotas>
- `resources/js/Pages/<X>/Index.tsx` — <nova coluna na DataTable>

### Breakdown em tasks

Tasks **atômicas e ordenadas por dependência**. Cada task deve ser executável de forma isolada (ex: criar migration → rodar → commitar antes da próxima).

#### Backend

- [ ] **T-01**: Criar migration `<descrição>` — Arquivo: `database/migrations/...` — Depende de: —
- [ ] **T-02**: Criar/atualizar model `<X>` com casts, relações e factory — Arquivos: `app/Models/<X>.php`, `database/factories/<X>Factory.php` — Depende de: T-01
- [ ] **T-03**: Criar Action `<X>Action` — Arquivo: `app/Actions/<Domain>/<X>Action.php` — Depende de: T-02
- [ ] **T-04**: Criar Controller / endpoint — Arquivos: `app/Http/Controllers/<X>Controller.php`, `routes/web.php` — Depende de: T-03

#### Frontend

- [ ] **T-XX**: Criar página Inertia `<X>` — Arquivo: `resources/js/Pages/<Domain>/<X>.tsx` — Depende de: T-04
- [ ] **T-XX**: Integrar `DataTable` + `useTableQuery` — Arquivo: `resources/js/Pages/<X>/Index.tsx` — Depende de: T-04

#### Testes

- [ ] **T-XX**: Feature test cobrindo AC-01 a AC-N — Arquivo: `tests/Feature/<X>Test.php` — Depende de: T-04
- [ ] **T-XX**: Unit test para Action (cálculos / edge cases) — Arquivo: `tests/Unit/<X>ActionTest.php` — Depende de: T-03

### Estratégia de testes

#### Feature tests (Pest, em `tests/Feature/`)

Cobertura por critério de aceitação.

- `<X>Test::it_<descrição>` cobrindo **AC-01** — Setup: factory + auth como guard `<web|promoter|api>` — Asserções: status HTTP, payload, estado no banco.
- `<X>Test::it_<descrição>` cobrindo **AC-02** — ...
- `<X>Test::it_rejects_<edge>` cobrindo **EC-01** — Asserção: validação / 422 / mensagem.

#### Unit tests

Para Actions e lógica isolada (especialmente cálculos monetários em centavos).

- `<X>ActionTest::it_<comportamento>` — O que mockar: <repositórios, services externos>.

#### Cenários críticos

Cenários que **não falhar** é mais importante que cobertura geral.

- <cenário> — Razão: <regressão custosa, dado financeiro, compliance, integração externa>.
```

## Princípios de qualidade

- **Cada AC vira pelo menos um teste**. Se um critério de aceitação não tem teste correspondente no breakdown, está faltando.
- **Tasks atômicas e ordenadas**. Uma task deve dar para virar um commit. Se está vaga, quebre mais.
- **Não inventar arquitetura**. Use os padrões já estabelecidos no projeto antes de propor algo novo — se propor algo novo, documente a decisão em "Decisões de arquitetura" com tradeoff explícito.
- **Centavos no banco**: qualquer task que toca dinheiro precisa mencionar isso explicitamente.
- **Multi-tenancy first**: toda task que cria/lê dado precisa indicar como respeita `organization_id`.
- **Honestidade sobre incerteza**: prefira `TBD` + nota em decisão pendente a chute disfarçado de decisão.
