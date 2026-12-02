# レシピ拡充に向けた改善計画（改訂版）

今後レシピデータを数百〜1,000件以上へ安全かつ快適に増やしていくための改善計画です。
実コードと実データ（327件）の照合により判明したボトルネック・既存バグ（重複ID 2件、`season: ["all"]` 10件の除外、手動検索の見出し表示バグ、フルコース生成時の不要な文字列結合）をあわせて解消します。

---

## 改善の全体像（優先度順）

| 優先度 | 項目 | 目的 |
| :---: | :--- | :--- |
| **高** | 1. AI提案の候補絞り込み＆上限サンプリング（Step 1 / Step 2） | プロンプト肥大化・APIコスト増・不要な全件処理の解消 |
| **高** | 2. ID重複チェック・Zod一本化検証・既存データ＆生成スクリプト修正 | レシピ追加時のデータ不備・ID衝突を入口とテストで確実に防止 |
| **中** | 3. Service Workerのレシピキャッシュ自動化＆耐障害性強化 | 新規JSON追加時の `sw.js` 更新漏れ防止・一部失敗時の安全な継続 |
| **中** | 4. 手動検索の見出し修正＆段階表示（「もっと見る」） | 既存表示バグの解消と大量ヒット時の描画負荷軽減 |
| **中** | 5. GitHub Actions CI の導入 | PR / Push / デプロイ時にテスト・レシピ検証・Lintを自動実行 |

> [!NOTE]
> **今回見送る項目（将来フェーズ）**
> 1,000〜2,000件超を見据えた「検索用軽量インデックスの先行ロード／カテゴリ別遅延読み込み」は、現時点（327件・約352KB）では設計複雑化に対する効果が薄いため、件数がさらに増えた段階で検討します。

---

## 変更内容の詳細

### 1. AI提案の候補絞り込み＆サンプリング（＋ `season: "all"` 対応）

#### [NEW] [recipeFilterUtils.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/utils/recipeFilterUtils.ts)
- `matchesSeason(recipe, season)`: レシピの `season` に指定季節または `'all'` が含まれる場合にマッチと判定する共通ヘルパー。
- `selectAiCandidates(allRecipes, conditions, ownedGears, ownedHeatSources, maxCount = 25)`:
  1. `season`（`'all'`対応）・`mealType`・`difficulty`・`cost`・`searchText` で事前絞り込み。
  2. **所持ギア・熱源の加点スコアリング**: ギア未設定のユーザーや `usedGearIds` / `usedHeatSourceIds` が空のレシピ（火を使わないメニュー等）を不当に除外しないよう、「所持ギア・熱源で完結できるレシピに加点して上位を優先し、不足時は緩和する」方式を採用。
  3. 候補が `maxCount`（デフォルト **25件**）を超える場合は、上位優先＋ランダムサンプリングで上限内に収める。
  4. 絞り込み結果が少なすぎる（例：5件未満）場合は、条件を段階的に緩和（コスト・難易度 → `mealType` → 全件）してフォールバック。

#### [MODIFY] [useMenuSuggestion.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/pages/MenuSuggestion/hooks/useMenuSuggestion.ts)
- `handleExecute`（Step 1）の AI モード候補抽出を `selectAiCandidates` に置き換え。
- `handleGenerateFullCourse`（Step 2）で未使用の `allRecipes` を渡さないように整理。
- `applyManualFilter` の季節判定も `matchesSeason` に統一し、`season: ["all"]` のレシピ（10件）が正しく検索に出るように修正。

#### [MODIFY] [geminiService.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/services/geminiService.ts)
- `generateCourseBasedOnDinner`（283行目付近）で、使っていない `recipeContext` を毎回全レシピ分文字列結合している `formatContext` 呼び出しを整理し、ギア・熱源の整形のみ行う。

---

### 2. ID重複チェック強化・Zod一本化検証・既存データ＆生成スクリプト修正

#### [MODIFY] [recipeSchema.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/schemas/recipeSchema.ts)
- `validateRecipes` 内で `Set<string>` を使って `id` の重複を検出し、2件目以降の重複レコードは警告ログを出力して除外する。

