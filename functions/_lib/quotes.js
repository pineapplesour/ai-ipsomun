// AI 답변 원문(마크다운)에서 가게를 소개한 문장을 찾는다.


function cleanMarkdown(text) {
  return text
    .replace(/\[([^\]]+)\]\((https?:[^)]+)\)/g, "$1") // [글](주소) → 글
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\[\d+(?:\s*,\s*\d+)*\]/g, "") // [1, 2] 각주
    .replace(/_?--cma_[A-Za-z0-9]+_\d+/g, "") // 구글 AI 개요 답에 섞여 오는 인용 표식(_--cma_…_35)
    .replace(/\\([~*_|])/g, "$1") // \~ 같은 이스케이프
    .replace(/[*_`#>]+/g, "")
    .replace(/^\s*[-•]\s*/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function nameVariants(name) {
  return String(name)
    .split(/\s*;\s*/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

// 이름 앞에 다른 글자가 붙어 있으면(예: "메세나연세소아과"에서 "연세소아과") 같은 가게로 보지 않는다
function nameIndex(text, v, start = 0) {
  let from = start;
  while (true) {
    const i = text.indexOf(v, from);
    if (i < 0) return -1;
    if (i === 0 || !/[가-힣A-Za-z0-9]/.test(text[i - 1])) return i;
    from = i + 1;
  }
}

function hasName(text, variants) {
  return variants.some((v) => nameIndex(text, v) >= 0);
}

function stripName(text, variants) {
  let t = text.replace(/\([^)]*\)/g, "");
  for (const v of variants) t = t.split(v).join("");
  return t.replace(/[\s:()·,.\-–—|]/g, "");
}

function firstIndex(text, variants) {
  const hits = variants.map((v) => nameIndex(text, v)).filter((i) => i >= 0);
  return hits.length ? Math.min(...hits) : -1;
}

function clip(text, maxLen) {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).replace(/\s+\S*$/, "") + "…";
}

// 표(| a | b |)의 한 줄을 "이름: 칸, 칸"으로 바꾼다
function quoteFromTable(block, variants) {
  const rows = block.split("\n").filter((r) => r.includes("|"));
  const header = rows[0] ? rows[0].split("|").map((c) => cleanMarkdown(c)).filter(Boolean) : [];
  for (const row of rows) {
    if (!hasName(row, variants)) continue;
    const cells = row.split("|").map((c) => cleanMarkdown(c)).filter(Boolean);
    if (cells.length < 2) continue;
    const parts = cells.slice(1).map((c, i) => (header[i + 1] && header[i + 1] !== c ? `${header[i + 1]} ${c}` : c));
    return `${cells[0]}: ${parts.join(" · ")}`;
  }
  return null;
}

// 답변 원문에서 그 가게를 소개한 문장을 찾는다.
// 1) 표라면 그 가게의 줄, 2) 이름으로 시작하는 문단, 3) 이름만 있는 제목 뒤 첫 설명 문단, 4) 이름이 나온 첫 문장 순서로 고른다.
// otherNames: 같은 답에 나온 다른 가게 이름들. 제목 뒤 문단이 다른 가게 이야기로 넘어가면 쓰지 않는다.
export function quoteFor(responseText, name, maxLen = 160, otherNames = []) {
  if (!responseText) return null;
  const variants = nameVariants(name);
  const others = otherNames.flatMap(nameVariants).filter((o) => !variants.some((v) => v.includes(o) || o.includes(v)));
  if (!variants.length) return null;
  const blocks = responseText.split(/\n\s*\n|\n(?=#{1,4}\s)|\n(?=\s*[-•*]\s)|\n(?=\d+\.\s)/);

  let fallback = null;
  for (let i = 0; i < blocks.length; i++) {
    const raw = blocks[i];
    if (!hasName(raw, variants)) continue;

    if (/\|.*\|/.test(raw)) {
      const row = quoteFromTable(raw, variants);
      if (row) return clip(row, maxLen);
      continue;
    }

    const text = cleanMarkdown(raw);
    if (stripName(text, variants).length < 6) {
      // 제목·링크 줄: 뒤따르는 설명 문단을 붙인다(이름만 있는 줄은 건너뜀)
      for (let j = i + 1; j < Math.min(blocks.length, i + 4); j++) {
        const next = cleanMarkdown(blocks[j]);
        if (stripName(next, variants).length < 6) continue;
        if (/^#{1,4}\s/.test(blocks[j].trim())) break;
        const other = firstIndex(next, others);
        if (other >= 0 && other < 25) break; // 다음 문단은 다른 가게 소개
        return clip(`${variants[0]}: ${next}`, maxLen);
      }
      continue;
    }

    const at = firstIndex(text, variants);
    if (at >= 0 && at < 25) return clip(text, maxLen);
    if (!fallback) {
      const cut = text.lastIndexOf(". ", at);
      const start = cut >= 0 ? cut + 2 : 0;
      fallback = clip(text.slice(start).trim(), maxLen);
    }
  }
  return fallback;
}


// 답변 원문에서 가게 이름이 나온 모든 줄(표의 줄, 목록, 요약 문장). 소개 문단 밖에서 한 말까지 볼 때 쓴다.
export function linesWith(responseText, name) {
  const variants = nameVariants(name);
  return String(responseText || "").split("\n").filter((l) => hasName(l, variants)).map(cleanMarkdown);
}

// 영업 정보를 읽을 문단에서 우리 가게 이름 뒤에 다른 가게 이름이 나오면 거기서 끊는다.
// "…클리닉도 운영합니다. 새하늘이비인후과의원(동일로 1548)도…"의 주소는 다른 가게 것이다.
export function cutAtOthers(text, name, otherNames = []) {
  if (!text) return text;
  const variants = nameVariants(name);
  const others = otherNames.flatMap(nameVariants).filter((o) => !variants.some((v) => v.includes(o) || o.includes(v)));
  const own = Math.max(0, firstIndex(text, variants));
  let cut = text.length;
  for (const o of others) {
    const i = nameIndex(text, o, own + 1);
    if (i >= 0) cut = Math.min(cut, i);
  }
  return text.slice(0, cut).trim();
}
