export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const BACKGROUND_MAX_BYTES = 15 * 1024 * 1024;
export function imageUploadError(files: File[], kind: 'photos' | 'background'): string | null {
  if (kind === 'photos' && files.length > 10) return 'Puedes enviar hasta 10 fotografías por solicitud.';
  const maxBytes = kind === 'photos' ? PHOTO_MAX_BYTES : BACKGROUND_MAX_BYTES;
  const types: Record<string, string[]> = { 'image/png': ['png'], 'image/jpeg': ['jpg', 'jpeg'], 'image/jpg': ['jpg', 'jpeg'], 'image/webp': ['webp'] };
  if (files.some(file => !types[file.type]?.includes(file.name.split('.').at(-1)?.toLowerCase() ?? ''))) return 'Formato no válido. Usa PNG, JPG o WebP; SVG y otros formatos no están permitidos.';
  if (files.some(file => file.size === 0 || file.size > maxBytes)) return `Cada imagen debe tener contenido y pesar como máximo ${maxBytes / 1024 / 1024} MB.`;
  return null;
}
