// /regions 와 /categories 응답을 "지역 고르기 → 업종 고르기" 목록으로 바꾼다.

export function buildCatalog(regionsBody, categoriesBody) {
  const cats = new Map((categoriesBody?.categories || []).map((c) => [c.key, c]));
  const regions = regionsBody?.regions || [];
  const byId = new Map(regions.map((r) => [r.id, r]));

  const out = [];
  for (const r of regions) {
    const leaves = (r.leaves || []).filter((l) => l.published && cats.has(l.key));
    if (!leaves.length) continue;
    const parent = r.parent_id ? byId.get(r.parent_id) : null;
    out.push({
      slug: r.slug,
      name: r.name_ko,
      parent: parent ? shortSido(parent.name_ko) : null,
      label: parent ? `${shortSido(parent.name_ko)} ${r.name_ko}` : r.name_ko,
      aliases: r.aliases || [],
      leaves: leaves
        .map((l) => {
          const c = cats.get(l.key);
          const group = c.parent_key ? cats.get(c.parent_key) : null;
          return { key: l.key, name: c.name_ko, group: group?.name_ko || "기타", weeks: l.weeks_measured };
        })
        .sort((a, b) => a.group.localeCompare(b.group, "ko") || a.name.localeCompare(b.name, "ko")),
    });
  }
  out.sort((a, b) => (a.parent || a.name).localeCompare(b.parent || b.name, "ko") || a.name.localeCompare(b.name, "ko"));
  return { regions: out };
}

export function findPair(catalog, regionSlug, leafKey) {
  const region = catalog.regions.find((r) => r.slug === regionSlug);
  const leaf = region?.leaves.find((l) => l.key === leafKey);
  return region && leaf ? { region, leaf } : null;
}

function shortSido(name) {
  return String(name)
    .replace(/특별자치도$|특별자치시$|광역시$|특별시$/, "")
    .replace(/^(충청|경상|전라)(북|남)도$/, (_, a, b) => ({ 충청: "충", 경상: "경", 전라: "전" })[a] + b)
    .replace(/도$/, "");
}
