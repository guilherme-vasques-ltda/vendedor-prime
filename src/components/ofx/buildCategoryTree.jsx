/**
 * Builds a flat list of category options with hierarchy labels.
 * E.g. "Despesas > Alimentação" for a child category.
 */
export function buildHierarchicalCategoryOptions(categories) {
  const catMap = {};
  categories.forEach(c => { catMap[c.id] = c; });

  // Find which categories are parents (have children)
  const parentIds = new Set();
  categories.forEach(c => {
    if (c.parent_id) parentIds.add(c.parent_id);
  });

  function getFullName(cat) {
    const parts = [];
    let current = cat;
    const visited = new Set();
    while (current) {
      if (visited.has(current.id)) break;
      visited.add(current.id);
      parts.unshift(current.nome);
      current = current.parent_id ? catMap[current.parent_id] : null;
    }
    return parts.join(' > ');
  }

  // Only show leaf categories (those that have no children)
  return categories
    .filter(c => !parentIds.has(c.id))
    .map(c => ({
      value: c.id,
      label: getFullName(c),
      sortKey: getFullName(c).toLowerCase(),
    }))
    .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
}