#### [MODIFY] 既存レシピの重複修正（JSON ＋ 元データ）
実データで確認された重複2件を、`public/recipes/` と生成元の `scripts/recipe_data/` の両方で修正します：
- [snack.json](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/public/recipes/snack.json) / [snack.js](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/scripts/recipe_data/snack.js): `chocolate-fondue`（同ファイル内で重複）を整理
- [soup.json](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/public/recipes/soup.json) / [soup.js](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/scripts/recipe_data/soup.js) および `snack.json` / `snack.js`: `miso-soup-instant` の重複を整理（内容を確認のうえ統合またはID変更）

#### [MODIFY] [generate_bulk_recipes.js](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/scripts/generate_bulk_recipes.js)
- 生成時に全カテゴリの `id` 重複チェックを実施し、重複があればエラーで停止するように安全機構を追加。

#### [NEW] [recipeData.test.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/schemas/recipeData.test.ts) & [MODIFY] [package.json](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/package.json)
- スキーマ定義の二重管理を避けるため、`src/schemas/recipeSchema.ts` の `RecipeSchema` を直接参照する Vitest テストとして `public/recipes/` の実JSONを検証：
  - `index.json` に登録された全JSONファイルが存在し、構文エラーがないこと
  - 全レシピが `RecipeSchema` に準拠すること
  - 全ファイル横断で `id` の重複がないこと
  - `public/recipes/` 内に `index.json` 未登録のJSONファイルが放置されていないこと
- `package.json` に `npm run validate:recipes`（`vitest run src/schemas/recipeData.test.ts`）を追加し、単独でも `npm run test` の一部としても実行可能にする。

---

### 3. Service Worker のレシピキャッシュ自動化＆耐障害性強化

#### [MODIFY] [sw.js](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/public/sw.js)
- 既存の相対パス設計（`getScopedUrls()`）を維持しつつ、`install` イベント時に `./recipes/index.json` を動的に `fetch` して全レシピJSONをキャッシュ対象へ展開（キャッシュバージョンを `camp-checklist-v4` へ更新）。
- レシピJSONの個別キャッシュ登録には `Promise.allSettled` を用い、1ファイルの取得失敗で Service Worker のインストール全体が失敗しないように耐障害性を強化。

---

### 4. 手動検索の見出しバグ修正＆段階表示（「もっと見る」）

#### [MODIFY] [index.tsx](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/pages/MenuSuggestion/index.tsx)
- **既存バグ修正**: 361行目付近の見出し分岐を `mode === 'manual'` の場合に「🔍 検索結果（○件）」が表示されるように修正（AI結果と手動検索結果の表示を明確に分離）。
- **段階表示**: 表示件数 state（`visibleCount`、初期値 `20`）を導入し、`recipes.slice(0, visibleCount)` のみ描画。未表示分があれば下部に「もっと見る（残り ○ 件）」ボタンを表示。
- 新規検索実行時・条件リセット時・入力画面へ戻る操作時に `visibleCount` を `20` にリセット。

---

### 5. GitHub Actions CI の導入

#### [NEW] [ci.yml](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/.github/workflows/ci.yml) & [MODIFY] [deploy.yml](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/.github/workflows/deploy.yml)
- `ci.yml` を追加し、`push` / `pull_request` 時に `npm run lint`、`npm run test`（実レシピ検証含む）、`npm run build` を自動実行。
- 既存の `deploy.yml` にも `npm run test` をビルド前に組み込み、検証が通ったコード・データのみ GitHub Pages にデプロイされるようにする。

---

## 検証計画

### 自動テスト
1. **[NEW] `src/utils/recipeFilterUtils.test.ts`**:
   - `season: ["all"]` がどの季節にもマッチすること
   - 所持ギア・熱源に合致するレシピが優先され、ギア未設定・道具不要レシピが不当に除外されないこと
   - 候補が上限（25件）を超えた場合に25件以下に収まること
   - 該当候補が少ない場合に段階的フォールバックが機能すること
2. **[MODIFY] [recipeSchema.test.ts](file:///home/hide/%E3%83%89%E3%82%AD%E3%83%A5%E3%83%A1%E3%83%B3%E3%83%88/git/camp-checklist/camp-checklist/src/schemas/recipeSchema.test.ts)**:
   - 重複 `id` を含む配列を渡した際、2件目が除外されて警告ログが出ること
3. **[NEW] `src/schemas/recipeData.test.ts`**:
   - `public/recipes/` の全レシピが Zod スキーマ準拠かつ ID 重複ゼロ・`index.json` 整合性 OK であること
4. **コマンド実行による確認**:
   - `npm run validate:recipes`
   - `npm run test`
   - `npm run lint`
   - `npm run build`
