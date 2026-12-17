<script setup>
import { ref, onMounted } from "vue";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import { api, apiError } from "../api/client";
import AppIcon from "../components/common/AppIcon.vue";
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const items = ref([]);
const loading = ref(false);
const error = ref("");
async function load() {
  if (isPreview.value) {
    items.value = workspace.ideas;
    return;
  }
  loading.value = true;
  try {
    const { data } = await api.get("/ideas/");
    items.value = data.results || data;
  } catch (e) {
    error.value = apiError(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
</script>
<template>
  <section class="container inner-page">
    <div class="page-heading heading-row">
      <div>
        <span class="eyebrow">MY IDEAS</span>
        <h1>내 아이디어와 평가</h1>
        <p>입력한 아이디어와 평가 이력을 한곳에서 확인해요.</p>
      </div>
      <RouterLink
        to="/ideas/new"
        class="button button-primary"
        @click="workspace.startDraft()"
        ><AppIcon name="plus" :size="17" />새 아이디어</RouterLink
      >
    </div>
    <p v-if="loading" class="loading-state" role="status">
      아이디어를 불러오고 있어요.
    </p>
    <div v-else-if="error" class="panel empty-state" role="alert">
      <p>{{ error }}</p>
      <button
        class="button button-secondary"
        @click="
          error = '';
          load();
        "
      >
        다시 시도
      </button>
    </div>
    <div v-else-if="!items.length" class="panel empty-state">
      <span class="icon-tile"><AppIcon name="idea" :size="29" /></span>
      <h2>첫 아이디어를 남겨보세요</h2>
      <p>어떤 고객의 어떤 문제를 해결하는지부터 시작해요.</p>
      <RouterLink
        to="/ideas/new"
        class="button button-primary"
        @click="workspace.startDraft()"
        >아이디어 입력<AppIcon :size="17"
      /></RouterLink>
    </div>
    <div v-else class="idea-grid">
      <RouterLink
        v-for="item in items"
        :key="item.id"
        :to="`/ideas/${item.id}`"
        class="panel idea-card"
        ><div class="idea-card-top">
          <span class="icon-tile"><AppIcon name="idea" :size="25" /></span
          ><span class="tag">{{
            item.preview ? "검수용 입력" : "등록한 아이디어"
          }}</span>
        </div>
        <h2>{{ item.title }}</h2>
        <p>
          {{ item.solution_summary || item.current_version?.solution_summary }}
        </p>
        <div class="idea-card-bottom">
          <span>{{ item.preview ? "서버에 저장되지 않음" : "비공개" }}</span
          ><AppIcon :size="18" /></div
      ></RouterLink>
    </div>
  </section>
</template>
