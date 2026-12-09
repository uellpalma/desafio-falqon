---
name: prd-generator
description: Cria PRDs (Product Requirements Documents) curtos e acionáveis para novas funcionalidades do Afileasy/dindo-api. Sempre invoque quando o usuário quiser planejar, especificar, documentar, descrever ou propor uma nova feature, funcionalidade, capacidade, fluxo ou mudança de produto — mesmo sem dizer "PRD" explicitamente. Dispara em frases como "vou adicionar", "preciso de uma feature", "quero criar", "vamos planejar", "documentar requisitos", "especificar funcionalidade", "nova feature", "PRD", "requisitos", "tô pensando em". Use ANTES de escrever código, migrações ou planos de implementação para features não-triviais (3+ passos, mudança de schema, múltiplos arquivos, novo fluxo de usuário).
origin: project
---

# PRD Generator

Conduz o usuário na criação de PRDs (Product Requirements Documents) **curtos, acionáveis e bem escopados** para o Afileasy/dindo-api. O objetivo é cristalizar o "o quê" e o "porquê" antes que o "como" seja implementado, evitando retrabalho.

## Quando usar

- Usuário descreve uma feature/funcionalidade que ainda não foi planejada formalmente.
- Antes de iniciar implementação de algo não-trivial: 3+ passos, mudança de schema, múltiplos arquivos, novo fluxo de usuário ou impacto cross-domain.
- Quando o escopo está vago e precisa ser cristalizado antes de codar.
- Quando o usuário pede explicitamente para "documentar", "especificar", "planejar" uma feature.

**Quando NÃO usar:**

- Bug fixes simples ou ajustes pontuais — vão direto para `tasks/todo.md` ou plan mode.
- Refatorações puramente técnicas sem mudança visível de produto.
- Tasks já bem definidas, com escopo claro e pequeno.

## Fluxo de trabalho

### 1. Entrevista mínima

Antes de gerar qualquer coisa, faça uma única rodada de perguntas usando `AskUserQuestion` (todas as perguntas numa única chamada). Pergunte **apenas o que ainda não está claro no contexto** — se o usuário já descreveu o problema na mensagem inicial, pule essa pergunta.

As perguntas-base são:

1. **Problema / dor** — Qual problema essa feature resolve? Quem hoje sofre com isso?
2. **Personas envolvidas** — Quem usa? (Admin da Organization, Promoter, Customer, sistema externo)
3. **Escopo aproximado** — É feature isolada ou parte de fluxo maior? Há coisas explicitamente fora?
4. **Constraints conhecidas** (opcional) — Prazo, restrição técnica, dependência?

Se a mensagem do usuário já cobre tudo isso, vá direto para o passo 2 e mencione que pulou a entrevista por já ter contexto suficiente.

### 2. Gerar o rascunho (draft local)

Crie `tasks/prds/<slug>.md` como **draft temporário** — onde `<slug>` é kebab-case descritivo (ex: `promoter-tier-system.md`, não `feature1.md`). Crie o diretório se não existir.

Avise o usuário que este é um draft de iteração: após aprovação, ele será sincronizado para um Linear Project e o arquivo local será removido (Linear é a source of truth).

Use o contexto do projeto (já carregado de `CLAUDE.md`) para **preencher proativamente** o que dá:

- **Auth guard**: identifique se é `web` (admin), `promoter`, `api` ou misto.
- **Multi-tenancy**: novas tabelas quase sempre carregam `organization_id`. Marque explicitamente.
- **Dinheiro em centavos**: qualquer requisito monetário deve mencionar armazenamento em integer (cents).
- **Padrões a reutilizar**: Action classes para lógica multi-step, `DataTable` + `useTableQuery` para listagens, `HasOrganizationRoles` para permissões scopadas, portal white-label quando relevante.
- **Integrações afetadas**: Stripe Connect, Asaas, Resend, Propel Auth.

Não preencha campos com chute genérico. Se não souber, escreva `TBD` e adicione a pergunta na seção "Questões em aberto" — isso é melhor que uma especificação errada parecendo decidida.

### 3. Apresentar e refinar

Depois de criar o arquivo:

1. Mostre o caminho do arquivo criado como link clicável.
2. Resuma em 2-3 linhas o que ficou no PRD.
3. Faça até **3 perguntas pontuais** sobre as lacunas mais importantes que você notou (não mais — refinamento em rodadas curtas).

Itere com o usuário até ele confirmar que está bom. A cada rodada, edite o arquivo (não reescreva inteiro) e resuma o que mudou.

### 4. Após aprovação — sincronizar com Linear

