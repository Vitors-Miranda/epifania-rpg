# Architecture Decision Records (ADR) — Epifania / Agência Expresso Argus

Este documento registra todas as decisões arquiteturais, visuais e mecânicas tomadas na construção da ficha de personagem de **Epifania** (cenário investigativo dos anos 1930 baseado em Year Zero Engine adaptado) até o estado atual do código.

---

## Índice de ADRs

| ID | Título | Status |
| --- | --- | --- |
| ADR-001 | Stack SPA React + TypeScript Strict + Tailwind CSS e Estética Editorial Anos 1930 | Aceita |
| ADR-002 | Separação entre Configuração Global e Motor Puro de Cálculo YZE | Aceita |
| ADR-003 | Persistência Local em `localStorage` com Migração Retroativa de Esquema | Aceita |
| ADR-004 | Arquitetura de Navegação Principal em 5 Abas Funcionais | Aceita |
| ADR-005 | Compactação Ergonômica em Viewport Única (`100vh`) e Clique Direto no Rolador | Aceita |
| ADR-006 | Remoção de "Dados de Estresse" e Estresse Condicional ao Forçar Rolagem | Aceita |
| ADR-007 | Remoção de Pontos de Vontade (`PVo`) e Sistema de Invocação por Estresse + Sobrecarga | Aceita |
| ADR-008 | Catálogo Oficial e Criação Customizada de Especialidades e Dons | Aceita |
| ADR-009 | Organização da Aba Identidade em 4 Sub-abas Horizontais e Proteção Anti-Spoiler | Aceita |
| ADR-010 | Aba Equipamento com Loja Scrollável (1,5 Linhas), Orçamento Editável e Cards de Inventário | Aceita |

---

## ADR-001 — Stack SPA, Tipagem Strict e Estética Editorial (Anos 1930)
- **Contexto:** Construir uma ficha interativa responsiva para uso em mesa de RPG, sem dependência de backend ou banco externo nesta fase.
- **Decisão:** Adotar **Vite + React 18 + TypeScript (`strict: true`) + Tailwind CSS 3 + `lucide-react`**. Identidade visual inspirada em dossiês e impressos dos anos 1930:
  - Papel/creme: `#FAF8F3` (`parchment-50`), `#F7F5EE`, `#F5F2EA` (`parchment-100`).
  - Verde-escuro editorial: `#1D3126` / `#1B2E24` (`argus-900`).
  - Dourado/latão: `#E5C16C` / `#B98732` (`brass-500`).
  - Tipografia: `Newsreader` (serifada editorial para títulos e monogramas de itens), `Inter` (UI) e `JetBrains Mono` (números, frações, contadores e paradas de dados).
- **Consequências:** Zero latência de rede, build estático leve e alta legibilidade em mesa.
- **Arquivos:** [package.json](package.json), [tailwind.config.js](tailwind.config.js), [index.html](index.html), [src/index.css](src/index.css).

---

## ADR-002 — Configuração Global e Derivados Automáticos Fixos
- **Contexto:** O sistema precisa respeitar parâmetros ajustáveis pelo Mestre (orçamento de 14 pontos, escala de 2 a 5, teto de 6d6) e evitar que cliques acidentais alterem atributos base ou tetos derivados durante o jogo.
- **Decisão:**
  - Centralizar constantes da campanha em [src/config/campaignConfig.ts](src/config/campaignConfig.ts).
  - Isolar fórmulas determinísticas em [src/utils/yzeCalculations.ts](src/utils/yzeCalculations.ts).
  - Usar os 4 atributos **`FOR` (Força)**, **`AGI` (Agilidade)**, **`INT` (Intelecto)** e **`PRE` (Presença)** (migrando o termo inicial `RAZ` para `INT`).
  - Manter derivados automáticos **fixos (somente leitura)**, removendo botões manuais de bônus:
    - `Vida Máxima = Math.ceil((FOR + AGI) / 2) + 1`
    - `Estresse Máximo = 6` (`campaignConfig.MAX_STRESS_DEFAULT`)
    - `Sanidade Máxima = Math.max(4, 10 + (INT - 4))`
    - `Limite de Carga = FOR * 2`
- **Consequências:** Coerência matemática imediata e separação clara entre criação (`Atributos`) e sessão (`Ficha`).

---

## ADR-003 — Persistência Local e Migração Retroativa (`localStorage`)
- **Contexto:** Como novas abas e campos foram adicionados iterativamente, fichas já salvas no navegador do usuário não podem quebrar ao atualizar o app.
- **Decisão:** Persistir o objeto `CharacterSheetState` automaticamente via `useEffect` na chave `argus_yze_character_sheet_v1` e implementar saneamento/migração em `loadSheetFromStorage()`:
  - Migra `attributes.RAZ` / `keyAttribute: 'RAZ'` para `'INT'`.
  - Divide `identity.name` legado em `firstName` e `lastName`.
  - Normaliza textos `"PVo"` para `"Estresse"` em `talents` salvos anteriormente.
  - Preenche arrays e dicionários ausentes (`talents`, `customEquipment`, `inventory`, `armorRatings`) com fallbacks seguros e faz clamping de valores atuais.
