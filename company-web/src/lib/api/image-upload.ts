import { apiFetch } from "./client";

type UploadRequestResponse = {
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  uploadFolder: string;
  attachmentProof: string;
};

/** Sends a picture to the image service, records it, and returns its address. */
export async function uploadImage(category: "company_logo" | "promotion_image", parentId: string, file: File, token: string | null) {
  const request = await apiFetch<UploadRequestResponse>("/media/upload-requests", {
    method: "POST",
    token,
    body: { category, parentId, sizeBytes: file.size, mimeType: file.type },
  });

  const form = new FormData();
  form.append("file", file);
  form.append("fileName", file.name);
  form.append("publicKey", request.publicKey);
  form.append("signature", request.signature);
  form.append("expire", String(request.expire));
  form.append("token", request.token);
  form.append("folder", request.uploadFolder);

  const response = await fetch("https://upload.imagekit.io/api/v1/files/upload", { method: "POST", body: form });
  if (!response.ok) throw new Error("The picture could not be uploaded.");
  const { fileId } = (await response.json()) as { fileId: string };

  const { url } = await apiFetch<{ url: string }>("/media/attachments", {
    method: "POST",
    token,
    body: {
      category,
      parentId,
      fileId,
      token: request.token,
      expire: request.expire,
      attachmentProof: request.attachmentProof,
    },
  });
  return url;
}
