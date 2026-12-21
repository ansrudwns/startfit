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
import ReportBrief from "../report/ReportBrief.vue";
import { reportModel, scoring, evidenceText } from "../report/model";
const route = useRoute();
const { isPreview } = usePreview();
const report = ref(null);
const error = ref("");
const model = computed(() => report.value && reportModel(report.value));
const ready = computed(
  () =>
    report.value?.status === "COMPLETED" &&
    report.value.track_b_status === "COMPLETED",
);
const idea = computed(() => report.value?.track_a_handoff?.idea);
const detailPath = computed(
  () =>
    "/ideas/" + report.value.idea_id + "?version=" + report.value.version_no,
);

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
  <section v-else :class="ready ? 'paper' : 'container inner-page detail-page'">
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
      <div v-if="!ready" class="page-heading">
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
      <p v-if="!ready" role="status">
        {{ reportState(report) }} · 아직 최종 보고서가 준비되지 않았어요.
        <RouterLink :to="detailPath">진행 상태 및 재시도</RouterLink>
      </p>
      <div v-else class="results">
        <ReportBrief :key="report.id" :report="report" :model="model" />
        <ReportEvidence :report="report" :model="model" />
        <section id="risks" class="panel detail-panel">
          <h2>리스크 진단</h2>
          <p
            v-if="!report.result_available || !report.risk_assessments?.length"
          >
            진단 결과를 확인할 수 없어요.
          </p>
          <dl v-else class="detail-list">
            <div v-for="r in model.risks" :key="r.risk_type">
              <dt>{{ r.name }}</dt>
              <dd>
                <strong>{{
                  r.status === "NO_GAP_FOUND"
                    ? "확인된 공백 없음"
                    : r.status === "CONFIRMED_GAP"
                      ? "리스크 " + r.label
                      : "판단 보류"
                }}</strong>
                <p>{{ r.evidence_fact }}</p>
                <p v-if="r.action"><b>다음 행동　</b>{{ r.action }}</p>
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
                  <span class="tag">AI 가설</span> {{ h.hypothesis_detail }}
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
        <section id="plan" class="panel detail-panel">
          <h2>실행 로드맵</h2>
          <p v-if="!report.result_available || report.recommendations == null">
            저장된 추천 결과를 확인할 수 없어요.
          </p>
          <p v-else-if="!report.recommendations.length">
            추천된 실행 과제가 없어요.
          </p>
          <dl v-else class="detail-list">
            <div v-for="task in model.tasks" :key="task.task_key">
              <dt>
                우선순위 {{ task.priority_rank }} ·
                {{ task.phase }}
              </dt>
              <dd>
                <strong>{{ task.title }}</strong>
                <p>{{ task.description }}</p>
                <p v-if="task.match_reason">
                  추천 이유 · {{ task.match_reason }}
                </p>
                <p v-if="task.deadline_note">{{ task.deadline_note }}</p>
                <template v-if="task.suggestion">
                  <p><b>AI 제안 · </b>{{ task.suggestion.method }}</p>
                  <p><b>기록할 결과 · </b>{{ task.suggestion.observe }}</p>
                </template>
              </dd>
            </div>
          </dl>
          <RouterLink
            v-if="report.result_available"
            :to="'/reports/' + report.id + '/actions'"
            >맞춤 추천 보기 →</RouterLink
          >
          <aside v-if="model.firstCriteria" class="takeaway">
            <b>첫 과제의 완료 기준 · </b>{{ model.firstCriteria }}
          </aside>
          <aside v-else-if="!model.tasks[0]?.suggestion" class="takeaway">
            {{ model.next }}
          </aside>
        </section>
        <ReportPrograms
          id="programs"
          :conclusion="model.program"
          v-if="report.result_available"
          :key="report.id"
          :report="report"
        />
        <section class="panel detail-panel" id="scores">
          <h2>평가 방법과 자료 출처</h2>
          <h3>영역별 평가 근거</h3>
          <dl class="detail-list">
            <div
              v-for="{ label, key, proof, weight } in model.scores"
              :key="key"
            >
              <dt>{{ label }} · {{ weight }}%</dt>
              <dd>
                {{
                  report.score_breakdown?.[key] == null
                    ? "근거 부족 · 보류"
                    : report.score_breakdown[key] + "점"
                }}
                <details v-if="proof.length">
                  <summary>{{ label }} 평가 근거</summary>
                  <div v-for="(r, i) in proof" :key="i">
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
          <h3>점수 산출 기준</h3>
          <p v-for="line in scoring" :key="line">{{ line }}</p>
          <p v-if="model.calculation">
            {{
              model.scores
                .map((s) => s.value + " × " + s.weight + "%")
                .join(" + ")
            }}
            = {{ model.calculation }}
          </p>
          <h3>출처 및 분석 한계</h3>
          <p class="source-list">
            <span v-for="(name, i) in model.sources.split(' · ')" :key="i">{{
              name
            }}</span>
          </p>
          <p>
            {{ report.analysis_limitations || "기록된 분석 한계가 없어요." }}
          </p>
          <aside class="takeaway">
            {{
              model.reason ||
              "분석 당시의 준비 수준입니다. 다음 실험 결과를 새 버전에 기록하고 달라진 점수를 비교하세요."
            }}
          </aside>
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
.results :deep(:is(h1, h2, h3, h4)) {
  word-break: keep-all;
  overflow-wrap: anywhere;
  text-wrap: balance;
}
.source-list span {
  display: inline-block;
  max-width: 100%;
  overflow-wrap: anywhere;
}
.source-list span + span::before {
  content: "·";
  margin: 0 0.45em;
}
.paper {
  background: #fff;
  color: #161616;
  color-scheme: light;
  --muted: #595959;
  --border: #ddd;
  --lavender: #161616;
  --surface: white;
  --purple: #222;
  --radius: 0px;
  padding: 18px max(5%, calc((100% - 1160px) / 2)) 68px;
  overflow-wrap: anywhere;
  letter-spacing: -0.025em;
  font-size: 16px;
}
.paper .back-link {
  display: inline-block;
  margin: 0;
  font-size: 14px;
  color: #555;
}
.results :deep(.takeaway) {
  border-left: 3px solid #111;
  background: #f4f4f4;
  padding: 18px 22px;
  margin-top: 24px;
  font-size: 16px;
}
.results {
  line-height: 1.7;
}
.results :deep(.detail-panel) {
  background: white;
  border: none;
  box-shadow: none;
  border-radius: 0;
  border-bottom: 1px solid #aaa;
  padding: 36px 0;
  margin: 0;
}
.results :deep(.detail-panel h2) {
  font-size: 25px;
  margin-bottom: 20px;
  font-weight: 700;
}
.results :deep(.detail-panel p) {
  margin: 10px 0;
  color: #444;
  line-height: 1.75;
}
.results :deep(.detail-panel a),
.results :deep(summary) {
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 4px;
}
.results :deep(details),
.results :deep(article) {
  margin: 12px 0;
}
.results :deep(.detail-panel h3) {
  margin: 24px 0 10px;
  font-size: 19px;
}
.results :deep(.detail-list > div) {
  display: grid;
  grid-template-columns: minmax(140px, 23%) minmax(0, 1fr);
  padding: 18px 0;
  border-top: 1px solid #ddd;
  gap: 16px;
}
.results :deep(dt) {
  font-size: 15px;
  font-weight: 650;
  color: #222;
}
.results :deep(dd) {
  font-size: 15px;
  white-space: normal;
  min-width: 0;
  margin: 0;
  text-align: left;
}
.results :deep(.tag) {
  background: #eee;
  color: #222;
  border: 0;
  padding: 3px 8px;
}
.results :deep(.quiet-button),
nav .button {
  color: #111;
  border: 1px solid #aaa;
  background: #fff;
  border-radius: 5px;
}
nav .button-primary {
  background: #111;
  color: white;
}
nav {
  margin-top: 32px;
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
@media (max-width: 700px) {
  .results :deep(.detail-list > div) {
    grid-template-columns: 1fr;
    gap: 8px;
  }
  .paper {
    font-size: 15px;
  }
  .results :deep(.detail-panel) {
    padding: 25px 0;
  }
}
</style>
