---
name: spec-review
description: Audita a implementação de uma feature do Afileasy/dindo-api contra a spec no Linear (Project + Issue principal + sub-issues, mapeados em `tasks/.linear-map.json`), produzindo um relatório de conformidade que é postado como comentário na Issue principal, com cobertura de AC/EC, decisões arquiteturais seguidas, impacto em arquivos previsto vs entregue e gaps classificados por severidade (Blocker/Major/Minor/Nit). Invoque APENAS quando o usuário pedir explicitamente para "revisar a implementação", "auditar contra a spec", "checar conformidade", "fechar a feature contra o refinement", "validar o que foi entregue", "spec review", "review final", "comparar entregue vs pedido". Não dispare em pedidos genéricos de revisão de código — para bugs no diff use `code-review`; para rodar a app use `verify`; esta skill foca em "o entregue bate com o que o refinement prometeu?". Requer entrada com `parent_issue_id` em `tasks/.linear-map.json`.
origin: project
---

# Spec Review

Audita a entrega de uma feature do Afileasy/dindo-api **contra a spec no Linear** (Project com PRD + Issue principal com refinement + sub-issues), produzindo um relatório de conformidade objetivo que é postado como **comentário na Issue principal**. Fecha o ciclo `prd-generator` → `feature-refinement` → `spec-implementation` → **`spec-review`**.

A skill **não procura bugs no código** (isso é `code-review`) e **não roda a aplicação** (isso é `verify`). Ela responde uma única pergunta: **"o que foi entregue bate com o que o refinement prometeu?"**

Protocolo de leitura/escrita no Linear: `.claude/skills/_shared/linear-sync.md`.

## Quando usar

- Implementação concluída (todo bloco do `spec-implementation` fechado).
- Antes de abrir PR ou marcar refinement como `Status: Implemented`.
- Após mudanças significativas em código de uma feature já entregue, para revalidar conformidade.

**Quando NÃO usar:**

- Não existe `tasks/refinements/<slug>.md` → não há critério objetivo contra o qual auditar.
- Procurando bugs / correctness → use `code-review`.
- Verificando comportamento em runtime → use `verify`.
- Revisão de qualidade técnica geral (N+1, transactions, etc) → use `laravel-best-practices`.

## Fluxo de trabalho

### 1. Localizar a spec e o entregue

A spec vive no **Linear** (source of truth). Para localizar:

1. Se o usuário citou um slug, leia `tasks/.linear-map.json` e localize a entrada:
   - Sem `parent_issue_id` → refinement não foi sincronizado. Pare e ofereça rodar `feature-refinement` (sincronização) antes.
2. Carregue contexto do Linear:
   - `mcp__linear-server__get_issue` na issue principal — captura description (Gherkin, decisões, edge cases).
   - `mcp__linear-server__get_project` no Project — captura o PRD (porquê e RFs).
   - Sub-issues via IDs do mapa, ou `list_issues` filtrando por `parentId = parent_issue_id`. Capture o **status atual** de cada uma (substitui o cruzamento com `tasks/todo.md` antigo).
3. Determine o conjunto de código entregue:
   - Use `git diff main...HEAD --stat` para listar arquivos da branch.
   - Cruze com a seção "Impacto em arquivos" da description da issue principal.
   - Se o usuário estiver em `main`, audite o repositório no estado atual (informe a limitação no campo "Base de comparação" do relatório).

### 2. Auditar dimensões objetivas

Para cada dimensão, registre evidência concreta (caminho de arquivo, nome de teste, linha). Sem evidência observável, marque como gap.

#### a) Cobertura de AC

Para cada `AC-XX` do refinement:

- Procure teste cujo nome ou docblock referencie `AC-XX` (`grep -rn "AC-XX" tests/`).
- Se não houver referência explícita, procure por palavras-chave do Gherkin do AC nos nomes de teste.
- Marque `✅` se encontrou, `❌ Sem teste` se não.

#### b) Cobertura de Edge Cases

Mesmo processo para cada `EC-XX`. ECs sem teste são gap automaticamente.

#### c) Decisões arquiteturais

Para cada `D-XX` do refinement:

- Verifique se a decisão tem evidência no código (arquivo certo no diretório certo, padrão aplicado).
- Exemplos:
  - "D-01: usar Action class" → existe `app/Actions/<Domain>/<X>Action.php`?
  - "D-02: armazenar em centavos" → migration cria coluna `integer`?
  - "D-03: scope por organization_id" → query/policy aplicam o scope?

