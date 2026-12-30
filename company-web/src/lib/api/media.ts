import { apiFetch, ApiError } from "./client";

export type AssetCategory = "product_image" | "product_datasheet";

type UploadRequestResponse = {
  category: AssetCategory;
  parentId: string;
  visibility: "public" | "private";
  maxBytes: number;
  allowedMimeTypes: string[];
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  uploadFolder: string;
  attachmentProof: string;
};

type AttachResponse = {
  id: string;
  category: AssetCategory;
  parentId: string;
  visibility: "public" | "private";
  /** The address as the server stored it. */
  url: string;
};

function requestUpload(
  category: AssetCategory,
  parentId: string,
  file: File,
  token: string | null,
) {
  return apiFetch<UploadRequestResponse>("/media/upload-requests", {
    method: "POST",
    body: { category, parentId, sizeBytes: file.size, mimeType: file.type },
    token,
  });
}

function attachUpload(
  params: {
    category: AssetCategory;
    parentId: string;
    fileId: string;
    token: string;
    expire: number;
    attachmentProof: string;
  },
  authToken: string | null,
) {
  return apiFetch<AttachResponse>("/media/attachments", {
    method: "POST",
    body: params,
    token: authToken,
  });
}

/** Uploads straight to ImageKit from the browser using short-lived, signed upload params. */
async function uploadToImageKit(
  file: File,
  upload: UploadRequestResponse,
): Promise<{ fileId: string; url: string }> {
  const form = new FormData();
  form.set("file", file);
  form.set("fileName", file.name);
  form.set("publicKey", upload.publicKey);
  form.set("signature", upload.signature);
  form.set("token", upload.token);
  form.set("expire", String(upload.expire));
  form.set("folder", upload.uploadFolder);
  form.set("useUniqueFileName", "true");

  const res = await fetch("https://upload.imagekit.io/api/v1/files/upload", {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new ApiError(res.status, (body && body.message) || "Upload to ImageKit failed");
  }
  const body = (await res.json()) as { fileId: string; url: string };
  return body;
}

/** End-to-end: request signed params, upload to ImageKit, then attach. Returns the public URL to store. */
export async function uploadProductMedia(
  category: AssetCategory,
  productId: string,
  file: File,
  token: string | null,
): Promise<string> {
  const upload = await requestUpload(category, productId, file, token);
  const uploaded = await uploadToImageKit(file, upload);
  const attached = await attachUpload(
    {
      category,
      parentId: productId,
      fileId: uploaded.fileId,
      token: upload.token,
      expire: upload.expire,
      attachmentProof: upload.attachmentProof,
    },
    token,
  );
  return attached.url;
}
