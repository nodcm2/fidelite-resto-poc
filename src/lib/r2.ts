import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { newToken } from "./ids";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_BYTES = 2 * 1024 * 1024;

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID?.trim() &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim() &&
      process.env.R2_PUBLIC_URL?.trim(),
  );
}

export async function uploadPublicImage(
  file: File,
  folder: "logos" | "offers",
): Promise<string> {
  if (!isR2Configured()) {
    throw Object.assign(
      new Error("Cloudflare R2 n'est pas configuré. L'application fonctionne sans images."),
      { status: 503 },
    );
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    throw Object.assign(new Error("Formats acceptés : JPEG, PNG ou WebP."), { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    throw Object.assign(new Error("L'image doit faire moins de 2 Mo."), { status: 400 });
  }

  const extension = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const key = `${folder}/${newToken(12)}.${extension}`;
  const body = Buffer.from(await file.arrayBuffer());
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${process.env.R2_ACCOUNT_ID!.trim()}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!.trim(),
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!.trim(),
    },
  });

  await client.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!.trim(),
      Key: key,
      Body: body,
      ContentType: file.type,
    }),
  );

  return `${process.env.R2_PUBLIC_URL!.trim().replace(/\/$/, "")}/${key}`;
}
