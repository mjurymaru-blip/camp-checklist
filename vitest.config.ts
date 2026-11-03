/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const nodeMajor = Number(process.versions.node.split('.')[0]);

export default defineConfig({
    plugins: [react()],
    test: {
        globals: true,
        environment: nodeMajor >= 20 ? 'jsdom' : 'node',
        setupFiles: ['./src/test/setup.ts'],
        include: ['src/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
        coverage: {
            reporter: ['text', 'json', 'html'],
            exclude: ['node_modules/', 'src/test/'],
        },
    },
});
