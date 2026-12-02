
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Import data
import { meatRecipes } from './recipe_data/meat.js';
import { seafoodRecipes } from './recipe_data/seafood.js';
import { noodleRecipes } from './recipe_data/noodle.js';
import { riceRecipes } from './recipe_data/rice.js';
import { snackRecipes } from './recipe_data/snack.js';
import { vegetableRecipes } from './recipe_data/vegetable.js';
import { soupRecipes } from './recipe_data/soup.js';
import { convenienceRecipes } from './recipe_data/convenience.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.join(__dirname, '../public/recipes');

const writeJson = (filename, data) => {
    const filePath = path.join(OUTPUT_DIR, filename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    console.log(`Wrote ${data.length} recipes to ${filename}`);
};

const main = () => {
    // Ensure output directory exists (it should, but safety first)
    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    const categories = [
        ['meat.json', meatRecipes],
        ['seafood.json', seafoodRecipes],
        ['noodle.json', noodleRecipes],
        ['rice.json', riceRecipes],
        ['snack.json', snackRecipes],
        ['vegetable.json', vegetableRecipes],
        ['soup.json', soupRecipes],
        ['convenience.json', convenienceRecipes],
    ];

    // 重複IDチェック
    const seenIds = new Map();
    const duplicates = [];
    for (const [filename, list] of categories) {
        for (const recipe of list) {
            if (seenIds.has(recipe.id)) {
                duplicates.push(`${recipe.id} (${filename} & ${seenIds.get(recipe.id)})`);
            } else {
                seenIds.set(recipe.id, filename);
            }
        }
    }
    if (duplicates.length > 0) {
        console.error('Duplicate recipe IDs detected:\n - ' + duplicates.join('\n - '));
        process.exit(1);
    }

    console.log('Generating bulk recipes...');

    for (const [filename, list] of categories) {
        writeJson(filename, list);
    }

    const total = categories.reduce((sum, [, list]) => sum + list.length, 0);
    console.log(`All recipes generated successfully! Total count: ${total}`);
};

main();
