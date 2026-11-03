import { z } from 'zod';

/** インポート可能なJSONファイルサイズ上限（5MB） */
export const MAX_IMPORT_FILE_SIZE = 5 * 1024 * 1024;

const CategorySchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    icon: z.string(),
    color: z.string(),
});

const ChecklistItemSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    categoryId: z.string().min(1),
    checked: z.boolean(),
    quantity: z.number().optional(),
    note: z.string().optional(),
});

const TemplateItemSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    categoryId: z.string().min(1),
    quantity: z.number().optional(),
    note: z.string().optional(),
});

const ChecklistSchema = z.object({
    id: z.string().min(1),
    title: z.string().min(1),
    campsite: z.string().optional(),
    date: z.string().optional(),
    items: z.array(ChecklistItemSchema),
    createdAt: z.string(),
    updatedAt: z.string(),
    isArchived: z.boolean(),
});

const TemplateSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    items: z.array(TemplateItemSchema),
});

const SavedRecipeSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    meal: z.string(),
    ingredients: z.array(z.string()),
    steps: z.array(z.string()),
    cookTime: z.string(),
    tips: z.string(),
    servings: z.number().optional(),
    savedAt: z.string(),
});

const CookingGearSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    owned: z.boolean(),
});

const HeatSourceSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    owned: z.boolean(),
});

const FavoriteRecipeSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    meal: z.string(),
    description: z.string(),
    ingredients: z.array(z.string()),
    steps: z.array(z.string()),
    cookTime: z.string(),
    tips: z.string(),
    servings: z.number().optional(),
    addedAt: z.string(),
});

const HistoryRecipeSchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    meal: z.string(),
    description: z.string(),
    suggestedAt: z.string(),
});

export const GearBackupSchema = z.object({
    cookingGears: z.array(CookingGearSchema).optional(),
    heatSources: z.array(HeatSourceSchema).optional(),
    favoriteRecipes: z.array(FavoriteRecipeSchema).optional(),
    recipeHistory: z.array(HistoryRecipeSchema).optional(),
    theme: z.enum(['auto', 'light', 'dark']).optional(),
    apiModel: z.string().regex(/^[a-zA-Z0-9._-]+$/, '無効なモデル名形式です').optional(),
});

export const TemplateImportSchema = z.object({
    type: z.literal('camp-checklist-template'),
    version: z.union([z.number(), z.string()]).optional(),
    template: z.object({
        id: z.string().optional(),
        name: z.string().min(1, 'テンプレート名が空です').max(100, 'テンプレート名が長すぎます'),
        items: z.array(
            z.object({
                id: z.string().optional(),
                name: z.string().min(1).max(200),
                categoryId: z.string().min(1).max(50),
                quantity: z.number().int().positive().max(9999).optional(),
                note: z.string().max(500).optional(),
            })
        ).max(500, 'アイテム数が上限を超えています'),
    }),
});

export type ValidatedTemplateImport = z.infer<typeof TemplateImportSchema>;

export function validateTemplateImport(data: unknown): {
    success: true;
    data: ValidatedTemplateImport;
} | {
    success: false;
    error: string;
} {
    const result = TemplateImportSchema.safeParse(data);
    if (result.success) {
        return { success: true, data: result.data };
    }
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.length ? `${firstIssue.path.join('.')}: ` : '';
    return {
        success: false,
        error: `${path}${firstIssue?.message || '無効なテンプレートファイルです'}`,
    };
}

export const BackupDataSchema = z.object({
    checklists: z.array(ChecklistSchema).optional(),
    templates: z.array(TemplateSchema).optional(),
    categories: z.array(CategorySchema).optional(),
    savedRecipesByChecklist: z.record(z.string(), z.array(SavedRecipeSchema)).optional(),
    gearData: GearBackupSchema.optional(),
    exportDate: z.string().optional(),
    version: z.union([z.string(), z.number()]).optional(),
}).refine(
    (data) =>
        data.checklists !== undefined ||
        data.templates !== undefined ||
        data.categories !== undefined ||
        data.savedRecipesByChecklist !== undefined ||
        data.gearData !== undefined,
    { message: '有効なバックアップデータが含まれていません' }
);

export type ValidatedBackupData = z.infer<typeof BackupDataSchema>;

export function validateBackupData(data: unknown): {
    success: true;
    data: ValidatedBackupData;
} | {
    success: false;
    error: string;
} {
    const result = BackupDataSchema.safeParse(data);
    if (result.success) {
        return { success: true, data: result.data };
    }
    const firstIssue = result.error.issues[0];
    const path = firstIssue?.path.length ? `${firstIssue.path.join('.')}: ` : '';
    return {
        success: false,
        error: `${path}${firstIssue?.message || '不正なバックアップ形式です'}`,
    };
}

