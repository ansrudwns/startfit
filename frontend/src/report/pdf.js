import pdf from "pdfmake/build/pdfmake";
import normal from "./NanumGothic-Regular.ttf?url";
import bold from "./NanumGothic-Bold.ttf?url";
import logo from "./f3.svg?raw";
import { scoring, evidenceText } from "./model";
import { sourceUrl } from "../data/report";
import { similarity } from "../data/companies";

const fonts = {
  normal: new URL(normal, location.href).href,
  bold: new URL(bold, location.href).href,
};
pdf.setFonts({ Nanum: fonts });
pdf.setUrlAccessPolicy((url) => Object.values(fonts).includes(String(url)));
const heading = (text) => ({
  text,
  bold: true,
  fontSize: 14,
  margin: [0, 17, 0, 8],
});
const line = (text) => ({
  text: String(text || ""),
  margin: [0, 3, 0, 4],
  color: "#383838",
});
const section = (n, en, title) => ({
  stack: [
    {
      text: n + "    /    " + en,
      fontSize: 9,
      bold: true,
      characterSpacing: 1,
    },
    { text: title, bold: true, fontSize: 23, margin: [0, 7, 0, 12] },
  ],
  pageBreak: n === "01" ? undefined : "before",
});
const link = (text, url) =>
  sourceUrl(url)
    ? { text, link: sourceUrl(url), decoration: "underline" }
    : { text };
