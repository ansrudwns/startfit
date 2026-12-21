import { scoring } from "./model.js";
import { sourceUrl } from "../data/report.js";
import { similarity } from "../data/companies.js";
import { excerpt, programCopy } from "./reading.js";
import { BENCHMARK_POINTS, BENCHMARK_STATS } from "./startupBenchmark.js";

const BLUE = "#2563EB";
const NAVY = "#1E3A8A";
const BLUE_SOFT = "#EFF6FF";
const BLUE_LINE = "#BFDBFE";
const BLUE_MID = "#60A5FA";
const BLUE_LIGHT = "#93C5FD";
const TEXT = "#151515";
const MUTED = "#4B5563";
const CORAL = "#F87171";
const RED = "#DC2626";
const TEAL = "#0F766E";
const GREEN = "#15803D";
const GRAY_BG = "#F3F4F6";
const RULE = "#D1D5DB";

const heading = (text, color = NAVY) => ({
  text,
  noWrap: true,
  bold: true,
  fontSize: 12.5,
  color,
  margin: [0, 9, 0, 5],
});
const line = (text, opts = {}) => ({
  text: String(text || ""),
  margin: [0, 2, 0, 3],
  color: "#334155",
  ...opts,
});
const note = (text, opts = {}) => ({
  ...line(text),
  fontSize: 8.5,
  color: MUTED,
  ...opts,
});
const section = (n, title) => ({
  text: n ? n + "   " + title : title,
  noWrap: true,
  bold: true,
  fontSize: 20,
  color: "#0F172A",
  margin: [0, 0, 0, 10],
  pageBreak: "before",
});
const link = (text, url) =>
  sourceUrl(url)
    ? { text, link: sourceUrl(url), decoration: "underline", color: NAVY }
    : { text };
const rule = (w = 509, thickness = 0.7, margin = [0, 7, 0, 7], color = RULE) => ({
  canvas: [
    {
      type: "line",
      x1: 0,
      x2: w,
      y1: 0,
      y2: 0,
      lineWidth: thickness,
      lineColor: color,
    },
  ],
  margin,
});
const eyebrow = (text, color = BLUE) => ({
  text,
  fontSize: 8,
  bold: true,
  color,
  characterSpacing: 0.9,
});
const score = (s) => (s.value == null ? "보류" : s.value + "점");

