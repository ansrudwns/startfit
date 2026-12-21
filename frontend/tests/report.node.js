import test from "node:test";
import assert from "node:assert/strict";
import { reportModel } from "../src/report/model.js";

test("P07 보류 점수와 실제 0점, 과거 결과를 구분한다", () => {
  const m = reportModel({
    overall_score: null,
    score_breakdown: { market: 0 },
    result_is_current: false,
  });
  assert.equal(m.scores[0].value, 0);
  assert.equal(m.scores[1].value, null);
  assert.equal(m.total, "종합점수 보류");
  assert.ok(m.flags.length);
  assert.equal(m.profile.arcs.length, 0);
  assert.equal(reportModel({ overall_score: 0 }).total, "종합점수 0점");
});
test("P07 리스크 분포에서 확인 필요와 공백 없음은 다른 항목이다", () => {
  const risk_assessments = [
    ...["HIGH", "MEDIUM", "MEDIUM", "LOW"].map((severity) => ({
      status: "CONFIRMED_GAP",
      severity,
    })),
    { status: "NO_GAP_FOUND" },
    { status: "NEEDS_REVIEW" },
  ];
  const m = reportModel({ risk_assessments, result_available: true });
  assert.deepEqual(
    m.profile.legend.map((g) => [g.key, g.count]),
    [
      ["HIGH", 1],
      ["MEDIUM", 2],
      ["LOW", 1],
      ["NO_GAP_FOUND", 1],
      ["REVIEW", 1],
    ],
  );
  assert.equal(m.profile.arcs.length, 6);
  assert.equal(
    reportModel({ risk_assessments, result_available: false }).risks.length,
    0,
  );
});
test("P07 기업 미발견 안내와 공고 순위를 보존하고 일정은 과제 키로 연결한다", () => {
  const r = {
    result_available: true,
    track_a_handoff: {
      company_search_summary: { scored_count: 1091, eligible_count: 0 },
    },
    program_recommendations: [
      { support_program_id: 7 },
      { support_program_id: 4 },
    ],
    recommendations: [
      { task_key: "p", support_program_id: 7 },
      { task_key: "x" },
    ],
    roadmap_summary: [{ task_key: "x", phase: "3개월" }],
  };
  const m = reportModel(r);
  assert.match(m.caveat, /1,091/);
  assert.match(m.priority, /자격/);
  assert.deepEqual(
    m.programs.map((p) => p.support_program_id),
    [7, 4],
  );
  assert.deepEqual(
    m.tasks.map((t) => t.phase),
    ["일정 미정", "3개월"],
  );
  assert.deepEqual(
    m.coreTasks.map((t) => t.task_key),
    ["x"],
  );
  assert.equal(m.programTaskCount, 1);
  assert.equal(reportModel({}).caveat, "");
});

test("기계적인 정책 문구를 창업자 친화 문구로 바꿔 표시한다", () => {
  const m = reportModel({
    result_available: true,
    risk_assessments: [
      {
        risk_type: "TECH_VALIDATION_GAP",
        status: "NEEDS_REVIEW",
        evidence_fact: "시험 여부만으로 검증 완료나 심각도 완화를 판단하지 않아요.",
      },
      {
        risk_type: "MARKET_VALIDATION_GAP",
        status: "NEEDS_REVIEW",
        evidence_fact: "반응이 좋았다는 설명만으로 충분한 고객 검증이라고 판단하지 않아요.",
      },
    ],
  });
  assert.doesNotMatch(m.risks[0].display_fact, /심각도 완화/);
  assert.match(m.risks[0].display_fact, /실제 사용 환경/);
  assert.doesNotMatch(m.risks[1].display_fact, /충분한 고객 검증이라고 판단하지/);
  assert.match(m.risks[1].display_fact, /실제 결제/);
});

import { readFileSync } from "node:fs";
import pdf from "pdfmake/build/pdfmake.js";
import { reportDefinition } from "../src/report/layout.js";
import { programCopy } from "../src/report/reading.js";

const fixture = {
  idea_title: "동네 카페 마감 할인 서비스",
  created_at: "2026-12-21T00:00:00Z",
  version_no: 2,
  result_available: true,
  overall_score: 83,
  score_breakdown: {
    market: 75,
    differentiation: 100,
    tech_readiness: 75,
    business_model: 100,
    execution_readiness: 62.5,
  },
  trend_snapshot: {
    series: [
      { period: "10월", ratio: 100 },
      { period: "11월", ratio: 0 },
      { period: "12월", ratio: 45 },
    ],
  },
  risk_assessments: [
    {
      risk_type: "FUNDING_GAP",
      status: "CONFIRMED_GAP",
      severity: "HIGH",
      metrics: { shortfall_krw: 12000000 },
    },
    { risk_type: "COMPETITION_OVERLAP", status: "NO_GAP_FOUND" },
    { risk_type: "TECH_DIFF_REVIEW", status: "NO_GAP_FOUND" },
  ],
  program_recommendations: [
    {
      title: "시장 검증",
      source_url: "https://example.org/1",
      matched_topics: ["마감 할인"],
    },
    { title: "창업 지원", source_url: "javascript:alert(1)" },
  ],
  patent_review_summary: {
    search_unique_count: 10,
    reviewed_unique_count: 10,
    related_unique_count: 2,
  },
};
const asset = (name) =>
  readFileSync(new URL("../src/report/" + name, import.meta.url));
