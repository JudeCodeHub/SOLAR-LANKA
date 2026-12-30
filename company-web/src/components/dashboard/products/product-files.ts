import type { AssetCategory } from "@/lib/api/media";
import type { Product } from "@/lib/api/products";

/** Each file once, although it is recorded both as a link and as an upload. */
function filesOf(product: Product, links: string[] | null, category: AssetCategory) {
  const urls = [...(links ?? []), ...product.media.filter((m) => m.category === category).map((m) => m.url)];
  return [...new Map(urls.map((url) => [url.split("?")[0], url])).values()];
}

/** In display order: the first is the main photo. */
export const photosOf = (product: Product) => filesOf(product, product.imageUrls, "product_image");
export const datasheetsOf = (product: Product) => filesOf(product, product.datasheetUrls, "product_datasheet");
