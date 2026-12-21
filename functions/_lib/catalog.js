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
          return { key: l.key, name: c.name_ko, group: group?.name_ko || "기타", weeksMeasured: l.weeks_measured };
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

// 화면으로 보낼 때는 업종 이름을 지역마다 되풀이하지 않게 업종 사전을 한 번만 싣고,
// 지역에는 [업종 번호, 측정 주 수]만 둔다(357KB → 약 32KB, gzip 6KB). 화면은 expandCatalog로 원래 모양을 되살린다.
export function packCatalog(catalog) {
  const index = new Map();
  const leaves = [];
  const regions = catalog.regions.map((r) => ({
    slug: r.slug,
    name: r.name,
    parent: r.parent,
    aliases: r.aliases,
    l: r.leaves.flatMap((l) => {
      if (!index.has(l.key)) {
        index.set(l.key, leaves.length);
        leaves.push([l.key, l.name, l.group]);
      }
      return [index.get(l.key), l.weeksMeasured];
    }),
  }));
  return { v: 2, leaves, regions };
}

export function expandCatalog(packed) {
  if (packed?.v !== 2) return packed;
  const regions = packed.regions.map((r) => {
    const leaves = [];
    for (let i = 0; i < r.l.length; i += 2) {
      const [key, name, group] = packed.leaves[r.l[i]];
      leaves.push({ key, name, group, weeksMeasured: r.l[i + 1] });
    }
    return { slug: r.slug, name: r.name, parent: r.parent, label: r.parent ? `${r.parent} ${r.name}` : r.name, aliases: r.aliases, leaves };
  });
  return { regions, stale: packed.stale };
}
