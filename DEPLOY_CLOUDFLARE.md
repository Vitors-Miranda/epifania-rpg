# Deploy Híbrido — Cloudflare + R2 + PostgreSQL Gerenciado + Tunnel

Arquitetura de custo mínimo com dois planos:

| Plano | URL | O que roda | O que fica disponível |
| --- | --- | --- | --- |
| **24/7 (Cloudflare)** | `https://seudominio.com` | Worker `epifania-characters` + Static Assets (build Vite, áudios `public/sounds/`) | Início, Personagens, Onboarding, Ficha, retratos; API `/api/health` e `/api/characters*` |
| **Mesa ao Vivo (PC ligado)** | `https://mesa.seudominio.com` | Docker local (`backend` + `cloudflared`) via Cloudflare Tunnel | `/mestre`, Mapa Tático (`TacticalScene`/`SceneToken`), Evidências, Músicas, SSE em tempo real |
| **CDN pública** | `https://cdn.seudominio.com` | Bucket R2 público `argus-public` | Apenas retratos (`portraits/...`) |
| **Dados** | PostgreSQL gerenciado (Neon/Supabase) | Pooled + direct | Ambos os backends usam o mesmo banco |

O Worker 24/7 **nunca** consulta nem expõe `TacticalScene`, `SceneToken`, `EvidenceDocument`, `EvidenceNode`, `EvidenceEdge`, `MusicTrack`, `SystemAudioState`, `CampaignCharacter` (NPCs) ou login de Mestre. Rotas desconhecidas em `/api/*` devolvem `404`.

---

## 1. O que vai no Cloudflare (Worker + Wrangler)

Crie/edite `wrangler.toml` a partir de `wrangler.toml.example` (sem segredos) e configure os segredos:

```bash
npx wrangler secret put DATABASE_URL            # connection string POOLED do Postgres gerenciado
npx wrangler secret put R2_ACCOUNT_ID
npx wrangler secret put R2_ACCESS_KEY_ID
npx wrangler secret put R2_SECRET_ACCESS_KEY
```

Em `[vars]` (públicas, sem segredo):

| Variável | Exemplo | Uso |
| --- | --- | --- |
| `R2_PUBLIC_BUCKET` | `argus-public` | Bucket de retratos (presigned PUT) |
| `R2_PUBLIC_BASE_URL` | `https://cdn.seudominio.com` | Base da `publicUrl` devolvida |

Build e deploy:

```bash
npm run build:web    # Vite com VITE_CHARACTERS_API_URL=/api e VITE_TABLE_API_URL=https://mesa.seudominio.com
npm run deploy:web   # build:web + wrangler deploy
```

- O Worker serve `./dist` como Static Assets com `not_found_handling = "single-page-application"` (recarregar `/personagem` ou `/campanha/:id/mapa` não dá 404) e `run_worker_first = ["/api/*"]` para a API.
- `public/_redirects` também está incluído como fallback caso o deploy use Cloudflare Pages.
- **Nunca** use variáveis `VITE_*` para segredos. Elas são embutidas no bundle público.

### R2 — buckets e CORS

1. Crie os buckets `argus-public` (público via `cdn.seudominio.com`) e `argus-private` (sem acesso público).
2. Em `argus-public`, adicione CORS para permitir `PUT` direto do navegador:

```json
[
  {
    "AllowedOrigins": ["https://seudominio.com", "http://localhost:5173"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```

3. Em `argus-private` **não** configure acesso público nem CORS de leitura. O Express emite presigned GET de curta duração só depois de verificar permissão:
   - evidências: `requireMaster` ou `isRevealed === true`;
   - mapas: cookie de Mestre ou cena ativa (`Campaign.activeSceneId`);
   - músicas: `302` para presigned GET (aceita Range/206 nativamente).

---

## 2. O que vai no `.env.mesa` (Mesa ao Vivo / Docker + Tunnel)

Copie `.env.mesa.example` para `.env.mesa` (ignorado pelo Git) e preencha:

