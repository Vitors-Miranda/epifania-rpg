# Planning Passo a Passo — Ficha de Personagem Epifania (Agência / Expresso Argus)

Documento de planejamento contendo as **etapas já entregues (Fases 1 a 6)** e o **roteiro passo a passo das próximas fases (Fases 7 a 10)** para evolução contínua do sistema.

---

## Parte 1 — Histórico de Fases Concluídas (Estado Atual)

### Fase 1 — Setup & Fundação do Sistema YZE (Concluída)
- [x] Inicialização do projeto Vite + React 18 + TypeScript strict + Tailwind CSS 3 (`package.json`, `tailwind.config.js`, `tsconfig.app.json`).
- [x] Definição de parâmetros da campanha em `src/config/campaignConfig.ts` (14 pontos iniciais, escala 2–5, teto 6d6, cenário Agência / Expresso Argus anos 1930).
- [x] Criação da tipagem base em `src/types/character.ts` e motor de cálculos + persistência `localStorage` em `src/utils/yzeCalculations.ts`.

### Fase 2 — Reorganização em Abas: Ficha, Atributos e Identidade (Concluída)
- [x] Separação entre tela de sessão (`FichaTab.tsx`), criação de atributos (`AtributosTab.tsx` com `PrimaryAttributesBlock.tsx` + `AttributeRadar.tsx` em vértices + escala `Fraco` a `Extraordinário` + `Atributo-Chave`) e dossiê (`IdentidadeTab.tsx` em 4 sub-abas horizontais).
- [x] Compactação de `Ficha de Mesa` para viewport única e adição do rolador YZE com faces ilustradas (`DieFace.tsx`).

### Fase 3 — Remoção de Dados de Estresse (Concluída)
- [x] Remoção de dados extras de estresse do rolador; Estresse só é incrementado (`+1`) quando o jogador força uma rolagem e obtém resultado `1`.

### Fase 4 — Especialidades e Dons (Concluída)
- [x] Catálogo completo com 23 Especialidades Comuns e 15 Dons Paranormais (`specialtiesCatalog.ts`).
- [x] Modal com filtro rápido (`Todos`, `Especialidades`, `Dons / Paranormal`), busca textual e formulário de criação personalizada (`EspecialidadesTab.tsx`).

### Fase 5 — Equipamento e Suprimentos (Concluída)
- [x] Catálogo oficial com 20 itens dos anos 1930 (`equipmentCatalog.ts`), sub-abas `Loja / Catálogo` (lista com scroll interno de ~1,5 linhas + `Detalhes do Item` + `+ Adicionar Novo Item`) e `Inventário` (`ItemArtwork.tsx` em `#1D3126` com dourado `#E5C16C`).
- [x] Controle automático de carga (`FOR * 2`), orçamento editável e venda com estorno.

### Fase 6 — Ergonomia 100vh, Clique Direto e Regra Estresse + Sanidade (Concluída)
- [x] Blocos condensados `Especialidades & Dons` e `Equipamento` integrados na aba `Ficha` (`Atacar`, `Absorver`, `Invocar`, contadores rápidos).
- [x] Remoção de dropdowns no `DiceRollerPanel.tsx`, com preenchimento automático por clique direto (`Base + Equip + Mod [-3..+3]`) e alternador `Modo Livre`.
- [x] Remoção completa de `PVo`, inclusão das faixas de alerta no card `Estresse` (`0–3 Estável`, `4–5 Tenso`, `6 No Limite`) e implementação da sobrecarga (`Estresse > 6` drena `Sanidade` e dispara alerta de Tabela de Pânico) + perda direta de `-1 Sanidade` ao tirar `1` na `Rolagem de Dom`.

---

## Parte 2 — Roteiro Passo a Passo das Próximas Etapas

### Fase 7 — Tabela de Pânico, Ferimentos Críticos & Automação de Bônus Passivos
**Objetivo:** Transformar os alertas narrativos atuais em mecânicas interativas automatizadas em mesa.

1. **Passo 7.1 — Tabela de Pânico Interativa:**
   - Criar `src/data/panicTable.ts` com os resultados oficiais de pânico (d6 ou d6 + Estresse atual).
   - Criar modal/drawer `PanicTableModal.tsx` acionado automaticamente por um botão **"Rolar na Tabela de Pânico"** dentro do banner vermelho `"Sobrecarga Mental! -Y Sanidade e role na Tabela de Pânico"` e no card de `Estresse` quando em `6`.
   - Exibir o efeito aplicado e registrar condição temporária ativa na cena.

