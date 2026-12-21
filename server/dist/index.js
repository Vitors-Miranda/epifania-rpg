import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { CampaignRole, PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT) || 3001;
app.use(cors());
app.use(express.json({ limit: '15mb' }));
// ============================================================================
// SSE BROADCASTER PARA SINCRONIZAÇÃO EM TEMPO REAL POR CAMPANHA
// ============================================================================
const campaignStreams = new Map();
function broadcastCampaignEvent(campaignId, event, data) {
    const clients = campaignStreams.get(campaignId);
    if (!clients || clients.size === 0)
        return;
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of clients) {
        try {
            client.write(payload);
        }
        catch {
            clients.delete(client);
        }
    }
}
function getSessionId(req) {
    const headerVal = req.header('x-session-id');
    if (typeof headerVal === 'string' && headerVal.trim()) {
        return headerVal.trim();
    }
    const queryVal = req.query.sessionId;
    if (typeof queryVal === 'string' && queryVal.trim()) {
        return queryVal.trim();
    }
    return null;
}
function getCampaignIdHeader(req) {
    const headerVal = req.header('x-campaign-id');
    return typeof headerVal === 'string' && headerVal.trim() ? headerVal.trim() : null;
}
const DEFAULT_TACTICAL_MAP_JSON = {
    background: null,
    camera: { x: 80, y: 60, zoom: 0.75 },
    grid: {
        visible: true,
        snapToGrid: true,
        cellSize: 64,
        opacity: 0.35,
        color: 'light',
        metersPerCell: 1.5,
    },
    tokens: [],
    selectedTokenId: null,
    textAnnotations: [],
    selectedTextId: null,
    textToolConfig: {
        fontSize: 18,
        color: '#fef3c7',
        backgroundColor: 'rgba(9, 9, 11, 0.78)',
        align: 'left',
    },
    freehandStrokes: [],
    drawConfig: {
        color: '#f59e0b',
        width: 6,
        eraser: false,
        layerOrder: 'below_tokens',
    },
    fog: {
        baseState: 'clear',
        brushMode: 'hide',
        brushRadius: 72,
        strokes: [],
    },
};
const CAMPAIGN_INCLUDE = {
    members: {
        orderBy: [{ role: 'asc' }, { slotIndex: 'asc' }],
        include: {
            character: {
                select: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    archetype: true,
                    portraitUrl: true,
                    portraitFilter: true,
                },
            },
        },
    },
};
function formatCampaignResponse(campaign, sessionId) {
    const members = campaign.members.map((m) => ({
        id: m.id,
        campaignId: m.campaignId,
        sessionId: m.sessionId,
        displayName: m.displayName,
        role: m.role,
        slotIndex: m.slotIndex,
        isReady: m.isReady,
        characterId: m.characterId,
        character: m.character
            ? {
                id: m.character.id,
                firstName: m.character.firstName,
                lastName: m.character.lastName,
                archetype: m.character.archetype,
                portraitUrl: m.character.portraitUrl,
                portraitFilter: m.character.portraitFilter === 'bw' ? 'bw' : 'sepia',
            }
            : null,
    }));
    const currentMember = sessionId
        ? members.find((m) => m.sessionId === sessionId) ?? null
        : null;
    return {
        id: campaign.id,
        name: campaign.name,
        code: campaign.code,
        status: campaign.status,
        createdAt: campaign.createdAt.toISOString(),
        updatedAt: campaign.updatedAt.toISOString(),
        members,
        currentMember,
        masterCount: members.filter((m) => m.role === 'MASTER').length,
        playerCount: members.filter((m) => m.role === 'PLAYER').length,
    };
}
function generateCampaignCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 4; i++) {
        suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return `ARG-${suffix}`;
}
const CHARACTER_INCLUDE = {
    skills: true,
    items: { include: { item: true } },
    abilities: { include: { ability: true } },
};
function formatCatalogItemResponse(item) {
    return {
        id: item.id,
        name: item.name,
        category: item.category,
        price: item.price,
        weight: item.weight,
        description: item.description,
        summary: item.summary,
        stats: {
            bonus: item.bonus ?? undefined,
            damage: item.damage ?? undefined,
            range: item.range ?? undefined,
            armor: item.armor ?? undefined,
        },
        imageUrl: item.imageUrl ?? undefined,
        isCustom: item.isCustom,
    };
}
function formatCharacterResponse(char) {
    const skillsMap = {};
    for (const s of char.skills) {
        skillsMap[s.skillId] = s.level;
    }
    const armorRatings = {};
    const customEquipmentMap = new Map();
    const inventory = char.items.map((entry) => {
        if (entry.currentArmorRating !== null && entry.currentArmorRating !== undefined) {
            armorRatings[entry.itemId] = entry.currentArmorRating;
        }
        if (entry.item.isCustom && !customEquipmentMap.has(entry.item.id)) {
            customEquipmentMap.set(entry.item.id, formatCatalogItemResponse(entry.item));
        }
        return {
            itemId: entry.itemId,
            quantity: entry.quantity,
        };
    });
    const talents = char.abilities.map((entry) => ({
        instanceId: entry.id,
        catalogId: entry.abilityId,
        name: entry.ability.name,
        category: entry.ability.category,
        discipline: entry.ability.discipline ?? undefined,
        costLabel: entry.ability.costLabel ?? undefined,
        minCost: entry.ability.minCost,
        maxCost: entry.ability.maxCost,
        selectedPotency: entry.selectedPotency,
        description: entry.ability.description,
        isCustom: entry.ability.isCustom,
    }));
    return {
        id: char.id,
        identity: {
            firstName: char.firstName,
            lastName: char.lastName,
            archetype: char.archetype,
            appearance: char.appearance,
            portraitUrl: char.portraitUrl,
            portraitFilter: char.portraitFilter === 'bw' ? 'bw' : 'sepia',
            pride: char.pride,
            prideUsedInSession: char.prideUsedInSession,
            flaw: char.flaw,
            darkSecret: char.darkSecret,
            darkSecretHidden: char.darkSecretHidden,
            bigDream: char.bigDream,
            notes: char.notes,
        },
        attributes: {
            FOR: char.attrFor,
            AGI: char.attrAgi,
            INT: char.attrInt,
            PRE: char.attrPre,
        },
        keyAttribute: char.keyAttribute,
        skills: skillsMap,
        talents,
        customEquipment: Array.from(customEquipmentMap.values()),
        inventory,
        armorRatings,
        moneyBalance: char.moneyBalance,
        moneySpent: char.moneySpent,
        current: {
            health: char.currentHealth,
            stress: char.currentStress,
            sanity: char.currentSanity,
        },
        ownerSessionId: char.ownerSessionId ?? null,
        lastSavedAt: char.updatedAt.toISOString(),
    };
}
app.get('/api/health', async (_req, res) => {
    try {
        await prisma.$queryRaw `SELECT 1`;
        res.json({ ok: true, database: 'connected' });
    }
    catch (error) {
        res.status(500).json({ ok: false, error: String(error) });
    }
});
// Catálogos (itens e habilidades pré-populados + customizados)
app.get('/api/catalog', async (_req, res) => {
    try {
        const [items, abilities] = await Promise.all([
            prisma.catalogItem.findMany({ orderBy: [{ isCustom: 'asc' }, { name: 'asc' }] }),
            prisma.catalogAbility.findMany({ orderBy: [{ isCustom: 'asc' }, { name: 'asc' }] }),
        ]);
        res.json({
            items: items.map(formatCatalogItemResponse),
            abilities: abilities.map((ab) => ({
                id: ab.id,
                name: ab.name,
                category: ab.category,
                discipline: ab.discipline ?? undefined,
                costLabel: ab.costLabel ?? undefined,
                minCost: ab.minCost,
                maxCost: ab.maxCost,
                maxStacks: ab.maxStacks,
                description: ab.description,
                isCustom: ab.isCustom,
            })),
        });
    }
    catch (error) {
        console.error('Erro ao buscar catálogo:', error);
        res.status(500).json({ error: 'Falha ao carregar catálogo do banco.' });
    }
});
app.post('/api/catalog/items', async (req, res) => {
    try {
        const body = req.body;
        const id = body.id || `custom-eq-${Date.now()}`;
        const created = await prisma.catalogItem.create({
            data: {
                id,
                name: String(body.name || 'Item Personalizado'),
                category: String(body.category || 'Investigação e Sobrevivência'),
                price: Math.max(0, Math.round(Number(body.price) || 0)),
                weight: Math.max(0, Number(body.weight) || 0),
                description: String(body.description || ''),
                summary: String(body.summary || body.category || ''),
                bonus: body.stats?.bonus ?? null,
                damage: body.stats?.damage ?? null,
                range: body.stats?.range ?? null,
                armor: body.stats?.armor ?? null,
                imageUrl: body.imageUrl ?? null,
                isCustom: true,
            },
        });
        res.status(201).json(formatCatalogItemResponse(created));
    }
    catch (error) {
        console.error('Erro ao criar item:', error);
        res.status(500).json({ error: 'Falha ao criar item no catálogo.' });
    }
});
app.post('/api/catalog/abilities', async (req, res) => {
    try {
        const body = req.body;
        const id = body.id || `custom-ab-${Date.now()}`;
        const created = await prisma.catalogAbility.create({
            data: {
                id,
                name: String(body.name || 'Habilidade Personalizada'),
                category: body.category === 'dom' ? 'dom' : 'especialidade',
                discipline: body.discipline ?? null,
                costLabel: body.costLabel ?? null,
                minCost: Number(body.minCost) || 0,
                maxCost: Number(body.maxCost) || 0,
                maxStacks: Number(body.maxStacks) || 1,
                description: String(body.description || ''),
                isCustom: true,
            },
        });
        res.status(201).json({
            id: created.id,
            name: created.name,
            category: created.category,
            discipline: created.discipline ?? undefined,
            costLabel: created.costLabel ?? undefined,
            minCost: created.minCost,
            maxCost: created.maxCost,
            maxStacks: created.maxStacks,
            description: created.description,
            isCustom: created.isCustom,
        });
    }
    catch (error) {
        console.error('Erro ao criar habilidade:', error);
        res.status(500).json({ error: 'Falha ao criar habilidade no catálogo.' });
    }
});
// Listagem de personagens para o Hub de Seleção (respeitando papel na campanha)
app.get('/api/characters', async (req, res) => {
    try {
        const campaignId = typeof req.query.campaignId === 'string' && req.query.campaignId.trim()
            ? req.query.campaignId.trim()
            : null;
        const sessionId = getSessionId(req);
        if (campaignId) {
            const members = await prisma.campaignMember.findMany({
                where: { campaignId },
            });
            const requester = sessionId
                ? members.find((m) => m.sessionId === sessionId)
                : undefined;
            if (requester?.role === CampaignRole.MASTER) {
                // Mestre enxerga todos os investigadores da campanha (vinculados aos jogadores) + investigadores livres
                const linkedIds = members
                    .map((m) => m.characterId)
                    .filter((id) => Boolean(id));
                const chars = await prisma.character.findMany({
                    where: linkedIds.length > 0
                        ? {
                            OR: [
                                { id: { in: linkedIds } },
                                { ownerSessionId: sessionId },
                                { ownerSessionId: null },
                            ],
                        }
                        : undefined,
                    include: CHARACTER_INCLUDE,
                    orderBy: { updatedAt: 'desc' },
                });
                res.json(chars.map(formatCharacterResponse));
                return;
            }
            if (requester?.role === CampaignRole.PLAYER && sessionId) {
                const chars = await prisma.character.findMany({
                    where: {
                        OR: [
                            ...(requester.characterId ? [{ id: requester.characterId }] : []),
                            { ownerSessionId: sessionId },
                            { ownerSessionId: null },
                        ],
                    },
                    include: CHARACTER_INCLUDE,
                    orderBy: { updatedAt: 'desc' },
                });
                res.json(chars.map(formatCharacterResponse));
                return;
            }
        }
        const chars = await prisma.character.findMany({
            include: CHARACTER_INCLUDE,
            orderBy: { updatedAt: 'desc' },
        });
        res.json(chars.map(formatCharacterResponse));
    }
    catch (error) {
        console.error('Erro ao listar personagens:', error);
        res.status(500).json({ error: 'Falha ao listar personagens.' });
    }
});
app.get('/api/characters/:id', async (req, res) => {
    try {
        const char = await prisma.character.findUnique({
            where: { id: req.params.id },
            include: CHARACTER_INCLUDE,
        });
        if (!char) {
            res.status(404).json({ error: 'Investigador não encontrado.' });
            return;
        }
        res.json(formatCharacterResponse(char));
    }
    catch (error) {
        console.error('Erro ao buscar personagem:', error);
        res.status(500).json({ error: 'Falha ao buscar investigador.' });
    }
});
function computeDerivedCaps(attrs) {
    const maxHealth = Math.max(1, Math.ceil((attrs.FOR + attrs.AGI) / 2) + 1);
    const maxSanity = Math.max(4, 10 + (attrs.INT - 4));
    return { maxHealth, maxSanity };
}
function validateSheetRules(payload) {
    const { FOR, AGI, INT, PRE } = payload.attributes;
    const totalAttr = FOR + AGI + INT + PRE;
    if (totalAttr > 14) {
        return `Total de atributos (${totalAttr}) excede o limite de 14 pontos.`;
    }
    const totalSkills = Object.values(payload.skills || {}).reduce((sum, v) => sum + (Number(v) || 0), 0);
    if (totalSkills > 10) {
        return `Total de perícias (${totalSkills}) excede o limite de 10 pontos.`;
    }
    const maxTalents = Math.floor((INT + PRE) / 2);
    if ((payload.talents || []).length > maxTalents) {
        return `Total de Especialidades e Dons (${payload.talents.length}) excede o limite (${maxTalents}).`;
    }
    return null;
}
app.post('/api/characters', async (req, res) => {
    try {
        const payload = req.body;
        const sessionId = getSessionId(req);
        const validationError = validateSheetRules(payload);
        if (validationError) {
            res.status(400).json({ error: validationError });
            return;
        }
        const { maxHealth, maxSanity } = computeDerivedCaps(payload.attributes);
        const created = await prisma.$transaction(async (tx) => {
            // Garante que habilidades personalizadas existam em catalog_abilities
            const abilityEntries = [];
            for (const t of payload.talents || []) {
                let abilityId = t.catalogId;
                if (!abilityId) {
                    abilityId = `custom-ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    await tx.catalogAbility.create({
                        data: {
                            id: abilityId,
                            name: t.name,
                            category: t.category === 'dom' ? 'dom' : 'especialidade',
                            discipline: t.discipline ?? null,
                            costLabel: t.costLabel ?? null,
                            minCost: t.minCost ?? 0,
                            maxCost: t.maxCost ?? 0,
                            maxStacks: 1,
                            description: t.description,
                            isCustom: true,
                        },
                    });
                }
                abilityEntries.push({
                    abilityId,
                    selectedPotency: t.selectedPotency ?? t.minCost ?? 0,
                });
            }
            const skillEntries = Object.entries(payload.skills || {})
                .filter(([, level]) => Number(level) > 0)
                .map(([skillId, level]) => ({ skillId, level: Number(level) }));
            const itemEntries = (payload.inventory || [])
                .filter((entry) => entry.quantity > 0)
                .map((entry) => ({
                itemId: entry.itemId,
                quantity: entry.quantity,
                currentArmorRating: payload.armorRatings?.[entry.itemId] !== undefined
                    ? payload.armorRatings[entry.itemId]
                    : null,
            }));
            return tx.character.create({
                data: {
                    firstName: payload.identity.firstName || 'Novo',
                    lastName: payload.identity.lastName || 'Investigador',
                    archetype: payload.identity.archetype || 'Investigador de Campo',
                    appearance: payload.identity.appearance || '',
                    portraitUrl: payload.identity.portraitUrl || '',
                    portraitFilter: payload.identity.portraitFilter || 'sepia',
                    keyAttribute: payload.keyAttribute || 'INT',
                    attrFor: payload.attributes.FOR,
                    attrAgi: payload.attributes.AGI,
                    attrInt: payload.attributes.INT,
                    attrPre: payload.attributes.PRE,
                    currentHealth: Math.min(maxHealth, payload.current?.health ?? maxHealth),
                    maxHealth,
                    currentStress: Math.min(6, Math.max(0, payload.current?.stress ?? 0)),
                    currentSanity: Math.min(maxSanity, payload.current?.sanity ?? maxSanity),
                    maxSanity,
                    moneyBalance: payload.moneyBalance ?? 1000,
                    moneySpent: payload.moneySpent ?? 0,
                    notes: payload.identity.notes || '',
                    pride: payload.identity.pride || '',
                    prideUsedInSession: Boolean(payload.identity.prideUsedInSession),
                    flaw: payload.identity.flaw || '',
                    darkSecret: payload.identity.darkSecret || '',
                    darkSecretHidden: payload.identity.darkSecretHidden ?? true,
                    bigDream: payload.identity.bigDream || '',
                    ownerSessionId: sessionId ?? null,
                    skills: { create: skillEntries },
                    items: { create: itemEntries },
                    abilities: { create: abilityEntries },
                },
                include: CHARACTER_INCLUDE,
            });
        });
        res.status(201).json(formatCharacterResponse(created));
    }
    catch (error) {
        console.error('Erro ao criar personagem:', error);
        res.status(500).json({ error: 'Falha ao salvar novo investigador.' });
    }
});
app.put('/api/characters/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const sessionId = getSessionId(req);
        const campaignId = getCampaignIdHeader(req);
        const payload = req.body;
        const validationError = validateSheetRules(payload);
        if (validationError) {
            res.status(400).json({ error: validationError });
            return;
        }
        if (campaignId && sessionId) {
            const member = await prisma.campaignMember.findUnique({
                where: { campaignId_sessionId: { campaignId, sessionId } },
            });
            if (!member) {
                res.status(403).json({ error: 'Você não pertence a esta campanha.' });
                return;
            }
            if (member.role === CampaignRole.PLAYER) {
                const targetChar = await prisma.character.findUnique({
                    where: { id },
                    select: { ownerSessionId: true },
                });
                const isOwnLinked = member.characterId === id;
                const isOwner = targetChar?.ownerSessionId === sessionId ||
                    targetChar?.ownerSessionId === null;
                if (!isOwnLinked && !isOwner) {
                    res.status(403).json({
                        error: 'Jogadores não podem editar a ficha de outro participante.',
                    });
                    return;
                }
            }
        }
        const { maxHealth, maxSanity } = computeDerivedCaps(payload.attributes);
        const updated = await prisma.$transaction(async (tx) => {
            const existing = await tx.character.findUnique({ where: { id } });
            if (!existing)
                return null;
            await tx.characterSkill.deleteMany({ where: { characterId: id } });
            await tx.characterItem.deleteMany({ where: { characterId: id } });
            await tx.characterAbility.deleteMany({ where: { characterId: id } });
            const abilityEntries = [];
            for (const t of payload.talents || []) {
                let abilityId = t.catalogId;
                if (!abilityId) {
                    abilityId = `custom-ab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    await tx.catalogAbility.create({
                        data: {
                            id: abilityId,
                            name: t.name,
                            category: t.category === 'dom' ? 'dom' : 'especialidade',
                            discipline: t.discipline ?? null,
                            costLabel: t.costLabel ?? null,
                            minCost: t.minCost ?? 0,
                            maxCost: t.maxCost ?? 0,
                            maxStacks: 1,
                            description: t.description,
                            isCustom: true,
                        },
                    });
                }
                abilityEntries.push({
                    abilityId,
                    selectedPotency: t.selectedPotency ?? t.minCost ?? 0,
                });
            }
            const skillEntries = Object.entries(payload.skills || {})
                .filter(([, level]) => Number(level) > 0)
                .map(([skillId, level]) => ({ skillId, level: Number(level) }));
            const itemEntries = (payload.inventory || [])
                .filter((entry) => entry.quantity > 0)
                .map((entry) => ({
                itemId: entry.itemId,
                quantity: entry.quantity,
                currentArmorRating: payload.armorRatings?.[entry.itemId] !== undefined
                    ? payload.armorRatings[entry.itemId]
                    : null,
            }));
            return tx.character.update({
                where: { id },
                data: {
                    firstName: payload.identity.firstName || existing.firstName,
                    lastName: payload.identity.lastName ?? existing.lastName,
                    archetype: payload.identity.archetype || existing.archetype,
                    appearance: payload.identity.appearance ?? '',
                    portraitUrl: payload.identity.portraitUrl ?? '',
                    portraitFilter: payload.identity.portraitFilter || 'sepia',
                    keyAttribute: payload.keyAttribute || 'INT',
                    attrFor: payload.attributes.FOR,
                    attrAgi: payload.attributes.AGI,
                    attrInt: payload.attributes.INT,
                    attrPre: payload.attributes.PRE,
                    currentHealth: Math.min(maxHealth, Math.max(0, payload.current.health)),
                    maxHealth,
                    currentStress: Math.min(6, Math.max(0, payload.current.stress)),
                    currentSanity: Math.min(maxSanity, Math.max(0, payload.current.sanity)),
                    maxSanity,
                    moneyBalance: Math.max(0, payload.moneyBalance ?? 0),
                    moneySpent: Math.max(0, payload.moneySpent ?? 0),
                    notes: payload.identity.notes ?? '',
                    pride: payload.identity.pride ?? '',
                    prideUsedInSession: Boolean(payload.identity.prideUsedInSession),
                    flaw: payload.identity.flaw ?? '',
                    darkSecret: payload.identity.darkSecret ?? '',
                    darkSecretHidden: payload.identity.darkSecretHidden ?? true,
                    bigDream: payload.identity.bigDream ?? '',
                    skills: { create: skillEntries },
                    items: { create: itemEntries },
                    abilities: { create: abilityEntries },
                },
                include: CHARACTER_INCLUDE,
            });
        });
        if (!updated) {
            res.status(404).json({ error: 'Investigador não encontrado.' });
            return;
        }
        const formatted = formatCharacterResponse(updated);
        if (campaignId) {
            broadcastCampaignEvent(campaignId, 'character_updated', {
                characterId: id,
                character: formatted,
            });
        }
        res.json(formatted);
    }
    catch (error) {
        console.error('Erro ao atualizar personagem:', error);
        res.status(500).json({ error: 'Falha ao atualizar investigador.' });
    }
});
app.delete('/api/characters/:id', async (req, res) => {
    try {
        const id = req.params.id;
        const sessionId = getSessionId(req);
        const campaignId = getCampaignIdHeader(req);
        if (campaignId && sessionId) {
            const member = await prisma.campaignMember.findUnique({
                where: { campaignId_sessionId: { campaignId, sessionId } },
            });
            if (!member) {
                res.status(403).json({ error: 'Você não pertence a esta campanha.' });
                return;
            }
            if (member.role === CampaignRole.PLAYER) {
                const targetChar = await prisma.character.findUnique({
                    where: { id },
                    select: { ownerSessionId: true },
                });
                if (member.characterId !== id &&
                    targetChar?.ownerSessionId &&
                    targetChar.ownerSessionId !== sessionId) {
                    res.status(403).json({
                        error: 'Jogadores não podem excluir a ficha de outro participante.',
                    });
                    return;
                }
            }
        }
        await prisma.character.delete({ where: { id } });
        if (campaignId) {
            const refreshed = await prisma.campaign.findUnique({
                where: { id: campaignId },
                include: CAMPAIGN_INCLUDE,
            });
            if (refreshed) {
                broadcastCampaignEvent(campaignId, 'lobby_updated', formatCampaignResponse(refreshed));
            }
        }
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Erro ao excluir personagem:', error);
        res.status(500).json({ error: 'Falha ao excluir investigador.' });
    }
});
// ============================================================================
// ROTAS DE CAMPANHAS, LOBBY (1 MASTER / 7 PLAYERS), NOTAS E MAPA TÁTICO
// ============================================================================
app.get('/api/campaigns', async (req, res) => {
    try {
        const sessionId = getSessionId(req);
        const campaigns = await prisma.campaign.findMany({
            include: CAMPAIGN_INCLUDE,
            orderBy: { updatedAt: 'desc' },
        });
        res.json(campaigns.map((c) => formatCampaignResponse(c, sessionId)));
    }
    catch (error) {
        console.error('Erro ao listar campanhas:', error);
        res.status(500).json({ error: 'Falha ao listar campanhas.' });
    }
});
app.post('/api/campaigns', async (req, res) => {
    try {
        const sessionId = getSessionId(req);
        const name = String(req.body?.name || '').trim() || 'Nova Investigação Argus';
        const displayName = String(req.body?.displayName || '').trim() || 'Participante';
        const joinAs = req.body?.joinAs === 'PLAYER' ? CampaignRole.PLAYER : CampaignRole.MASTER;
        const created = await prisma.$transaction(async (tx) => {
            let code = generateCampaignCode();
            for (let attempt = 0; attempt < 5; attempt++) {
                const exists = await tx.campaign.findUnique({ where: { code } });
                if (!exists)
                    break;
                code = generateCampaignCode();
            }
            const campaign = await tx.campaign.create({
                data: {
                    name,
                    code,
                    status: 'LOBBY',
                    tacticalMap: {
                        create: {
                            stateJson: DEFAULT_TACTICAL_MAP_JSON,
                            version: 1,
                        },
                    },
                    ...(sessionId
                        ? {
                            members: {
                                create: {
                                    sessionId,
                                    displayName,
                                    role: joinAs,
                                    slotIndex: joinAs === CampaignRole.MASTER ? 0 : 1,
                                    isReady: false,
                                },
                            },
                        }
                        : {}),
                },
                include: CAMPAIGN_INCLUDE,
            });
            return campaign;
        });
        res.status(201).json(formatCampaignResponse(created, sessionId));
    }
    catch (error) {
        console.error('Erro ao criar campanha:', error);
        res.status(500).json({ error: 'Falha ao criar campanha.' });
    }
});
app.get('/api/campaigns/code/:code', async (req, res) => {
    try {
        const sessionId = getSessionId(req);
        const code = String(req.params.code || '').trim().toUpperCase();
        const campaign = await prisma.campaign.findUnique({
            where: { code },
            include: CAMPAIGN_INCLUDE,
        });
        if (!campaign) {
            res.status(404).json({ error: 'Campanha não encontrada para este código.' });
            return;
        }
        res.json(formatCampaignResponse(campaign, sessionId));
    }
    catch (error) {
        console.error('Erro ao buscar campanha por código:', error);
        res.status(500).json({ error: 'Falha ao buscar campanha pelo código.' });
    }
});
app.get('/api/campaigns/:id', async (req, res) => {
    try {
        const sessionId = getSessionId(req);
        const campaign = await prisma.campaign.findUnique({
            where: { id: req.params.id },
            include: CAMPAIGN_INCLUDE,
        });
        if (!campaign) {
            res.status(404).json({ error: 'Campanha não encontrada.' });
            return;
        }
        res.json(formatCampaignResponse(campaign, sessionId));
    }
    catch (error) {
        console.error('Erro ao carregar campanha:', error);
        res.status(500).json({ error: 'Falha ao carregar campanha.' });
    }
});
app.get('/api/campaigns/:id/events', async (req, res) => {
    const campaignId = req.params.id;
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    let set = campaignStreams.get(campaignId);
    if (!set) {
        set = new Set();
        campaignStreams.set(campaignId, set);
    }
    set.add(res);
    res.write(`event: connected\ndata: ${JSON.stringify({ campaignId })}\n\n`);
    const keepAlive = setInterval(() => {
        try {
            res.write(': ping\n\n');
        }
        catch {
            clearInterval(keepAlive);
        }
    }, 25000);
    req.on('close', () => {
        clearInterval(keepAlive);
        campaignStreams.get(campaignId)?.delete(res);
    });
});
app.post('/api/campaigns/:id/join', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(400).json({ error: 'Cabeçalho x-session-id é obrigatório.' });
            return;
        }
        const displayName = String(req.body?.displayName || '').trim() || 'Investigador';
        const requestedRole = req.body?.role === 'MASTER' ? CampaignRole.MASTER : CampaignRole.PLAYER;
        const requestedSlot = typeof req.body?.slotIndex === 'number' ? req.body.slotIndex : undefined;
        const result = await prisma.$transaction(async (tx) => {
            const campaign = await tx.campaign.findUnique({
                where: { id: campaignId },
                include: { members: true },
            });
            if (!campaign) {
                return { errorStatus: 404, error: 'Campanha não encontrada.' };
            }
            const existing = campaign.members.find((m) => m.sessionId === sessionId);
            if (existing) {
                const refreshed = await tx.campaign.findUniqueOrThrow({
                    where: { id: campaignId },
                    include: CAMPAIGN_INCLUDE,
                });
                return { campaign: refreshed };
            }
            if (requestedRole === CampaignRole.MASTER) {
                const hasMaster = campaign.members.some((m) => m.role === CampaignRole.MASTER);
                if (hasMaster) {
                    return {
                        errorStatus: 409,
                        error: 'Esta campanha já possui um Mestre (máximo 1).',
                    };
                }
                await tx.campaignMember.create({
                    data: {
                        campaignId,
                        sessionId,
                        displayName,
                        role: CampaignRole.MASTER,
                        slotIndex: 0,
                        isReady: false,
                    },
                });
            }
            else {
                const players = campaign.members.filter((m) => m.role === CampaignRole.PLAYER);
                if (players.length >= 7) {
                    return {
                        errorStatus: 409,
                        error: 'A campanha já atingiu o limite máximo de 7 jogadores.',
                    };
                }
                const occupiedSlots = new Set(players.map((p) => p.slotIndex));
                let chosenSlot = requestedSlot;
                if (chosenSlot !== undefined) {
                    if (chosenSlot < 1 || chosenSlot > 7 || occupiedSlots.has(chosenSlot)) {
                        return {
                            errorStatus: 409,
                            error: 'O slot de jogador escolhido já está ocupado ou é inválido.',
                        };
                    }
                }
                else {
                    for (let s = 1; s <= 7; s++) {
                        if (!occupiedSlots.has(s)) {
                            chosenSlot = s;
                            break;
                        }
                    }
                }
                if (!chosenSlot) {
                    return {
                        errorStatus: 409,
                        error: 'Nenhum slot de jogador disponível.',
                    };
                }
                await tx.campaignMember.create({
                    data: {
                        campaignId,
                        sessionId,
                        displayName,
                        role: CampaignRole.PLAYER,
                        slotIndex: chosenSlot,
                        isReady: false,
                    },
                });
            }
            const refreshed = await tx.campaign.findUniqueOrThrow({
                where: { id: campaignId },
                include: CAMPAIGN_INCLUDE,
            });
            return { campaign: refreshed };
        });
        if ('error' in result && result.error) {
            res.status(result.errorStatus ?? 400).json({ error: result.error });
            return;
        }
        const formatted = formatCampaignResponse(result.campaign, sessionId);
        broadcastCampaignEvent(campaignId, 'lobby_updated', formatCampaignResponse(result.campaign));
        res.json(formatted);
    }
    catch (error) {
        console.error('Erro ao entrar na campanha:', error);
        res.status(500).json({ error: 'Falha ao entrar na campanha.' });
    }
});
app.patch('/api/campaigns/:id/members/me', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(400).json({ error: 'Cabeçalho x-session-id é obrigatório.' });
            return;
        }
        const body = req.body;
        const result = await prisma.$transaction(async (tx) => {
            const members = await tx.campaignMember.findMany({
                where: { campaignId },
            });
            const current = members.find((m) => m.sessionId === sessionId);
            if (!current) {
                return {
                    errorStatus: 404,
                    error: 'Você não está no lobby desta campanha.',
                };
            }
            let nextRole = current.role;
            let nextSlotIndex = current.slotIndex;
            if (body.role !== undefined || body.slotIndex !== undefined) {
                const targetRole = body.role === 'MASTER'
                    ? CampaignRole.MASTER
                    : body.role === 'PLAYER'
                        ? CampaignRole.PLAYER
                        : current.role;
                if (targetRole === CampaignRole.MASTER) {
                    const masterTaken = members.some((m) => m.id !== current.id && m.role === CampaignRole.MASTER);
                    if (masterTaken) {
                        return {
                            errorStatus: 409,
                            error: 'O slot de Mestre já está ocupado por outro participante.',
                        };
                    }
                    nextRole = CampaignRole.MASTER;
                    nextSlotIndex = 0;
                }
                else {
                    const otherPlayers = members.filter((m) => m.id !== current.id && m.role === CampaignRole.PLAYER);
                    if (otherPlayers.length >= 7) {
                        return {
                            errorStatus: 409,
                            error: 'Todos os 7 slots de jogador já estão ocupados.',
                        };
                    }
                    const occupiedSlots = new Set(otherPlayers.map((p) => p.slotIndex));
                    let targetSlot = body.slotIndex;
                    if (targetSlot !== undefined) {
                        if (targetSlot < 1 ||
                            targetSlot > 7 ||
                            occupiedSlots.has(targetSlot)) {
                            return {
                                errorStatus: 409,
                                error: 'Este slot de jogador já está ocupado.',
                            };
                        }
                    }
                    else if (current.role === CampaignRole.PLAYER &&
                        !occupiedSlots.has(current.slotIndex)) {
                        targetSlot = current.slotIndex;
                    }
                    else {
                        for (let s = 1; s <= 7; s++) {
                            if (!occupiedSlots.has(s)) {
                                targetSlot = s;
                                break;
                            }
                        }
                    }
                    if (!targetSlot) {
                        return {
                            errorStatus: 409,
                            error: 'Nenhum slot de jogador disponível.',
                        };
                    }
                    nextRole = CampaignRole.PLAYER;
                    nextSlotIndex = targetSlot;
                }
            }
            if (body.characterId) {
                const charExists = await tx.character.findUnique({
                    where: { id: body.characterId },
                    select: { id: true, ownerSessionId: true },
                });
                if (!charExists) {
                    return {
                        errorStatus: 404,
                        error: 'Investigador selecionado não encontrado.',
                    };
                }
                if (charExists.ownerSessionId &&
                    charExists.ownerSessionId !== sessionId &&
                    nextRole === CampaignRole.PLAYER) {
                    return {
                        errorStatus: 403,
                        error: 'Este investigador pertence a outro jogador.',
                    };
                }
                if (!charExists.ownerSessionId) {
                    await tx.character.update({
                        where: { id: charExists.id },
                        data: { ownerSessionId: sessionId },
                    });
                }
            }
            await tx.campaignMember.update({
                where: { id: current.id },
                data: {
                    displayName: body.displayName !== undefined
                        ? String(body.displayName).trim() || current.displayName
                        : current.displayName,
                    role: nextRole,
                    slotIndex: nextSlotIndex,
                    isReady: body.isReady !== undefined ? Boolean(body.isReady) : current.isReady,
                    characterId: body.characterId !== undefined
                        ? body.characterId
                        : nextRole === CampaignRole.MASTER
                            ? null
                            : current.characterId,
                },
            });
            const refreshed = await tx.campaign.findUniqueOrThrow({
                where: { id: campaignId },
                include: CAMPAIGN_INCLUDE,
            });
            return { campaign: refreshed };
        });
        if ('error' in result && result.error) {
            res.status(result.errorStatus ?? 400).json({ error: result.error });
            return;
        }
        const formatted = formatCampaignResponse(result.campaign, sessionId);
        broadcastCampaignEvent(campaignId, 'lobby_updated', formatCampaignResponse(result.campaign));
        res.json(formatted);
    }
    catch (error) {
        console.error('Erro ao atualizar membro no lobby:', error);
        res.status(500).json({ error: 'Falha ao atualizar slot no lobby.' });
    }
});
app.post('/api/campaigns/:id/leave', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.json({ ok: true });
            return;
        }
        await prisma.campaignMember.deleteMany({
            where: { campaignId, sessionId },
        });
        const refreshed = await prisma.campaign.findUnique({
            where: { id: campaignId },
            include: CAMPAIGN_INCLUDE,
        });
        if (refreshed) {
            broadcastCampaignEvent(campaignId, 'lobby_updated', formatCampaignResponse(refreshed));
        }
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Erro ao sair da campanha:', error);
        res.status(500).json({ error: 'Falha ao sair da campanha.' });
    }
});
app.post('/api/campaigns/:id/start', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(401).json({ error: 'Sessão não identificada.' });
            return;
        }
        const member = await prisma.campaignMember.findUnique({
            where: { campaignId_sessionId: { campaignId, sessionId } },
        });
        if (!member || member.role !== CampaignRole.MASTER) {
            res.status(403).json({
                error: 'Apenas o Mestre (MASTER) pode iniciar a campanha.',
            });
            return;
        }
        const updated = await prisma.campaign.update({
            where: { id: campaignId },
            data: { status: 'ACTIVE' },
            include: CAMPAIGN_INCLUDE,
        });
        const publicPayload = formatCampaignResponse(updated);
        broadcastCampaignEvent(campaignId, 'campaign_started', publicPayload);
        broadcastCampaignEvent(campaignId, 'lobby_updated', publicPayload);
        res.json(formatCampaignResponse(updated, sessionId));
    }
    catch (error) {
        console.error('Erro ao iniciar campanha:', error);
        res.status(500).json({ error: 'Falha ao iniciar campanha.' });
    }
});
app.get('/api/campaigns/:id/map', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (sessionId) {
            const member = await prisma.campaignMember.findUnique({
                where: { campaignId_sessionId: { campaignId, sessionId } },
            });
            if (!member) {
                res.status(403).json({ error: 'Acesso restrito aos membros da campanha.' });
                return;
            }
        }
        let mapState = await prisma.tacticalMapState.findUnique({
            where: { campaignId },
        });
        if (!mapState) {
            mapState = await prisma.tacticalMapState.create({
                data: {
                    campaignId,
                    stateJson: DEFAULT_TACTICAL_MAP_JSON,
                    version: 1,
                },
            });
        }
        res.json({
            campaignId: mapState.campaignId,
            stateJson: mapState.stateJson,
            version: mapState.version,
            updatedAt: mapState.updatedAt.toISOString(),
        });
    }
    catch (error) {
        console.error('Erro ao buscar mapa tático:', error);
        res.status(500).json({ error: 'Falha ao carregar mapa tático.' });
    }
});
app.put('/api/campaigns/:id/map', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(401).json({ error: 'Sessão não identificada.' });
            return;
        }
        const member = await prisma.campaignMember.findUnique({
            where: { campaignId_sessionId: { campaignId, sessionId } },
        });
        if (!member || member.role !== CampaignRole.MASTER) {
            res.status(403).json({
                error: 'Apenas o Mestre pode alterar o Mapa Tático.',
            });
            return;
        }
        const incomingState = req.body?.stateJson ?? req.body;
        if (!incomingState || typeof incomingState !== 'object') {
            res.status(400).json({ error: 'Payload de mapa inválido.' });
            return;
        }
        const saved = await prisma.tacticalMapState.upsert({
            where: { campaignId },
            create: {
                campaignId,
                stateJson: incomingState,
                version: 1,
            },
            update: {
                stateJson: incomingState,
                version: { increment: 1 },
            },
        });
        const payload = {
            campaignId: saved.campaignId,
            stateJson: saved.stateJson,
            version: saved.version,
            updatedAt: saved.updatedAt.toISOString(),
        };
        broadcastCampaignEvent(campaignId, 'map_updated', payload);
        res.json(payload);
    }
    catch (error) {
        console.error('Erro ao salvar mapa tático:', error);
        res.status(500).json({ error: 'Falha ao salvar estado do mapa tático.' });
    }
});
app.get('/api/campaigns/:id/notes/me', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(401).json({ error: 'Sessão não identificada.' });
            return;
        }
        const member = await prisma.campaignMember.findUnique({
            where: { campaignId_sessionId: { campaignId, sessionId } },
        });
        if (!member) {
            res.status(403).json({ error: 'Participante não encontrado na campanha.' });
            return;
        }
        const note = await prisma.campaignNote.findUnique({
            where: { campaignId_memberId: { campaignId, memberId: member.id } },
        });
        res.json({
            id: note?.id ?? null,
            campaignId,
            memberId: member.id,
            characterId: note?.characterId ?? member.characterId ?? null,
            content: note?.content ?? '',
            updatedAt: note?.updatedAt.toISOString() ?? null,
        });
    }
    catch (error) {
        console.error('Erro ao carregar anotações:', error);
        res.status(500).json({ error: 'Falha ao carregar anotações do jogador.' });
    }
});
app.put('/api/campaigns/:id/notes/me', async (req, res) => {
    try {
        const campaignId = req.params.id;
        const sessionId = getSessionId(req);
        if (!sessionId) {
            res.status(401).json({ error: 'Sessão não identificada.' });
            return;
        }
        const member = await prisma.campaignMember.findUnique({
            where: { campaignId_sessionId: { campaignId, sessionId } },
        });
        if (!member) {
            res.status(403).json({ error: 'Participante não encontrado na campanha.' });
            return;
        }
        const content = String(req.body?.content ?? '');
        const saved = await prisma.campaignNote.upsert({
            where: { campaignId_memberId: { campaignId, memberId: member.id } },
            create: {
                campaignId,
                memberId: member.id,
                characterId: member.characterId ?? null,
                content,
            },
            update: {
                characterId: member.characterId ?? null,
                content,
            },
        });
        res.json({
            id: saved.id,
            campaignId: saved.campaignId,
            memberId: saved.memberId,
            characterId: saved.characterId ?? null,
            content: saved.content,
            updatedAt: saved.updatedAt.toISOString(),
        });
    }
    catch (error) {
        console.error('Erro ao salvar anotações:', error);
        res.status(500).json({ error: 'Falha ao salvar anotações do jogador.' });
    }
});
app.listen(PORT, () => {
    console.log(`Servidor Epifania rodando em http://localhost:${PORT}`);
});