// Crisp rounded pill badge rendered as a compact borderless table chip (pure NanumGothic text).
function pill(label, bgColor, textColor = "#FFFFFF", width = "auto") {
  return {
    table: {
      widths: [width],
      body: [
        [
          {
            text: label,
            color: textColor,
            bold: true,
            fontSize: 7.2,
            fillColor: bgColor,
            alignment: "center",
            noWrap: true,
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: () => 0,
      paddingLeft: () => 5,
      paddingRight: () => 5,
      paddingTop: () => 1.5,
      paddingBottom: () => 1.5,
    },
    margin: [0, 1, 0, 0],
  };
}

function pillLine(label, bgColor, bodyText, pillWidth = 34) {
  return {
    columns: [
      { width: pillWidth + 10, stack: [pill(label, bgColor, "#FFFFFF", pillWidth)] },
      { width: "*", text: bodyText, color: TEXT, fontSize: 8.6, lineHeight: 1.2 },
    ],
    columnGap: 4,
    margin: [0, 2, 0, 1],
  };
}

function statusChip(risk) {
  const bucket =
    risk.status === "NO_GAP_FOUND"
      ? "OK"
      : risk.status === "CONFIRMED_GAP" && risk.severity === "HIGH"
        ? "HIGH"
        : risk.status === "CONFIRMED_GAP" && risk.severity === "MEDIUM"
          ? "MED"
          : risk.status === "CONFIRMED_GAP" && risk.severity === "LOW"
            ? "LOW"
            : "REVIEW";
  const meta = {
    HIGH: {
      color: RED,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><polygon points="6,1 11,10.5 1,10.5" fill="#DC2626"/></svg>',
    },
    MED: {
      color: "#D97706",
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><rect x="1.5" y="1.5" width="9" height="9" rx="2" fill="#F59E0B"/></svg>',
    },
    LOW: {
      color: BLUE,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="#60A5FA"/></svg>',
    },
    REVIEW: {
      color: BLUE,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><circle cx="6" cy="6" r="4.5" fill="none" stroke="#2563EB" stroke-width="1.8"/><circle cx="6" cy="6" r="1.4" fill="#2563EB"/></svg>',
    },
    OK: {
      color: GREEN,
      svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><circle cx="6" cy="6" r="5" fill="#16A34A"/><path d="M3.2 6.1l1.9 1.9 3.7-3.9" fill="none" stroke="#FFFFFF" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    },
  }[bucket];
  return {
    columns: [
      { width: 11, svg: meta.svg, margin: [0, 1.5, 0, 0] },
      { width: "*", text: risk.label, bold: true, color: meta.color, fontSize: 8.5 },
    ],
    columnGap: 3,
  };
}

function pageSummaryBox(title, bodyText) {
  return {
    margin: [0, 10, 0, 0],
    unbreakable: true,
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: BLUE_SOFT,
            stack: [
              { text: title, bold: true, fontSize: 9.2, color: NAVY, margin: [0, 0, 0, 2] },
              { text: String(bodyText || ""), fontSize: 9.2, lineHeight: 1.32, color: TEXT },
            ],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.5,
      vLineWidth: (i) => (i === 0 ? 3 : 0.5),
      hLineColor: () => BLUE_LINE,
      vLineColor: (i) => (i === 0 ? BLUE : BLUE_LINE),
      paddingLeft: () => 11,
      paddingRight: () => 11,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
  };
}

function callout(title, text, accent = BLUE, bg = GRAY_BG) {
  return {
    margin: [0, 10, 0, 0],
    unbreakable: String(text || "").length < 400,
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: bg,
            stack: [
              { text: title, bold: true, fontSize: 10, color: accent === BLUE ? NAVY : TEXT, margin: [0, 0, 0, 2] },
              { text: String(text || ""), fontSize: 9.5, lineHeight: 1.3, color: TEXT },
            ],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0,
      vLineWidth: (i) => (i === 0 ? 2.5 : 0),
      vLineColor: () => accent,
      paddingLeft: () => 12,
      paddingRight: () => 12,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
  };
}

function table(headers, widths, rows, compact = false) {
  const tight = compact === "tight";
  const xtight = compact === "xtight";
  return {
    table: {
      headerRows: 1,
      dontBreakRows: rows.every((row) => JSON.stringify(row).length < 620),
      keepWithHeaderRows: 1,
      widths,
      body: [
        headers.map((text) => ({
          text,
          bold: true,
          color: NAVY,
          fillColor: BLUE_SOFT,
        })),
        ...rows,
      ],
    },
    fontSize: xtight ? 8.0 : tight ? 8.4 : compact ? 8.9 : 9.2,
    lineHeight: xtight ? 1.11 : tight ? 1.15 : compact ? 1.2 : 1.28,
    layout: {
      hLineWidth: (i) => (i === 0 ? 1.1 : 0.45),
      vLineWidth: () => 0,
      hLineColor: (i) => (i === 0 ? BLUE : "#CBD5E1"),
      paddingTop: () => (xtight ? 2.5 : tight ? 3.5 : compact ? 4.5 : 6),
      paddingBottom: () => (xtight ? 2.5 : tight ? 3.5 : compact ? 4.5 : 6),
      paddingLeft: () => 5,
      paddingRight: () => 5,
    },
  };
}

function coverBackground() {
  // Full-bleed blue editorial frame on A4 (595.28 x 841.89 pt)
  return {
    canvas: [
      { type: "rect", x: 0, y: 0, w: 595.28, h: 841.89, color: BLUE },
      { type: "rect", x: 24, y: 24, w: 547.28, h: 774, r: 16, color: "#FFFFFF" },
      { type: "line", x1: 58, y1: 298, x2: 430, y2: 298, lineWidth: 3.5, lineColor: BLUE },
    ],
  };
}

function coverGraphicSvg() {
  // Vector magnifying glass + connected startup network nodes (no Korean text inside SVG)
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 270">' +
    '<g stroke="#CBD5E1" stroke-width="1.3" fill="none">' +
    '<line x1="65" y1="210" x2="125" y2="145"/><line x1="125" y1="145" x2="185" y2="185"/>' +
    '<line x1="125" y1="145" x2="175" y2="95"/><line x1="175" y1="95" x2="245" y2="120"/>' +
    '<line x1="185" y1="185" x2="245" y2="120"/><line x1="185" y1="185" x2="255" y2="205"/>' +
    '<line x1="245" y1="120" x2="310" y2="65"/><line x1="245" y1="120" x2="330" y2="140"/>' +
    '<line x1="175" y1="95" x2="240" y2="55"/><line x1="240" y1="55" x2="310" y2="65"/>' +
    '<line x1="255" y1="205" x2="330" y2="140"/><line x1="65" y1="210" x2="155" y2="230"/>' +
    '<line x1="155" y1="230" x2="185" y2="185"/><line x1="155" y1="230" x2="255" y2="205"/>' +
    '<line x1="35" y1="185" x2="65" y2="210"/><line x1="35" y1="185" x2="125" y2="145"/>' +
    "</g>" +
    '<g fill="#94A3B8">' +
    '<circle cx="35" cy="185" r="3"/><circle cx="65" cy="210" r="3.5"/><circle cx="125" cy="145" r="4"/>' +
    '<circle cx="155" cy="230" r="3"/><circle cx="175" cy="95" r="3.5"/><circle cx="185" cy="185" r="4.5"/>' +
    '<circle cx="240" cy="55" r="3"/><circle cx="245" cy="120" r="4"/><circle cx="255" cy="205" r="3.5"/>' +
    '<circle cx="310" cy="65" r="3"/><circle cx="330" cy="140" r="3.5"/>' +
    "</g>" +
    '<circle cx="222" cy="150" r="68" fill="#EFF6FF" fill-opacity="0.45" stroke="#1E3A8A" stroke-width="14"/>' +
    '<line x1="274" y1="202" x2="336" y2="258" stroke="#1E3A8A" stroke-width="16" stroke-linecap="round"/>' +
    '<circle cx="222" cy="150" r="5" fill="#2563EB"/>' +
    "</svg>"
  );
}

function cover(r, m, logo) {
  return [
    {
      columns: [
        { svg: logo, width: 96, margin: [14, 0, 0, 0] },
        {
          text: "StartFit · Business Strategy Guide",
          alignment: "right",
          fontSize: 8.5,
          color: MUTED,
          margin: [0, 4, 14, 0],
        },
      ],
      margin: [0, 12, 0, 0],
    },
    {
      margin: [14, 72, 14, 0],
      stack: [
        { text: "StartFit · AI 창업 전략 리포트", bold: true, fontSize: 13, color: "#1F2937", margin: [0, 0, 0, 12] },
        { text: "창업전략가이드", bold: true, fontSize: 42, color: "#0F172A", lineHeight: 1.15 },
        { text: "REPORT", bold: true, fontSize: 46, color: BLUE, characterSpacing: 2, margin: [0, 2, 0, 26] },
        {
          columns: [
            { width: "auto", text: m.authorNickname || "예비창업자", bold: true, fontSize: 16, color: "#0F172A" },
            { width: "auto", text: "  |  ", fontSize: 16, color: "#94A3B8", margin: [6, 0, 6, 0] },
            { width: "*", text: excerpt(m.title, 34), bold: true, fontSize: 16, color: NAVY },
          ],
          margin: [0, 0, 0, 10],
        },
        {
          text: m.date + "   ·   아이디어 v" + r.version_no + "   ·   유사 스타트업 " + BENCHMARK_STATS.total.toLocaleString("ko-KR") + "곳 기준",
          fontSize: 9.5,
          color: MUTED,
        },
      ],
    },
    {
      svg: coverGraphicSvg(),
      width: 260,
      alignment: "right",
      margin: [0, 48, 6, 0],
    },
    {
      margin: [14, 34, 14, 0],
      columns: [
        { svg: logo, width: 108 },
        {
          text: "StartFit · 사업화 가능성 진단 보고서",
          alignment: "right",
          fontSize: 9.5,
          bold: true,
          color: NAVY,
          margin: [0, 6, 0, 0],
        },
      ],
    },
  ];
}

function fidelityDonut(fidelity) {
  const total = Math.max(0, Math.min(100, fidelity.score || 0));
  const r = 34;
  const c = 2 * Math.PI * r;
  const dash = ((total / 100) * c).toFixed(2);
  const gap = (c - (total / 100) * c).toFixed(2);
  const ringColor = fidelity.low_confidence ? CORAL : BLUE;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 92 92">' +
    `<circle cx="46" cy="46" r="${r}" fill="none" stroke="#E2E8F0" stroke-width="11"/>` +
    `<circle cx="46" cy="46" r="${r}" fill="none" stroke="${ringColor}" stroke-width="11" stroke-dasharray="${dash} ${gap}" transform="rotate(-90 46 46)"/>` +
    "</svg>";
  return {
    columns: [
      {
        width: 82,
        stack: [
          { svg, width: 82 },
          {
            text: String(total),
            bold: true,
            fontSize: 18,
            color: "#0F172A",
            alignment: "center",
            relativePosition: { x: 0, y: -56 },
          },
          {
            text: "/ 100점",
            fontSize: 7,
            color: MUTED,
            alignment: "center",
            relativePosition: { x: 0, y: -35 },
          },
        ],
      },
      {
        width: "*",
        stack: fidelity.parts.map((p) => ({
          columns: [
            { width: "*", text: p.label, fontSize: 7.5, color: TEXT },
            {
              width: 34,
              text: p.score + "/" + p.max,
              fontSize: 7.5,
              bold: true,
              color: p.score >= 16 ? BLUE : p.score >= 10 ? "#475569" : RED,
              alignment: "right",
            },
          ],
          margin: [0, 1.5, 0, 1.5],
        })),
        margin: [2, 6, 0, 0],
      },
    ],
    columnGap: 6,
  };
}

function scatterChartSvg(pos) {
  const W = 236;
  const H = 186;
  const padL = 22;
  const padB = 18;
  const padT = 10;
  const padR = 10;
  const pw = W - padL - padR;
  const ph = H - padT - padB;
  const sx = (v) => padL + (Math.max(0, Math.min(5, v)) / 5) * pw;
  const sy = (v) => padT + ph - (Math.max(0, Math.min(5, v)) / 5) * ph;
  const mx = sx(pos.mean_x ?? 2.5);
  const my = sy(pos.mean_y ?? 2.5);
  const ux = sx(pos.x ?? 2.5);
  const uy = sy(pos.y ?? 2.5);

  const dots = BENCHMARK_POINTS.map(
    ([x, y]) =>
      `<circle cx="${sx(x).toFixed(1)}" cy="${sy(y).toFixed(1)}" r="1.75" fill="#60A5FA" fill-opacity="0.34"/>`,
  ).join("");

  const gridLines = [1, 2, 3, 4]
    .map(
      (t) =>
        `<line x1="${sx(t).toFixed(1)}" y1="${padT}" x2="${sx(t).toFixed(1)}" y2="${padT + ph}" stroke="#E2E8F0" stroke-width="0.6"/>` +
        `<line x1="${padL}" y1="${sy(t).toFixed(1)}" x2="${padL + pw}" y2="${sy(t).toFixed(1)}" stroke="#E2E8F0" stroke-width="0.6"/>`,
    )
    .join("");

  // Star marker path around (ux, uy)
  const starPts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 7.5 : 3.2;
    const ang = (Math.PI / 5) * i - Math.PI / 2;
    starPts.push(`${(ux + Math.cos(ang) * rad).toFixed(1)},${(uy + Math.sin(ang) * rad).toFixed(1)}`);
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    `<rect x="${padL}" y="${padT}" width="${pw}" height="${ph}" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="0.8"/>` +
    gridLines +
    dots +
    `<line x1="${mx.toFixed(1)}" y1="${padT}" x2="${mx.toFixed(1)}" y2="${padT + ph}" stroke="#2563EB" stroke-opacity="0.55" stroke-width="1"/>` +
    `<line x1="${padL}" y1="${my.toFixed(1)}" x2="${padL + pw}" y2="${my.toFixed(1)}" stroke="#2563EB" stroke-opacity="0.55" stroke-width="1"/>` +
    `<circle cx="${ux.toFixed(1)}" cy="${uy.toFixed(1)}" r="11" fill="#2563EB" fill-opacity="0.16"/>` +
    `<polygon points="${starPts.join(" ")}" fill="#2563EB" stroke="#FFFFFF" stroke-width="1.2"/>` +
    "</svg>"
  );
}

function deltaCard(label, delta, desc) {
  const up = delta >= 0;
  const arrow = up ? "▲ " : "▼ ";
  const color = up ? BLUE : RED;
  return {
    table: {
      widths: ["*"],
      body: [
        [
          {
            fillColor: BLUE_SOFT,
            stack: [
              { text: label, fontSize: 8.2, bold: true, color: NAVY, margin: [0, 0, 0, 3] },
              {
                text: [
                  { text: arrow + Math.abs(delta).toFixed(1), bold: true, fontSize: 16, color },
                  { text: "  스타트업 평균 대비", fontSize: 7.5, color: MUTED },
                ],
                margin: [0, 0, 0, 2],
              },
              { text: desc, fontSize: 7.5, color: TEXT, lineHeight: 1.2 },
            ],
          },
        ],
      ],
    },
    layout: {
      hLineWidth: () => 0.6,
      vLineWidth: () => 0.6,
      hLineColor: () => BLUE_LINE,
      vLineColor: () => BLUE_LINE,
      paddingLeft: () => 9,
      paddingRight: () => 9,
      paddingTop: () => 8,
      paddingBottom: () => 8,
    },
    margin: [0, 0, 0, 7],
  };
}

function overview(r, m) {
  const pos = m.positioning;
  const fid = m.fidelity;
  return [
    { text: "", pageBreak: "before" },
    {
      columns: [
        {
          width: 282,
          stack: [
            eyebrow("●   사업화 가능성 진단 보고서"),
            {
              text: m.title,
              bold: true,
              fontSize: m.title.length > 42 ? 16 : 20,
              color: "#0F172A",
              margin: [0, 5, 0, 5],
            },
            line(m.lead, { fontSize: 9.2 }),
            note(m.date + "   /   아이디어 v" + r.version_no),
            {
              margin: [0, 7, 0, 0],
              table: {
                widths: ["auto", "*"],
                body: [
                  [
                    {
                      text: "나의 창업준비 유형",
                      fillColor: BLUE,
                      color: "#FFFFFF",
                      fontSize: 8,
                      bold: true,
                      margin: [2, 2, 2, 2],
                    },
                    {
                      text: pos.archetype,
                      fillColor: BLUE,
                      color: "#FFFFFF",
                      fontSize: 12.5,
                      bold: true,
                      alignment: "right",
                      margin: [2, 0, 4, 0],
                    },
                  ],
                ],
              },
              layout: {
                hLineWidth: () => 0,
                vLineWidth: () => 0,
                paddingLeft: () => 8,
                paddingRight: () => 8,
                paddingTop: () => 6,
                paddingBottom: () => 6,
              },
            },
          ],
        },
        {
          width: 210,
          stack: [
            { text: "사용자 답변 성실도", bold: true, fontSize: 10.5, color: NAVY },
            rule(210, 0.8, [0, 4, 0, 5], BLUE_LINE),
            fidelityDonut(fid),
            note(
              "• 기준 점수(" +
                fid.threshold +
                "점) 이하이면 분석이 정확하지 않을 수도 있습니다.",
              { fontSize: 7.4, color: fid.low_confidence ? RED : MUTED, margin: [0, 3, 0, 0] },
            ),
          ],
        },
      ],
      columnGap: 17,
    },
    rule(509, 1.4, [0, 12, 0, 10], BLUE),
    heading("영역별 준비도  ·  스타트업 " + BENCHMARK_STATS.total.toLocaleString("ko-KR") + "곳 대비 포지셔닝"),
    {
      columns: [
        {
          width: 236,
          stack: [
            { svg: scatterChartSvg(pos), width: 236 },
            {
              columns: [
                { text: "← 경쟁 밀집 (레드오션)", fontSize: 6.8, color: MUTED },
                { text: "차별화 여지 (블루오션) →", fontSize: 6.8, color: BLUE, alignment: "right" },
              ],
              margin: [22, -4, 10, 0],
            },
            {
              text: "★ 나의 위치  (" + pos.x.toFixed(1) + ", " + pos.y.toFixed(1) + ")  ·  Y축: 사업화 준비도",
              fontSize: 7.2,
              bold: true,
              color: NAVY,
              margin: [22, 3, 0, 0],
            },
          ],
        },
        {
          width: 158,
          stack: [
            deltaCard(
              "시장 차별화 지수",
              pos.delta_x,
              pos.delta_x >= 0
                ? "유사 기업 밀집도가 평균보다 낮아 차별화 여지가 있습니다."
                : "유사 기업이 많은 편이라 뾰족한 포지셔닝이 중요합니다.",
            ),
            deltaCard(
              "사업화 준비도",
              pos.delta_y,
              pos.delta_y >= 0
                ? "평가 점수와 입력 구체성이 평균보다 높은 편입니다."
                : "고객·기술·자금 검증을 채워 준비도를 끌어올려 보세요.",
            ),
          ],
        },
        {
          width: 97,
          stack: [
            { text: "5개 영역 점수", bold: true, fontSize: 8.2, color: NAVY, margin: [0, 0, 0, 4] },
            ...m.scores.map((s) => ({
              columns: [
                { text: s.label.replace(" 구체성", "").replace(" 준비도", ""), fontSize: 7.5, color: TEXT, width: "*" },
                {
                  text: score(s),
                  fontSize: 7.8,
                  bold: true,
                  color: s.value == null ? MUTED : s.value >= 75 ? BLUE : "#334155",
                  alignment: "right",
                  width: 30,
                },
              ],
              margin: [0, 2.5, 0, 2.5],
            })),
            rule(97, 0.6, [0, 5, 0, 4], BLUE_LINE),
            { text: m.total, bold: true, fontSize: 9.2, color: NAVY },
            ...(m.shortReason ? [note(m.shortReason, { fontSize: 6.9, lineHeight: 1.15 })] : []),
          ],
        },
      ],
      columnGap: 9,
    },
    ...(r.executive_summary
      ? [
          {
            margin: [0, 14, 0, 0],
            unbreakable: true,
            table: {
              widths: ["*"],
              body: [
                [
                  {
                    fillColor: BLUE_SOFT,
                    stack: [
                      { text: m.summaryLabel, bold: true, fontSize: 10.5, color: NAVY, margin: [0, 0, 0, 4] },
                      { text: r.executive_summary, fontSize: 10.5, lineHeight: 1.42, color: TEXT },
                    ],
                  },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0.7,
              vLineWidth: (i) => (i === 0 ? 4 : 0.7),
              hLineColor: () => BLUE_LINE,
              vLineColor: (i) => (i === 0 ? BLUE : BLUE_LINE),
              paddingLeft: () => 14,
              paddingRight: () => 14,
              paddingTop: () => 11,
              paddingBottom: () => 11,
            },
          },
        ]
      : []),
    callout(
      "지금 바로 해볼 일   /   " + excerpt(m.focusTitle, 52),
      m.focusNext,
      NAVY,
      GRAY_BG,
    ),
  ];
}

function chart(series) {
  const width = 232 / series.length;
  const shades = [BLUE, BLUE_MID, BLUE_LIGHT];
  return {
    columnGap: 0,
    columns: series.map((v, i) => {
      const h = v.ratio * 0.76;
      return {
        width,
        alignment: "center",
        stack: [
          {
            text: String(v.ratio),
            fontSize: 8,
            bold: true,
            color: NAVY,
            margin: [0, 76 - h, 0, 4],
          },
          {
            canvas: [
              {
                type: "rect",
                x: 0,
                y: 0,
                w: Math.min(39, width * 0.58),
                h: Math.max(h, 0.01),
                color: shades[i % 3],
              },
            ],
          },
          { text: v.period || "미확인", fontSize: 7.8, color: MUTED, margin: [0, 4, 0, 0] },
        ],
      };
    }),
  };
}

function newsColumns(a) {
  const rows = [];
  const links = a.market_news.map((n) => ({
    ...link(
      n.title || "기사 제목 미확인",
      a.sources?.[n.source_ref]?.source_url,
    ),
    fontSize: 8.5,
    margin: [0, 0, 0, 3],
  }));
  for (let i = 0; i < links.length; i += 2)
    rows.push({
      columns: [links[i], links[i + 1] || { text: "" }],
      columnGap: 16,
    });
  return rows;
}

function market(r, m) {
  const a = r.track_a_handoff || {};
  const plots = [];
  for (let i = 0; i < m.series.length; i += 5)
    plots.push({
      unbreakable: true,
      stack: [chart(m.series.slice(i, i + 5))],
      margin: [0, 6, 0, 4],
    });
  return [
    section("02", "시장과 고객"),
    {
      columns: [
        {
          width: 236,
          stack: [
            { ...heading("검색 관심도 추이"), margin: [0, 2, 0, 4] },
            ...(plots.length ? plots : [line("조회 자료 미확인")]),
            note(
              [
                m.trend?.keywords?.join(" · "),
                [m.trend?.start_date, m.trend?.end_date]
                  .filter(Boolean)
                  .join(" ~ "),
              ]
                .filter(Boolean)
                .join("\n"),
              { fontSize: 7.8 },
            ),
          ],
        },
        {
          stack: [
            { ...heading("사업모델·수요 진단"), margin: [0, 2, 0, 4] },
            line(m.bmSummary, { fontSize: 9.2, lineHeight: 1.35 }),
            note("검색 지수는 최고 시점=100 기준 상대값이며, 마지막 기간은 집계 일수가 짧을 수 있습니다.", { fontSize: 7.6 }),
          ],
        },
      ],
      columnGap: 26,
    },
    { ...heading("사업모델 검증 항목"), margin: [0, 8, 0, 5] },
    table(
      ["구분", m.hasExtract ? "입력 요약" : "분석 당시 입력", "이렇게 확인해 보세요"],
      [54, "*", 182],
      [
        ["아이디어", m.displayIdea.solution_summary || "미확인", m.bmMetrics.solution],
        ["목표 고객", excerpt(m.displayIdea.target_customer, 120) || "미확인", m.bmMetrics.target_customer],
        ["고객 문제", excerpt(m.displayIdea.problem_statement, 200) || "미확인", m.bmMetrics.problem],
        ["수익모델", excerpt(m.displayIdea.revenue_model, 120) || "미확인", m.bmMetrics.revenue_model],
      ],
      "tight",
    ),
    ...(m.hasExtract
      ? [note("한영 혼합 입력은 한국어 문장을 발췌했습니다. 전체 원문은 웹 보고서에서 볼 수 있습니다.")]
      : []),
    ...(a.market_news?.length
      ? [{ ...heading("관련 기사"), margin: [0, 9, 0, 4] }, ...newsColumns(a)]
      : []),
    pageSummaryBox("시장과 고객 분석 요약", m.pageSummaries.market),
  ];
}

function landscape(r, m) {
  const rawItems = r.track_a_handoff?.patent_search?.items || [];
  const reviewedDone =
    r.patent_review_summary?.relevance_review_status === "COMPLETE";
  const allItems = m.patents.length
    ? m.patents.map((p) => [
        p.application_no || "미확인",
        p.patent_snapshot?.title || "제목 미확인",
        p.match_reason || "판단 보류",
      ])
    : rawItems.map((p) => [
        p.application_no || "미확인",
        p.title || "미확인",
        reviewedDone ? "핵심 기능 비관련" : "검토 대기",
      ]);
  const items = !m.patents.length ? allItems.slice(0, 5) : allItems;
  const hiddenPatents = allItems.length - items.length;
  const checks = (r.market_tech_analysis?.analytical_hypotheses || []).slice(0, 3);
  const checkSvg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14"><circle cx="7" cy="7" r="6.5" fill="#2563EB"/><path d="M3.8 7.2l2.1 2.1 4.3-4.5" fill="none" stroke="#FFFFFF" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  return [
    section("03", "경쟁 환경과 선행 특허"),
    heading("유사 기업"),
    ...(m.companies.length
      ? [
          table(
            ["기업", "유사도", "추천 이유"],
            [110, 46, "*"],
            m.companies.map((c) => [
              c.name,
              similarity(c.similarity_score),
              c.recommendation_reason || "근거 미확인",
            ]),
            "tight",
          ),
        ]
      : [line(m.caveat || "비교 가능한 기업 자료를 확인하지 못했습니다.")]),
    ...(m.sampleNote ? [note(m.sampleNote)] : []),
    ...(m.examples.length
      ? [
          heading("참고할 만한 사례"),
          note("일부 기능이나 고객이 겹치는 사례입니다. 경쟁 중복 평가와 차별성 점수에서 제외했습니다."),
          table(
            ["기업", "비교할 점"],
            [110, "*"],
            m.examples.map((item) => [
              link(item.name, item.source_url),
              item.reason,
            ]),
            "tight",
          ),
        ]
      : []),
    heading("기술 및 특허 검토"),
    line(m.patent, { fontSize: 9.2 }),
    note("핵심 기술 · " + (m.displayIdea.core_technology || "미확인")),
    ...(items.length
      ? [
          table(
            ["출원번호", "발명의 명칭", "검토 결과"],
            [85, 160, "*"],
            items,
            "tight",
          ),
          ...(hiddenPatents > 0
            ? [note("검토한 " + allItems.length + "건 중 대표 " + items.length + "건입니다. 전체 목록은 웹 보고서에서 확인할 수 있습니다.")]
            : []),
        ]
      : [line("표시할 특허 후보가 없습니다.")]),
    ...(checks.length
      ? [
          {
            margin: [0, 12, 0, 0],
            unbreakable: true,
            table: {
              widths: ["*"],
              body: [
                [
                  {
                    fillColor: "#F8FAFC",
                    stack: [
                      {
                        columns: [
                          { width: 14, svg: checkSvg, margin: [0, 1, 0, 0] },
                          { width: "*", text: "확인해보세요", bold: true, fontSize: 10.5, color: NAVY },
                        ],
                        columnGap: 5,
                        margin: [0, 0, 0, 5],
                      },
                      ...checks.map((h) => ({
                        columns: [
                          { width: 10, text: "•", color: BLUE, bold: true, fontSize: 9.5 },
                          { width: "*", text: h, fontSize: 9, lineHeight: 1.3, color: TEXT },
                        ],
                        margin: [2, 1.5, 0, 1.5],
                      })),
                    ],
                  },
                ],
              ],
            },
            layout: {
              hLineWidth: () => 0.6,
              vLineWidth: () => 0.6,
              hLineColor: () => BLUE_LINE,
              vLineColor: () => BLUE_LINE,
              paddingLeft: () => 12,
              paddingRight: () => 12,
              paddingTop: () => 9,
              paddingBottom: () => 9,
            },
          },
        ]
      : []),
    pageSummaryBox("경쟁 환경과 선행 특허 분석 요약", m.pageSummaries.landscape),
  ];
}

function actions(r, m) {
  const planTasks = m.coreTasks || m.tasks;
  return [
    section("04", "리스크와 실행 계획"),
    ...(m.risks.length
      ? [
          table(
            ["영역", "상태", "핵심 포인트와 실행 팁"],
            [78, 88, "*"],
            m.risks.map((x) => {
              const tips = (r.market_tech_analysis?.risk_interpretations || [])
                .filter((h) => h.risk_type === x.risk_type)
                .slice(0, 1);
              return [
                { text: x.name, bold: true, color: "#0F172A" },
                statusChip(x),
                {
                  stack: [
                    { text: x.display_fact || x.evidence_fact, color: TEXT, fontSize: 8.1, lineHeight: 1.15 },
                    ...tips.map((h) => pillLine("주의", CORAL, h.hypothesis_detail, 26)),
                    ...(x.action ? [pillLine("실행 팁", BLUE, x.action, 36)] : []),
                  ],
                },
              ];
            }),
            "xtight",
          ),
        ]
      : [line("진단 결과 미확인")]),
    { ...heading("실행 로드맵"), margin: [0, 7, 0, 3] },
    ...(planTasks.length
      ? [
          table(
            ["순위", "일정", "핵심 과제"],
            [24, 46, "*"],
            planTasks.map((t, i) => [
              { text: String(i + 1), bold: true, color: BLUE, alignment: "center" },
              { text: t.phase, color: MUTED, fontSize: 8.0 },
              t.suggestion
                ? {
                    stack: [
                      { text: t.title, bold: true, color: "#0F172A", fontSize: 8.4, margin: [0, 0, 0, 1] },
                      pillLine("실행 팁", BLUE, t.suggestion.method, 36),
                      pillLine("확인 포인트", TEAL, t.suggestion.observe, 46),
                    ],
                  }
                : { text: t.title, bold: true, color: "#0F172A" },
            ]),
            "xtight",
          ),
          ...(m.programTaskCount > 0
            ? [note("지원사업 공고 검토 " + m.programTaskCount + "건은 다음 장 '05 추천 지원사업'에 따로 모았습니다.", { fontSize: 7.6, margin: [0, 2, 0, 0] })]
            : []),
        ]
      : [
          line(
            r.result_available && r.recommendations
              ? "추천된 실행 과제가 없습니다."
              : "저장된 추천 결과를 확인할 수 없습니다.",
          ),
        ]),
    { ...pageSummaryBox("리스크와 실행 계획 분석 요약", m.pageSummaries.risks), margin: [0, 6, 0, 0] },
  ];
}

function resources(r, m) {
  return [
    section("05", "추천 지원사업"),
    note("분석일 기준 추천 순서입니다. 공고명을 누르면 원문이 열리며, 신청 전 업종·지역·업력 조건을 확인하세요."),
    ...m.programs.map((p, i) => {
      const copy = programCopy(p);
      return {
        unbreakable: true,
        margin: [0, 6, 0, 0],
        table: {
          widths: ["*"],
          body: [
            [
              {
                fillColor: "#FFFFFF",
                stack: [
                  {
                    columns: [
                      {
                        width: 24,
                        stack: [pill(String(i + 1).padStart(2, "0"), BLUE, "#FFFFFF", 16)],
                        margin: [0, 1, 0, 0],
                      },
                      {
                        width: "*",
                        ...link(excerpt(p.title || "제목 미확인", 95), p.source_url),
                        bold: true,
                        fontSize: 10,
                      },
                      {
                        width: 82,
                        stack: [pill("마감 " + (p.deadline || "미확인"), "#E0E7FF", NAVY, 74)],
                        alignment: "right",
                      },
                    ],
                    columnGap: 6,
                    margin: [0, 0, 0, 5],
                  },
                  {
                    columns: [
                      { width: 46, text: "지원 내용", bold: true, fontSize: 8.2, color: NAVY },
                      { width: "*", text: copy.summary, fontSize: 8.5, color: TEXT, lineHeight: 1.25 },
                    ],
                    margin: [2, 1, 0, 2],
                  },
                  {
                    columns: [
                      { width: 46, text: "추천 이유", bold: true, fontSize: 8.2, color: BLUE },
                      { width: "*", text: excerpt(copy.reason, 120), bold: true, fontSize: 8.5, color: TEXT, lineHeight: 1.25 },
                    ],
                    margin: [2, 1, 0, 2],
                  },
                  {
                    columns: [
                      { width: 46, text: "신청 대상", bold: true, fontSize: 8.2, color: MUTED },
                      { width: "*", text: copy.target, fontSize: 8.2, color: MUTED, lineHeight: 1.2 },
                    ],
                    margin: [2, 1, 0, 0],
                  },
                ],
              },
            ],
          ],
        },
        layout: {
          hLineWidth: () => 0.7,
          vLineWidth: (idx) => (idx === 0 ? 2.5 : 0.7),
          hLineColor: () => "#CBD5E1",
          vLineColor: (idx) => (idx === 0 ? BLUE : "#CBD5E1"),
          paddingLeft: () => 9,
          paddingRight: () => 9,
          paddingTop: () => 7,
          paddingBottom: () => 7,
        },
      };
    }),
    pageSummaryBox("추천 지원사업 분석 요약", m.pageSummaries.programs),
  ];
}

function method(r, m) {
  const values = m.scores
    .map((s) => s.value + " × " + s.weight + "%")
    .join(" + ");
  const review = r.patent_review_summary;
  const scopeBullets = [
    "시장 검색량, 특허 초록 비교, 공고 추천은 사업화 준비를 돕는 참고 자료이며 법적 침해 판단이나 신청 자격 확정이 아닙니다.",
    "내부 기업 DB(1,091곳)에 없는 경쟁사나 오프라인 대안이 실제 시장에 존재할 수 있습니다.",
    review?.delivered_unique_count
      ? "특허 후보 " +
        review.delivered_unique_count +
        "건 중 " +
        review.reviewed_unique_count +
        "건의 초록을 핵심 기능과 대조했습니다(관련 " +
        (review.related_unique_count ?? 0) +
        "건)."
      : "수집된 특허 후보가 없거나 검토 대기 상태입니다.",
  ];

  return [
    section("", "평가 방법과 자료 출처"),
    table(
      ["평가 영역", "비중", "점수", "판단 근거"],
      [78, 32, 40, "*"],
      m.friendlyScores.map((s) => [
        { text: s.label, bold: true, color: "#0F172A" },
        s.weight + "%",
        { text: score(s), bold: true, color: s.value == null ? MUTED : BLUE },
        s.friendlyProof,
      ]),
      "tight",
    ),
    heading("점수 산출 기준"),
    {
      columns: [
        {
          width: "*",
          stack: [
            { text: "영역별 반영 비중", bold: true, fontSize: 8.6, color: NAVY, margin: [0, 0, 0, 3] },
            ...scoring.slice(0, 2).map((t) => ({
              text: "• " + t,
              fontSize: 8.4,
              color: TEXT,
              lineHeight: 1.28,
              margin: [0, 1.5, 0, 1.5],
            })),
          ],
        },
        {
          width: "*",
          stack: [
            { text: "세부 산정 방식", bold: true, fontSize: 8.6, color: NAVY, margin: [0, 0, 0, 3] },
            {
              text: "• " + scoring[2],
              fontSize: 8.4,
              color: TEXT,
              lineHeight: 1.28,
              margin: [0, 1.5, 0, 1.5],
            },
            ...(m.calculation
              ? [{ text: "• 계산식: " + values + " = " + m.calculation, fontSize: 8.2, bold: true, color: BLUE, margin: [0, 2, 0, 0] }]
              : []),
          ],
        },
      ],
      columnGap: 18,
    },
    heading("자료 출처와 조사 범위"),
    {
      ...line(""),
      text: m.sources.split(" · ").map((name, i) => ({
        text: (i ? "  ·  " : "") + name,
        noWrap: name.length <= 40,
      })),
      fontSize: 8.8,
      bold: true,
      color: NAVY,
      margin: [0, 2, 0, 5],
    },
    {
      table: {
        widths: ["*"],
        body: [
          [
            {
              fillColor: "#F8FAFC",
              stack: scopeBullets.map((b) => ({
                text: "• " + b,
                fontSize: 8.3,
                color: MUTED,
                lineHeight: 1.3,
                margin: [0, 1.5, 0, 1.5],
              })),
            },
          ],
        ],
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => "#E2E8F0",
        vLineColor: () => "#E2E8F0",
        paddingLeft: () => 10,
        paddingRight: () => 10,
        paddingTop: () => 7,
        paddingBottom: () => 7,
      },
    },
    pageSummaryBox(
      r.overall_score == null ? "종합점수가 보류된 이유와 다음 단계" : m.total + " · 점수 활용 안내",
      m.pendingExplain,
    ),
  ];
}

export function reportDefinition(r, m, logo) {
  return {
    info: { title: m.title, author: "StartFit" },
    pageSize: "A4",
    pageMargins: [43, 68, 43, 52],
    background: (currentPage) => (currentPage === 1 ? coverBackground() : null),
    header: (currentPage) =>
      currentPage === 1
        ? null
        : {
            margin: [43, 24, 43, 0],
            stack: [
              {
                columns: [
                  { svg: logo, width: 66 },
                  {
                    ...eyebrow(
                      "분석 기준월   " +
                        (m.date.match(/^\d{4}\. \d{1,2}/)?.[0] || "—"),
                      NAVY,
                    ),
                    alignment: "right",
                    margin: [0, 5, 0, 0],
                  },
                ],
              },
              rule(509, 0.8, [0, 6, 0, 0], BLUE_LINE),
            ],
          },
    footer: (n, total) =>
      n === 1
        ? {
            text: "Samsung SW·AI Academy for Youth",
            color: "#FFFFFF",
            fontSize: 9,
            bold: true,
            alignment: "right",
            margin: [43, 20, 43, 0],
          }
        : {
            margin: [43, 0, 43, 0],
            fontSize: 8,
            color: MUTED,
            stack: [
              rule(509, 0.6, [0, 0, 0, 6], "#CBD5E1"),
              {
                columns: [
                  {
                    text:
                      "StartFit    /    창업전략가이드 보고서    v" +
                      r.version_no,
                  },
                  {
                    text:
                      String(n - 1).padStart(2, "0") +
                      "    /    " +
                      String(total - 1).padStart(2, "0"),
                    alignment: "right",
                    bold: true,
                    color: NAVY,
                  },
                ],
              },
            ],
          },
    defaultStyle: {
      font: "Nanum",
      wordBreak: "normal",
      fontSize: 9.8,
      lineHeight: 1.3,
      color: TEXT,
    },
    content: [
      ...cover(r, m, logo),
      ...overview(r, m),
      ...market(r, m),
      ...landscape(r, m),
      ...actions(r, m),
      ...resources(r, m),
      ...method(r, m),
    ],
  };
}
