import { describe, it, expect } from 'vitest';
import { matchesSeason, matchesSearchText, selectAiCandidates } from './recipeFilterUtils';
import type { Recipe, UnifiedConditions, CookingGear, HeatSource } from '../types';

function makeRecipe(overrides: Partial<Recipe> & { id: string }): Recipe {
    return {
        name: `Recipe ${overrides.id}`,
        meal: 'dinner',
        description: 'テスト説明',
        ingredients: ['鶏肉', '塩'],
        requiredGear: [],
        usedGearIds: [],
        usedHeatSourceIds: [],
        steps: ['焼く'],
        cookTime: '15分',
        tips: 'コツ',
        season: ['spring', 'summer', 'autumn', 'winter'],
        difficulty: 'normal',
        cost: 'mid',
        ...overrides,
    };
}

const baseConditions: UnifiedConditions = {
    participants: 'solo',
    season: 'summer',
    mealType: 'dinner',
};

describe('recipeFilterUtils', () => {
    describe('matchesSeason', () => {
        it('matches explicit season', () => {
            expect(matchesSeason({ season: ['summer', 'autumn'] }, 'summer')).toBe(true);
            expect(matchesSeason({ season: ['winter'] }, 'summer')).toBe(false);
        });

        it('matches "all" for any season', () => {
            expect(matchesSeason({ season: ['all'] }, 'spring')).toBe(true);
            expect(matchesSeason({ season: ['all'] }, 'summer')).toBe(true);
            expect(matchesSeason({ season: ['all'] }, 'autumn')).toBe(true);
            expect(matchesSeason({ season: ['all'] }, 'winter')).toBe(true);
        });

        it('returns false when season is missing and filter is specified', () => {
            expect(matchesSeason({ season: undefined }, 'summer')).toBe(false);
            expect(matchesSeason({ season: [] }, 'summer')).toBe(false);
        });
    });

    describe('matchesSearchText', () => {
        it('matches name, ingredients, and tags case-insensitively', () => {
            const recipe = makeRecipe({
                id: 'r1',
                name: 'スキレットアヒージョ',
                ingredients: ['エビ', 'オリーブオイル'],
                tags: ['おつまみ', 'BBQ'],
            });
            expect(matchesSearchText(recipe, 'アヒージョ')).toBe(true);
            expect(matchesSearchText(recipe, 'エビ')).toBe(true);
            expect(matchesSearchText(recipe, 'bbq')).toBe(true);
            expect(matchesSearchText(recipe, 'カレー')).toBe(false);
        });
    });

    describe('selectAiCandidates', () => {
        it('caps candidates to maxCount (default 25)', () => {
            const recipes = Array.from({ length: 100 }, (_, i) =>
                makeRecipe({ id: `r-${i}`, season: ['summer'], meal: 'dinner' })
            );
            const selected = selectAiCandidates(recipes, baseConditions, [], []);
            expect(selected).toHaveLength(25);
        });

        it('includes season: ["all"] recipes in candidates', () => {
            const recipes = [
                makeRecipe({ id: 'all-1', season: ['all'], meal: 'dinner' }),
                makeRecipe({ id: 'winter-1', season: ['winter'], meal: 'dinner' }),
                makeRecipe({ id: 'summer-1', season: ['summer'], meal: 'dinner' }),
                makeRecipe({ id: 'summer-2', season: ['summer'], meal: 'dinner' }),
                makeRecipe({ id: 'summer-3', season: ['summer'], meal: 'dinner' }),
                makeRecipe({ id: 'summer-4', season: ['summer'], meal: 'dinner' }),
            ];
            const selected = selectAiCandidates(recipes, baseConditions, [], [], 25);
            const ids = selected.map(r => r.id);
            expect(ids).toContain('all-1');
            expect(ids).not.toContain('winter-1');
        });

        it('prioritizes recipes matching owned gear and heat sources without excluding gearless recipes', () => {
            const gears: CookingGear[] = [
                { id: 'skillet', name: 'スキレット', owned: true },
                { id: 'dutch-oven', name: 'ダッチオーブン', owned: false },
            ];
            const heats: HeatSource[] = [
                { id: 'gas-stove', name: 'ガスバーナー', owned: true },
                { id: 'wood-stove', name: '薪ストーブ', owned: false },
            ];

            const recipes = [
                makeRecipe({ id: 'unmatched-1', usedGearIds: ['dutch-oven'], usedHeatSourceIds: ['wood-stove'] }),
                makeRecipe({ id: 'unmatched-2', usedGearIds: ['dutch-oven'], usedHeatSourceIds: ['wood-stove'] }),
                makeRecipe({ id: 'gearless', usedGearIds: [], usedHeatSourceIds: [] }),
                makeRecipe({ id: 'perfect', usedGearIds: ['skillet'], usedHeatSourceIds: ['gas-stove'] }),
                makeRecipe({ id: 'unmatched-3', usedGearIds: ['dutch-oven'], usedHeatSourceIds: ['wood-stove'] }),
            ];

            // maxCount=2 → perfect(スコア4) と gearless(スコア2) が優先される
            const selected = selectAiCandidates(recipes, baseConditions, gears, heats, 2, () => 0);
            expect(selected.map(r => r.id)).toEqual(['perfect', 'gearless']);
        });

        it('relaxes conditions progressively when few recipes match strictly', () => {
            const recipes = [
                makeRecipe({ id: 'hard-winter', season: ['winter'], meal: 'dinner', difficulty: 'hard' }),
                makeRecipe({ id: 'easy-summer', season: ['summer'], meal: 'dinner', difficulty: 'easy' }),
            ];
            const strictConditions: UnifiedConditions = {
                ...baseConditions,
                difficulty: 'hard',
                cost: 'high',
            };
            const selected = selectAiCandidates(recipes, strictConditions, [], [], 10);
            // 厳密には0件だが緩和されて dinner レシピが返る
            expect(selected.length).toBeGreaterThan(0);
            expect(selected.map(r => r.id)).toContain('easy-summer');
        });

        it('returns empty array when allRecipes is empty', () => {
            expect(selectAiCandidates([], baseConditions, [], [])).toEqual([]);
        });
    });
});
