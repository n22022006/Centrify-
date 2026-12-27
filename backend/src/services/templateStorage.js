import fs from 'fs';
import path from 'path';
import { supabaseAdmin, isSupabaseConfigured } from '../config/supabase.js';

const BUCKET_NAME = process.env.SUPABASE_TEMPLATES_BUCKET || 'templates';
const UPLOADS_ROOT = path.resolve(process.cwd(), 'uploads', 'templates');

let bucketReady = false;

function ensureLocalUploadsDir() {
  if (!fs.existsSync(UPLOADS_ROOT)) {
    fs.mkdirSync(UPLOADS_ROOT, { recursive: true });
  }
}

export function resolveLocalTemplatePath(fileUrl) {
  const filename = path.basename(String(fileUrl || ''));
  if (!filename) {
    throw new Error('Template file path is missing.');
  }
  const fullPath = path.resolve(UPLOADS_ROOT, filename);
  if (!fullPath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid template file path.');
  }
  return fullPath;
}

export function isRemoteUrl(fileUrl) {
  return /^https?:\/\//i.test(String(fileUrl || ''));
}

async function ensureSupabaseBucket() {
  if (bucketReady || !isSupabaseConfigured() || !supabaseAdmin) return bucketReady;

  try {
    const { data: buckets, error } = await supabaseAdmin.storage.listBuckets();
    if (error) {
      console.warn('[templateStorage] Could not list buckets:', error.message);
      return false;
    }

    const exists = (buckets || []).some((b) => b.name === BUCKET_NAME || b.id === BUCKET_NAME);
    if (!exists) {
      const { error: createErr } = await supabaseAdmin.storage.createBucket(BUCKET_NAME, {
        public: true,
        fileSizeLimit: 10 * 1024 * 1024,
        allowedMimeTypes: ['image/png', 'image/jpeg', 'application/pdf'],
      });
      if (createErr && !String(createErr.message || '').toLowerCase().includes('already exists')) {
        console.warn('[templateStorage] Could not create bucket:', createErr.message);
        return false;
      }
      console.log(`[templateStorage] Created public Supabase Storage bucket "${BUCKET_NAME}".`);
    }

    bucketReady = true;
    return true;
  } catch (err) {
    console.warn('[templateStorage] Bucket check failed:', err.message);
    return false;
  }
}

/**
 * Uploads a certificate template to Supabase Storage for persistent production hosting
 * (e.g. Render ephemeral disks). Falls back seamlessly to local /uploads/templates.
 */
export async function storeTemplateFile({ filename, buffer, contentType }) {
  const hasBucket = await ensureSupabaseBucket();

  if (hasBucket && supabaseAdmin) {
    try {
      const storagePath = filename;
      const { error } = await supabaseAdmin.storage
        .from(BUCKET_NAME)
        .upload(storagePath, buffer, {
          contentType,
          upsert: false,
        });

      if (!error) {
        const { data: publicData } = supabaseAdmin.storage
          .from(BUCKET_NAME)
          .getPublicUrl(storagePath);

        if (publicData?.publicUrl) {
          return {
            fileUrl: publicData.publicUrl,
            storage: 'supabase',
          };
        }
      } else {
        console.warn('[templateStorage] Supabase upload failed, falling back to local disk:', error.message);
      }
    } catch (err) {
      console.warn('[templateStorage] Supabase upload exception, falling back to local disk:', err.message);
    }
  }

  ensureLocalUploadsDir();
  const fullPath = path.join(UPLOADS_ROOT, path.basename(filename));
  fs.writeFileSync(fullPath, buffer);
  return {
    fileUrl: `/uploads/templates/${path.basename(filename)}`,
    storage: 'local',
  };
}

/**
 * Reads template bytes from either a remote Supabase Storage URL or local /uploads/templates.
 */
export async function readTemplateBytes(fileUrl) {
  if (isRemoteUrl(fileUrl)) {
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch template file from storage (${response.status}).`);
    }
    return Buffer.from(await response.arrayBuffer());
  }

  const fullPath = resolveLocalTemplatePath(fileUrl);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Template file not found on server.');
  }
  return fs.readFileSync(fullPath);
}

/**
 * Checks whether a stored template file is reachable (local or remote).
 */
export function isValidTemplateUrl(fileUrl) {
  const raw = String(fileUrl || '').trim();
  return raw.startsWith('/uploads/templates/') || isRemoteUrl(raw);
}

/**
 * Removes a template file from Supabase Storage or local disk cleanly.
 */
export async function deleteTemplateFile(fileUrl) {
  if (!fileUrl) return;
  try {
    if (isRemoteUrl(fileUrl) && supabaseAdmin) {
      const marker = `/object/public/${BUCKET_NAME}/`;
      const idx = fileUrl.indexOf(marker);
      if (idx !== -1) {
        const objectPath = decodeURIComponent(fileUrl.slice(idx + marker.length).split('?')[0]);
        await supabaseAdmin.storage.from(BUCKET_NAME).remove([objectPath]);
      }
      return;
    }

    const fullPath = resolveLocalTemplatePath(fileUrl);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  } catch (err) {
    console.warn('[templateStorage] Cleanup warning:', err.message);
  }
}