#### d) Impacto em arquivos: previsto vs entregue

Liste três conjuntos:

- **Previstos e entregues**: ✅
- **Previstos e ausentes**: ❌ (gap)
- **Entregues sem previsão**: ⚠️ — pode ser ajuste legítimo ou desvio. Anote para o usuário avaliar.

#### e) Status das sub-issues no Linear

Para cada sub-issue (`T-XX`) mapeada em `tasks/.linear-map.json`:

- Sub-issue marcada como **Done** → verifique evidência no código/testes. Done sem evidência → gap (Minor por padrão).
- Sub-issue em **In Progress** ou aberta → reportar como pendência (não é gap de conformidade, é trabalho não concluído).
- Sub-issue **Cancelada** → confirmar que faz sentido (escopo cortado, justificativa em comentário).

#### f) Requisitos do PRD (se houver)

Cruze com a seção "Requisitos Funcionais" do PRD:

- Todo **MUST** tem cobertura observável? Se não, **Blocker**.
- **SHOULD** ausentes viram **Major**.
- **COULD** ausentes são informativo, não gap.

### 3. Classificar gaps

| Severidade | Critério |
|------------|----------|
| **Blocker** | AC sem cobertura, requisito MUST do PRD não implementado, decisão D-XX violada de forma estrutural, multi-tenancy ausente em recurso novo, dinheiro fora de centavos. |
| **Major** | EC sem cobertura, requisito SHOULD ausente, arquivo crítico previsto não entregue, decisão D-XX seguida parcialmente. |
| **Minor** | Teste cobre o AC mas não referencia o ID no nome/docblock, arquivo previsto substituído por equivalente sem nota, sub-issue marcada como Done sem evidência clara. |
| **Nit** | Nomenclatura inconsistente com o refinement, organização de arquivo subótima, comentário/docblock ausente. |

### 4. Gerar o relatório (draft local)

Crie `tasks/reviews/<slug>.md` como **draft temporário** usando o template abaixo. **Não edite código durante a revisão** — só relata.

### 5. Sincronizar como comentário no Linear

Após gerar o draft:

1. Confirme com `AskUserQuestion`: "Postar o relatório como comentário na Issue principal `<identifier>` no Linear?".
2. Se **Sim**:
   - Siga o protocolo em `.claude/skills/_shared/linear-sync.md`, seção **D. `spec-review` → comment com relatório**.
   - `mcp__linear-server__save_comment` com `issueId = parent_issue_id` e `body = conteúdo integral do relatório`.
   - Salve o `comment_id` retornado em `tasks/.linear-map.json` sob `<slug>.review_comment_id`.
   - **Apague** `tasks/reviews/<slug>.md` (era draft).
3. Pergunte se quer atualizar o status da Issue principal:
   - Veredito ✅ Conforme → status `Done` (use `_config.state_ids.done`).
   - Veredito ⚠️ ou ❌ → mantém em `In Progress` ou move para `Needs changes` se existir no team.
4. Se **Ainda não**: mantém draft local; avise que pode sincronizar depois.

### 6. Reportar no chat

1. URL clicável do comentário no Linear (e da Issue principal).
2. Veredito em uma linha (`✅ Conforme` / `⚠️ Conforme com gaps` / `❌ Não conforme`).
3. Contagem objetiva: `ACs cobertos X/Y · ECs cobertos X/Y · Decisões seguidas X/Y · Gaps: B blocker, M major, m minor, n nit`.
4. **Liste apenas Blockers e Majors no chat** (Minor/Nit ficam só no comentário do Linear).
5. Pergunte se quer adicionar gaps abertos como **novas sub-issues** no Project (oferecer, sem aplicar automaticamente).

## Template do relatório (draft local + body do comentário no Linear)

