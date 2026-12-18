# SEQ-O1

Groovebox que corre 100 % en el navegador: pads, secuenciador por patterns, instrumentos sintetizados y control total desde el teclado.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # build estático en dist/
npm run check    # typecheck, lint, formato y tests (unitarios y de audio en Chrome)

docker build -t seq-o1 . && docker run --rm -p 8080:80 seq-o1   # build de producción con nginx
```

Necesita HTTPS en producción (los AudioWorklet lo exigen). El deploy en Dokploy está en [`docs/HANDOFF.md`](docs/HANDOFF.md#deploy-en-dokploy).

Estado, decisiones y mapa de teclado: [`docs/HANDOFF.md`](docs/HANDOFF.md), [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/KEYMAP.md`](docs/KEYMAP.md).
