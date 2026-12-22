// Pure string splitter for editorial pastel highlighter emphasis.
// Never mutates text content or splits inside words.

const PRIORITY_PATTERNS = [
  /가장\s+(?:적은\s+비용|먼저)[^.,!?\n]{0,22}/,
  /아직\s+확인되지\s+않은\s+핵심\s+영역/,
  /공식\s+원문과\s+자격\s+요건/,
  /기술적\s*차별성[^.,!?\n]{0,14}/,
  /핵심\s*차별성[^.,!?\n]{0,14}/,
  /핵심\s+검증\s+포인트/,
  /대안\s+서비스와의\s+차이/,
  /차별\s*포인트[^.,!?\n]{0,12}/,
  /실제\s+고객의\s+문의나\s+결제\s+의향/,
  /실제\s+결제\s*(?:반응|의향)/,
  /실제로\s+지갑을\s+여는지/,
  /이웃과의\s+연결[^.,!?\n]{0,14}/,
  /예약과\s+픽업[^.,!?\n]{0,14}/,
  /반복\s*구매율/,
  /작은\s*실험으로\s*보완/,
  /가장\s+점수가\s+낮은\s+영역/,
  /실제\s+[^\s.,!?\n]+(?:\s+[^\s.,!?\n]+){0,2}/,
  /'(?!수익모델')[^']{6,30}'/,
];

function trimSpan(text, start, end) {
  while (start < end && /[\s.,!?'"]/.test(text[start])) start++;
  while (end > start && /[\s.,!?'"]/.test(text[end - 1])) end--;
  // Strip trailing Korean particles glued onto short matches if preceded by whitespace? Keep natural.
  return { start, end };
}

export function highlightParts(raw) {
  const text = String(raw || "");
  if (text.trim().length < 14) {
    return { before: text, match: "", after: "" };
  }

  for (const re of PRIORITY_PATTERNS) {
    const m = re.exec(text);
    if (m && m[0]) {
      const { start, end } = trimSpan(text, m.index, m.index + m[0].length);
      if (end - start >= 6 && end - start <= Math.min(34, text.length - 4)) {
        return {
          before: text.slice(0, start),
          match: text.slice(start, end),
          after: text.slice(end),
        };
      }
    }
  }

  // Fallback: pick a crisp 2-4 word chunk near the middle of the first sentence.
  const sentEnd = text.search(/[.!?]/);
  const seg = sentEnd >= 16 ? text.slice(0, sentEnd) : text;
  const words = [];
  const wordRe = /\S+/g;
  let wm;
  while ((wm = wordRe.exec(seg)) !== null) {
    words.push({ start: wm.index, end: wm.index + wm[0].length, w: wm[0] });
  }
  if (words.length >= 4) {
    const pickStartIdx = Math.max(1, Math.floor(words.length / 2) - 1);
    let pickEndIdx = pickStartIdx;
    while (
      pickEndIdx + 1 < words.length - 1 &&
      words[pickEndIdx + 1].end - words[pickStartIdx].start <= 22
    ) {
      pickEndIdx++;
    }
    const start = words[pickStartIdx].start;
    const end = words[pickEndIdx].end;
    if (end - start >= 6 && end - start < text.length - 4) {
      return {
        before: text.slice(0, start),
        match: text.slice(start, end),
        after: text.slice(end),
      };
    }
  }

  return { before: text, match: "", after: "" };
}

export function renderHighlightedHtml(raw, tone, escFn) {
  const { before, match, after } = highlightParts(raw);
  if (!match) return escFn(before);
  const cls =
    tone === "green" ? "hl-green" : tone === "coral" ? "hl-coral" : "hl-blue";
  return `${escFn(before)}<span class="${cls}">${escFn(match)}</span>${escFn(after)}`;
}
