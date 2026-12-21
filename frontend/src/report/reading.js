// The report interprets the saved evaluation. It never decides eligibility or assigns scores.
export function excerpt(value, size = 105) {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const chars = Array.from(text);
  return chars.length > size ? chars.slice(0, size - 1).join("") + "…" : text;
}
export function programCopy(p) {
  const topics = p.matched_topics?.join(" · ");
  return {
    summary:
      excerpt(p.support_summary, 100) || "지원 내용은 원문에서 확인하세요.",
    reason:
      p.match_reason ||
      (topics
        ? "아이디어와 공고의 공통 주제는 " + topics + "입니다."
        : "추천 근거가 저장되지 않았습니다."),
    target: excerpt(p.application_target, 72) || "원문 확인 필요",
  };
}
const actions = {
  FUNDING_GAP:
    "필수 비용과 미룰 수 있는 지출을 나눠 보세요. 확보한 금액으로 시작할 항목부터 정하세요.",
  MARKET_VALIDATION_GAP:
    "첫 고객에게 짧은 설문을 보내세요. 최근 겪은 문제와 현재 쓰는 대안, 체험 신청 여부를 기록하세요.",
  TECH_VALIDATION_GAP:
    "아직 시험하지 않은 사용 조건을 정하고, 실패 사례와 통과 기준을 함께 기록하세요.",
  COMPETITION_OVERLAP:
    "고객이 쓰고 있는 대안과 이번 제품을 같은 작업으로 비교하세요. 비용과 시간을 각각 재보세요.",
  TECH_DIFF_REVIEW:
    "관련 특허의 초록과 핵심 기능을 대조해 같은 처리 단계와 다른 단계를 표시하세요.",
};
export function riskAction(row) {
  if (row.status === "NO_GAP_FOUND") return "";
  if (row.status !== "CONFIRMED_GAP")
    return row.risk_type === "TECH_DIFF_REVIEW"
      ? "검토가 끝나지 않은 특허 후보와 조회 범위를 먼저 확인하세요."
      : "빠진 자료를 확인한 뒤 새 버전에서 다시 평가하세요.";
  return actions[row.risk_type] || "실행 계획에서 다음 과제를 확인하세요.";
}
// Keep the analysis snapshot intact. Extract only complete prose sentences;
// never strip embedded product names, numeric conditions or technical acronyms.
function koreanExcerpt(value) {
  if (typeof value !== "string" || !/[가-힣]/u.test(value)) return value;
  const parts = value.split(/(?<=[.!?])\s+|\n+/u);
  const selected = parts.filter(
    (part) =>
      !(
        /^[A-Za-z][A-Za-z ,'-]+[.!?]$/u.test(part.trim()) &&
        (part.match(/\b[a-z]{2,}\b/g) || []).length >= 3
      ),
  );
  return selected.length === parts.length ? value : selected.join(" ");
}
export function reading(r, m) {
  const displayIdea = { ...m.idea };
  const fields = ["solution_summary", "problem_statement", "core_technology"];
  for (const field of fields) displayIdea[field] = koreanExcerpt(m.idea[field]);
  const hasExtract = fields.some(
    (field) => displayIdea[field] !== m.idea[field],
  );
  const risk = (k) => m.risks.find((x) => x.risk_type === k);
  const review = r.patent_review_summary;
  const count = review?.reviewed_unique_count,
    related = review?.related_unique_count;
  const pending =
    review?.search_unique_count != null && count != null
      ? Math.max(0, review.search_unique_count - count)
      : null;
  const patent =
    count == null
      ? "특허 검토 건수를 확인하지 못했습니다."
      : "특허 초록 " +
        count +
        "건을 검토했습니다. " +
        (related == null
          ? "관련 건수는 미확인입니다."
          : "핵심 기능과 관련된 특허는 " + related + "건입니다.") +
        (pending ? " 미검토 " + pending + "건이 남았습니다." : "");
  const competition = risk("COMPETITION_OVERLAP");
  const tech = risk("TECH_DIFF_REVIEW");
  const compared = m.companies.length
    ? "비교 대상은 " +
      m.companies.length +
      "곳입니다. " +
      excerpt(
        m.companies
          .slice(0, 2)
          .map((c) => c.name)
          .join(", "),
        55,
      ) +
      "의 제공 기능을 살펴보세요."
    : m.caveat || "비교 기업 자료를 확인하지 못했습니다.";
  const diff = m.scores.find((x) => x.key === "differentiation");
  const missing = m.scores
    .filter((s) => s.value == null)
    .flatMap((s) => s.proof.flatMap((p) => p.missing_evidence || []));
  const reason =
    r.overall_score == null
      ? [
          m.reason || "종합점수를 산출할 평가 자료가 충분하지 않습니다.",
          pending && diff.value == null
            ? "특허 후보 " +
              review.search_unique_count +
              "건 중 " +
              pending +
              "건의 검토가 남았습니다."
            : "",
          ...new Set(
            missing.filter(
              (v) => !pending || !v.includes("특허 조회·전체 전달"),
            ),
          ),
        ]
          .filter(Boolean)
          .join(" ")
      : "";
  const conclusion =
    diff.value == null
      ? pending
        ? "특허 검토가 끝나지 않아 차별성 판단을 보류했습니다."
        : "기업과 특허 비교에 필요한 근거를 추가로 확인하세요."
      : !m.companies.length
        ? "직접 비교할 기업이 없어 차별성 점수만으로 경쟁 우위를 판단하기 어렵습니다. 고객이 현재 쓰는 대안과 비용이나 이용 시간을 비교하세요."
        : competition?.status === "NO_GAP_FOUND" &&
            tech?.status === "NO_GAP_FOUND"
          ? "조사한 운영 기업 중 핵심 기능이 크게 겹치는 곳은 없었습니다. " +
            (related != null
              ? "관련 특허 " +
                related +
                "건도 추가 검토 기준에 이르지 않았습니다. "
              : "특허 비교에서도 추가 위험을 확인하지 못했습니다. ") +
            "두 항목을 반영한 차별성은 " +
            diff.value +
            "점입니다. 경쟁 우위는 고객이 선택한 이유로 검증하세요."
          : [
              competition?.evidence_fact,
              tech?.evidence_fact,
              "기업과의 경쟁 중복과 특허에 나타난 기능의 유사성을 같은 비중으로 반영해 차별성은 " +
                diff.value +
                "점입니다.",
            ]
              .filter(Boolean)
              .join(" ");
  const peak = m.series.reduce(
    (a, b) => (!a || b.ratio > a.ratio ? b : a),
    null,
  );
  const market =
    peak && peak.ratio > 0
      ? "조회 기간의 최고 검색 지수는 " +
        (peak.period || "기간 미상") +
        "의 " +
        peak.ratio +
        "입니다. 검색 지수는 상대적인 관심도입니다. 같은 기간 실제 문의와 구매가 늘었는지 확인하세요."
      : peak
        ? "조회 기간의 검색 지수가 모두 0입니다. 이 자료만으로 수요가 없다고 판단할 수 없습니다."
        : "검색 추이를 확인하지 못했습니다. 고객 인터뷰와 체험 신청 기록으로 수요를 확인하세요.";
  const focus =
    ["HIGH", "MEDIUM", "LOW"]
      .map((level) =>
        m.risks.find(
          (x) => x.status === "CONFIRMED_GAP" && x.severity === level,
        ),
      )
      .find(Boolean) || m.risks.find((x) => x.status !== "NO_GAP_FOUND");
  const findings = [
    {
      title: focus ? focus.name + "부터 확인하세요" : "고객 반응을 확인하세요",
      text:
        excerpt(focus?.evidence_fact, 115) ||
        risk("MARKET_VALIDATION_GAP")?.evidence_fact ||
        market,
    },
    { title: "경쟁 서비스와의 차이", text: compared },
    { title: "선행 기술 검토", text: patent },
  ];
  const program = m.programs.length
    ? "분석 당시 추천한 " +
      m.programs.length +
      "건 중 지역과 업력 조건에 맞는 공고부터 원문을 확인하세요. 추천은 신청 자격 확정을 뜻하지 않습니다."
    : !r.result_available
      ? "저장된 추천 결과를 확인할 수 없습니다."
      : r.program_discovery_summary?.status === "NOT_REQUESTED"
        ? "지원사업 추천을 요청하지 않았습니다."
        : r.program_discovery_summary?.checked_count > 0 &&
            r.program_discovery_summary?.recommended_count === 0
          ? "분석 당시 공고 " +
            r.program_discovery_summary.checked_count +
            "건을 검토했으며 추천된 공고는 없습니다."
          : "추천 결과를 확인할 수 없습니다. 웹에서 요청 여부와 조회 상태를 확인하세요.";
  return {
    displayIdea,
    hasExtract,
    lead: excerpt(displayIdea.solution_summary?.split(/(?<=[.!?])\s/)[0], 135),
    reason,
    findings,
    patent,
    conclusion,
    market,
    program,
    firstCriteria: m.tasks[0]?.completion_conditions?.join(" · "),
    next: m.tasks[0]?.suggestion
      ? "AI 제안 · " + m.tasks[0].suggestion.method
      : m.tasks[0]?.description ||
        focus?.action ||
        m.priority ||
        "다음 검증 목표와 기한을 정하세요.",
  };
}
