<div align="center">

<img width="280" alt="Capa Epifania RPG"  src="https://github.com/user-attachments/assets/e98c6747-5544-4723-a981-4b0232fc5e28" />

  <h1>EPIFANIA — O Expresso Argus</h1>

  <p>
    Tabletop Dashboard e gerenciador de fichas baseado na <strong>Year Zero Engine (D6 Pool)</strong>, desenvolvido especificamente para o cenário de mistério, horror investigativo e ocultismo da década de 1930 a bordo do <strong>Expresso Argus</strong>.
  </p>

  <p>
    <img src="https://img.shields.io/badge/Platform-Web%20%7C%20PWA-10B981?style=flat-square&logo=pwa&logoColor=white" alt="Platform" />
    <img src="https://img.shields.io/badge/Framework-React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="Framework" />
    <img src="https://img.shields.io/badge/Language-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="Language" />
    <img src="https://img.shields.io/badge/Bundler-Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Bundler" />
    <img src="https://img.shields.io/badge/Styling-Tailwind%20CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Styling" />
    <br />
    <img src="https://img.shields.io/badge/Database-Supabase%20Realtime-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Database" />
    <img src="https://img.shields.io/badge/Deploy-Vercel-000000?style=flat-square&logo=vercel&logoColor=white" alt="Deploy" />
    <img src="https://img.shields.io/badge/System-Year%20Zero%20Engine-1D3126?style=flat-square" alt="System" />
  </p>

</div>

---

## Visão Geral e Arquitetura

O **Epifania Dashboard** foi projetado com estética inspirada em documentos confidenciais e dossiês ferroviários da década de 1930 (tons de papel pergaminho `#F7F5EE`, verde-escuro editorial `#1D3126` e detalhes em dourado envelhecido `#E5C16C`), otimizado para caber em uma única *viewport* (`100vh`) durante sessões ativas de jogo.

A plataforma divide-se em duas experiências sincronizadas em tempo real via **Supabase Realtime**: a visão do **Jogador (Investigador)** e o painel de controle do **Mestre (Agência Argus)**.

## Funcionalidades e Roadmap do Sistema

### Visão do Jogador (Player)

- [x] **Ficha de Mesa (Single-View):** Controle rápido de *Vida Atual*, *Estresse (0–6)* e *Sanidade*, além de atributos compactados, perícias selecionadas, especialidades e equipamento à mão.
- [x] **Rolador YZE Integrado (Quick Roll):** Clique direto em atributos, perícias, armas ou Dons para preencher a parada de dados D6 (`Atributo + Perícia + Equipamento`) com ajuste rápido de modificadores (`-3` a `+3`) e suporte à regra de *Forçar Rolagem*.
- [x] **Mecânica de Estresse e Sanidade (Sem Mana/PVo):** Invocação de Dons paranormais que acumulam Estresse e transbordam diretamente para perda de Sanidade ao ultrapassar o limite mental.
- [x] **Catálogo e Inventário:** Loja da década de 1930 com controle automático de peso (`Força x 2`), orçamento e criação de itens personalizados.
- [ ] **Criação Onboarding (Em breve):** Fluxo guiado de entrada rápida para novos jogadores criarem seu investigador passo a passo antes de embarcar na sessão.
- [ ] **Entrar no Mapa (Em breve):** Visualização sincronizada das cenas, zonas de combate e posicionamento do grupo no mapa da campanha.

### Visão do Mestre (Game Master)

- [ ] **CRUD de Campanha:** Criação, edição, arquivamento e configuração de sessões e campanhas (ex.: *O Protocolo do Expresso*).
- [ ] **CRUD de Personagem:** Gestão completa das fichas da mesa, permitindo criar PdMs/investigadores, editar atributos, aplicar ferimentos críticos ou remover fichas.
- [ ] **Mapa Interativo:** Tabuleiro tático e investigativo para gerenciar zonas (Engajado, Curto, Médio, Longo), tokens dos investigadores, pistas ocultas e ameaças em tempo real.
- [ ] **Audit Log (Registro de Auditoria):** Histórico cronológico e transparente de todas as rolagens de dados, rolagens forçadas, alterações de Vida/Estresse/Sanidade e transações de itens na mesa.
- [ ] **Atribuir Itens / XP (Pop-up Rápido):** Modal de ação rápida para o Mestre recompensar jogadores com Pontos de Experiência (XP), dinheiro ou entregar pistas, artefatos e equipamentos diretamente no inventário selecionado.

## Documentação do Projeto (Regras e Decisões)

