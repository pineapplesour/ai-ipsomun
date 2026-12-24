// 인용된 사이트(도메인)를 사장님이 손댈 수 있는 "길목" 단위로 묶는다.
// GenRank.com API가 주는 type(portal, directory, ...)을 기본으로 쓰고,
// 사장님 입장에서 할 일이 달라지는 대표 도메인만 따로 이름을 붙인다.

const RULES = [
  { kind: "naver-place", test: (d) => /(^|\.)(map|place|m\.place|pcmap)\.naver\.com$/.test(d) || d === "naver.me" },
  { kind: "naver-blog", test: (d) => /(^|\.)blog\.naver\.com$/.test(d) },
  { kind: "naver-cafe", test: (d) => /(^|\.)cafe\.naver\.com$/.test(d) },
  { kind: "kakao-map", test: (d) => /(^|\.)(map|place\.map)\.kakao\.com$/.test(d) },
  { kind: "google-map", test: (d) => d === "maps.google.com" || d === "maps.app.goo.gl" },
  { kind: "blog", test: (d) => /(^|\.)(tistory\.com|brunch\.co\.kr|velog\.io|wordpress\.com|blogspot\.com|post\.naver\.com)$/.test(d) },
  { kind: "social", test: (d) => /(^|\.)(instagram\.com|youtube\.com|youtu\.be|tiktok\.com|facebook\.com|threads\.net|x\.com|twitter\.com)$/.test(d) },
  { kind: "genrank", test: (d) => /(^|\.)genrank\.com$/.test(d) },
];

const KIND_BY_TYPE = {
  directory: "directory",
  portal: "portal",
  community: "community",
  social: "social",
  shopping: "shopping",
  media: "media",
  reference: "reference",
  public: "public",
  other: "web",
};

export const KINDS = {
  "naver-place": {
    label: "네이버 지도·플레이스",
    todo: "네이버 플레이스의 업종, 영업시간, 사진, 대표 메뉴나 진료 항목이 지금과 맞는지 확인해요.",
  },
  "naver-blog": {
    label: "네이버 블로그 후기",
    todo: "AI가 읽은 블로그 글을 열어 우리 가게가 나오는지, 내용이 맞는지 봐요. 손님 후기 글은 직접 쓰거나 대가를 주고 부탁하지 않아요.",
  },
  "naver-cafe": {
    label: "네이버 카페 글",
    todo: "AI가 읽은 동네 카페 글에서 우리 가게가 어떻게 이야기되는지 확인해요.",
  },
  "kakao-map": {
    label: "카카오맵",
    todo: "카카오맵 장소 정보(영업시간, 전화번호, 사진)가 최신인지 확인해요.",
  },
  "google-map": {
    label: "구글 지도",
    todo: "구글 비즈니스 프로필이 있는지, 영업시간과 사진이 맞는지 확인해요.",
  },
  blog: {
    label: "블로그",
    todo: "AI가 읽은 블로그 글에 우리 가게가 나오는지, 틀린 정보는 없는지 봐요.",
  },
  social: {
    label: "인스타그램·유튜브",
    todo: "AI가 읽은 게시물을 열어 보고, 우리 가게 계정의 소개 글에 지역과 업종이 분명히 적혀 있는지 확인해요.",
  },
  genrank: {
    label: "GenRank.com",
    todo: "AI가 GenRank.com 순위 페이지도 읽었어요. 우리 가게 페이지가 있는지 찾아봐요.",
  },
  directory: {
    label: "업종 정보 사이트",
    todo: "AI가 읽은 업종 정보 페이지(병원·가게 모음, 비교 사이트)에 우리 가게가 올라 있는지, 정보가 맞는지 확인해요.",
  },
  portal: {
    label: "포털 검색·지식",
    todo: "포털에서 '지역 + 업종'으로 검색했을 때 우리 가게 정보가 바르게 나오는지 확인해요.",
  },
  community: {
    label: "커뮤니티 글",
    todo: "AI가 읽은 커뮤니티 글에서 우리 가게가 어떻게 이야기되는지 확인해요.",
  },
  shopping: {
    label: "쇼핑·예약 사이트",
    todo: "예약·판매 페이지의 우리 가게 정보가 최신인지 확인해요.",
  },
  media: {
    label: "기사",
    todo: "AI가 읽은 기사에 나온 가게들을 보고, 우리 가게 소식을 알릴 곳이 있는지 살펴봐요.",
  },
  reference: {
    label: "백과·자료",
    todo: "백과·자료 페이지의 내용이 우리 가게와 관련 있는지 확인해요.",
  },
  public: {
    label: "공공기관",
    todo: "공공기관 페이지(인허가·지정 목록 등)에 우리 가게가 올라 있는지 확인해요.",
  },
  "shop-page": {
    label: "가게별 소개 페이지",
    todo: "AI가 다른 가게 이름이 제목에 들어간 페이지(홈페이지, 소개 글)를 읽었어요. 우리 가게도 가게 이름과 지역, 업종이 제목에 들어간 소개 페이지가 있는지 확인해요.",
  },
  web: {
    label: "가게 홈페이지·기타 웹",
    todo: "AI가 가게 홈페이지와 웹 문서를 직접 읽었어요. 우리 가게 홈페이지가 있다면 지역, 업종, 영업시간을 첫 화면에 글자로 적어 둬요.",
  },
};

