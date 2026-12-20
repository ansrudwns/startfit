<script setup>
import PendingPanel from "../components/common/PendingPanel.vue";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { usePreview } from "../composables/usePreview";
import { api, apiError } from "../api/client";
import IdeaSkeleton from "../components/IdeaSkeleton.vue";
import ReportSource from "../components/ReportSource.vue";
import ReportEvidence from "../components/ReportEvidence.vue";
import ReportPrograms from "../components/ReportPrograms.vue";
import { reportDate, reportState, riskNames } from "../data/report";
const route = useRoute();
const { isPreview } = usePreview();
const report = ref(null);
const error = ref("");
const labels = {
  market: "시장성",
  differentiation: "차별성",
  tech_readiness: "기술 준비도",
  business_model: "사업모델 구체성",
  execution_readiness: "실행 준비도",
};
const idea = computed(() => report.value?.track_a_handoff?.idea);
const detailPath = computed(
  () =>
    "/ideas/" + report.value.idea_id + "?version=" + report.value.version_no,
);
const severity = { HIGH: "높음", MEDIUM: "중간", LOW: "낮음" };
const yesNo = (value) => (value == null ? "미확인" : value ? "예" : "아니요");
function evidenceText(row) {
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
const rationale = (key) =>
  (report.value.evaluation_rationale || []).filter((r) => r.criterion === key);
const interpretations = (code) =>
  (report.value.market_tech_analysis?.risk_interpretations || []).filter(
    (r) => r.risk_type === code,
  );
let request = 0;
async function load() {
  const id = ++request;
  report.value = null;
  error.value = "";
  if (isPreview.value || route.name !== "report") return;
  try {
    const { data } = await api.get("/reports/" + route.params.id + "/");
    if (request === id) report.value = data;
  } catch (e) {
    if (request === id) error.value = apiError(e);
  }
}
watch(() => [route.params.id, isPreview.value], load, { immediate: true });
</script>
<template>
  <PendingPanel
    v-if="isPreview"
    title="평가 보고서"
    description="유사 기업·시장·기술 근거와 리스크·추천 결과를 같은 아이디어 버전으로 연결할 예정이에요."
  />
  <section v-else class="container inner-page detail-page">
    <RouterLink
      class="back-link"
      :to="
        report
          ? '/ideas/' + report.idea_id + '?version=' + report.version_no
          : '/ideas'
      "
      >← 내 아이디어</RouterLink
    >
    <div v-if="error" role="alert" class="panel empty-state">
      {{ error }} <button class="quiet-button" @click="load">다시 시도</button>
    </div>
    <IdeaSkeleton
      v-else-if="!report"
      layout="report"
      :rows="5"
      label="평가 보고서를 불러오고 있어요"
    />
    <template v-else>
      <div class="page-heading">
        <span class="eyebrow"
          >평가 보고서 · v{{ report.version_no }} ·
          {{ reportDate(report.created_at) }}</span
        >
        <h1>{{ report.idea_title }}</h1>
        <p v-if="idea">{{ idea.solution_summary }}</p>
        <p v-if="idea">
          {{ idea.target_customer }} · {{ idea.problem_statement }}
        </p>
      </div>
      <p
        v-if="
          report.status !== 'COMPLETED' || report.track_b_status !== 'COMPLETED'
        "
        role="status"
      >
        {{ reportState(report) }} · 아직 최종 보고서가 준비되지 않았어요.
        <RouterLink :to="detailPath">진행 상태 및 재시도</RouterLink>
      </p>
      <div v-else class="results">
        <p v-if="report.result_is_current === false" role="status">
          저장 당시의 분석 결과예요. 현재 입력과 다를 수 있어요.
        </p>
        <p v-if="report.is_fallback" role="status">
          일부 분석은 대체 자료나 규칙 기반 결과를 사용했어요.
        </p>
        <div class="panel detail-panel">
          <h2>
            {{
              report.overall_score == null
                ? "종합점수 보류"
                : "종합점수 " + report.overall_score + "점"
            }}
          </h2>
          <p>{{ report.executive_summary }}</p>
          <details>
            <summary>점수 산출 기준</summary>
            <p>
              시장성·차별성 각 25%, 기술 준비도·사업모델 구체성 각 15%, 실행
              준비도 20%를 반영하는 시범 평가예요. 필수 근거가 부족하면
              종합점수를 보류해요.
            </p>
            <p>
              리스크별로 확인된 공백 없음 100점, 낮음 75점, 중간 50점, 높음
              25점이에요. 차별성은 경쟁 중복과 수집한 특허 검토 점수의
              평균이에요.
            </p>
            <p>
              사업모델은 수익모델 명시와 가격 검증에 각각 50점을 배정해요.
              가격이 핵심 가정이 아니면 검증 요건을 충족해요. 실행 준비도는 MVP
              보유 여부(보유 100점, 미보유 50점)와 자금 준비 점수의 평균이에요.
            </p>
          </details>
          <dl class="detail-list">
            <div v-for="(label, key) in labels" :key="key">
              <dt>{{ label }}</dt>
              <dd>
                {{
                  report.score_breakdown?.[key] == null
                    ? "근거 부족 · 보류"
                    : report.score_breakdown[key] + "점"
                }}
                <details v-if="rationale(key).length">
                  <summary>{{ label }} 평가 근거</summary>
                  <div v-for="(r, i) in rationale(key)" :key="i">
                    <p>
                      <span v-if="r.risk_type" class="tag">{{
                        riskNames[r.risk_type]
                      }}</span>
                      {{ evidenceText(r) }}
                      <span v-if="r.impact">· {{ r.impact }}</span>
                    </p>
                    <p v-if="r.missing_evidence?.length">
                      추가 확인 · {{ r.missing_evidence.join(" · ") }}
                    </p>
                    <ReportSource
                      :source="report.track_a_handoff?.sources?.[r.source_ref]"
                    />
                  </div>
                </details>
                <span v-else class="small muted"> · 저장된 근거 없음</span>
              </dd>
            </div>
          </dl>
        </div>
        <ReportEvidence :report="report" />
        <section class="panel detail-panel">
          <h2>리스크 진단</h2>
          <p
            v-if="!report.result_available || !report.risk_assessments?.length"
          >
            진단 결과를 확인할 수 없어요.
          </p>
          <dl v-else class="detail-list">
            <div v-for="r in report.risk_assessments" :key="r.risk_type">
              <dt>{{ riskNames[r.risk_type] }}</dt>
              <dd>
                <strong>{{
                  r.status === "NO_GAP_FOUND"
                    ? "확인된 공백 없음"
                    : r.status === "CONFIRMED_GAP"
                      ? "리스크 " + severity[r.severity]
                      : "판단 보류"
                }}</strong>
                <p>{{ r.evidence_fact }}</p>
                <p
                  v-for="note in r.limitations"
                  :key="note"
                  class="small muted"
                >
                  {{ note }}
                </p>
                <p
                  v-for="h in interpretations(r.risk_type)"
                  :key="h.hypothesis_detail"
                >
                  <span class="tag">가설</span> {{ h.hypothesis_detail }}
                </p>
                <p v-if="r.missing_evidence?.length">
                  추가 확인 · {{ r.missing_evidence.join(" · ") }}
                </p>
                <details v-if="r.questions?.length">
                  <summary>보완 질문</summary>
                  <p v-for="q in r.questions" :key="q">{{ q }}</p>
                </details>
              </dd>
            </div>
          </dl>
        </section>
        <ReportPrograms
          v-if="report.result_available"
          :key="report.id"
          :report="report"
        />
        <section class="panel detail-panel">
          <h2>실행 로드맵</h2>
          <p v-if="!report.result_available || report.recommendations == null">
            저장된 추천 결과를 확인할 수 없어요.
          </p>
          <p v-else-if="!report.recommendations.length">
            추천된 실행 과제가 없어요.
          </p>
          <dl v-else class="detail-list">
            <div v-for="task in report.recommendations" :key="task.task_key">
              <dt>
                우선순위 {{ task.priority_rank }} ·
                {{
                  report.roadmap_summary?.find(
                    (row) => row.task_key === task.task_key,
                  )?.phase || "일정 미정"
                }}
              </dt>
              <dd>
                <strong>{{ task.title }}</strong>
                <span class="tag">{{
                  task.is_completed ? "완료" : "미완료"
                }}</span>
                <p>{{ task.description }}</p>
                <p v-if="task.match_reason">
                  추천 이유 · {{ task.match_reason }}
                </p>
                <p v-if="task.deadline_note">{{ task.deadline_note }}</p>
              </dd>
            </div>
          </dl>
          <RouterLink
            v-if="report.result_available"
            :to="'/reports/' + report.id + '/actions'"
            >맞춤 추천 보기 →</RouterLink
          >
        </section>
        <section class="panel detail-panel">
          <h2>출처 및 분석 한계</h2>
          <p>{{ report.data_sources_used?.join(" · ") || "출처 미확인" }}</p>
          <p>
            {{ report.analysis_limitations || "기록된 분석 한계가 없어요." }}
          </p>
        </section>
        <nav aria-label="보고서 관련 작업">
          <RouterLink class="button button-primary" :to="detailPath"
            >아이디어 개선하기</RouterLink
          >
          <RouterLink
            class="button button-secondary"
            :to="
              '/ideas/' +
              report.idea_id +
              '/compare?target=' +
              report.version_no
            "
            >버전 비교</RouterLink
          >
          <RouterLink class="button button-secondary" to="/ideas"
            >보고서 이력</RouterLink
          >
        </nav>
      </div>
    </template>
  </section>
</template>
<style scoped>
.results {
  overflow-wrap: anywhere;
  line-height: 1.7;
}
.results :deep(.detail-panel) {
  padding-block: 22px;
}
.results :deep(.detail-panel p) {
  margin: 14px 0;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.results :deep(.detail-panel + .detail-panel),
nav {
  margin-top: 18px;
}
.results :deep(summary),
.results :deep(a:not(.button)) {
  color: var(--lavender);
  cursor: pointer;
}
.results :deep(details),
.results :deep(h3),
.results :deep(article) {
  margin-block: 12px;
}
.results :deep(dd) {
  white-space: normal;
  min-width: 0;
}
nav {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
</style>
