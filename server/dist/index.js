import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const app = express();
const PORT = Number(process.env.PORT) || 3001;
app.use(cors());
app.use(express.json({ limit: '5mb' }));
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
// Listagem de personagens para o Hub de Seleção
app.get('/api/characters', async (_req, res) => {
    try {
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
        const payload = req.body;
        const validationError = validateSheetRules(payload);
        if (validationError) {
            res.status(400).json({ error: validationError });
            return;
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
        res.json(formatCharacterResponse(updated));
    }
    catch (error) {
        console.error('Erro ao atualizar personagem:', error);
        res.status(500).json({ error: 'Falha ao atualizar investigador.' });
    }
});
app.delete('/api/characters/:id', async (req, res) => {
    try {
        await prisma.character.delete({ where: { id: req.params.id } });
        res.json({ ok: true });
    }
    catch (error) {
        console.error('Erro ao excluir personagem:', error);
        res.status(500).json({ error: 'Falha ao excluir investigador.' });
    }
});
app.listen(PORT, () => {
    console.log(`Servidor Epifania rodando em http://localhost:${PORT}`);
});
