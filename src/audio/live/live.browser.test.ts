import { describe, expect, it } from 'vitest';
import { LIMITER_LOOKAHEAD } from '../clock';
import { createEngine } from '../engine';
import { loadSynthWorklet } from '../engines/synth/node';
import { TEST_SR } from '../testing/render';

/** Espera a que el worklet haya procesado los mensajes anteriores. */
function ping(port: MessagePort): Promise<void> {
  return new Promise((resolve) => {
    const prev = port.onmessage;
    port.onmessage = (e: MessageEvent<{ t: string }>) => {
      if (e.data.t === 'pong') {
        port.onmessage = prev;
        resolve();
      } else prev?.call(port, e);
    };
    port.postMessage({ t: 'ping', id: 1 });
  });
}

describe('worklets de la Fase 7', () => {
  it('FX en vivo en el punto perform: el stutter repite el fragmento y vuelve a la entrada', async () => {
    const seconds = 1.5;
    const ctx = new OfflineAudioContext(2, Math.round(TEST_SR * seconds), TEST_SR);
    expect(await loadSynthWorklet(ctx)).toBe(true);
    const engine = createEngine(ctx, { meters: false });
    const node = new AudioWorkletNode(ctx, 'seq-01-live', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [2],
      channelCount: 2,
      channelCountMode: 'explicit',
    });
    engine.perform.input.disconnect(engine.perform.output);
    engine.perform.input.connect(node).connect(engine.perform.output);
    // Un barrido de frecuencia: cada momento suena distinto, así se ve qué se repite.
    const osc = ctx.createOscillator();
    osc.frequency.setValueAtTime(200, 0);
    osc.frequency.linearRampToValueAtTime(1200, seconds);
    const g = ctx.createGain();
    g.gain.value = 0.3;
    osc.connect(g).connect(engine.input);
    osc.start(0);
    const L = 0.1;
    node.port.postMessage({ t: 'start', fx: 'stutter16', time: 0.4, len: Math.round(L * TEST_SR) });
    node.port.postMessage({ t: 'stop', fx: 'stutter16', time: 0.8 });
    await ping(node.port);
    const y = (await ctx.startRendering()).getChannelData(0);
    // El limiter retrasa la salida 6 ms: el stutter que entra en 0,4 s sale en 0,406 s.
    const at = (s: number) => Math.round((s + LIMITER_LOOKAHEAD) * TEST_SR);
    let diff = 0;
    let energy = 0;
    for (let i = 0; i < at(L) - at(0.01); i++) {
      diff += (y[at(0.4 + L) + i]! - y[at(0.4) + i]!) ** 2;
      energy += y[at(0.4) + i]! ** 2;
    }
    // La segunda vuelta repite la primera (salvo el crossfade del final).
    expect(diff / energy).toBeLessThan(1e-3);
    // Sin el stutter, el barrido sigue: la misma ventana más tarde ya es otra cosa.
    let diffDry = 0;
    for (let i = 0; i < at(L) - at(0.01); i++)
      diffDry += (y[at(1.0 + L) + i]! - y[at(1.0) + i]!) ** 2;
    expect(diffDry / energy).toBeGreaterThan(0.2);
  });

  it('captura del resampleo: copia de `from` a `to` y entrega en tandas', async () => {
    const seconds = 1;
    const ctx = new OfflineAudioContext(2, TEST_SR * seconds, TEST_SR);
    expect(await loadSynthWorklet(ctx)).toBe(true);
    const node = new AudioWorkletNode(ctx, 'seq-01-capture', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      channelCount: 2,
      channelCountMode: 'explicit',
    });
    const sink = ctx.createGain();
    sink.gain.value = 0;
    node.connect(sink).connect(ctx.destination);
    const osc = ctx.createOscillator();
    osc.frequency.value = 441;
    osc.connect(node);
    osc.start(0);
    const chunks: Float32Array[] = [];
    const done = new Promise<number>((resolve) => {
      node.port.onmessage = (
        e: MessageEvent<{ t: string; l: Float32Array; frames: number; dropped: number }>,
      ) => {
        if (e.data.t === 'chunk') chunks.push(e.data.l.slice(0, e.data.frames));
        if (e.data.t === 'done') resolve(e.data.dropped);
      };
    });
    node.port.postMessage({ t: 'arm', from: 0.1, to: 0.8 });
    await new Promise((r) => setTimeout(r, 50));
    await ctx.startRendering();
    expect(await done).toBe(0);
    const total = chunks.reduce((n, c) => n + c.length, 0);
    expect(total).toBe(Math.round(0.8 * TEST_SR) - Math.round(0.1 * TEST_SR));
    // Más de una tanda: 0,7 s en buffers de 0,5 s.
    expect(chunks.length).toBe(2);
    // Arranca en fase con el seno (441 Hz → 100 muestras por ciclo a 44,1 kHz).
    const first = chunks[0]!;
    const expected = Math.sin((2 * Math.PI * 441 * Math.round(0.1 * TEST_SR)) / TEST_SR);
    expect(first[0]).toBeCloseTo(expected, 3);
  });
});
