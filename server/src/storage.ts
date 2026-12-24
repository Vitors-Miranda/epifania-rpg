import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

/**
 * Adaptador de storage: local (./uploads, dev offline) ou r2 (Cloudflare R2).
 * - Bucket PÚBLICO: apenas retratos (portraits/).
 * - Bucket PRIVADO: evidence/, maps/ e music/ (nunca acessíveis sem o backend).
 */
export type StorageDriver = 'local' | 'r2';
export type PrivateAssetKind = 'evidence' | 'music' | 'scene';

export const STORAGE_DRIVER: StorageDriver =
  String(process.env.STORAGE_DRIVER || 'local').toLowerCase() === 'r2'
    ? 'r2'
    : 'local';

export const PRIVATE_KEY_PREFIX: Record<PrivateAssetKind, string> = {
  evidence: 'evidence/',
  music: 'music/',
  scene: 'maps/',
};

export function privateKeyFor(
  kind: PrivateAssetKind,
  storagePath: string
): string {
  const clean = String(storagePath || '').replace(/^\/+/, '');
  if (!clean) return '';
  if (clean.includes('/')) return clean;
  return `${PRIVATE_KEY_PREFIX[kind]}${path.basename(clean)}`;
}

let cachedClient: S3Client | null = null;

function getR2Client(): S3Client {
  if (cachedClient) return cachedClient;
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'R2 mal configurado: defina R2_ACCOUNT_ID, R2_ACCESS_KEY_ID e R2_SECRET_ACCESS_KEY.'
    );
  }
  cachedClient = new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
  return cachedClient;
}

function privateBucket(): string {
  return process.env.R2_PRIVATE_BUCKET || 'argus-private';
}

export function publicBucket(): string {
  return process.env.R2_PUBLIC_BUCKET || 'argus-public';
}

export function publicBaseUrl(): string {
  return (
    process.env.R2_PUBLIC_BASE_URL || 'https://cdn.seudominio.com'
  ).replace(/\/+$/, '');
}

/** Gera uma chave de retrato (bucket público) e devolve URL pública. */
export function buildPortraitKey(fileName: string, mimeType: string): string {
  const ext =
    mimeType === 'image/png'
      ? '.png'
      : mimeType === 'image/webp'
        ? '.webp'
        : '.jpg';
  const base = path
    .basename(fileName || 'retrato', path.extname(fileName || ''))
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .slice(0, 40);
  return `portraits/${crypto.randomUUID()}${base ? `-${base}` : ''}${ext}`;
}

export interface PendingLocalUpload {
  path: string;
  filename: string;
  mimetype: string;
}

/**
 * Move um upload recebido pelo multer para o destino final.
 * - local: mantém no disco e devolve o nome do arquivo.
 * - r2: envia ao bucket privado e remove o temporário local; devolve a key.
 */
export async function persistPrivateUpload(
  kind: PrivateAssetKind,
  file: PendingLocalUpload
): Promise<string> {
  if (STORAGE_DRIVER === 'local') return path.basename(file.filename);
  const key = privateKeyFor(kind, file.filename);
  const body = await fs.promises.readFile(file.path);
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: privateBucket(),
      Key: key,
      Body: body,
      ContentType: file.mimetype || 'application/octet-stream',
    })
  );
  try {
    fs.unlinkSync(file.path);
  } catch {
    // temporário já ausente
  }
  return key;
}

/**
 * Remove um arquivo do storage. `localDir` é usado apenas no modo local.
 */
export async function removeStoredFile(
  kind: PrivateAssetKind,
  storagePath: string | null | undefined,
  localDir: string
): Promise<void> {
  if (!storagePath) return;
  if (STORAGE_DRIVER === 'local') {
    try {
      fs.unlinkSync(path.join(localDir, path.basename(storagePath)));
    } catch {
      // arquivo já ausente
    }
    return;
  }
  try {
    await getR2Client().send(
      new DeleteObjectCommand({
        Bucket: privateBucket(),
        Key: privateKeyFor(kind, storagePath),
      })
    );
  } catch {
    // objeto já ausente
  }
}

/**
 * Devolve uma presigned GET URL de curta duração para um objeto privado.
 * Retorna null no modo local (o chamador deve servir o arquivo do disco).
 */
export async function getPrivateSignedUrl(
  kind: PrivateAssetKind,
  storagePath: string,
  expiresInSeconds = 900
): Promise<string | null> {
  if (STORAGE_DRIVER === 'local') return null;
  const command = new GetObjectCommand({
    Bucket: privateBucket(),
    Key: privateKeyFor(kind, storagePath),
  });
  return getSignedUrl(getR2Client(), command, {
    expiresIn: Math.max(60, Math.min(3600, expiresInSeconds)),
  });
}

/** HEAD lógico / existência no modo local (para respostas 404 coerentes). */
export function localFileExists(localDir: string, storagePath: string): boolean {
  return fs.existsSync(path.join(localDir, path.basename(storagePath)));
}
