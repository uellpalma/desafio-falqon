# Prompts usados no projeto

Todos os prompts digitados no Claude Code (modelo Opus 5.5) para construir o Reseerve, na ordem em
que foram enviados. O texto foi copiado dos logs das sessões, sem correções. Os horários estão no
fuso de Brasília.

Boa parte dos prompts é uma resposta curta a uma pergunta do Claude. Nesses casos, a pergunta vem
resumida antes do prompt. O consumo de tokens de cada etapa está no [README](../README.md#consumo-de-tokens).

## Sessão 1: boilerplate (09/12/2026, branch `main`)

**13:51**: criação do monorepo.

```text
Vamos criar um boilerplate fullstack com node com o framework Hono, postgreSql Drizzle ORM no front React e vite, tailwind e shadcn/ui, zod para validação de formulários e dados, para teste vamos utilizar o vitest e para o end to end vamos utilizar o playwright, utilizando monorepo, vamos utilizar o docker
```

## Sessão 2: da feature ao merge (09/12/2026)

### PRD (skill `prd-generator`)

**14:10**: pedido da feature. O Claude carregou a skill `prd-generator` do repositório e gerou
[`tasks/prds/reserva-recursos-escritorio.md`](prds/reserva-recursos-escritorio.md).

```text
Vamos gerar um PRD para criação de um sistema de gerenciamento e reserva de recursos compartilhados para escritório, defina as regras de negócios para que não seja possivel reservar recursos em datas passadas e que já estejam reservados.
```

**14:18**: o Claude perguntou como os usuários entram no sistema, se há limite de duração ou de
antecedência e se as reservas ficam restritas ao horário comercial.

```text
convite do admin, sem limite de antecedência, horário comercial
```

**14:20**: o Claude perguntou se há feriados ou horário diferente por dia, o que acontece com as
reservas quando o admin reduz o expediente e se existe duração máxima por tipo de recurso.

```text
sem feriados, mantém as reservas, sem duração máxima
```

**14:22**: o Claude perguntou se cada colaborador pode ter só uma mesa por dia. A resposta fechou
o PRD e pediu o próximo passo.

```text
sem limite, pode rodar o refinement
```

### Refinement (skill `feature-refinement`)

O Claude carregou a skill `feature-refinement` e gerou
[`tasks/refinements/reserva-recursos-escritorio.md`](refinements/reserva-recursos-escritorio.md),
com critérios de aceitação, decisões de arquitetura e 34 tarefas.

**14:31**: o Claude pediu três decisões: (1) autenticação própria ou com o Better Auth;
(2) o que fazer com as reservas futuras de um recurso desativado; (3) se a gestão de usuários fica
fora do MVP.

```text
1 - mantenha a autenticação por aqui mesmo, sem bibliotecas de terceiros como o Better Auth.
2 - vamos manter sua proposta
3 - fica de fora, exceto impedir que o ultimo admin seja removido.
```

### Commit inicial

**14:36**

```text
vamos commitar esse boilerplate, pode ser direto na main e depois voltamos para a implementação.
```

**14:38**: o Claude tinha deixado o PRD e o refinement fora do commit do boilerplate.

```text
pode incluir tasks/ no commit
```

### Implementação

O Claude seguiu as tarefas direto do arquivo de refinement, porque o repositório não usa o Linear.

**14:39**: início do bloco Backend, na branch `feature/reserva-recursos-escritorio`.

```text
pode criar a develop e começar a implementação
```

**14:49**: com o backend pronto, o Claude listou o que ficou diferente do refinement.

```text
altualize o documento de refinamento com as diferenças em relação ao original
```

**14:50**: início do bloco Frontend.

```text
pode commitar e seguir para o frontend
```

O contexto da sessão encheu durante o frontend e foi compactado automaticamente por volta das 15:03.

**15:08**: o Claude ia commitar o frontend na mesma branch do backend.

```text
separe as tarefas de front em outra branch
```

**15:09**: início do bloco Testes.

```text
certo, pode seguir com os testes em uma nova branch
```

### Spec review e correções (skill `spec-review`)

**15:24**: o relatório gerado é o
[`tasks/reviews/reserva-recursos-escritorio.md`](reviews/reserva-recursos-escritorio.md) (na `develop`).

```text
pode rodar o spec-review
```

**15:28**: o review apontou 2 gaps major, 6 minor e 4 nits.

```text
pode corrigir os majors e os minors
```

### PRs e merge

**15:33**: o Claude abriu três PRs empilhados: backend, web e testes.

```text
envie e abra PRs das branchs
```

## Para reproduzir a implementação

Os prompts acima são de uma conversa em que o Claude fazia perguntas e esperava aprovação. Para
refazer a implementação a partir da `main` com um prompt só, use o
[prompt do README](../README.md#prompt-para-implementar-o-refinement).
