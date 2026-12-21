// AI 답에서 뽑은 영업 정보(전화·주소·요일별 시간)를 근거 문장과 함께 한 줄씩 출력한다.
// 사람이 원문과 대조해 정확도를 매기는 데 쓴다(결과: docs/fact-audit.md).
// 사용: node scripts/fact-audit.mjs [http://localhost:8788]
const base = process.argv[2] || "http://localhost:8788";
const combos = [
  ["seoul-mapo", "services-health-pediatrics"],
  ["busan", "places-cafes"],
  ["seoul-songpa", "services-pets-vets"],
  ["seoul-gangnam", "services-beauty-hair"],
  // 12월 20일 주부터 첫 화면 예시(functions/api/spotlight.js)에 더한 네 곳
  ["seoul-nowon", "services-health-pediatrics"],
  ["gg-ilsan", "services-health-pediatrics"],
  ["busan-haeundae", "services-health-ent"],
  ["seoul-nowon", "services-health-ent"],
];
let n = 0;
for (const [region, leaf] of combos) {
  const res = await fetch(`${base}/api/market?region=${region}&leaf=${leaf}`);
  if (!res.ok) {
    console.log(`## ${region}/${leaf}: HTTP ${res.status}`);
    continue;
  }
  const m = await res.json();
  console.log(`## ${m.region.label} ${m.leaf.name} · 측정 주 ${m.week.start}`);
  for (const s of m.shops) {
    for (const f of s.facts || []) {
      for (const v of f.values) {
        for (const p of v.proof || []) {
          n += 1;
          console.log([n, s.name, f.key, v.value, p.model.split("/").pop(), p.text.replace(/\s+/g, " ")].join("\t"));
        }
      }
    }
  }
}
