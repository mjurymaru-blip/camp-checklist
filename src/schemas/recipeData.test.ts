/// <reference types="node" />
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { RecipeSchema } from './recipeSchema';

const RECIPES_DIR = path.resolve(process.cwd(), 'public/recipes');
const INDEX_PATH = path.join(RECIPES_DIR, 'index.json');

interface RecipeIndex {
    files: string[];
}

function loadIndex(): RecipeIndex {
    const raw = fs.readFileSync(INDEX_PATH, 'utf-8');
    return JSON.parse(raw) as RecipeIndex;
}

describe('public/recipes data integrity', () => {
    it('index.json lists valid existing JSON files and no unregistered JSON files exist', () => {
        const index = loadIndex();
        expect(Array.isArray(index.files)).toBe(true);
        expect(index.files.length).toBeGreaterThan(0);

        for (const file of index.files) {
            expect(file).toMatch(/^[a-zA-Z0-9_-]+\.json$/);
            expect(fs.existsSync(path.join(RECIPES_DIR, file))).toBe(true);
        }

        const actualJsonFiles = fs
            .readdirSync(RECIPES_DIR)
            .filter(f => f.endsWith('.json') && f !== 'index.json')
            .sort();
        const indexedFiles = [...index.files].sort();

        expect(actualJsonFiles).toEqual(indexedFiles);
    });

    it('all recipes conform to RecipeSchema and have unique IDs across all files', () => {
        const index = loadIndex();
        const seenIds = new Map<string, string>();
        const schemaErrors: string[] = [];
        const duplicateErrors: string[] = [];

        for (const file of index.files) {
            const raw = fs.readFileSync(path.join(RECIPES_DIR, file), 'utf-8');
            const parsed: unknown = JSON.parse(raw);
            expect(Array.isArray(parsed), `${file} must be a JSON array`).toBe(true);

            for (const [idx, item] of (parsed as unknown[]).entries()) {
                const result = RecipeSchema.safeParse(item);
                if (!result.success) {
                    const issue = result.error.issues[0];
                    schemaErrors.push(`${file}[${idx}]: ${issue.path.join('.')} - ${issue.message}`);
                    continue;
                }

                const { id, name } = result.data;
                if (seenIds.has(id)) {
                    duplicateErrors.push(`"${id}" (${name} in ${file}) duplicates ${seenIds.get(id)}`);
                } else {
                    seenIds.set(id, `${file} (${name})`);
                }
            }
        }

        expect(schemaErrors, `Schema validation errors:\n${schemaErrors.join('\n')}`).toEqual([]);
        expect(duplicateErrors, `Duplicate recipe IDs:\n${duplicateErrors.join('\n')}`).toEqual([]);
        expect(seenIds.size).toBeGreaterThan(0);
    });
});
