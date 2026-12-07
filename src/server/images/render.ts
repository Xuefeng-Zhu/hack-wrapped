import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { initWasm, Resvg } from '@resvg/resvg-wasm';
import satori from 'satori';
import type { Wrap } from '../db/wraps.ts';
import { wrapImageTemplate } from './template.tsx';

const resolve = createRequire(import.meta.url).resolve;
let assets: ReturnType<typeof loadAssets> | undefined;

async function loadAssets() {
  const [wasm, regular, bold] = await Promise.all([
    readFile(resolve('@resvg/resvg-wasm/index_bg.wasm')),
    readFile(resolve('@fontsource/roboto/files/roboto-latin-400-normal.woff')),
    readFile(resolve('@fontsource/roboto/files/roboto-latin-700-normal.woff')),
  ]);
  await initWasm(wasm);
  return [
    { name: 'Roboto', data: regular, weight: 400 as const },
    { name: 'Roboto', data: bold, weight: 700 as const },
  ];
}

export async function renderWrapImage(wrap: Wrap, format: 'og' | 'poster') {
  assets ??= loadAssets().catch(error => {
    assets = undefined;
    throw error;
  });
  const portrait = format === 'poster';
  const width = portrait ? 1080 : 1200;
  const height = portrait ? 1920 : 630;
  const svg = await satori(wrapImageTemplate(wrap, portrait), { width, height, fonts: await assets });
  const renderer = new Resvg(svg);
  try {
    const rendered = renderer.render();
    try {
      return Uint8Array.from(rendered.asPng());
    } finally {
      rendered.free();
    }
  } finally {
    renderer.free();
  }
}
