// 시험용 가짜 GenRank.com 응답(실제 응답과 같은 모양, 가게 이름은 지어낸 것)
export const results = {
  meta: { week_start: "2026-12-13", measured_at: "2026-12-12T19:00:00Z", methodology_version: "7.1" },
  question: { slug: "services-beauty-hair--testtown", text: "테스트동 미용실 추천해 줘", status: "active" },
  week_start: "2026-12-13",
  methodology_version: "7.1",
  models: [
    { model_id: "serpapi/naver-ai-overview", name: "Naver AI Briefing", weight: 0.4 },
    { model_id: "openai/gpt-6-luna", name: "GPT-6 Luna", weight: 0.35 },
    { model_id: "anthropic/claude-haiku-5.5", name: "Claude Haiku 5.5", weight: 0.25 },
  ],
  responses: [
    {
      model_id: "serpapi/naver-ai-overview",
      status: "ok",
      response_text: "| 미용실 | 특징 |\n|---|---|\n| 가나헤어 | 커트가 꼼꼼하다는 후기 |\n| 다라살롱 | 주말 예약 가능 |",
      entities: [
        { id: "a", slug: "가나헤어-testtown", name: "가나헤어", rank: 1, role: "answer" },
        { id: "b", slug: "다라살롱-testtown", name: "다라살롱", rank: 2, role: "answer" },
      ],
      citations: [
        { url: "https://m.place.naver.com/1", domain: "m.place.naver.com", title: "가나헤어", type: "directory" },
        { url: "https://blog.naver.com/x/1", domain: "blog.naver.com", title: "테스트동 미용실 후기", type: "portal" },
      ],
    },
    {
      model_id: "openai/gpt-6-luna",
      status: "ok",
      response_text: "### 가나헤어\n- [가나헤어](https://example.com)\n\n역 근처에서 **펌**을 잘한다는 평이 많아요. [1]\n\n### 마바펌\n조용한 1인 미용실이에요.",
      entities: [
        { id: "a", slug: "가나헤어-testtown", name: "가나헤어", rank: 1, role: "answer" },
        { id: "c", slug: "마바펌-testtown", name: "마바펌", rank: 2, role: "answer" },
      ],
      citations: [{ url: "https://gana.example.com", domain: "gana.example.com", title: "가나헤어 홈", type: "other" }],
    },
    { model_id: "anthropic/claude-haiku-5.5", status: "error", response_text: null, entities: [], citations: [] },
  ],
  cells_4w: {
    cells: [
      { entity_id: "a", model_id: "openai/gpt-6-luna", trials: 4, mentions: 3 },
      { entity_id: "a", model_id: "serpapi/naver-ai-overview", trials: 4, mentions: 4 },
      { entity_id: "b", model_id: "serpapi/naver-ai-overview", trials: 4, mentions: 1 },
      { entity_id: "a", model_id: "serpapi/bing-copilot", trials: 4, mentions: 4 },
    ],
  },
  entities: [
    { id: "a", slug: "가나헤어-testtown", name: "가나헤어" },
    { id: "b", slug: "다라살롱-testtown", name: "다라살롱" },
    { id: "c", slug: "마바펌-testtown", name: "마바펌" },
    { id: "d", slug: "사아컷-testtown", name: "사아컷" },
  ],
};

const P = (week, entity, model, mentioned) => ({ week_start: week, entity_id: entity, model_id: model, mentioned, rank: mentioned ? 1 : null });
export const history = {
  points: [
    P("2026-12-06", "a", "openai/gpt-6-luna", true),
    P("2026-12-06", "a", "serpapi/naver-ai-overview", false),
    P("2026-12-06", "d", "openai/gpt-6-luna", true),
    P("2026-12-06", "b", "serpapi/bing-copilot", true),
    P("2026-12-13", "a", "openai/gpt-6-luna", true),
    P("2026-12-13", "a", "serpapi/naver-ai-overview", true),
    P("2026-12-13", "b", "serpapi/naver-ai-overview", true),
    P("2026-12-13", "c", "openai/gpt-6-luna", true),
    P("2026-12-13", "d", "openai/gpt-6-luna", false),
  ],
};