- **Arquivos:** [src/utils/yzeCalculations.ts](src/utils/yzeCalculations.ts), [src/types/character.ts](src/types/character.ts).

---

## ADR-004 — Navegação Principal em 5 Abas
- **Contexto:** A ficha evoluiu de uma tela única de atributos para uma suíte completa de mesa, criação, talentos, suprimentos e dossiê.
- **Decisão:** Estruturar `NavTabId` em 5 abas principais no menu lateral ([src/components/Sidebar.tsx](src/components/Sidebar.tsx) e [src/data/mockSheetData.ts](src/data/mockSheetData.ts)):
  1. `ficha` (**Ficha**) — painel principal de uso em sessão (tela inicial padrão).
  2. `atributos` (**Atributos**) — distribuição dos 14 pts, radar de 4 eixos em vértices, escala (`Fraco` a `Extraordinário`) e seletor de `Atributo-Chave`.
  3. `especialidades` (**Especialidades e Dons**) — catálogo oficial + criação customizada + invocação.
  4. `equipamento` (**Equipamento**) — loja/catálogo e inventário com carga e orçamento.
  5. `identidade` (**Identidade**) — dossiê investigativo em 4 sub-abas horizontais.
- **Consequências:** Cada preocupação tem sua tela dedicada sem misturar criação de ficha com ações rápidas de combate/investigação.

---

## ADR-005 — Ergonomia de Mesa (`100vh`), Remoção de Dropdowns e Clique Direto no Rolador
- **Contexto:** Durante uma sessão de RPG, abrir dropdowns ou rolar a página inteira antes de cada teste atrasa o ritmo de jogo.
- **Decisão:**
  - Compactar cabeçalhos e paddings na aba `Ficha` ([src/components/FichaTab.tsx](src/components/FichaTab.tsx), [src/App.tsx](src/App.tsx)), removendo a barra de `Salvamento auto / Salvar ficha` (o salvamento automático continua silencioso).
  - Exibir na coluna esquerda: `Estado Atual / Em Jogo`, `Perícias Selecionadas` e uma grade 2 colunas com `Especialidades & Dons (Condensado)` e `Equipamento (Condensado)`.
  - Tornar clicáveis os 4 atributos no `Resumo Operacional` ([src/components/OperationalSummaryCard.tsx](src/components/OperationalSummaryCard.tsx)), as perícias investidas, o botão `Atacar` das armas, `Absorver` das armaduras e `Invocar` dos Dons.
  - Refatorar [src/components/DiceRollerPanel.tsx](src/components/DiceRollerPanel.tsx) para remover `<select>` manuais, exibir composição explícita (`Base: Xd6 + Equip: Yd6 + Mod: Z = Total d6`), adicionar ajuste rápido de Modificador (`-3` a `+3`) e alternador **`Modo Livre`** (`- 1d6 +`), com animação cinética e faces ilustradas em [src/components/DieFace.tsx](src/components/DieFace.tsx).

---

## ADR-006 — Remoção de "Dados de Estresse" e Estresse Condicional ao Forçar
- **Contexto:** Na versão inicial havia uma pool separada de "dados de estresse" que rolava a cada teste e aumentava automaticamente ao forçar. O usuário definiu a regra oficial da mesa para **Epifania**.
- **Decisão:** Remover completamente os "dados de estresse" do rolador e do card de Estresse. Ao clicar em **`Forçar Rolagem`**, re-rolam-se os dados diferentes de `6`, e `+1 Estresse` **só é adicionado** caso algum dado obtenha resultado `1` após forçar.
- **Arquivos:** [src/components/DiceRollerPanel.tsx](src/components/DiceRollerPanel.tsx), [src/components/CurrentStateBlock.tsx](src/components/CurrentStateBlock.tsx), [src/App.tsx](src/App.tsx).

---