O Linear é a **source of truth** dos artefatos de produto. Quando o PRD estiver aprovado:

1. Pergunte (`AskUserQuestion`): "Sincronizar com Linear agora? (Project será criado)".
2. Se **Sim**:
   - Siga o protocolo em `.claude/skills/_shared/linear-sync.md`, seção **A. `prd-generator` → cria Project**.
   - Cria um Linear Project com a descrição = conteúdo integral do PRD.
   - Registra `project_id` em `tasks/.linear-map.json` sob o `<slug>`.
   - **Apaga** `tasks/prds/<slug>.md` (era draft).
   - Reporta a URL do Project ao usuário.
3. Se **Ainda não**: mantém o draft local; avise que pode invocar a skill depois com "sincroniza o PRD `<slug>`".

### 5. Próximos passos

**Sugira** (sem fazer automaticamente):

- Invocar `feature-refinement` para criar critérios de aceitação e breakdown.
- Entrar em plan mode se a arquitetura ainda estiver ambígua.

Espere o usuário confirmar antes de prosseguir.

## Template do PRD

Use exatamente esta estrutura. Campos incertos podem ficar como `TBD` mas devem ser listados em "Questões em aberto".

```markdown
# PRD: <Nome da Feature>

**Status:** Draft
**Data:** <YYYY-MM-DD>
**Slug:** <kebab-case-slug>

---

## 1. Problema e Objetivos

### Contexto
<1-3 parágrafos explicando o problema, quem é afetado, e por que vale resolver agora. Foco no porquê, não no como.>

### Objetivos
- <Verbo no infinitivo, mensurável quando possível>
- ...

### Métricas de sucesso
- <O que medir e qual valor indica sucesso>
- ...

---

## 2. Usuários e Casos de Uso

### Personas envolvidas
- **<Persona>** (Admin da Organization / Promoter / Customer / sistema): <papel nessa feature>

### User stories
- Como **<persona>**, quero **<ação>**, para **<benefício>**.

### Fluxo principal
1. <Passo 1>
2. <Passo 2>
...

---

## 3. Requisitos Funcionais

### MUST (escopo MVP)
- **RF-01**: <requisito específico e testável>

### SHOULD (importante mas pode esperar)
- **RF-XX**: ...

### COULD (nice-to-have)
- **RF-XX**: ...

### Fora de escopo
- <O que explicitamente NÃO entra nesta entrega>

---

## 4. Considerações Técnicas

### Guard / Autenticação
- Guard aplicável: `web` (admin) | `promoter` | `api` | misto
- Permissões/roles (spatie/laravel-permission, escopadas via `HasOrganizationRoles`): <listar>

### Modelo de dados
- **Novas tabelas:**
  - `<tabela>`: campos principais, `organization_id` (sim/não), relações, índices relevantes
- **Tabelas modificadas:**
  - `<tabela>`: novas colunas, mudanças de tipo, defaults

### Multi-tenancy
- Como será scopado por `organization_id`? `current_organization()` aplicável?
- Há dado cross-org? (raro — justificar)

### Valores monetários
- Quais campos guardam dinheiro? Confirmar armazenamento em centavos (integer).

### Integrações externas
- Stripe Connect: <impacto ou N/A>
- Asaas: <impacto ou N/A>
- Resend / Propel Auth / Ziggy / outras: <impacto ou N/A>

### Padrões do projeto a reutilizar
- Action class? Quais? (multi-step, lógica de domínio)
- `DataTable` + `useTableQuery` para listagens?
- Portal white-label envolvido? (`IdentifyPortalCampaign`, `PortalLayout`)
- Inertia pages / shadcn components a criar?
- Jobs em fila? Eventos?

### Migrações e backfill
- Precisa migrar dados existentes? Estratégia (job em fila, comando artisan, migration data)?

---

## 5. Riscos e Questões em Aberto

### Riscos
- **R1**: <descrição> — Mitigação: <como mitigar ou monitorar>

### Questões em aberto
- **Q1**: <pergunta pendente, quem precisa responder>
- ...
```

## Princípios de qualidade

- **Curto e acionável**: alvo de 1-3 páginas. Se passar disso, está virando spec técnica — corte.
- **Não decida o "como" prematuramente**: a seção técnica indica restrições e padrões a reutilizar, não escreve pseudocódigo.
- **Honestidade sobre incerteza**: `TBD` + pergunta em aberto é sempre melhor que chute disfarçado de decisão.
- **Requisitos testáveis**: cada RF deve ser verificável — "rápido" não é requisito, "responde em <500ms p95" é.
