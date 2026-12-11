// テスト用：船ごとの仕事（assignments）から、進行中の航海・依頼を読み書きする。
export const voyageOf = (state) => state.assignments?.[0]?.voyage ?? null;
export const contractOf = (state) => state.assignments?.[0]?.contract ?? null;
/** 進行中の仕事を置き換える。voyage と contract が両方 null なら仕事なし。 */
export const withAssignment = (state, voyage, contract) => ({
  ...state,
  assignments: voyage || contract
    ? [{ shipId: voyage?.shipId ?? state.assignments?.[0]?.shipId, contract, voyage }]
    : [],
});