function table(headers, widths, rows, compact = false) {
  return {
    table: {
      headerRows: 1,
      widths,
      body: [
        headers.map((text) => ({ text, bold: true, fillColor: "#eeeeee" })),
        ...rows,
      ],
    },
    fontSize: compact ? 9 : 9.5,
    lineHeight: compact ? 1.15 : 1.33,
    layout: {
      hLineWidth: (i) => (i === 0 ? 1 : 0.45),
      vLineWidth: () => 0,
      hLineColor: (i) => (i === 0 ? "#111111" : "#cccccc"),
      paddingTop: () => (compact ? 4 : 7),
      paddingBottom: () => (compact ? 4 : 7),
      paddingLeft: () => 6,
      paddingRight: () => 6,
    },
  };
}
function meter(value, width) {
  const canvas = [
    { type: "rect", x: 0, y: 0, w: width, h: 7, color: "#ebebeb" },
  ];
  if (value == null) {
    for (let x = 0; x < width - 4; x += 5)
      canvas.push({
        type: "line",
        x1: x,
        y1: 7,
        x2: x + 4,
        y2: 0,
        lineWidth: 0.7,
        lineColor: "#aaaaaa",
      });
  } else if (value > 0)
    canvas.push({
      type: "rect",
      x: 0,
      y: 0,
      w: (width * Math.min(100, value)) / 100,
      h: 7,
      color: "#171717",
    });
  return { canvas, margin: [0, 3, 0, 0] };
}
function ring(m) {
  if (!m.risks.length) return line("진단 결과 미확인");
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160">' +
    m.profile.arcs
      .map(
        (x) =>
          '<path fill="none" stroke="' +
          x.color +
          '" stroke-width="24" d="' +
          x.path +
          '"/>',
      )
      .join("") +
    "</svg>";
  return {
    columns: [
      { svg, width: 89 },
      {
        width: "*",
        stack: [
          { text: "진단 항목 " + m.risks.length + "건", bold: true },
          ...m.profile.legend.map((g) => ({
            columns: [
              {
                width: 11,
                canvas: [
                  { type: "rect", x: 0, y: 3, w: 8, h: 8, color: g.color },
                ],
              },
              { text: g.label + "  " + g.count + "건", fontSize: 9 },
            ],
            margin: [0, 5, 0, 0],
            columnGap: 1,
          })),
        ],
        margin: [0, 7, 0, 0],
      },
    ],
    columnGap: 12,
  };
}
function overview(r, m) {
  return [
    section("01", "BUSINESS READINESS REPORT", m.title),
    line(
      "사업화 가능성 진단 보고서    /    " +
        m.date +
        "    /    아이디어 v" +
        r.version_no,
    ),
    ...m.flags.map(line),
    line(m.idea.solution_summary),
    {
      columns: [
        {
          stack: [
            heading("영역별 준비도"),
            ...m.scores.map((s) => ({
              columns: [
                { text: s.label, width: 77 },
                { text: s.weight + "%", width: 26 },
                meter(s.value, 72),
                {
                  text: s.value == null ? "보류" : s.value + "점",
                  alignment: "right",
                  bold: true,
                },
              ],
              margin: [0, 4, 0, 4],
              columnGap: 2,
              fontSize: 9,
            })),
          ],
        },
        { stack: [heading("리스크 진단 분포"), ring(m)] },
      ],
      columnGap: 23,
    },
    heading(m.total),
    line(m.reason),
    heading("핵심 진단 의견"),
    line(r.executive_summary || "저장된 요약이 없습니다."),
    line(m.caveat),
    ...(m.tasks.length ? [heading("우선 실행 과제"), line(m.priority)] : []),
  ];
}
function market(r, m) {
  const a = r.track_a_handoff || {};
  return [
    section("02", "MARKET VALIDATION", "시장과 고객"),
    table(
      ["사업모델", "분석 당시 입력"],
      [80, "*"],
      [
        ["목표 고객", m.idea.target_customer || "미확인"],
        ["고객 문제", m.idea.problem_statement || "미확인"],
        ["수익모델", m.idea.revenue_model || "미확인"],
      ],
    ),
    heading("검색 관심도 추이"),
    ...(m.series.length
      ? [
          line(
            [
              m.trend.keywords?.join(" · "),
              m.trend.start_date,
              m.trend.end_date,
            ]
              .filter(Boolean)
              .join("   /   "),
          ),
          table(
            ["기간", "상대 검색 관심도", "지수"],
            [83, "*", 50],
            m.series.map((x) => [
              x.period || "미확인",
              meter(x.ratio, 305),
              String(x.ratio),
            ]),
          ),
          line(
            "조회 기간 내 최대치를 100으로 둔 상대 지수입니다. 마지막 구간은 집계 기간이 짧을 수 있습니다.",
          ),
        ]
      : [line("검색 추이를 확인할 자료가 부족합니다.")]),
    ...(a.market_news || []).map((n) =>
      link(n.title, a.sources?.[n.source_ref]?.source_url),
    ),
    heading("영역별 평가 근거"),
    table(
      ["영역", "점수", "주요 근거"],
      [83, 37, "*"],
      m.scores.map((s) => [
        s.label,
        s.value == null ? "보류" : s.value + "점",
        [...new Set(s.proof.map(evidenceText).filter(Boolean))].join(" · ") ||
          "저장된 근거 없음",
      ]),
    ),
  ];
}
function landscape(r, m) {
  const review = r.patent_review_summary;
  const items = m.patents.length
    ? m.patents.map((p) => [
        p.application_no || "미확인",
        p.patent_snapshot?.title || "제목 미확인",
        p.match_reason || "판단 보류",
      ])
    : (r.track_a_handoff?.patent_search?.items || []).map((p) => [
        p.application_no || "미확인",
        p.title || "미확인",
        "검색 후보",
      ]);
  return [
    section("03", "COMPETITIVE LANDSCAPE", "경쟁 환경과 선행 특허"),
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
          ),
        ]
      : [line(m.caveat || "비교 가능한 기업 자료를 확인하지 못했습니다.")]),
    heading("기술 및 특허 검토"),
    line(m.idea.core_technology || "핵심 기술 미확인"),
    ...(review?.reviewed_unique_count != null
      ? [
          line(
            "초록 검토 " +
              review.reviewed_unique_count +
              "건 · 관련 " +
              (review.related_unique_count ?? "미확인") +
              "건",
          ),
        ]
      : []),
    ...(items.length
      ? [table(["출원번호", "발명의 명칭", "검토 근거"], [87, 160, "*"], items)]
      : [line("표시할 특허 후보가 없습니다.")]),
    ...(r.market_tech_analysis?.analytical_hypotheses || []).map((h) =>
      line("가설 · " + h),
    ),
  ];
}
function actions(r, m) {
  return [
    section("04", "ACTION PLAN", "리스크와 실행 계획"),
    ...(m.risks.length
      ? [
          table(
            ["영역", "진단", "근거"],
            [92, 76, "*"],
            m.risks.map((x) => [
              x.name,
              x.label,
              [x.evidence_fact, ...(x.limitations || [])]
                .filter(Boolean)
                .join(" ") || "미확인",
            ]),
            true,
          ),
        ]
      : [line("진단 결과 미확인")]),
    heading("실행 로드맵"),
    ...(m.tasks.length
      ? [
          table(
            ["순위", "일정", "권장 과제", "상태"],
            [25, 52, "*", 40],
            m.tasks.map((t) => [
              String(t.priority_rank),
              t.phase,
              t.title,
              t.is_completed ? "완료" : "미완료",
            ]),
            true,
          ),
        ]
      : [
          line(
            r.result_available && r.recommendations
              ? "추천된 실행 과제가 없습니다."
              : "저장된 추천 결과를 확인할 수 없습니다.",
          ),
        ]),
  ];
}
function resources(r, m) {
  return [
    section("05", "RESOURCES AND METHODOLOGY", "지원사업과 평가 기준"),
    ...(m.programs.length
      ? [
          table(
            ["순위", "지원사업명 · 원문 링크", "접수 마감"],
            [29, "*", 76],
            m.programs.map((p, i) => [
              String(i + 1),
              link(p.title, p.source_url),
              p.deadline || "미확인",
            ]),
          ),
          line(
            "분석 당시의 추천입니다. 공고 원문에서 신청 자격, 업종, 지역, 업력과 신청 기간을 확인하세요.",
          ),
        ]
      : [line("이 보고서에 표시할 추천 공고가 없습니다.")]),
    heading("점수 산출 기준"),
    ...scoring.map(line),
    heading("출처 및 분석 한계"),
    line(m.sources),
    line(r.analysis_limitations || "기록된 분석 한계가 없습니다."),
  ];
}
export function makePdf(r, m) {
  return pdf
    .createPdf({
      info: { title: m.title, author: "StartFit" },
      pageSize: "A4",
      pageMargins: [43, 72, 43, 56],
      header: () => ({
        margin: [43, 25, 43, 0],
        columns: [
          { svg: logo, width: 75 },
          {
            text: "STARTFIT     /     BUSINESS READINESS",
            alignment: "right",
            fontSize: 8,
            margin: [0, 6, 0, 0],
          },
        ],
      }),
      footer: (n, total) => ({
        margin: [43, 10, 43, 0],
        columns: [
          "StartFit    /    사업화 가능성 진단 보고서    v" + r.version_no,
          { text: n + "   /   " + total, alignment: "right" },
        ],
        fontSize: 9,
      }),
      defaultStyle: {
        font: "Nanum",
        wordBreak: "break-all",
        fontSize: 10.5,
        lineHeight: 1.33,
        color: "#151515",
      },
      content: [
        ...overview(r, m),
        ...market(r, m),
        ...landscape(r, m),
        ...actions(r, m),
        ...resources(r, m),
      ],
    })
    .getBlob();
}
