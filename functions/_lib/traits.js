// AI가 가게를 소개할 때 쓴 "특징 말"을 센다.
// 정해 둔 낱말 목록으로만 찾으므로 결과가 늘 같고, 화면에서 어떤 말인지 그대로 보여 줄 수 있다.

const TRAITS = [
  ["야간", /야간|저녁\s?\d{1,2}시|밤\s?\d{1,2}시/],
  ["주말", /주말/],
  ["토요일", /토요일|토\s?\d{1,2}:\d{2}/],
  ["일요일", /일요일|일\s?\d{1,2}:\d{2}/],
  ["공휴일·연중무휴", /공휴일|연중무휴|365일|휴무 없이/],
  ["24시간", /24시|24시간/],
  ["이른 아침", /아침|오전 ?[78]시|08:00/],
  ["예약", /예약/],
  ["주차", /주차/],
  ["대기", /대기/],
  ["친절", /친절/],
  ["꼼꼼한 설명", /꼼꼼|자세한 설명|세심/],
  ["검진·접종", /검진|접종/],
  ["가격", /가격|저렴|합리|가성비|할인/],
  ["후기·평점", /후기|평점|리뷰|별점/],
  ["깔끔한 시설", /깔끔|신축|청결|시설/],
  ["넓은 공간", /넓|대형|규모/],
  ["분위기", /분위기|감성|인테리어/],
  ["전망", /뷰|전망|바다|오션|루프탑|테라스/],
  ["디저트·베이커리", /디저트|베이커리|빵|케이크/],
  ["커피 맛", /로스터리|로스팅|원두|스페셜티|핸드드립/],
  ["역 근처", /역 ?(근처|인근|앞|도보)|역세권/],
  ["아이 동반", /키즈|아이와|아이랑|아이 동반|유아 동반/],
  ["반려동물", /반려|애견|강아지/],
  ["1인·프라이빗", /1인|프라이빗|개인실/],
  ["상담", /상담/],
  ["결제 수단", /제로페이|간편결제|카드 ?결제|지역화폐/],
];

export function traitsOf(text) {
  if (!text) return [];
  return TRAITS.filter(([, re]) => re.test(text)).map(([label]) => label);
}

// 다른 가게 소개에는 자주 나왔는데 우리 가게 소개에는 없는 말
export function compareTraits(shops, meId) {
  const mine = new Set();
  const others = new Map(); // label → Set(가게 이름)
  const proof = new Map(); // label → 근거 문장 몇 개
  for (const s of shops) {
    if (s.platform) continue;
    const words = new Set(s.quotes.flatMap((q) => traitsOf(q.text)));
    for (const q of s.quotes) {
      for (const w of traitsOf(q.text)) {
        if (s.id === meId) continue;
        if (!proof.has(w)) proof.set(w, []);
        if (proof.get(w).length < 3 && !proof.get(w).some((p) => p.shop === s.name)) proof.get(w).push({ shop: s.name, model: q.model, text: q.text });
      }
    }
    if (s.id === meId) {
      words.forEach((w) => mine.add(w));
      continue;
    }
    for (const w of words) {
      if (!others.has(w)) others.set(w, new Set());
      others.get(w).add(s.name);
    }
  }
  const missing = [...others.entries()]
    .filter(([w, names]) => !mine.has(w) && names.size >= 2)
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 5)
    .map(([word, names]) => ({ word, shops: names.size, examples: proof.get(word) || [] }));
  return { mine: [...mine], missing };
}
