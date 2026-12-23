# SEQ-01

Groovebox que corre 100 % en el navegador: pads, secuenciador por patterns con polimetría y condiciones, instrumentos sintetizados (drums, FM4, SUBTRACT y el mono/duo LADDER), sampler con chop, ducking, FX en vivo, resampleo, vista PANEL con MAIN propia y presets propios, stems y links para compartir, con control total desde el teclado.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build estático en dist/
npm run check    # typecheck, lint, formato y tests (unitarios y de audio en Chrome)

docker build -t seq-01 . && docker run --rm -p 8080:80 seq-01   # build de producción con nginx
```

Necesita HTTPS en producción (los AudioWorklet lo exigen). Se publica en Vercel con `vercel.json`; los pasos están en [`docs/HANDOFF.md`](docs/HANDOFF.md#deploy-en-vercel).

Estado, decisiones y mapa de teclado: [`docs/HANDOFF.md`](docs/HANDOFF.md), [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/KEYMAP.md`](docs/KEYMAP.md).
