import { uploadImage } from "./image-upload";

/** Create the company draft first; logo upload needs a real companyId as parentId. */
export async function uploadCompanyLogo(companyId: string, file: File, token: string | null) {
  await uploadImage("company_logo", companyId, file, token);
}
