<script setup>
import { ref, computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import { api, apiError } from "../api/client";
import AppIcon from "../components/common/AppIcon.vue";
import IdeaSkeleton from "../components/IdeaSkeleton.vue";
import { interview } from "../data/interview";
const stageLabels = interview.find(
  (field) => field.key === "preparation_stage",
).choices;
const route = useRoute();
const router = useRouter();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const item = ref(null);
const error = ref("");
const loading = ref(true);
const title = ref("");
const renaming = ref(false);
const progress = ref("");
const issue = ref("");
const locked = computed(() =>
  Boolean(item.value?.analysis_started_at || item.value?.last_analysis_status),
);
const suggestions = computed(() => {
  const v = item.value;
  const confirmed = v.supplemental_inputs?.confirmed_fields || [];
  return (v.missing_fields || []).filter(
    (f) =>
      !confirmed.includes(f.field) &&
      !v.supplemental_inputs?.responses?.[f.field],
  );
});
const heading = computed(
  () =>
    ({
      TRACK_A_COMPLETED: "시장·기업 분석 완료 · 전체 보고서 준비 전",
      COMPLETED: "전체 보고서 완료",
      FAILED: "분석을 완료하지 못했어요",
      PENDING: "분석을 진행하고 있어요",
    })[item.value?.last_analysis_status] ||
    (locked.value
      ? "분석을 시작했지만 완료된 결과가 없어요"
      : "아직 실제 평가는 실행되지 않았어요"),
);
let ticket = 0;
function apply(data) {
  const latest = data.versions.find(
    (v) => v.version_no === data.latest_version_no,
  );
  item.value = { ...latest, id: data.id, title: data.title };
  title.value = data.title;
}
async function load() {
  const active = ++ticket;
  if (route.name !== "idea-detail") return;
  const id = route.params.id;
  error.value = "";
  issue.value = "";
  progress.value = "";
  renaming.value = false;
  item.value = null;
  loading.value = true;
  try {
    if (isPreview.value)
      item.value = workspace.ideas.find((idea) => idea.id === id);
    else {
      const { data } = await api.get("/ideas/" + id + "/");
      if (active !== ticket) return;
      apply(data);
      if (history.state?.startAnalysis) {
        history.replaceState({ ...history.state, startAnalysis: false }, "");
        if (!locked.value) runAnalysis();
      }
    }
  } catch (e) {
    if (active === ticket) error.value = apiError(e);
  } finally {
    if (active === ticket) loading.value = false;
  }
}
watch(() => [route.params.id, isPreview.value], load, { immediate: true });
async function manage(remove = false) {
  if (progress.value) return;
  const active = ticket;
  const url = "/ideas/" + item.value.id + "/";
  issue.value = "";
  if (
    remove &&
    !confirm(
      "‘" +
        item.value.title +
        "’의 모든 버전과 연결된 보고서를 삭제할까요? 복구할 수 없어요.",
    )
  )
    return;
  progress.value = remove ? "삭제 중…" : "저장 중…";
  try {
    if (remove) {
      await api.delete(url);
      if (active === ticket) await router.replace("/ideas");
    } else {
      const { data } = await api.patch(url, {
        title: title.value.trim(),
        revision: item.value.revision,
      });
      if (active === ticket) {
        apply(data);
        renaming.value = false;
      }
    }
  } catch (e) {
    if (active === ticket)
      issue.value =
        e.response?.status === 409
          ? e.response.data.error.message
          : apiError(e);
  } finally {
    if (active === ticket) progress.value = "";
  }
}
async function runAnalysis() {
  if (progress.value || isPreview.value) return;
  const active = ticket;
  const v = item.value;
  const url = "/ideas/" + v.id + "/";
  const params = { version_no: v.version_no, revision: v.revision };
  issue.value = "";
  try {
    if (!locked.value) {
      progress.value = "아이디어를 구조화하고 있어요…";
      const { data } = await api.post(url + "structure/", params, {
        timeout: 60000,
      });
      if (active !== ticket) return;
      v.missing_fields = data.missing_fields;
    }
    progress.value = "유사 기업과 시장·특허를 분석하고 있어요…";
    const { data } = await api.post(
      url + "analyze/",
      { ...params, force_refresh: false },
      { timeout: 180000 },
    );
    if (active !== ticket) return;
    v.last_analysis_status = data.status;
    if (data.status === "COMPLETED") v.latest_report_id = data.report_id;
  } catch (e) {
    if (active !== ticket) return;
    issue.value =
      "입력은 저장됐어요. " + (e.response?.data?.error?.message || apiError(e));
    try {
      const { data } = await api.get(url);
      if (active === ticket) apply(data);
    } catch {
      if (active === ticket) error.value = "저장 상태를 다시 확인해 주세요.";
    }
  } finally {
    if (active === ticket) progress.value = "";
  }
}
function answer(value) {
  return value === true ? "있어요" : value === false ? "없어요" : "미확인";
}
</script>
<template>
  <section class="container inner-page detail-page">
    <RouterLink to="/ideas" class="back-link"
      ><AppIcon name="back" :size="16" />내 아이디어</RouterLink
    >
    <IdeaSkeleton v-if="loading" />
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
          <form v-if="renaming" class="tools" @submit.prevent="manage()">
            <input
              aria-label="아이디어 이름"
              v-model="title"
              maxlength="150"
              required
            />
            <button
              class="button button-primary"
              :disabled="!!progress || !title.trim()"
            >
              저장
            </button>
            <button
              type="button"
              class="quiet-button"
              @click="renaming = false"
            >
              취소
            </button>
          </form>
          <h1 v-else>{{ item.title }}</h1>
          <p>입력한 내용을 확인하고 필요한 부분을 수정해보세요.</p>
        </div>
        <RouterLink
          v-if="isPreview || (!locked && !progress && !renaming)"
          :to="`/ideas/${route.params.id}/edit`"
          class="button button-secondary"
          >내용 수정</RouterLink
        >
      </div>
      <div v-if="!isPreview" class="tools">
        <span class="tag">v{{ item.version_no }}</span>
        <button
          v-if="!renaming"
          class="quiet-button"
          :disabled="!!progress"
          @click="
            title = item.title;
            renaming = true;
          "
        >
          제목 수정
        </button>
        <button
          class="quiet-button"
          :disabled="!!progress"
          @click="manage(true)"
        >
          아이디어 삭제
        </button>
        <button
          v-if="
            !renaming &&
            !['TRACK_A_COMPLETED', 'COMPLETED', 'PENDING'].includes(
              item.last_analysis_status,
            )
          "
          class="button button-primary"
          :disabled="!!progress"
          @click="runAnalysis"
        >
          {{ locked || issue ? "다시 분석하기" : "분석 시작" }}
        </button>
        <RouterLink
          v-if="item.latest_report_id"
          class="button button-secondary"
          :to="'/reports/' + item.latest_report_id"
          >보고서 보기</RouterLink
        >
      </div>
      <p v-if="issue" role="alert" class="form-error">
        {{ issue }}
        <button class="quiet-button" @click="load">최신본 확인</button>
      </p>
      <p v-if="progress" role="status">{{ progress }}</p>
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
          <div v-if="item.preparation_stage">
            <dt>제품 준비 단계</dt>
            <dd>{{ stageLabels[item.preparation_stage] || "미확인" }}</dd>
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
          <h2>{{ progress || heading }}</h2>
          <p v-if="locked">
            분석을 시작한 본문은 보존돼요. 답변을 바꾸려면 새 버전이 필요해요.
          </p>
          <template v-if="!progress && suggestions.length"
            ><p v-for="field in suggestions" :key="field.field">
              {{ field.question }}
            </p></template
          >
          <p v-if="!locked && !progress">
            {{
              isPreview
                ? "검수용으로만 저장했어요. 새로고침하면 사라져요."
                : "아이디어를 비공개로 저장했어요. 평가 점수와 보고서는 분석을 실행한 후 확인할 수 있어요."
            }}
          </p>
        </div>
      </div></template
    >
  </section>
</template>
<style scoped>
.tools {
  display: flex;
  gap: 14px;
  align-items: center;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
h1 {
  overflow-wrap: anywhere;
}
</style>
