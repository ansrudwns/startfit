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
  assert.equal(reportModel({}).caveat, "");
});
