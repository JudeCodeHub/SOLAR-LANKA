import { apiFetch } from "./client";

type UploadRequestResponse = {
  category: string;
  parentId: string;
  token: string;
  expire: number;
  signature: string;
  publicKey: string;
  uploadFolder: string;
  attachmentProof: string;
};

/** Create the company draft first; logo upload needs a real companyId as parentId. */
export async function uploadCompanyLogo(
  companyId: string,
  file: File,
  token: string | null,
) {
  const uploadRequest = await apiFetch<UploadRequestResponse>(
    "/media/upload-requests",
    {
      method: "POST",
      token,
      body: {
        category: "company_logo",
        parentId: companyId,
        sizeBytes: file.size,
        mimeType: file.type,
      },
    },
  );

  const form = new FormData();
  form.append("file", file);
  form.append("fileName", file.name);
  form.append("publicKey", uploadRequest.publicKey);
  form.append("signature", uploadRequest.signature);
  form.append("expire", String(uploadRequest.expire));
  form.append("token", uploadRequest.token);
  form.append("folder", uploadRequest.uploadFolder);

  const imagekitRes = await fetch(
    "https://upload.imagekit.io/api/v1/files/upload",
    { method: "POST", body: form },
  );
  if (!imagekitRes.ok) {
    throw new Error("Logo upload to ImageKit failed");
  }
  const { fileId } = (await imagekitRes.json()) as { fileId: string };

  await apiFetch("/media/attachments", {
    method: "POST",
    token,
    body: {
      category: "company_logo",
      parentId: companyId,
      fileId,
      token: uploadRequest.token,
      expire: uploadRequest.expire,
      attachmentProof: uploadRequest.attachmentProof,
    },
  });
}
