import { riskNames, reportDate } from "../data/report.js";
import { reportCompanies } from "../data/companies.js";

export const criteria = [
  ["market", "시장성", 25],
  ["differentiation", "차별성", 25],
  ["tech_readiness", "기술 준비도", 15],
  ["business_model", "사업모델 구체성", 15],
  ["execution_readiness", "실행 준비도", 20],
];
export const scoring = [
  "시장성·차별성 각 25%, 기술 준비도·사업모델 구체성 각 15%, 실행 준비도 20%를 반영하는 시범 평가입니다. 필수 근거가 부족하면 종합점수를 보류합니다.",
  "확인된 공백 없음 100점, 낮음 75점, 중간 50점, 높음 25점입니다. 차별성은 경쟁 중복과 수집한 특허 검토 점수의 평균입니다.",
  "사업모델은 수익모델 명시와 가격 검증에 각각 50점을 배정합니다. 가격이 핵심 가정이 아니면 검증 요건을 충족합니다. 실행 준비도는 MVP 보유 여부(보유 100점, 미보유 50점)와 자금 준비 점수의 평균입니다.",
];
const yesNo = (v) => (v == null ? "미확인" : v ? "예" : "아니요");
export function evidenceText(row) {
  if (row.criterion === "business_model" && "price_is_core" in row)
    return [
      row.fact || "수익모델 미확인",
      "가격이 핵심 가정인가요? " + yesNo(row.price_is_core),
      row.price_is_core === true
        ? "가격 검증 · " + yesNo(row.price_validated)
        : null,
    ]
      .filter(Boolean)
      .join(" · ");
  if ("has_mvp" in row) return "MVP 보유 · " + yesNo(row.has_mvp);
  return row.fact;
}
const scale = [
  ["HIGH", "높음", "#111111"],
  ["MEDIUM", "중간", "#343434"],
  ["LOW", "낮음", "#797979"],
  ["NO_GAP_FOUND", "확인된 공백 없음", "#b2b2b2"],
  ["REVIEW", "확인 필요", "#dedede"],
];
function bucket(r) {
  if (r.status === "NO_GAP_FOUND") return r.status;
  if (
    r.status === "CONFIRMED_GAP" &&
    ["HIGH", "MEDIUM", "LOW"].includes(r.severity)
  )
    return r.severity;
  return "REVIEW";
}
function profile(risks) {
  const arcs = [],
    legend = [];
  for (const [key, label, color] of scale) {
    const count = risks.filter((r) => bucket(r) === key).length;
    if (!count) continue;
    legend.push({ key, label, color, count });
    const angle = (2 * Math.PI) / risks.length;
    const point = (a) =>
      [80 + 65 * Math.sin(a), 80 - 65 * Math.cos(a)].join(" ");
    for (let i = 0; i < count; i++) {
      const start = arcs.length * angle;
      arcs.push({
        color,
        path:
          "M" +
          point(start + 0.021) +
          " A65 65 0 " +
          (angle > Math.PI ? 1 : 0) +
          " 1 " +
          point(start + angle - 0.021),
      });
    }
  }
  return { arcs, legend };
}
export function reportModel(r) {
  const a = r.track_a_handoff || {},
    idea = a.idea || {};
  const risks = r.result_available ? r.risk_assessments || [] : [];
  const scores = criteria.map(([key, label, weight]) => ({
    key,
    label,
    weight,
    value: r.score_breakdown?.[key] ?? null,
    proof: (r.evaluation_rationale || []).filter((x) => x.criterion === key),
  }));
  const trend = r.trend_snapshot;
  const series = (trend?.series || []).filter(
    (x) => Number.isFinite(x.ratio) && x.ratio >= 0 && x.ratio <= 100,
  );
  const companies = reportCompanies(r);
  const flags = [];
  if (r.result_is_current === false)
    flags.push("저장 당시의 분석 결과예요. 현재 입력과 다를 수 있어요.");
  if (r.is_fallback)
    flags.push("일부 항목은 대체 자료나 정해진 기준으로 평가했습니다.");
  const coverage = a.company_search_summary;
  const caveat =
    coverage?.scored_count > 0 && coverage.eligible_count === 0
      ? coverage.scored_count.toLocaleString("ko-KR") +
        "곳 중 유사도 기준을 충족한 기업이 없습니다. 차별성 점수만으로 경쟁 우위를 판단하기 어렵습니다."
      : "";
  const pending = scores.filter((x) => x.value === null).map((x) => x.label);
  const total =
    r.overall_score == null
      ? "종합점수 보류"
      : "종합점수 " + r.overall_score + "점";
  const reason =
    r.overall_score == null && pending.length
      ? pending.join(" · ") + " 평가에 필요한 근거를 추가로 확인하세요."
      : "";
  const tasks = r.result_available
    ? (r.recommendations || []).map((t) => ({
        ...t,
        phase:
          r.roadmap_summary?.find((s) => s.task_key === t.task_key)?.phase ||
          "일정 미정",
      }))
    : [];
  return {
    idea,
    flags,
    series,
    trend,
    companies,
    coverage,
    caveat,
    scores,
    total,
    reason,
    tasks,
    priority: tasks[0]?.support_program_id
      ? "추천 공고를 검토하기 전에 서비스 업종과 신청 자격이 맞는지 확인하세요."
      : tasks[0]?.title,
    title: r.idea_title || idea.title || "사업화 가능성 진단 보고서",
    date: reportDate(r.created_at),
    profile: profile(risks),
    risks: risks.map((x) => ({
      ...x,
      name: riskNames[x.risk_type] || "기타",
      label: scale.find((s) => s[0] === bucket(x))[1],
    })),
    programs: r.result_available ? r.program_recommendations || [] : [],
    patents: r.patent_recommendations || [],
    sources:
      (r.data_sources_used || [])
        .map(
          (x) =>
            ({
              "NAVER API HUB": "네이버 데이터랩·뉴스",
              "yc-oss/api": "Y Combinator 기업 자료",
            })[x] || x,
        )
        .join(" · ") || "출처 미확인",
  };
}