Para manter a consistência entre as regras do livro (*Epifania: Playerbook*) e o código da aplicação, o repositório adota dois registros vivos:

### 1. Handoff de Regras (`docs/HANDOFF_REGRAS.md`)

Documento de referência funcional que traduz as mecânicas do manual de *Epifania* para regras de negócio no código:

- **Parada de Dados Pura (D6):** Separação estrita entre *Dados Base* (Atributo + Perícia) e *Dados de Equipamento* para calcular corretamente danos físicos/mentais vs. degradação de itens ao forçar rolagens.
- **Sobrecarga Mística (Estresse para Sanidade):** Regras de transbordo quando o Estresse ultrapassa `6`, proibição de forçar rolagens de Dons e gatilhos automáticos da *Tabela de Pânico* e *Rebotes Místicos*.
- **Gestão de Carga e Combate:** Cálculo de limite de carga ($\text{FOR} \times 2$), slots de *Armas à Mão* (máx. 3) e absorção de armadura com degradação.

### 2. ADRs — Architecture Decision Records (`docs/ADR.md`)

Registro histórico das decisões arquiteturais tomadas durante o desenvolvimento:

- **ADR-001 — Lista Pública sem Autenticação Tradicional:** Acesso direto às fichas via lista pública da campanha com proteção opcional por PIN de 4 dígitos, reduzindo atrito na mesa.
- **ADR-002 — Persistência em JSONB no Supabase + Vercel:** Adoção de uma tabela central de personagens utilizando colunas relacionais para filtros rápidos e `JSONB` para o estado completo da ficha com *auto-save* e *Realtime*.
- **ADR-003 — Densidade de Interface (`100vh` Tabletop View):** Substituição de formulários longos por um painel único de consulta rápida com disparo direto de rolagens a partir dos elementos da ficha.
- **ADR-004 — Unificação de Recursos Mentais:** Remoção dos *Pontos de Vontade (PVo)* em favor da interação direta entre *Estresse* e *Sanidade* na conjuração de Dons.

## Como rodar o projeto

Pré-requisitos: Node.js 20+, npm e Docker (para o PostgreSQL).

```bash
npm install                 # dependências do frontend + concurrently
npm install --prefix server # dependências da API
```

Com o banco local já ativo (`npm run dev:db`, profile `local-db`), inicie frontend e backend juntos pela raiz:

```bash
npm run dev
```

- **App (Jogador):** http://localhost:5173
- **Painel do Mestre:** http://localhost:5173/mestre
- **API (Express):** http://localhost:3001/api (o Vite faz proxy de `/api`)
- **PostgreSQL:** localhost:5432 (serviço `postgres` do `docker-compose.yml`)

Outros comandos: `npm run dev:frontend`, `npm run dev:backend`, `npm run dev:db` (sobe só o banco) e `npm run dev:all` (banco + frontend + backend). O `dev:backend` usa `tsx watch` com hot-reload e lê `server/.env`.

Para a **Mesa ao Vivo em produção** (Docker local + Cloudflare Tunnel + Postgres gerenciado + R2), copie `.env.mesa.example` para `.env.mesa` e use:

```bash
npm run start:mesa     # docker compose --env-file .env.mesa --profile mesa up -d --build
npm run stop:mesa      # docker compose --env-file .env.mesa --profile mesa down
npm run migrate:prod   # prisma migrate deploy (DIRECT_URL do .env.mesa)
npm run migrate:r2     # ./uploads -> Cloudflare R2 (aceita -- --dry-run)
npm run build:web      # build Vite com VITE_TABLE_API_URL de produção
npm run deploy:web     # build:web + wrangler deploy (Worker 24/7 de fichas + assets)
```

O frontend 24/7 (Worker + Static Assets) fica em `https://seudominio.com`, a API de fichas em `/api/characters*` e a mesa ao vivo em `https://mesa.seudominio.com` via Tunnel. Detalhes de variáveis, R2, CORS e cookies em [`DEPLOY_CLOUDFLARE.md`](DEPLOY_CLOUDFLARE.md). `start:docker`/`stop:docker` são aliases de `start:mesa`/`stop:mesa`.

Não misture `npm run dev` com `npm run start:mesa` no mesmo PC: os dois usam a porta `3001` (API). Pare um antes de iniciar o outro.

## Stack Tecnológica

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons
- **Backend e Realtime:** Supabase (PostgreSQL, Storage para retratos, Realtime Subscriptions)
- **Hospedagem e CI/CD:** Vercel