```markdown
# Review: <Nome da Feature>

**Slug:** <slug>
**Project (PRD):** <URL do Linear Project>
**Issue principal (Refinement):** <URL · `<identifier>`>
**Data:** <YYYY-MM-DD>
**Base de comparação:** `git diff main...HEAD` | estado atual do repo
**Veredito:** ✅ Conforme | ⚠️ Conforme com gaps | ❌ Não conforme

---

## Sumário

- Critérios de aceitação cobertos: **X/Y**
- Edge cases cobertos: **X/Y**
- Decisões arquiteturais seguidas: **X/Y**
- Arquivos previstos entregues: **X/Y**
- Sub-issues marcadas `Done` com evidência: **X/Y** (de Z marcadas Done)
- Gaps: **B** Blocker · **M** Major · **m** Minor · **n** Nit

---

## Cobertura por critério de aceitação

| AC | Resumo | Evidência | Status |
|----|--------|-----------|--------|
| AC-01 | <título curto> | `tests/Feature/XTest.php::it_does_x` | ✅ |
| AC-02 | <título curto> | — | ❌ Sem teste |

## Cobertura por edge case

| EC | Resumo | Evidência | Status |
|----|--------|-----------|--------|
| EC-01 | <título> | `tests/Feature/XTest.php::it_rejects_y` | ✅ |
| EC-02 | <título> | — | ❌ |

## Decisões arquiteturais

| D | Decisão | Evidência | Status |
|---|---------|-----------|--------|
| D-01 | <decisão curta> | `app/Actions/<X>Action.php` | ✅ |
| D-02 | <decisão curta> | divergência: `app/Services/<X>.php` foi criado em vez de Action | ❌ |

## Impacto em arquivos

### Previstos e entregues
- ✅ `app/Actions/<Domain>/<X>Action.php`
- ✅ `database/migrations/YYYY_MM_DD_create_<x>.php`

### Previstos e ausentes
- ❌ `tests/Unit/<X>ActionTest.php` — refinement previa cobertura unit; só feature test foi criado.

### Entregues sem previsão
- ⚠️ `app/Http/Resources/<X>Resource.php` — não estava no refinement. Avaliar se é desvio legítimo (API resource padrão) ou expansão de escopo.

## Sub-issues do Linear

| Sub-issue | Status no Linear | Evidência | Conclusão |
|-----------|------------------|-----------|-----------|
| T-01 (`AFL-124`) | Done | migration aplicada | ✅ |
| T-04 (`AFL-127`) | Done | sem rota correspondente em `routes/web.php` | ⚠️ Done sem evidência |
| T-08 (`AFL-131`) | In Progress | — | ⏳ Pendente (não conta como gap) |

## Gaps

### Blocker
- **B-01**: AC-02 sem teste. Comportamento esperado: `<Gherkin resumido>`. Sugestão: criar `tests/Feature/XTest.php::it_<comportamento>` referenciando AC-02.
- **B-02**: D-02 violada. Refinement decidiu Action class; código entregou Service em `app/Services/X.php`. Sugestão: migrar para `app/Actions/<Domain>/XAction.php` ou atualizar o refinement com justificativa.

### Major
- **M-01**: EC-01 sem cobertura. Comportamento esperado: `<descrição>`. Sugestão: adicionar teste `it_rejects_<edge>`.

### Minor
- **m-01**: `tests/Feature/XTest.php::it_does_x` cobre AC-03 mas não referencia o ID no nome ou docblock. Renomear ou adicionar `/** @covers AC-03 */`.

### Nit
- **n-01**: Migration criada com timestamp fora do padrão de nomenclatura.

## Recomendações

Lista priorizada de ações para fechar gaps, em ordem de severidade. Cada item aponta para o gap correspondente.

1. **B-01** — Criar teste cobrindo AC-02.
2. **B-02** — Decidir: migrar Service → Action OU atualizar refinement com nova decisão.
3. **M-01** — Adicionar teste para EC-01.
4. ...
```

## Princípios de qualidade

- **Conformidade ≠ qualidade.** A skill responde só "o entregue bate com o refinement?". Bugs, performance, segurança ficam para `code-review`/`laravel-best-practices`.
- **Evidência observável é obrigatória.** Toda marca ✅ precisa de caminho de arquivo, nome de teste ou linha. Sem evidência, é gap.
- **Não edita código.** A skill audita e relata; o usuário decide o que fazer com os gaps.
- **Severidade consistente.** AC sem teste é sempre Blocker — não amoleça. Multi-tenancy ausente é sempre Blocker. Dinheiro fora de centavos é sempre Blocker.
- **Divergência ≠ erro.** Arquivos entregues sem previsão e padrões trocados podem ser ajustes legítimos. Reporte como ⚠️ para o usuário avaliar, não como ❌ automaticamente — a menos que conflite com uma `D-XX` explícita.
- **Honestidade sobre limites.** Se a base de comparação for limitada (rodando em `main` sem branch dedicada), declare isso no campo "Base de comparação" do relatório.
- **Não duplica `code-review`.** Se notar bugs durante a auditoria, mencione no chat sugerindo `code-review`, mas não os inclua no relatório de conformidade.