| Variável | Para que serve |
| --- | --- |
| `DATABASE_URL` | Postgres **pooled** usado pelo Express/Prisma em runtime |
| `DIRECT_URL` | Postgres direto; usado por `prisma migrate deploy` e `prisma generate` |
| `MASTER_PASSWORD` | Senha do Mestre em `/mestre` |
| `ADMIN_SESSION_SECRET` | Assina o cookie `HttpOnly` `epifania_admin` |
| `ALLOWED_ORIGINS` | Origens do frontend com `credentials: true` (ex.: `https://seudominio.com,http://localhost:5173`) — aplicado também às conexões SSE (`/api/campaigns/:id/events`) |
| `COOKIE_DOMAIN` | `.seudominio.com` em produção (cookies válidos no domínio e subdomínios) |
| `COOKIE_SAME_SITE` | `lax` para subdomínios do mesmo domínio; `none` só para domínios cruzados (força `secure: true`) |
| `STORAGE_DRIVER` | `r2` em produção; `local` em dev |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Credenciais S3-compatíveis do R2 (mesmas usadas pelo Worker) |
| `R2_PUBLIC_BUCKET`, `R2_PRIVATE_BUCKET`, `R2_PUBLIC_BASE_URL` | `argus-public`, `argus-private`, `https://cdn.seudominio.com` |
| `CLOUDFLARE_TUNNEL_TOKEN` | Token do túnel gerenciado que publica `mesa.seudominio.com` |

Cookies: em dev (`localhost`) o cookie é `httpOnly`, `secure: false`, `sameSite: 'lax'`, sem `domain`. Em produção (`NODE_ENV=production`) é `httpOnly`, `secure: true`, `sameSite` configurável e `domain: .seudominio.com`. Como `seudominio.com` e `mesa.seudominio.com` são same-site, `lax` funciona em `fetch` com `credentials: 'include'`; use `COOKIE_SAME_SITE=none` só se o frontend estiver em outro domínio registrável.

### Cloudflare Tunnel

1. No Zero Trust, crie um túnel gerenciado e copie o token para `CLOUDFLARE_TUNNEL_TOKEN`.
2. Adicione o public hostname `mesa.seudominio.com` apontando para `http://backend:3001` (nome do serviço no Compose).
3. Suba a mesa quando o PC estiver ligado:

```bash
npm run start:mesa   # docker compose --env-file .env.mesa --profile mesa up -d --build
npm run stop:mesa    # docker compose --env-file .env.mesa --profile mesa down
```

O `postgres` local está no profile `local-db` e **não** sobe com `start:mesa`. A porta 3001 e a 5432 ficam só em `127.0.0.1`; a internet entra exclusivamente pelo Tunnel. O volume `./uploads` é montado apenas para o modo `STORAGE_DRIVER=local`; em R2 os uploads vão para `argus-private` (`maps/`, `evidence/`, `music/`).

---

## 3. Banco e migrações

```bash
npm run migrate:prod   # prisma migrate deploy usando DIRECT_URL do .env.mesa
npm run migrate:r2     # ./uploads -> R2 (use "-- --dry-run" para simular)
```

- `prisma/schema.prisma` usa `url = env("DATABASE_URL")` e `directUrl = env("DIRECT_URL")` (Prisma 6).
- `npm run migrate:r2` move: `evidence/* -> evidence/`, `music/* -> music/`, `scenes/* -> maps/` (bucket privado) e `portraits/* -> portraits/` (público), atualizando `storagePath` de forma idempotente e imprimindo um resumo.
- Para simular sem enviar nada: `dotenv -e .env.mesa -- npm --prefix server run migrate:r2 -- --dry-run`.

---

## 4. Desenvolvimento local (`npm run dev`)

Continua igual: frontend Vite (5173) + backend Express (3001) + PostgreSQL local (profile `local-db`) com `STORAGE_DRIVER=local`. Se o backend local estiver desligado, o frontend entra em modo pausa: Início, Personagens, Onboarding e Ficha continuam funcionando; Mapa, Evidências e `/mestre` mostram “Sessão em pausa · O arquivo de investigadores segue aberto”.

### Checklist de segurança

- [ ] `argus-public` contém apenas `portraits/`.
- [ ] `argus-private` não tem domínio público nem CORS de leitura.
- [ ] `/api/scene-assets/:fileName` no R2 responde 403 para mapa de cena inativa sem cookie de Mestre.
- [ ] `/api/campaigns/:id/evidence/files/:docId` responde 403 para documento `isRevealed: false` sem cookie de Mestre.
- [ ] Worker 24/7 não responde a `/api/admin/*`, `/api/scenes*`, `/api/audio*` ou `/api/campaigns/*`.
- [ ] Nenhum `.env`, `.env.mesa` ou `wrangler.toml` com segredo foi commitado.
