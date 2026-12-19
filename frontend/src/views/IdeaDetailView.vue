<script setup>
import { ref, onMounted } from "vue";
import { useRoute } from "vue-router";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import { api, apiError } from "../api/client";
import AppIcon from "../components/common/AppIcon.vue";
const route = useRoute();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const item = ref(null);
const error = ref("");
const loading = ref(true);
onMounted(async () => {
  try {
    if (isPreview.value)
      item.value = workspace.ideas.find((idea) => idea.id === route.params.id);
    else {
      const { data } = await api.get(`/ideas/${route.params.id}/`);
      item.value = { ...data, ...data.versions?.[0] };
    }
  } catch (e) {
    error.value = apiError(e);
  } finally {
    loading.value = false;
  }
});
function answer(value) {
  return value === true ? "있어요" : value === false ? "없어요" : "미확인";
}
</script>
<template>
  <section class="container inner-page detail-page">
    <RouterLink to="/ideas" class="back-link"
      ><AppIcon name="back" :size="16" />내 아이디어</RouterLink
    >
    <p v-if="loading" role="status">불러오고 있어요.</p>
    <div v-else-if="!item || error" class="panel empty-state">
      <h1>아이디어를 불러오지 못했어요</h1>
      <p>
        {{
          error || "화면 검수에서 입력한 아이디어는 새로고침하면 초기화돼요."
        }}
      </p>
      <RouterLink to="/ideas" class="button button-secondary"
        >목록으로</RouterLink
      >
    </div>
    <template v-else
      ><div class="page-heading heading-row">
        <div>
          <span class="eyebrow">MY IDEA · 비공개</span>
          <h1>{{ item.title }}</h1>
          <p>입력한 내용을 확인하고 필요한 부분을 수정해보세요.</p>
        </div>
        <RouterLink
          v-if="isPreview"
          :to="`/ideas/${route.params.id}/edit`"
          class="button button-secondary"
          >내용 수정</RouterLink
        >
      </div>
      <div class="panel detail-panel">
        <dl class="detail-list">
          <div>
            <dt>아이디어 설명</dt>
            <dd>{{ item.solution_summary }}</dd>
          </div>
          <div>
            <dt>해결하려는 문제</dt>
            <dd>{{ item.problem_statement }}</dd>
          </div>
          <div>
            <dt>목표 고객</dt>
            <dd>{{ item.target_customer }}</dd>
          </div>
          <div>
            <dt>핵심 기능·기술</dt>
            <dd>{{ item.core_technology || "미확인" }}</dd>
          </div>
          <div>
            <dt>수익모델</dt>
            <dd>{{ item.revenue_model || "미확인" }}</dd>
          </div>
          <div>
            <dt>MVP</dt>
            <dd>{{ answer(item.has_mvp) }}</dd>
          </div>
          <div>
            <dt>자금 지원 필요 여부</dt>
            <dd>
              {{
                item.has_funding_need === true
                  ? "지원 필요"
                  : item.has_funding_need === false
                    ? "현재 예산으로 진행 가능 (사용자 응답)"
                    : "미확인"
              }}
            </dd>
          </div>
        </dl>
      </div>
      <div class="notice-panel">
        <AppIcon name="chart" :size="22" />
        <div>
          <h2>아직 실제 평가는 실행되지 않았어요</h2>
          <p>{{ isPreview ? "검수용으로만 저장했어요. 새로고침하면 사라져요." : "아이디어를 비공개로 저장했어요. 평가 점수와 보고서는 분석을 실행한 후 확인할 수 있어요." }}</p>
        </div>
      </div></template
    >
  </section>
</template>
