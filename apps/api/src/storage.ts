import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from './config';

export type StorageConfig = Pick<
  Config,
  | 'S3_ENDPOINT'
  | 'S3_PUBLIC_ENDPOINT'
  | 'S3_ACCESS_KEY'
  | 'S3_SECRET_KEY'
  | 'S3_BUCKET'
  | 'S3_FORCE_PATH_STYLE'
  | 'S3_REGION'
>;

export interface SignedUpload {
  url: string;
  /** Headers the browser must send with the PUT. */
  headers: Record<string, string>;
}

/** The only door to object storage. Nothing else in the API imports the S3 SDK. */
export interface Storage {
  getUploadUrl(
    key: string,
    opts: { contentType: string; size: number; expiresIn?: number },
  ): Promise<SignedUpload>;
  getDownloadUrl(key: string, opts?: { expiresIn?: number }): Promise<string>;
  /** Size and type of a stored object, or null if it does not exist. */
  statObject(key: string): Promise<{ size: number; contentType: string | undefined } | null>;
  deleteObject(key: string): Promise<void>;
}

const UPLOAD_TTL_SECONDS = 5 * 60;
const DOWNLOAD_TTL_SECONDS = 60 * 60;

export function createStorage(config: StorageConfig): Storage {
  const base = {
    region: config.S3_REGION,
    forcePathStyle: config.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
    // R2 rejects the SDK's default checksum headers on presigned URLs.
    requestChecksumCalculation: 'WHEN_REQUIRED' as const,
    responseChecksumValidation: 'WHEN_REQUIRED' as const,
  };
  // The API talks to the internal endpoint, but URLs handed to the browser are signed for the
  // public one: the host is part of the signature, so it cannot be swapped afterwards.
  const internal = new S3Client({ ...base, endpoint: config.S3_ENDPOINT });
  const signer = new S3Client({
    ...base,
    endpoint: config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT,
  });
  const Bucket = config.S3_BUCKET;

  return {
    async getUploadUrl(key, { contentType, size, expiresIn = UPLOAD_TTL_SECONDS }) {
      const url = await getSignedUrl(
        signer,
        new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size }),
        { expiresIn, signableHeaders: new Set(['content-type', 'content-length']) },
      );
      // The browser sets Content-Length itself; Content-Type must match what was signed.
      return { url, headers: { 'content-type': contentType } };
    },

    getDownloadUrl: (key, { expiresIn = DOWNLOAD_TTL_SECONDS } = {}) =>
      getSignedUrl(signer, new GetObjectCommand({ Bucket, Key: key }), { expiresIn }),

    async statObject(key) {
      try {
        const head = await internal.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { size: head.ContentLength ?? 0, contentType: head.ContentType };
      } catch (e) {
        const err = e as { name?: string; $metadata?: { httpStatusCode?: number } };
        if (err.name === 'NotFound' || err.$metadata?.httpStatusCode === 404) return null;
        throw e;
      }
    },

    async deleteObject(key) {
      await internal.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
  };
}
