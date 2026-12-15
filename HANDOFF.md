# Handoff Técnico — Ficha de Personagem Epifania (Agência / Expresso Argus)

Este documento reúne todo o contexto técnico, regras mecânicas vigentes, mapa de arquivos e instruções para continuidade imediata deste projeto em um novo chat sem perda de histórico.

---

## 1. Visão Geral & Stack Atual

- **Projeto:** SPA da ficha de personagem de **Epifania** (*Agência / Expresso Argus*, ambientado na década de 1930, baseado em Year Zero Engine com dados `d6`).
- **Diretório raiz:** `c:\Users\vitor\OneDrive\Documentos\rpg\epifania-sistema`
- **Stack:**
  - React `^18.3.1` + TypeScript `^5.6.3` (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`)
  - Vite `^6.0.3`
  - Tailwind CSS `^3.4.17`
  - `lucide-react` `^0.468.0`
- **Último status de verificação:** `npm run build` (`tsc -b && vite build`) passando com código `0` (`dist/index.html`, CSS e bundle JS gerados sem erros). Não há servidor rodando em background nem suíte de testes configurada ainda.
- **Idioma das respostas ao usuário:** Português do Brasil (obrigatório pelas regras globais do usuário).

---

## 2. Mapa Completo de Arquivos (`src/`)

| Arquivo | Responsabilidade |
| --- | --- |
| `src/App.tsx` | Estado raiz (`sheet: CharacterSheetState`), persistência em `localStorage`, handlers de atributos, estado atual, sobrecarga de Estresse/Sanidade, perícias, talentos, inventário e toast/alertas. |
| `src/main.tsx` / `src/index.css` | Ponto de entrada React, estilos base Tailwind e animação `@keyframes die-tumble` para rolagem de d6. |
| `src/config/campaignConfig.ts` | Constantes globais (`campaignConfig`), definições dos 4 atributos (`FOR`, `AGI`, `INT`, `PRE`), 5 níveis da escala (`Fraco` a `Extraordinário`) e 8 perícias (`SKILL_DEFINITIONS`). |
| `src/types/character.ts` | Interfaces TypeScript (`CharacterSheetState`, `CharacterIdentity`, `AcquiredTalent`, `CatalogTalent`, `EquipmentItem`, `InventoryEntry`, `RollRequest`, `NavTabId`). |
| `src/utils/yzeCalculations.ts` | Fórmulas de derivados (`calculateDerivedMaximums`), status de Vida/Estresse/Sanidade/Exposição Anômala, parsers de arma/armadura, resumos curtos (`getShortTalentSummary`) e `loadSheetFromStorage` / `saveSheetToStorage`. |
| `src/data/mockSheetData.ts` | Definição dos 5 itens de navegação principal (`NAV_ITEMS`: `ficha`, `atributos`, `especialidades`, `equipamento`, `identidade`). |
| `src/data/specialtiesCatalog.ts` | Catálogo oficial com **23 Especialidades Comuns** e **15 Dons Paranormais** (5 Disciplinas Místicas) com custo em **Estresse**. |
| `src/data/equipmentCatalog.ts` | Catálogo oficial com **20 Equipamentos dos anos 1930** (`Armas`, `Armaduras`, `Investigação e Sobrevivência`). |
| `src/components/TopNavbar.tsx` | Barra superior compacta com identidade `Agência / Expresso Argus`, teto (`Máx. 6d6`), orçamento de atributos (`X/14 pts`) e badge da campanha. |
| `src/components/Sidebar.tsx` | Card do agente (foto com filtro de época, nome, vínculo Civil/Agente, badge Portador de Dom), menu das 5 abas com badges e barra de pontos de atributos. |
| `src/components/FichaTab.tsx` | Aba principal de mesa (`100vh`): banner de Sobrecarga Mental, `CurrentStateBlock`, `Perícias Selecionadas`, grade 2 colunas com `Especialidades & Dons (Condensado)` e `Equipamento (Condensado)`, mais coluna direita com `OperationalSummaryCard` e `DiceRollerPanel`. |
| `src/components/CurrentStateBlock.tsx` | Grid de 3 cards (`Vida Atual`, `Estresse 0/6`, `Sanidade`) com botões `-1` / `+1`, barras e alertas de limite/sobrecarga. |
| `src/components/OperationalSummaryCard.tsx` | Card escuro `#1B2E24` no topo direito da `Ficha` com grade clicável `FOR / AGI / INT / PRE` + `Exposição às Anomalias`. |
| `src/components/DiceRollerPanel.tsx` | Módulo `Rolar dados` sem dropdowns: preenchido por clique direto na ficha (`Base + Equip + Mod [-3..+3]`), alternador `Modo Livre` (`- 1d6 +`), animação, `Forçar Rolagem` e `+1 Orgulho`. |
| `src/components/DieFace.tsx` | Componente compartilhado de face ilustrada de dado d6 (número em destaque no topo/centro + matriz 3×3 de pips; destaque visual para `6` e `1`). |
| `src/components/AtributosTab.tsx` | Aba de criação: `PrimaryAttributesBlock`, seletor de `Atributo-Chave` e guia `Escala de Atributos` (`1 — Fraco` a `5 — Extraordinário`). |
| `src/components/PrimaryAttributesBlock.tsx` / `AttributeRadar.tsx` | Gráfico losango de 4 eixos com cards minimalistas nos vértices (`-` / `+` de 2 a 5, orçamento de 14 pts) e derivados fixos somente leitura (`Vida Máxima`, `Estresse Máx.`, `Sanidade Máx.`, `Pool Base`). |
| `src/components/EspecialidadesTab.tsx` | Lista adquirida + invocação de Dons (`Invocar (+X Estresse)`) + modal com catálogo filtrável (`Todos`, `Especialidades`, `Dons / Paranormal`), busca e criação personalizada. |
| `src/components/EquipamentoTab.tsx` / `ItemArtwork.tsx` | Cabeçalho `Equipamento e Suprimentos` com cards de Carga (`FOR × 2`) e Orçamento editável; sub-abas `Loja / Catálogo` (grid scrollável `h-[228px]` com ~1,5 linhas visíveis, `Detalhes do Item` e `+ Adicionar Novo Item`) e `Inventário` (cards `#1D3126` com dourado `#E5C16C`). |
| `src/components/IdentidadeTab.tsx` | 4 sub-abas horizontais (`Identificação`, `Agência e Dom`, `Traços`, `Conexões`) com foto sépia/P&B, vínculo Civil/Agente, toggle `Portador de Dom`, `Orgulho`, `Fraqueza`, `Segredo Sombrio` anti-spoiler, `Grande Sonho`, `Companheiro`, `Relacionamentos` e `Anotações`. |

---

## 3. Regras Mecânicas Vigentes (NÃO Regredir)

Ao implementar novas features no próximo chat, **preserve estritamente** as decisões abaixo (já refinadas pelo usuário):

1. **Sem Pontos de Vontade (`PVo`):** PVo foi **completamente removido**. Não reintroduzir `willpower`, `maxWillpower` nem o 4º card no `Estado Atual`.
2. **Sem "Dados de Estresse":** O jogador **não** rola dados extras amarelos de estresse nem ganha estresse garantido ao forçar.
   - Ao clicar em **`Forçar Rolagem`**, re-rolam-se dados diferentes de `6`, e `+1 Estresse` **só é adicionado se sair algum resultado `1`**.
3. **Estresse (0 a 6) e Sobrecarga em Dons:**
   - `0–3`: `Estável`
   - `4–5`: `Tenso` (`Próximo ao limite mental`)
   - `6`: `No Limite` (`Sobrecarga: novos Dons drenam Sanidade`)
   - Invocar Dom (`Invocar (+X Estresse)`) soma `X` ao Estresse. Se `Estresse + X > 6`, trava Estresse em `6`, subtrai o excedente (`Y`) da `Sanidade` e exibe o aviso **`Sobrecarga Mental! -Y Sanidade e role na Tabela de Pânico`**.
   - A rolagem de Dom (`Intelecto + Ocultismo`) tem flag `Rolagem de Dom`: **não permite forçar** e, se sair algum `1`, subtrai **-1 Sanidade** diretamente.
4. **Derivados Automáticos Fixos:** Não adicionar botões `+ / -` nos valores máximos derivados (`Vida Máxima`, `Estresse Máx.`, `Sanidade Máx.`, `Pool Base`).
5. **Rolador sem Dropdowns e Criação Rápida Removida:** O módulo `Rolar dados` deve continuar sendo alimentado por clique direto na ficha + Modificador `-3..+3` + `Modo Livre`. Não reintroduzir botão `Criação rápida` na navbar.
6. **Densidade `100vh`:** Manter `Ficha de Mesa` e `Loja / Catálogo` (`h-[228px]`) compactos sem causar scroll na página inteira em viewports desktop padrão.

---

## 4. Persistência & Migração (`localStorage`)

- **Chave:** `argus_yze_character_sheet_v1`
- **Estado padrão inicial (`createInitialSheetState`):**
  - Agente: `Clara Vance` (`Agente da Agência Argus`, `hasGift: false`)
  - Atributos: `FOR 3, AGI 3, INT 4, PRE 3` (13/14 usados, `keyAttribute: 'INT'`)
  - Perícias investidas iniciais: `Observação 2`, `Pontaria 2`, `Persuasão 1`, `Ocultismo & Arquivos 1`
  - Especialidade inicial: `Inquisitivo`
  - Inventário inicial: `Revólver .38 Colt / S&W` ($120), `Sobretudo de Couro Reforçado` ($110, Armadura 2), `Ração de Viagem 1 dia` ($10)
  - Orçamento inicial: `$240 gastos • $760 disponíveis`

---

## 5. Comandos Úteis & Prompt Sugerido para o Próximo Chat

### Comandos
```powershell
npm run dev     # Servidor de desenvolvimento local (Vite)
npm run build   # Verificação estrita TypeScript (tsc -b) + build de produção
```

### Prompt pronto para iniciar o próximo chat
> Leia `CONTEXT.md`, `ADR.md`, `PLANNING.md` e `HANDOFF.md` na raiz do projeto para absorver o contexto completo, as regras mecânicas vigentes (sem PVo, sem dados de estresse, invocação de Dons por Estresse/Sanidade e layout 100vh) e execute a próxima fase do `PLANNING.md`: **[informar aqui a Fase ou tarefa desejada, ex.: Fase 7 — Tabela de Pânico, Ferimentos Críticos e Bônus Passivos]**.
