====================================================================
CONTEXTO DO PROJETO: CRIADOR DE FICHAS - AGÊNCIA / EXPRESSO ARGUS (ANOS 1930, YEAR ZERO ENGINE)

VISÃO GERAL DO PROJETO
Construir uma Single Page Application (SPA) em React (TypeScript + Tailwind CSS) para criação rápida, limpa e automatizada de fichas de personagens investigativos de baixa potência e alta letalidade nos anos 1930 (cenário Expresso / Agência Argus), usando a base do Year Zero Engine (YZE) com dados de 6 lados (d6) e foco em Experiência Humana vs. Exposição às Anomalias e Dons com risco/estresse, sem pools gigantes de mana.

O objetivo imediato deste prompt é gerar a aba principal de Atributos e Estado do Personagem, inspirada na clareza visual, nos cartões limpos com controles - e + e na hierarquia de painéis das referências visuais (layout em cartões bem espaçados, destaque lateral para resumo de combate/sobrevivência e visualização clara de distribuição de pontos).

CONFIGURAÇÕES GLOBAIS DA CAMPANHA (src/config/campaignConfig.ts)
Crie um arquivo src/config/campaignConfig.ts com parâmetros ajustáveis pelo Mestre:

SETTING_NAME: "Agência / Expresso Argus"

ERA: "Anos 1930"

DICE_MODE: "d6_pool"

MAX_DICE_POOL_CAP: 6 (teto sugerido de dados por teste para evitar inflação)

STARTING_ATTRIBUTE_POINTS: 14 (pontos iniciais para distribuir nos 4 atributos)

MIN_BASE_ATTRIBUTE: 2

MAX_BASE_ATTRIBUTE: 5

STRESS_PUSH_MODE: "stress_dice" (opções: "stress_dice" | "damage_stress" | "conditions")

MAX_STRESS_DEFAULT: 6 (limite padrão de Estresse antes de estado crítico / pânico)

MAX_SANITY_DEFAULT: 10 (limite padrão de Sanidade / Lucidez narrativa ou de ficha)

ATRIBUTOS, DERIVAÇÕES E FLUXO DE "MÁXIMO" VS. "ATUAL"

A. Atributos Primários (4 Atributos - Escala Padrão 2 a 5, Base 14 Pontos)

Força (Force): Potência física, carga e combate corpo a corpo.

Agilidade (Agility): Reflexos, mobilidade, furtividade e pontaria.

Astúcia (Wits): Percepção, investigação, raciocínio técnico e leitura do ambiente.

Presença (Empathy): Influência social, leitura de intenções, firmeza emocional e cuidados.

B. Valores Máximos / Derivados vs. Valores Atuais (Separação de UX)
Para evitar cliques acidentais entre "melhorar a ficha" e "registrar dano/estresse na cena":

Valores Máximos / Base (controlados por pontos de criação/evolução):

Vida Máxima: calculada a partir da base física (ex.: Math.ceil((Força + Agilidade) / 2) + 1, com ajuste fino opcional).

Estresse Máximo: limite de tensão suportada antes de colapso/pânico/quebra (ex.: MAX_STRESS_DEFAULT ou derivado de atributo mental/social, com ajuste claro).

Sanidade / Lucidez Máxima: medidor de estabilidade mental frente às anomalias (ex.: MAX_SANITY_DEFAULT ou derivado, com indicador visual de Exposição às Anomalias).

Valores Atuais (rastreamento em sessão - NÃO consomem pontos de criação):

Cada medidor atual (Vida Atual, Estresse Atual, Sanidade Atual) deve ter botões rápidos -1 e +1, exibição no formato Atual / Máx e alerta visual ao chegar ao limite (ex.: 0 de Vida ou limite máximo de Estresse/perda severa de Sanidade).

ARQUITETURA DA ABA PRINCIPAL DE ATRIBUTOS (UI/UX)

Inspirada na organização limpa das telas de referência (cartões com botões - e + em cada atributo, coluna lateral de resumo tático/combate e contador visível de pontos distribuídos), estruture a aba em dois blocos principais dentro da mesma tela:

Bloco 1 - Atributos Primários (- / +) e Resumo Lateral:

Grade dos 4 Atributos (Força, Agilidade, Astúcia, Presença): cada card mostra sigla, nome, descrição curta de 1 linha, valor numérico em destaque e botões - / + respeitando MIN_BASE_ATTRIBUTE e MAX_BASE_ATTRIBUTE e o saldo de STARTING_ATTRIBUTE_POINTS.

Gráfico / Indicador Visual de Perfil: um radar/pentágono ou barras compactas de perfil dos atributos (inspirado no visual da segunda imagem) com contador claro de Pontos Distribuídos / Restantes.

Card Lateral de Resumo Operacional (Anos 1930 / YZE): exibe em tempo real Limite de Carga, Teto de Dados (6d6), Modo de Push Ativo e Nível de Exposição às Anomalias (em leitura clara).

Bloco 2 - Estado Atual em Jogo (Vida, Estresse e Sanidade):

Separado visualmente do bloco de compra de atributos (com badge "Estado Atual - Não gasta pontos"), contendo três cards dedicados:

Vida Atual / Máx: controles -1 / +1, barra de progresso e indicador de estado (Saudável, Ferido, Crítico / Quebrado).

Estresse Atual / Máx: controles -1 / +1, indicação do efeito de d6 de estresse/risco ao forçar rolagens e alerta de limite.

Sanidade Atual / Máx: controles -1 / +1, barra de estabilidade e gancho visual para Exposição às Anomalias / Dons.

Incluir um botão discreto de "Resetar Estado Atual" (para nova cena/sessão) sem afetar os atributos base.

REQUISITOS TÉCNICOS E VISUAIS

Persistência: Salvar automaticamente no localStorage a cada alteração de atributo ou estado atual.

Tipagem: Criar src/types/character.ts com os tipos de atributos, valores máximos, valores atuais e configuração da campanha.

Estética: Visual limpo, tático e de fácil leitura em mesa, com fonte monoespaçada para números, contadores e frações (Atual / Máx) e estados visuais claros de alerta quando um limite é atingido.
====================================================================