export function kindOf(domain, type) {
  const d = String(domain || "").toLowerCase();
  for (const rule of RULES) if (rule.test(d)) return rule.kind;
  return KIND_BY_TYPE[type] || "web";
}

export function kindLabel(kind) {
  return (KINDS[kind] || KINDS.web).label;
}

// 할 일 제목: 어디서 무엇을 하는지 한 줄로. site는 AI가 가장 많이 읽은 그 종류의 사이트 주소.
const TITLES = {
  "naver-place": () => "네이버 플레이스 정보 채우기",
  "naver-blog": () => "AI가 읽은 블로그 후기에서 우리 가게 찾기",
  "naver-cafe": () => "AI가 읽은 동네 카페 글에서 우리 가게 찾기",
  "kakao-map": () => "카카오맵 장소 정보 맞추기",
  "google-map": () => "구글 비즈니스 프로필 맞추기",
  social: () => "가게 계정 소개 글에 지역·업종 적기",
  public: (s) => `${s || "공공기관 목록"}에 우리 가게가 있는지 보기`,
  shopping: (s) => `${s || "예약 사이트"}의 우리 가게 정보 맞추기`,
  "shop-page": () => "가게 이름·지역·업종이 든 소개 페이지 갖추기",
};
// 제목에 사이트 이름을 적을 종류인가. 기타 웹 문서는 다른 가게 홈페이지나 가게와 무관한 글일 수 있어 적지 않는다
export function namesSite(kind) {
  if (kind === "web") return false;
  return !TITLES[kind] || TITLES[kind].length > 0;
}
export function titleFor(kind, site) {
  if (kind === "web") return "우리 홈페이지 첫 화면에 지역·업종·시간 적기";
  return TITLES[kind] ? TITLES[kind](site) : `${site || kindLabel(kind)}에서 우리 가게 찾아보기`;
}

// 업종에 따라 먼저 권하지 않을 길목. 병원·동물병원은 손님이 SNS·기사보다 진료 정보(플레이스, 공공기관 목록,
// 병원 모음 사이트)를 보고 고르므로, 인스타그램·유튜브와 기사는 다른 할 일이 있으면 뒤로 미룬다.
const CARE = /health|clinic|hospital|dental|pharmac|vets?(?:$|-)|medical/;
export function laterFor(leafKey) {
  return CARE.test(String(leafKey || "")) ? new Set(["social", "media"]) : new Set();
}
