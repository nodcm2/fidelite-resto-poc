import { jsonError } from "@/lib/http";
import { uploadPublicImage } from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError("Fichier invalide.", 400);
  }

  const file = form.get("file");
  const folder = form.get("folder");
  if (!(file instanceof File)) {
    return jsonError("Ajoutez une image JPEG, PNG ou WebP.", 400);
  }
  if (folder !== "logos" && folder !== "offers") {
    return jsonError("Type d'image invalide.", 400);
  }

  try {
    const url = await uploadPublicImage(file, folder);
    return Response.json({ url });
  } catch (error) {
    const status = typeof error === "object" && error && "status" in error ? Number(error.status) : 500;
    return jsonError(error instanceof Error ? error.message : "Téléversement impossible.", status);
  }
}
