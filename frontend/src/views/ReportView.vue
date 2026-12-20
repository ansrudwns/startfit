<script setup>
import PendingPanel from "../components/common/PendingPanel.vue";
import { ref, watch } from "vue";
import { useRoute } from "vue-router";
import { usePreview } from "../composables/usePreview";
import { api, apiError } from "../api/client";
import IdeaSkeleton from "../components/IdeaSkeleton.vue";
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
    <IdeaSkeleton v-else-if="!report" label="평가 보고서를 불러오고 있어요" />
    <template v-else>
      <div class="page-heading">
        <span class="eyebrow">평가 보고서 · v{{ report.version_no }}</span>
        <h1>{{ report.idea_title }}</h1>
      </div>
      <p v-if="report.status !== 'COMPLETED'" role="status">
        아직 최종 보고서가 준비되지 않았어요.
      </p>
      <template v-else>
        <div class="panel detail-panel">
          <h2>
            {{
              report.overall_score == null
                ? "종합점수 보류"
                : "종합점수 " + report.overall_score + "점"
            }}
          </h2>
          <p>{{ report.executive_summary }}</p>
          <dl class="detail-list">
            <div v-for="(label, key) in labels" :key="key">
              <dt>{{ label }}</dt>
              <dd>
                {{
                  report.score_breakdown?.[key] == null
                    ? "근거 부족 · 보류"
                    : report.score_breakdown[key] + "점"
                }}
              </dd>
            </div>
          </dl>
        </div>
        <section class="panel detail-panel">
          <h2>분석 한계</h2>
          <p>{{ report.analysis_limitations }}</p>
        </section>
      </template>
    </template>
  </section>
</template>
<style scoped>
.detail-panel p {
  margin: 14px 0;
  line-height: 1.8;
  overflow-wrap: anywhere;
}
.detail-panel + .detail-panel {
  margin-top: 18px;
}
</style>