const definition = (r) =>
  reportDefinition(r, reportModel(r), asset("f3.svg").toString());
const personalized = {
  ...fixture,
  executive_summary:
    "카페 마감 시간에 맞춰 예약한 고객이 실제로 방문하는지 확인하세요.",
  market_tech_analysis: { ai04_status: "ok" },
  recommendations: [
    {
      task_key: "a",
      title: "수령 과정 점검",
      priority_rank: 1,
      completion_conditions: ["예약 기록과 수령 내역 대조"],
    },
  ],
  roadmap_summary: [
    {
      task_key: "a",
      phase: "1개월",
      ai_suggestion: {
        method: "마감 직전 남은 메뉴를 단골 고객에게 소개해 보세요.",
        observe: "예약 뒤 수령하지 않은 이유를 기록하세요.",
      },
    },
  ],
};
test("요약 출처와 과제별 제안을 분리하고 비교 자료의 한계를 알린다", () => {
  const m = reportModel(personalized);
  assert.equal(m.next, "권장 행동 · 마감 직전 남은 메뉴를 단골 고객에게 소개해 보세요.");
  assert.match(m.conclusion, /직접 비교할 기업이 없어/);
  assert.match(m.firstCriteria, /수령 내역/);
  assert.match(
    JSON.stringify(definition(personalized).content),
    /수령하지 않은 이유/,
  );
  for (const [status, label] of [
    ["ok", "분석 요약"],
    ["fallback", "기본 요약"],
    [undefined, "저장된 요약"],
  ]) {
    const r = {
      ...personalized,
      is_fallback: true,
      market_tech_analysis: { ai04_status: status },
      roadmap_summary: [],
    };
    const content = JSON.stringify(definition(r).content);
    assert.doesNotMatch(content, /AI (제안|분석)/i);
    assert.ok(content.includes(label));
    assert.equal(content.includes('"text":"분석 요약"'), status === "ok");
    assert.doesNotMatch(content, /수령하지 않은 이유/);
  }
  assert.match(
    reportModel({ trend_snapshot: { series: [{ ratio: 0 }] } }).market,
    /모두 0/,
  );
});
test("보류된 근거와 추천 이유는 저장된 결과에서만 읽는다", () => {
  const r = {
    ...fixture,
    overall_score: null,
    score_breakdown: { ...fixture.score_breakdown, differentiation: null },
    patent_review_summary: {
      ...fixture.patent_review_summary,
      reviewed_unique_count: 9,
    },
  };
  const m = reportModel(r);
  assert.match(m.reason, /차별성/);
  assert.match(m.reason, /1건/);
  const multiMissing = reportModel({
    ...r,
    evaluation_rationale: [
      {
        criterion: "differentiation",
        missing_evidence: ["고객 문제", "접근 경로", "고객 문제"],
      },
    ],
  });
  assert.match(multiMissing.reason, /추가 확인 · 고객 문제 · 접근 경로/);
  assert.equal(multiMissing.reason.split("고객 문제").length - 1, 1);
  assert.equal(m.calculation, null);
  assert.match(programCopy(m.programs[0]).reason, /마감 할인/);
  assert.match(reportModel({}).program, /확인할 수 없/);
  assert.match(
    reportModel({
      result_available: true,
      program_discovery_summary: { checked_count: 7, recommended_count: 0 },
    }).program,
    /7건/,
  );
  assert.doesNotMatch(reportModel({}).patent, /0건/);
});
test("직접 비교와 채점에서 제외한 참고 사례를 PDF에서 구분한다", () => {
  const r = {
    ...fixture,
    track_a_handoff: {
      company_search_summary: { scored_count: 1091, eligible_count: 0 },
      similar_companies: [],
    },
    market_tech_analysis: {
      related_examples: [
        {
          company_id: 1,
          name: "주문 예시",
          reason: "주문 방식을 살펴보세요.",
          source_url: "https://example.org/menu",
        },
      ],
    },
  };
  const m = reportModel(r);
  assert.equal(m.companies.length, 0);
  assert.equal(m.examples.length, 1);
  const content = JSON.stringify(definition(r).content);
  assert.match(content, /참고할 만한 사례/);
  assert.match(content, /주문 예시/);
  assert.equal(m.total, reportModel(fixture).total);
  r.track_a_handoff.similar_companies.push({
    company_id: 2,
    name: "직접 비교",
  });
  r.track_a_handoff.company_search_summary.eligible_count = 1;
  assert.match(reportModel(r).sampleNote, /1곳/);
  assert.equal(reportModel(r).examples.length, 0);
});
test("PDF 소제목과 짧은 출처명은 중간에서 나누지 않는다", () => {
  const doc = definition({
    ...fixture,
    data_sources_used: ["KIPRIS Plus", "K-Startup"],
  });
  const i = doc.content.findIndex(
    (item) => item.text === "자료 출처와 조사 범위",
  );
  assert.equal(doc.content[i].noWrap, true);
  const names = doc.content[i + 1].text;
  assert.equal(names.length, 2);
  assert.ok(names.every((part) => part.noWrap));
  assert.ok(names[1].text.endsWith("K-Startup"));
});
test("공통 표지+6장 템플릿의 순서와 한글 PDF 생성, 긴 자료의 자동 분할", async () => {
  const m = reportModel(fixture);
  assert.match(m.calculation, /82.5/);
  assert.equal(m.findings.length, 3);
  assert.match(m.findings[0].text, /12,000,000/);
  assert.ok(m.positioning.archetype);
  assert.equal(m.fidelity.parts.length, 5);
  assert.doesNotMatch(m.friendlyScores[3].friendlyProof, /가격이 핵심 가정인가요/);
  const doc = definition(fixture);
  assert.equal(doc.content.filter((x) => x.pageBreak === "before").length, 6);
  const serialized = JSON.stringify(doc.content);
  assert.equal(serialized, JSON.stringify(definition(fixture).content));
  assert.ok(serialized.includes("https://example.org/1"));
  assert.ok(!serialized.includes("javascript:"));
  let last = -1;
  for (const title of [
    "창업전략가이드",
    "사용자 답변 성실도",
    "02   시장과 고객",
    "03   경쟁 환경과 선행 특허",
    "04   리스크와 실행 계획",
    "05   추천 지원사업",
    "평가 방법과 자료 출처",
  ]) {
    const i = serialized.indexOf(title);
    assert.ok(i > last, title);
    last = i;
  }
  pdf.addVirtualFileSystem(
    Object.fromEntries(
      ["Regular", "Bold"].map((n) => [
        n + ".ttf",
        asset("NanumGothic-" + n + ".ttf").toString("base64"),
      ]),
    ),
  );
  pdf.setFonts({ Nanum: { normal: "Regular.ttf", bold: "Bold.ttf" } });
  async function pages(r) {
    const buf = await pdf.createPdf(definition(r)).getBuffer();
    const raw = buf.toString("latin1");
    assert.ok(raw.startsWith("%PDF-") && raw.trimEnd().endsWith("%%EOF"));
    assert.match(raw, /Nanum/);
    return raw.match(/\/Type\s*\/Page\b/g).length;
  }
  assert.equal(await pages(fixture), 7);
  assert.equal(await pages(personalized), 7);
  assert.equal(await pages({}), 7);
  assert.ok(
    (await pages({
      ...fixture,
      track_a_handoff: {
        idea: { solution_summary: "한글 장문 입력 ".repeat(1050) },
      },
    })) > 7,
  );
});

