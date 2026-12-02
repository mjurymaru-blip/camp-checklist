import type { Recipe, UnifiedConditions, CookingGear, HeatSource } from '../types';

export const DEFAULT_AI_CANDIDATE_LIMIT = 25;
const MIN_CANDIDATE_THRESHOLD = 5;

/**
 * レシピが指定された季節にマッチするか判定する。
 * season 配列に指定季節または 'all' が含まれる場合に true を返す。
 */
export function matchesSeason(
    recipe: Pick<Recipe, 'season'>,
    season?: UnifiedConditions['season']
): boolean {
    if (!season) return true;
    if (!recipe.season || recipe.season.length === 0) return false;
    return recipe.season.includes(season) || recipe.season.includes('all');
}

/**
 * テキスト検索にマッチするか判定する（料理名・材料・タグ）。
 */
export function matchesSearchText(recipe: Recipe, searchText?: string): boolean {
    if (!searchText || !searchText.trim()) return true;
    const searchLower = searchText.trim().toLowerCase();
    const nameMatch = recipe.name.toLowerCase().includes(searchLower);
    const ingredientMatch = recipe.ingredients.some(i => i.toLowerCase().includes(searchLower));
    const tagMatch = recipe.tags?.some(t => t.toLowerCase().includes(searchLower)) ?? false;
    return nameMatch || ingredientMatch || tagMatch;
}

/**
 * Fisher-Yates シャッフル（元の配列を変更しない）
 */
function shuffle<T>(items: T[], rng: () => number): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
}

/**
 * 所持ギア・熱源との適合スコアを計算する。
 * ギア未設定ユーザーや、道具・熱源不要（空配列）のレシピが不当に除外されない加点方式。
 */
function scoreByOwnedGear(
    recipe: Recipe,
    ownedGearIds: Set<string>,
    ownedHeatIds: Set<string>
): number {
    let score = 0;

    if (ownedGearIds.size > 0) {
        const required = recipe.usedGearIds ?? [];
        if (required.length === 0) {
            score += 1; // 特別な調理器具不要
        } else if (required.every(id => ownedGearIds.has(id))) {
            score += 2; // 所持ギアで完結
        } else if (required.some(id => ownedGearIds.has(id))) {
            score += 1; // 一部所持
        }
    }

    if (ownedHeatIds.size > 0) {
        const required = recipe.usedHeatSourceIds ?? [];
        if (required.length === 0) {
            score += 1; // 火を使わない等
        } else if (required.every(id => ownedHeatIds.has(id))) {
            score += 2; // 所持熱源で完結
        } else if (required.some(id => ownedHeatIds.has(id))) {
            score += 1; // 一部所持
        }
    }

    return score;
}

/**
 * AI提案（Step 1）に渡すレシピ候補を条件で絞り込み、上限件数以内にサンプリングする。
 * - 条件に一致する候補が少ない場合は段階的に条件を緩和する
 * - 所持ギア・熱源に合致するレシピを優先しつつ、同スコア内はランダムに抽出する
 */
export function selectAiCandidates(
    allRecipes: Recipe[],
    conditions: UnifiedConditions,
    ownedGears: CookingGear[],
    ownedHeatSources: HeatSource[],
    maxCount: number = DEFAULT_AI_CANDIDATE_LIMIT,
    rng: () => number = Math.random
): Recipe[] {
    if (allRecipes.length === 0 || maxCount <= 0) return [];

    // 段階1: 全条件（季節 + 食事タイプ + 難易度 + コスト + キーワード）
    let candidates = allRecipes.filter(r =>
        matchesSeason(r, conditions.season) &&
        r.meal === conditions.mealType &&
        (!conditions.difficulty || r.difficulty === conditions.difficulty) &&
        (!conditions.cost || r.cost === conditions.cost) &&
        matchesSearchText(r, conditions.searchText)
    );

    // 段階2: 難易度・コストを緩和
    if (candidates.length < MIN_CANDIDATE_THRESHOLD) {
        const relaxed = allRecipes.filter(r =>
            matchesSeason(r, conditions.season) &&
            r.meal === conditions.mealType &&
            matchesSearchText(r, conditions.searchText)
        );
        if (relaxed.length > candidates.length) candidates = relaxed;
    }

    // 段階3: キーワードも緩和（季節 + 食事タイプ）
    if (candidates.length < MIN_CANDIDATE_THRESHOLD) {
        const relaxed = allRecipes.filter(r =>
            matchesSeason(r, conditions.season) &&
            r.meal === conditions.mealType
        );
        if (relaxed.length > candidates.length) candidates = relaxed;
    }

    // 段階4: 季節も緩和（食事タイプのみ）
    if (candidates.length < MIN_CANDIDATE_THRESHOLD) {
        const relaxed = allRecipes.filter(r => r.meal === conditions.mealType);
        if (relaxed.length > candidates.length) candidates = relaxed;
    }

    // 段階5: フォールバック（全件）
    if (candidates.length === 0) {
        candidates = allRecipes;
    }

    const ownedGearIds = new Set(ownedGears.filter(g => g.owned).map(g => g.id));
    const ownedHeatIds = new Set(ownedHeatSources.filter(h => h.owned).map(h => h.id));

    // スコアごとにグループ化し、高スコア帯から同スコア内シャッフルでサンプリング
    const buckets = new Map<number, Recipe[]>();
    for (const recipe of candidates) {
        const score = scoreByOwnedGear(recipe, ownedGearIds, ownedHeatIds);
        const list = buckets.get(score);
        if (list) {
            list.push(recipe);
        } else {
            buckets.set(score, [recipe]);
        }
    }

    const sortedScores = [...buckets.keys()].sort((a, b) => b - a);
    const selected: Recipe[] = [];
    for (const score of sortedScores) {
        if (selected.length >= maxCount) break;
        const shuffled = shuffle(buckets.get(score)!, rng);
        selected.push(...shuffled.slice(0, maxCount - selected.length));
    }

    return selected;
}
