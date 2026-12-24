/**
 * Migra os arquivos locais de ./uploads para o Cloudflare R2.
 *
 * Uso (a partir de server/, com variáveis R2_* e DATABASE_URL definidas):
 *   npx tsx scripts/migrate-uploads-to-r2.ts [--dry-run]
 *
 * Destinos:
 *   uploads/evidence/* -> bucket PRIVADO, key evidence/<arquivo>
 *   uploads/music/*    -> bucket PRIVADO, key music/<arquivo>
 *   uploads/scenes/*   -> bucket PRIVADO, key maps/<arquivo>
 *   uploads/portraits/*-> bucket PÚBLICO, key portraits/<arquivo>
 *
 * Idempotente: reenvia para a mesma key e só atualiza o banco se a chave mudou.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { PrismaClient } from '@prisma/client';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const DRY_RUN = process.argv.includes('--dry-run');
const prisma = new PrismaClient();

const ACCOUNT_ID = process.env.R2_ACCOUNT_ID || '';
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || '';
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || '';
const PRIVATE_BUCKET = process.env.R2_PRIVATE_BUCKET || 'argus-private';
const PUBLIC_BUCKET = process.env.R2_PUBLIC_BUCKET || 'argus-public';

const DEFAULT_UPLOADS_ROOT =
  path.basename(process.cwd()) === 'server'
    ? path.resolve(process.cwd(), '..', 'uploads')
    : path.resolve(process.cwd(), 'uploads');
const UPLOADS_ROOT = process.env.UPLOADS_DIR
  ? path.resolve(process.env.UPLOADS_DIR)
  : DEFAULT_UPLOADS_ROOT;

const MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
};

const summary = {
  dryRun: DRY_RUN,
  uploadedPrivate: 0,
  uploadedPublic: 0,
  dbUpdated: 0,
  skipped: 0,
  errors: 0,
};

function makeClient(): S3Client {
  if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
    throw new Error(
      'Defina R2_ACCOUNT_ID, R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY antes de migrar.'
    );
  }
  return new S3Client({
    region: 'auto',
    endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: ACCESS_KEY_ID, secretAccessKey: SECRET_ACCESS_KEY },
  });
}

function listFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name);
}

async function uploadFile(
  client: S3Client,
  bucket: string,
  key: string,
  absPath: string,
  fileName: string
): Promise<void> {
  const ext = path.extname(fileName).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  if (DRY_RUN) {
    console.log(`[dry-run] PUT ${bucket}/${key} (${fs.statSync(absPath).size} bytes)`);
    return;
  }
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: fs.readFileSync(absPath),
      ContentType: type,
    })
  );
}

async function migrateEvidence(client: S3Client) {
  const dir = path.join(UPLOADS_ROOT, 'evidence');
  for (const fileName of listFiles(dir)) {
    const key = `evidence/${fileName}`;
    try {
      if (!DRY_RUN) {
        await uploadFile(client, PRIVATE_BUCKET, key, path.join(dir, fileName), fileName);
      } else {
        await uploadFile(client, PRIVATE_BUCKET, key, path.join(dir, fileName), fileName);
      }
      summary.uploadedPrivate += 1;
      const docs = await prisma.evidenceDocument.findMany({
        where: { storagePath: fileName },
        select: { id: true },
      });
      if (docs.length === 0) {
        summary.skipped += 1;
        continue;
      }
      if (!DRY_RUN) {
        await prisma.evidenceDocument.updateMany({
          where: { storagePath: fileName },
          data: { storagePath: key },
        });
      }
      summary.dbUpdated += docs.length;
      console.log(`evidência: ${fileName} -> ${key} (${docs.length} registro(s))`);
    } catch (error) {
      summary.errors += 1;
      console.error(`erro em evidência ${fileName}:`, error);
    }
  }
}

async function migrateMusic(client: S3Client) {
  const dir = path.join(UPLOADS_ROOT, 'music');
  for (const fileName of listFiles(dir)) {
    const key = `music/${fileName}`;
    try {
      await uploadFile(client, PRIVATE_BUCKET, key, path.join(dir, fileName), fileName);
      summary.uploadedPrivate += 1;
      const tracks = await prisma.musicTrack.findMany({
        where: { storagePath: fileName },
        select: { id: true },
      });
      if (tracks.length === 0) {
        summary.skipped += 1;
        continue;
      }
      if (!DRY_RUN) {
        await prisma.musicTrack.updateMany({
          where: { storagePath: fileName },
          data: { storagePath: key },
        });
      }
      summary.dbUpdated += tracks.length;
      console.log(`música: ${fileName} -> ${key} (${tracks.length} registro(s))`);
    } catch (error) {
      summary.errors += 1;
      console.error(`erro em música ${fileName}:`, error);
    }
  }
}

async function migrateScenes(client: S3Client) {
  const dir = path.join(UPLOADS_ROOT, 'scenes');
  for (const fileName of listFiles(dir)) {
    const key = `maps/${fileName}`;
    try {
      await uploadFile(client, PRIVATE_BUCKET, key, path.join(dir, fileName), fileName);
      summary.uploadedPrivate += 1;
      // A URL pública continua /api/scene-assets/<arquivo>; o backend resolve
      // para maps/<arquivo> no bucket privado e verifica permissão antes do GET.
      const scenes = await prisma.tacticalScene.findMany({
        where: { backgroundUrl: { contains: fileName } },
        select: { id: true },
      });
      if (scenes.length === 0) summary.skipped += 1;
      else {
        summary.dbUpdated += scenes.length;
        console.log(`mapa: ${fileName} -> ${key} (${scenes.length} cena(s))`);
      }
    } catch (error) {
      summary.errors += 1;
      console.error(`erro em mapa ${fileName}:`, error);
    }
  }
}

async function migratePortraits(client: S3Client) {
  const dir = path.join(UPLOADS_ROOT, 'portraits');
  for (const fileName of listFiles(dir)) {
    const key = `portraits/${fileName}`;
    try {
      await uploadFile(client, PUBLIC_BUCKET, key, path.join(dir, fileName), fileName);
      summary.uploadedPublic += 1;
      console.log(`retrato (público): ${fileName} -> ${key}`);
    } catch (error) {
      summary.errors += 1;
      console.error(`erro em retrato ${fileName}:`, error);
    }
  }
}

async function main() {
  console.log(
    `Migração ./uploads -> R2 ${DRY_RUN ? '(DRY-RUN, nada será alterado)' : ''}\nOrigem: ${UPLOADS_ROOT}`
  );
  const client = DRY_RUN ? ({} as S3Client) : makeClient();
  await migratePortraits(client);
  await migrateEvidence(client);
  await migrateMusic(client);
  await migrateScenes(client);
  console.log('\nResumo:');
  console.log(JSON.stringify(summary, null, 2));
  if (summary.errors > 0) process.exitCode = 1;
}

main()
  .catch((error) => {
    console.error('Falha na migração:', error);
    process.exitCode = 1;
  })
  .finally(() => void prisma.$disconnect());
