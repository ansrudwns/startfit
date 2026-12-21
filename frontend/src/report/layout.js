import { scoring, evidenceText } from "./model.js";
import { sourceUrl } from "../data/report.js";
import { similarity } from "../data/companies.js";

import { excerpt, programCopy } from "./reading.js";
const heading = (text) => ({
  text,
  noWrap: true,
  bold: true,
  fontSize: 14,
  margin: [0, 11, 0, 6],
});
const line = (text) => ({
  text: String(text || ""),
  margin: [0, 3, 0, 4],
  color: "#383838",
});
const section = (n, title) => ({
  text: n + "   " + title,
  noWrap: true,
  bold: true,
  fontSize: 23,
  margin: [0, 0, 0, 14],
  pageBreak: "before",
});
const link = (text, url) =>
  sourceUrl(url)
    ? { text, link: sourceUrl(url), decoration: "underline" }
    : { text };
function table(headers, widths, rows, compact = false) {
  return {
    table: {
      headerRows: 1,
      // Keep ordinary rows intact but allow exceptionally long input to flow.
      dontBreakRows: rows.every((row) => JSON.stringify(row).length < 540),
      keepWithHeaderRows: 1,
      widths,
      body: [
        headers.map((text) => ({ text, bold: true, fillColor: "#eeeeee" })),
        ...rows,
      ],
    },
    fontSize: compact ? 9 : 9.5,
    lineHeight: compact ? 1.12 : 1.33,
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
      {
        width: 91,
        stack: [
          { svg, width: 91 },
          {
            text: String(m.risks.length),
            bold: true,
            fontSize: 19,
            alignment: "center",
            relativePosition: { x: 0, y: -64 },
          },
          {
            text: "진단 항목",
            fontSize: 8,
            alignment: "center",
            relativePosition: { x: 0, y: -40 },
          },
        ],
      },
      {
        width: "*",
        stack: [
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
const rule = (w = 509, thickness = 0.7, margin = [0, 9, 0, 9]) => ({
  canvas: [
    {
      type: "line",
      x1: 0,
      x2: w,
      y1: 0,
      y2: 0,
      lineWidth: thickness,
      lineColor: thickness >= 1 ? "#171717" : "#aaa",
    },
  ],
  margin,
});
const eyebrow = (text) => ({
  text,
  fontSize: 8,
  bold: true,
  characterSpacing: 1.1,
});
const note = (text) => ({ ...line(text), fontSize: 9, color: "#515151" });
const callout = (title, text) => ({
  margin: [0, 15, 0, 0],
  table: {
    dontBreakRows: text.length < 400,
    widths: ["*"],
    body: [
      [
        {
          fillColor: "#f3f3f3",
          stack: [
            { text: title, bold: true, fontSize: 11, margin: [0, 0, 0, 3] },
            line(text),
          ],
        },
      ],
    ],
  },
  layout: {
    hLineWidth: () => 0,
    vLineWidth: (i) => (i === 0 ? 2 : 0),
    paddingLeft: () => 14,
    paddingRight: () => 14,
    paddingTop: () => 10,
    paddingBottom: () => 9,
  },
});
const score = (s) => (s.value == null ? "보류" : s.value + "점");
function overview(r, m) {
  const lead = m.lead;
  return [
    {
      columns: [
        {
          width: 280,
          stack: [
            eyebrow("●   사업화 가능성 진단 보고서"),
            {
              text: m.title,
              bold: true,
              fontSize: m.title.length > 48 ? 16 : 21,
              margin: [0, 10, 0, 8],
            },
            line(lead),
            note(m.date + "    /    아이디어 v" + r.version_no),
          ],
        },
        {
          width: 205,
          stack: [{ text: "리스크 진단 분포", bold: true }, rule(205), ring(m)],
        },
      ],
      columnGap: 24,
    },
    ...m.flags.map(note),
    rule(509, 1.6, [0, 20, 0, 22]),
    {
      columns: [
        {
          width: 238,
          stack: [
            heading("영역별 준비도"),
            {
              columns: [
                note("평가 영역 · 가중치"),
                { ...note("100점 기준"), alignment: "right" },
              ],
            },
            rule(238, 1),
            ...m.scores.flatMap((s) => [
              {
                columns: [
                  { text: s.label, width: 78 },
                  { text: s.weight + "%", width: 29 },
                  { ...meter(s.value, 80), width: 80 },
                  { text: score(s), alignment: "right", bold: true },
                ],
                fontSize: 9.5,
                columnGap: 2,
                margin: [0, 3, 0, 3],
              },
              rule(238, 0.45),
            ]),
            { text: m.total, bold: true, fontSize: 15, margin: [0, 6, 0, 0] },
            ...(m.shortReason || m.reason ? [note(m.shortReason || m.reason)] : []),
          ],
        },
        {
          width: 239,
          stack: [
            heading("핵심 진단 의견"),
            ...m.findings.flatMap((f, i) => [
              rule(239, 0.5),
              {
                columns: [
                  { width: 28, text: "0" + (i + 1), fontSize: 12, bold: true },
                  {
                    stack: [
                      { text: f.title, bold: true, fontSize: 11 },
                      note(f.text),
                    ],
                  },
                ],
              },
            ]),
          ],
        },
      ],
      columnGap: 32,
    },
    ...(r.executive_summary
      ? [
          {
            ...note(m.summaryLabel + "   /   " + r.executive_summary),
            margin: [0, 14, 0, 2],
          },
        ]
      : []),
    callout(
      "지금 바로 해볼 일   /   " + excerpt(m.focusTitle, 56),
      m.focusNext,
    ),
  ];
}
function chart(series) {
  const width = 232 / series.length;
  return {
    columnGap: 0,
    columns: series.map((v, i) => {
      const h = v.ratio * 0.82;
      return {
        width,
        alignment: "center",
        stack: [
          {
            text: String(v.ratio),
            fontSize: 8,
            bold: true,
            margin: [0, 82 - h, 0, 4],
          },
          {
            canvas: [
              {
                type: "rect",
                x: 0,
                y: 0,
                w: Math.min(39, width * 0.58),
                h: Math.max(h, 0.01),
                color: ["#171717", "#515151", "#aaa"][i % 3],
              },
            ],
          },
          { text: v.period || "미확인", fontSize: 8, margin: [0, 5, 0, 0] },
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
    fontSize: 9,
    margin: [0, 0, 0, 3],
  }));
  for (let i = 0; i < links.length; i += 2)
    rows.push({
      columns: [links[i], links[i + 1] || { text: "" }],
      columnGap: 18,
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
      margin: [0, 8, 0, 6],
    });
  return [
    section("02", "시장과 고객"),
    {
      columns: [
        {
          width: 238,
          stack: [
            { ...heading("검색 관심도 추이"), margin: [0, 4, 0, 5] },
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
            ),
          ],
        },
        {
          stack: [
            { ...heading("수요를 판단할 때"), margin: [0, 4, 0, 5] },
            line(m.market),
            note("검색 지수는 최고 시점=100 기준 상대값이며, 마지막 기간은 집계 일수가 짧을 수 있습니다."),
          ],
        },
      ],
      columnGap: 32,
    },
    { ...heading("사업모델 검증 항목"), margin: [0, 6, 0, 6] },
    table(
      ["구분", m.hasExtract ? "입력 요약" : "분석 당시 입력", "확인할 지표"],
      [57, "*", 100],
      [
        [
          "아이디어",
          m.displayIdea.solution_summary || "미확인",
          "핵심 기능 사용률",
        ],
        [
          "목표 고객",
          excerpt(m.displayIdea.target_customer, 120) || "미확인",
          "체험 신청률",
        ],
        [
          "고객 문제",
          excerpt(m.displayIdea.problem_statement, 200) || "미확인",
          "반복 발생 횟수",
        ],
        [
          "수익모델",
          excerpt(m.displayIdea.revenue_model, 120) || "미확인",
          "제안 대비 결제율",
        ],
      ],
      true,
    ),
    ...(m.hasExtract
      ? [
          note(
            "한영 혼합 입력은 한국어 문장을 발췌했습니다. 전체 원문은 웹 보고서에서 볼 수 있습니다.",
          ),
        ]
      : []),
    ...(a.market_news?.length
      ? [{ ...heading("관련 기사"), margin: [0, 10, 0, 5] }, ...newsColumns(a)]
      : []),
    callout(
      "시장성 " +
        score(m.scores[0]) +
        "    /    사업모델 " +
        score(m.scores[3]),
      m.risks.find((x) => x.risk_type === "MARKET_VALIDATION_GAP")
        ?.evidence_fact || m.market,
    ),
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
  return [
    section("03", "경쟁 환경과 선행 특허"),
    note("차별성 " + score(m.scores[1]) + " · " + m.conclusion),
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
    ...(m.sampleNote ? [line(m.sampleNote)] : []),
    ...(m.examples.length
      ? [
          heading("참고할 만한 사례"),
          note(
            "일부 기능이나 고객이 겹치는 사례입니다. 경쟁 중복 평가와 차별성 점수에서 제외했습니다.",
          ),
          table(
            ["기업", "비교할 점"],
            [110, "*"],
            m.examples.map((item) => [
              link(item.name, item.source_url),
              item.reason,
            ]),
          ),
        ]
      : []),
    heading("기술 및 특허 검토"),
    line(m.patent),
    line(m.displayIdea.core_technology || "핵심 기술 미확인"),
    ...(items.length
      ? [
          table(
            ["출원번호", "발명의 명칭", "검토 결과"],
            [87, 160, "*"],
            items,
            "tight",
          ),
          ...(hiddenPatents > 0
            ? [
                note(
                  "검토한 " +
                    allItems.length +
                    "건 중 대표 " +
                    items.length +
                    "건입니다. 전체 목록은 웹 보고서에서 확인할 수 있습니다.",
                ),
              ]
            : []),
        ]
      : [line("표시할 특허 후보가 없습니다.")]),
    ...(r.market_tech_analysis?.analytical_hypotheses || [])
      .slice(0, 2)
      .map((h) => line("체크할 가정 · " + h)),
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
            [92, 76, "*"],
            m.risks.map((x) => {
              const tip = (r.market_tech_analysis?.risk_interpretations || [])
                .filter((h) => h.risk_type === x.risk_type)
                .slice(0, 1)
                .map((h) => "주의 · " + h.hypothesis_detail);
              return [
                x.name,
                x.label,
                [
                  x.display_fact || x.evidence_fact,
                  ...tip,
                  x.action && "실행 팁 · " + x.action,
                ]
                  .filter(Boolean)
                  .join("\n") || "미확인",
              ];
            }),
            "tight",
          ),
        ]
      : [line("진단 결과 미확인")]),
    heading("실행 로드맵"),
    ...(planTasks.length
      ? [
          table(
            ["순위", "일정", "핵심 과제"],
            [25, 52, "*"],
            planTasks.map((t, i) => [
              String(i + 1),
              t.phase,
              t.suggestion
                ? {
                    stack: [
                      { text: t.title, bold: true },
                      "실행 팁 · " + t.suggestion.method,
                      "확인 포인트 · " + t.suggestion.observe,
                    ],
                  }
                : t.title,
            ]),
            "tight",
          ),
          ...(m.programTaskCount > 0
            ? [
                note(
                  "지원사업 공고 검토 " +
                    m.programTaskCount +
                    "건은 다음 장 '05 추천 지원사업'에 따로 모았습니다.",
                ),
              ]
            : []),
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
    section("05", "추천 지원사업"),
    note(
      "분석일 기준 추천 순서입니다. 공고명을 누르면 원문이 열리며, 신청 전 업종·지역·업력 조건을 확인하세요.",
    ),
    ...m.programs.map((p, i) => {
      const copy = programCopy(p);
      return {
        unbreakable: true,
        stack: [
          rule(509, 0.6, [0, 10, 0, 7]),
          {
            columns: [
              { width: 28, ...eyebrow(String(i + 1).padStart(2, "0")) },
              {
                ...link(excerpt(p.title || "제목 미확인", 110), p.source_url),
                bold: true,
                fontSize: 11,
              },
              {
                width: 103,
                alignment: "right",
                text: "마감  " + (p.deadline || "미확인"),
                fontSize: 9,
              },
            ],
          },
          {
            stack: [
              line(copy.summary),
              { text: "추천 이유   " + excerpt(copy.reason, 125), bold: true },
              note("신청 대상   " + copy.target),
            ],
            margin: [28, 1, 0, 0],
            fontSize: 9,
            lineHeight: 1.08,
          },
        ],
      };
    }),
  ];
}
function method(r, m) {
  const values = m.scores
    .map((s) => s.value + " × " + s.weight + "%")
    .join(" + ");
  return [
    section("06", "평가 방법과 자료 출처"),
    table(
      ["평가 영역", "비중", "점수", "판단 근거"],
      [74, 32, 39, "*"],
      m.scores.map((s) => [
        s.label,
        s.weight + "%",
        score(s),
        [...new Set(s.proof.map(evidenceText).filter(Boolean))].join(" · ") ||
          "근거 미확인",
      ]),
      true,
    ),
    heading("점수 산출 기준"),
    ...scoring.map((text) => ({ ...note(text), fontSize: 8.5, lineHeight: 1.2, margin: [0, 2, 0, 2] })),
    ...(m.calculation ? [{ ...line(values + " = " + m.calculation), fontSize: 8.5 }] : []),
    heading("자료 출처와 조사 범위"),
    {
      ...line(""),
      text: m.sources.split(" · ").map((name, i) => ({
        text: (i ? "  ·  " : "") + name,
        noWrap: name.length <= 40,
      })),
      fontSize: 8.5,
    },
    {
      ...note(
        "검색량·특허 초록 비교·공고 추천은 사업화 준비를 돕는 참고 자료이며, 법적 판단이나 신청 자격 확정이 아닙니다. " +
          (r.analysis_limitations
            ? excerpt(r.analysis_limitations, 260)
            : ""),
      ),
      fontSize: 8.5,
      lineHeight: 1.2,
    },
    callout(
      m.total,
      m.reason ||
        "이 점수는 분석 당시의 준비 수준입니다. 가장 낮은 영역부터 실행 과제를 정하고, 검증 자료가 생기면 새 버전에서 비교하세요.",
    ),
  ];
}
export function reportDefinition(r, m, logo) {
  return {
    info: { title: m.title, author: "StartFit" },
    pageSize: "A4",
    pageMargins: [43, 84, 43, 66],
    header: () => ({
      margin: [43, 32, 43, 0],
      stack: [
        {
          columns: [
            { svg: logo, width: 70 },
            {
              ...eyebrow(
                "분석 기준월   " +
                  (m.date.match(/^\d{4}\. \d{1,2}/)?.[0] || "—"),
              ),
              alignment: "right",
              margin: [0, 6, 0, 0],
            },
          ],
        },
        rule(),
      ],
    }),
    footer: (n, total) => ({
      margin: [43, 0, 43, 0],
      fontSize: 8,
      stack: [
        rule(),
        {
          columns: [
            {
              text:
                "StartFit    /    사업화 가능성 진단 보고서    v" +
                r.version_no,
            },
            {
              text:
                String(n).padStart(2, "0") +
                "    /    " +
                String(total).padStart(2, "0"),
              alignment: "right",
            },
          ],
        },
      ],
    }),
    defaultStyle: {
      font: "Nanum",
      wordBreak: "normal",
      fontSize: 10.5,
      lineHeight: 1.33,
      color: "#151515",
    },
    content: [
      ...overview(r, m),
      ...market(r, m),
      ...landscape(r, m),
      ...actions(r, m),
      ...(m.coreTasks?.[0]?.suggestion
        ? []
        : m.firstCriteria
          ? [callout("첫 과제의 완료 기준", m.firstCriteria)]
          : []),
      ...resources(r, m),
      ...method(r, m),
    ],
  };
}