2. **Passo 7.2 — Automação de Bônus Passivos de Especialidades e Armaduras:**
   - Atualizar `calculateDerivedMaximums()` e cálculos de carga em `EquipamentoTab.tsx` para considerar especialidades adquiridas:
     - `Resistente`: `+1 Vida Máxima` por ocorrência (até 3×).
     - `Calejado`: `+1 Estresse Máximo` (ou `Determinação` se separada) por ocorrência (até 3×) — validar antes com o usuário se Estresse segue travado em 6 e `Calejado` afeta outro medidor.
     - `Mula de Carga`: `+2` no limite de carga (`FOR * 2 + 2`).
     - `Colete Balístico Experimental da Argus`: aplicar `-1` automático em testes de `Agilidade` / `Furtividade` quando estiver no inventário/equipado.
   - Atualizar `DiceRollerPanel.tsx` para permitir **2 forçamentos (`maxPushes = 2`)** quando o personagem possuir a especialidade correspondente ao atributo da rolagem (`Garra Verdadeira` para `FOR`, `Imprudente` para `AGI`, `Inquisitivo` para `INT`, `Compaixão` para `PRE`).
   - Aplicar automaticamente bônus de ferramentas (`Maleta Médica +2`, `Câmera +1`, `Kit de Arrombamento +1`, `Grimório +1`) quando a perícia correspondente for clicada ou via toggle `"Equipado / Em Uso"`.

3. **Passo 7.3 — Ferimentos Críticos e Condições Persistentes:**
   - Criar seção/modal discreto de **Condições & Ferimentos Críticos** em `CurrentStateBlock.tsx` quando `Vida Atual === 0` (com botão para rolar ferimento crítico e marcar especialidades `Sortudo`, `Assassino`, `Curandeiro`, `Segundo Fôlego`).

---

### Fase 8 — Experiência (XP), Evolução Pós-Criação & Múltiplas Fichas
**Objetivo:** Suportar progressão entre sessões e gerenciamento de múltiplos investigadores na mesma máquina.

1. **Passo 8.1 — Rastreador de XP (Experiência):**
   - Adicionar `xp: number` em `CharacterSheetState` e controles rápidos de ganho/gasto na aba `Ficha` ou `Identidade`.
   - Conectar gatilhos de XP aos traços já existentes em `IdentidadeTab.tsx` (`Fraqueza` interpretada, risco ao `Companheiro`, progresso no `Grande Sonho`).

2. **Passo 8.2 — Modo Pós-Criação vs. Criação Inicial:**
   - Adicionar toggle `Modo Criação (14 pts)` vs `Modo Campanha (Evolução por XP)` na aba `Atributos` e `Perícias`.
   - Permitir aumentar perícias/especialidades gastando XP acumulado sem violar o orçamento inicial de 14 pontos de atributos.

3. **Passo 8.3 — Gerenciador de Múltiplos Personagens:**
   - Migrar a chave única `argus_yze_character_sheet_v1` para uma coleção `argus_yze_roster_v1` + `activeCharacterId` (mantendo migração transparente da ficha existente).
   - Adicionar seletor de agente no topo da `Sidebar.tsx` para alternar, duplicar ou criar novos investigadores/NPCs.

---

### Fase 9 — Exportação, Impressão Editorial & Lista Pública (Sem Spoilers)
**Objetivo:** Permitir backup portátil, uso impresso em mesa presencial e compartilhamento seguro entre jogadores.

1. **Passo 9.1 — Exportar / Importar JSON:**
   - Adicionar botões discretos em `Identidade` ou `Sidebar` para baixar a ficha em `.json` e importar uma ficha salva com validação de schema.

2. **Passo 9.2 — Layout de Impressão A4 (`@media print`):**
   - Criar folha de estilos de impressão limpa (ocultando rolador interativo e barra lateral, organizando atributos, perícias, dons, inventário e dossiê em 1–2 páginas A4).

3. **Passo 9.3 — Modo Mesa Pública (Proteção de Spoiler):**
   - Garantir modo somente-leitura opcional para exibir a ficha na tela compartilhada mantendo `Segredo Sombrio` bloqueado quando `darkSecretHidden === true`.

---

### Fase 10 — Testes Automatizados & Qualidade Contínua
**Objetivo:** Blindar regras matemáticas e fluxos críticos contra regressões.

1. **Passo 10.1 — Configurar Vitest + Testing Library:**
   - Instalar `vitest`, `@testing-library/react`, `@testing-library/jest-dom` e `jsdom`.
   - Adicionar script `"test": "vitest run"` no `package.json`.

2. **Passo 10.2 — Suíte de Testes Unitários (`yzeCalculations.ts`):**
   - Testar `calculateDerivedMaximums`, `getStressStatus` (`0–3`, `4–5`, `6`), `loadSheetFromStorage` (migração de `RAZ -> INT`, `name -> firstName/lastName`, remoção de `PVo`), cálculo de peso e sobrecarga.

3. **Passo 10.3 — Testes de Integração de UI:**
   - Testar invocação de Dom com sobrecarga (`Estresse 5 + Potência 3 => Estresse 6 e -2 Sanidade` + exibição do alerta).
   - Testar compra/venda de equipamentos atualizando saldo e carga.
   - Testar `Forçar Rolagem` adicionando Estresse apenas ao tirar `1`..
