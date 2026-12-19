/**
 * Link para compartir desde la UI (spec §10): copiar el de un proyecto y, al entrar con
 * un `#p=…`, mostrar la preview. Nunca pisa el proyecto abierto sin preguntar.
 */
import { decodeShare, encodeShare, SHARE_PREFIX } from '../persistence/share';
import { useUi } from './ui';

/** URL completa de un hash de proyecto. */
export function shareUrl(hash: string): string {
  return `${location.origin}${location.pathname}${hash}`;
}

/** Si la URL trae un proyecto, lo lee y abre la preview (o avisa por qué no se pudo). */
export async function checkSharedLink(): Promise<void> {
  const hash = location.hash;
  if (!hash.startsWith(SHARE_PREFIX)) return;
  // El hash se saca enseguida: recargar no vuelve a preguntar.
  history.replaceState(null, '', location.pathname + location.search);
  try {
    useUi.getState().setShared(await decodeShare(hash));
  } catch (e) {
    useUi
      .getState()
      .showNotice(
        'No se pudo abrir el link',
        e instanceof Error ? e.message : 'El proyecto del link no es válido.',
      );
  }
}

export { encodeShare };
