/** Nombres de archivo y descargas. */
import { PRODUCT_SLUG } from '../brand';

/** `Jueves Noche!` → `jueves-noche` (sin acentos ni signos). */
export function slugify(s: string): string {
  return (
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || PRODUCT_SLUG
  );
}

/** Quita los caracteres que los sistemas de archivos no aceptan. */
export const safeFileName = (name: string): string => name.replace(/[\\/:*?"<>|]/g, '-').trim();

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName(name);
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
