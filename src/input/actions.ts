/** Registro central de acciones: `actionId → handler`. El keymap apunta acá. */
export type ActionDef = {
  id: string;
  label: string;
  /** Si la autorrepetición del teclado vuelve a dispararla (BPM, encoders). */
  repeat?: boolean;
  run: () => void;
  /** Para teclas mantenidas (M, B, N…): se llama al soltar la tecla o al perder el foco. */
  release?: () => void;
};

const registry = new Map<string, ActionDef>();

export function registerActions(defs: readonly ActionDef[]): () => void {
  for (const d of defs) registry.set(d.id, d);
  return () => {
    for (const d of defs) if (registry.get(d.id) === d) registry.delete(d.id);
  };
}

export function getAction(id: string): ActionDef | undefined {
  return registry.get(id);
}