## ADR-007 — Substituição de Pontos de Vontade (`PVo`) por Estresse + Sobrecarga em Sanidade
- **Contexto:** Originalmente os Dons usavam uma barra separada de `Vontade (PVo)` ganha ao forçar rolagens. Foi decidido unificar o custo paranormal com a espiral de risco psicológico do sistema.
- **Decisão:**
  - Remover `willpower`, `maxWillpower` e o 4º card do painel `Estado Atual / Em Jogo` (mantendo exatamente 3 cards: `Vida Atual`, `Estresse 0/6` e `Sanidade`).
  - Implementar faixas de alerta no card `Estresse`:
    - `0–3`: **Estável**
    - `4–5`: **Tenso** (`Próximo ao limite mental`)
    - `6`: **No Limite** (`Sobrecarga: novos Dons drenam Sanidade`)
  - Ao invocar qualquer Dom (`Invocar (+X Estresse)`), somar `X` ao Estresse atual; se ultrapassar `6`, travar Estresse em `6`, subtrair o excedente (`Y`) diretamente da `Sanidade` e exibir o alerta visual **`Sobrecarga Mental! -Y Sanidade e role na Tabela de Pânico`**.
  - Enviar automaticamente `Intelecto + Ocultismo` para o rolador com a flag `Rolagem de Dom` (`allowPush: false`), desabilitando `Forçar Rolagem`, e aplicar perda direta de `-1 Sanidade` caso saia algum resultado `1` (azar).
- **Arquivos:** [src/components/CurrentStateBlock.tsx](src/components/CurrentStateBlock.tsx), [src/components/FichaTab.tsx](src/components/FichaTab.tsx), [src/components/EspecialidadesTab.tsx](src/components/EspecialidadesTab.tsx), [src/components/DiceRollerPanel.tsx](src/components/DiceRollerPanel.tsx), [src/App.tsx](src/App.tsx).

---

## ADR-008 — Catálogo Oficial de Especialidades e Dons + Criação Personalizada
- **Contexto:** Jogadores precisam consultar e adicionar talentos do manual oficial ou criar capacidades customizadas rapidamente.
- **Decisão:** Criar catálogo estruturado em [src/data/specialtiesCatalog.ts](src/data/specialtiesCatalog.ts) com **23 Especialidades Comuns** (respeitando acúmulos como *Calejado* e *Resistente* até 3× e *Especialista em Armas* múltiplas vezes) e **15 Dons / Paranormal** agrupados em 5 Disciplinas Místicas (*Clarividência*, *Telecinese*, *Manipulação Mental*, *Piromancia*, *Necromancia e Sombras*), com custo em Estresse (`1 a 3 Estresse`, etc.).
- **Arquivos:** [src/data/specialtiesCatalog.ts](src/data/specialtiesCatalog.ts), [src/components/EspecialidadesTab.tsx](src/components/EspecialidadesTab.tsx).

---

## ADR-009 — Identidade em 4 Sub-abas Horizontais e Proteção Anti-Spoiler
- **Contexto:** Evitar rolagem longa na aba de dossiê narrativo e proteger segredos do personagem quando a ficha for exibida em mesa compartilhada.
- **Decisão:** Dividir [src/components/IdentidadeTab.tsx](src/components/IdentidadeTab.tsx) em 4 sub-abas horizontais:
  1. `Identificação` (retrato 1930 com upload redimensionado em `<canvas>` ou URL + filtro `Sépia 1930` / `Preto & Branco`, Nome, Sobrenome, Ocupação e Aparência).
  2. `Agência e Dom` (cartões clicáveis `Civil` vs `Agente` e switch `Portador de Dom`).
  3. `Traços` (`Orgulho` com checkbox de uso único na sessão, `Fraqueza`, `Segredo Sombrio` com botão `Revelar/Ocultar Spoiler` e `Grande Sonho`).
  4. `Conexões` (`Companheiro`, lista dinâmica de `Relacionamentos` e `Anotações Gerais`).

---

## ADR-010 — Aba Equipamento, Scroll Contido na Loja e Cards de Inventário
- **Contexto:** O catálogo de compras dos anos 1930 possui 20+ itens e poderia alongar demais a página; no inventário, itens sem foto precisam manter apelo visual editorial.
- **Decisão:**
  - Popular [src/data/equipmentCatalog.ts](src/data/equipmentCatalog.ts) com os **20 equipamentos oficiais** (Armas, Armaduras, Investigação e Sobrevivência).
  - Limitar a grade da sub-aba `Loja / Catálogo` em `h-[228px] max-h-[228px] overflow-y-auto` para exibir ~1,5 linhas visíveis e manter busca, filtros, `Detalhes do Item` e `+ Adicionar Novo Item` fixos na viewport.
  - Criar [src/components/ItemArtwork.tsx](src/components/ItemArtwork.tsx) com foto ou moldura `#1D3126`, círculos decorativos sutis, pílula superior de bônus/categoria e monograma dourado `#E5C16C` em serifada (ex.: `MP`, `RV`).
  - Implementar orçamento editável (`$gastos • $disponíveis`), venda com reembolso e alerta de sobrecarga quando `pesoAtual > FOR * 2`.
- **Arquivos:** [src/components/EquipamentoTab.tsx](src/components/EquipamentoTab.tsx), [src/components/ItemArtwork.tsx](src/components/ItemArtwork.tsx), [src/data/equipmentCatalog.ts](src/data/equipmentCatalog.ts).
