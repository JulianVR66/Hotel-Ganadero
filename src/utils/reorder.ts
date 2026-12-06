export function applyTabOrder<T>(
  items: T[],
  getId: (item: T) => string,
  customOrder?: string[],
  newItemPosition: 'end' | 'start' = 'end'
): T[] {
  if (!customOrder || customOrder.length === 0 || items.length <= 1) {
    return items;
  }

  const rank = new Map<string, number>();
  customOrder.forEach((id, idx) => {
    if (!rank.has(id)) rank.set(id, idx);
  });

  const ranked: Array<{ item: T; order: number }> = [];
  const unranked: T[] = [];

  for (const item of items) {
    const pos = rank.get(getId(item));
    if (pos !== undefined) {
      ranked.push({ item, order: pos });
    } else {
      unranked.push(item);
    }
  }

  ranked.sort((a, b) => a.order - b.order);
  const rankedItems = ranked.map((r) => r.item);

  return newItemPosition === 'start'
    ? [...unranked, ...rankedItems]
    : [...rankedItems, ...unranked];
}

export function computeReorderedFullIds(
  allIdsInDisplayOrder: string[],
  visibleIds: string[],
  draggedId: string,
  targetId: string,
  position: 'before' | 'after'
): string[] {
  if (draggedId === targetId) return allIdsInDisplayOrder;

  const visibleSet = new Set(visibleIds);
  if (!visibleSet.has(draggedId) || !visibleSet.has(targetId)) {
    return allIdsInDisplayOrder;
  }

  const currentVisibleOrder = allIdsInDisplayOrder.filter((id) =>
    visibleSet.has(id)
  );
  const withoutDragged = currentVisibleOrder.filter((id) => id !== draggedId);
  const targetIdx = withoutDragged.indexOf(targetId);
  if (targetIdx === -1) return allIdsInDisplayOrder;

  const insertAt = position === 'before' ? targetIdx : targetIdx + 1;
  const nextVisibleOrder = [
    ...withoutDragged.slice(0, insertAt),
    draggedId,
    ...withoutDragged.slice(insertAt),
  ];

  let visibleCursor = 0;
  return allIdsInDisplayOrder.map((id) =>
    visibleSet.has(id) ? nextVisibleOrder[visibleCursor++] : id
  );
}
