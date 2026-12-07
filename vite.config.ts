import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { localApi } from './scripts/local-api.ts';

export default defineConfig({ plugins: [react(), localApi()] });
