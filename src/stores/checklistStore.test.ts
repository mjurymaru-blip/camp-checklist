import { describe, it, expect, beforeEach } from 'vitest';
import { useChecklistStore } from './checklistStore';
import type { SavedRecipe } from '../types';

const sampleRecipe1: SavedRecipe = {
    id: 'r1',
    name: 'アヒージョ',
    meal: 'dinner',
    ingredients: ['エビ 100g', 'オリーブオイル 適量'],
    steps: ['スキレットで加熱する'],
    cookTime: '15分',
    tips: '弱火でじっくり',
    servings: 2,
    savedAt: '2026-11-01T00:00:00.000Z',
};

const sampleRecipe2: SavedRecipe = {
    id: 'r2',
    name: 'ホットサンド',
    meal: 'breakfast',
    ingredients: ['食パン 2枚', 'ハム 2枚', 'チーズ 1枚'],
    steps: ['挟んで焼く'],
    cookTime: '10分',
    tips: '焦げないように注意',
    servings: 1,
    savedAt: '2026-11-01T01:00:00.000Z',
};

describe('checklistStore recipe and archive data integrity', () => {
    beforeEach(() => {
        localStorage.clear();
        useChecklistStore.setState({
            checklists: [],
            savedRecipesByChecklist: {},
        });
    });

    it('merges recipes instead of overwriting when saveRecipes is called multiple times', () => {
        const store = useChecklistStore.getState();
        const checklistId = store.addChecklist('冬キャンプ');

        store.saveRecipes(checklistId, [sampleRecipe1]);
        expect(useChecklistStore.getState().getSavedRecipes(checklistId)).toHaveLength(1);

        // 2回目の追加で既存のr1が消えずr2が追記されること
        store.saveRecipes(checklistId, [sampleRecipe2]);
        const saved = useChecklistStore.getState().getSavedRecipes(checklistId);
        expect(saved).toHaveLength(2);
        expect(saved.map(r => r.name)).toEqual(['アヒージョ', 'ホットサンド']);

        // 同名・同mealのレシピを再追加した場合は重複せず更新されること
        const updatedRecipe1: SavedRecipe = { ...sampleRecipe1, id: 'r1-new', servings: 4 };
        store.saveRecipes(checklistId, [updatedRecipe1]);
        const afterUpdate = useChecklistStore.getState().getSavedRecipes(checklistId);
        expect(afterUpdate).toHaveLength(2);
        expect(afterUpdate[0].servings).toBe(4);
    });

    it('preserves saved recipes when archiving and unarchiving a checklist', () => {
        const store = useChecklistStore.getState();
        const checklistId = store.addChecklist('富士五湖キャンプ');
        store.saveRecipes(checklistId, [sampleRecipe1]);

        store.archiveChecklist(checklistId);
        expect(useChecklistStore.getState().getSavedRecipes(checklistId)).toHaveLength(1);

        store.unarchiveChecklist(checklistId);
        expect(useChecklistStore.getState().getSavedRecipes(checklistId)).toHaveLength(1);
    });

    it('copies saved recipes when duplicating a checklist', () => {
        const store = useChecklistStore.getState();
        const sourceId = store.addChecklist('元リスト');
        store.saveRecipes(sourceId, [sampleRecipe1, sampleRecipe2]);

        const duplicatedId = store.duplicateChecklist(sourceId);
        const duplicatedRecipes = useChecklistStore.getState().getSavedRecipes(duplicatedId);
        expect(duplicatedRecipes).toHaveLength(2);
        expect(duplicatedRecipes.map(r => r.name)).toEqual(['アヒージョ', 'ホットサンド']);
    });

    it('deletes saved recipes only when checklist is permanently deleted', () => {
        const store = useChecklistStore.getState();
        const checklistId = store.addChecklist('削除テスト');
        store.saveRecipes(checklistId, [sampleRecipe1]);

        store.deleteChecklist(checklistId);
        expect(useChecklistStore.getState().getSavedRecipes(checklistId)).toHaveLength(0);
    });
});