test("한영 혼합 설명은 원본을 보존하고 보고서에는 한국어 발췌를 표시한다", () => {
  const idea = {
    solution_summary:
      "AI-native customer support platform for e-commerce companies. 쇼핑몰 AI 상담입니다. Support teams manage and resolve customer support tickets across chat and email.",
    problem_statement:
      "응답이 늦습니다. Customer support teams need to manage and resolve customer support tickets without switching between tools.",
    core_technology:
      "주문별 상담 이력 통합. AI customer support ticket management.",
  };
  const r = { ...fixture, track_a_handoff: { idea } };
  const m = reportModel(r);
  assert.equal(m.displayIdea.solution_summary, "쇼핑몰 AI 상담입니다.");
  assert.equal(m.displayIdea.problem_statement, "응답이 늦습니다.");
  assert.equal(m.displayIdea.core_technology, "주문별 상담 이력 통합.");
  assert.equal(m.hasExtract, true);
  assert.match(m.idea.solution_summary, /AI-native/);
  const def = definition(r);
  assert.doesNotMatch(
    JSON.stringify([def.header(), def.content]),
    /READINESS|KEY FINDINGS|RISK PROFILE|MARKET VALIDATION|COMPETITIVE LANDSCAPE|ACTION PLAN|SUPPORT PROGRAMS|METHOD & SOURCES|customer support/i,
  );
  for (const value of [
    "AI customer support ticket management.",
    "쇼핑몰 주문 연동. API v2.0. Support starts in 30 days.",
    "AI와 SaaS를 활용합니다.",
  ]) {
    assert.equal(
      reportModel({ track_a_handoff: { idea: { solution_summary: value } } })
        .displayIdea.solution_summary,
      value,
    );
  }
});
