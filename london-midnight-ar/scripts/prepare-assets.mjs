import { cp, mkdir } from 'node:fs/promises';

const destination = new URL('../public/ar/wasm/', import.meta.url);
await mkdir(destination, { recursive: true });
await cp(new URL('../node_modules/@mediapipe/tasks-vision/wasm/', import.meta.url),
  destination, { recursive: true });
