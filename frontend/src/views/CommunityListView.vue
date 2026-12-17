<script setup>
import { computed, onMounted, ref } from "vue";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import { categories } from "../data/preview";
import { api, apiError } from "../api/client";
import AppIcon from "../components/common/AppIcon.vue";
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const category = ref("");
const search = ref("");
const items = ref([]);
const loading = ref(false);
const error = ref("");
const filtered = computed(() =>
  items.value.filter(
    (post) =>
      (!category.value || post.category === category.value) &&
      (post.title + post.content)
        .toLowerCase()
        .includes(search.value.trim().toLowerCase()),
  ),
);
async function load() {
  error.value = "";
  if (isPreview.value) {
    items.value = workspace.posts;
    return;
  }
  loading.value = true;
  try {
    const { data } = await api.get("/community/posts/");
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
  <section class="container inner-page community-page">
    <div class="page-heading heading-row">
      <div>
        <span class="eyebrow">COMMUNITY</span>
        <h1>창업의 고민과 경험을 나눠요</h1>
        <p>혼자 고민하던 질문도, 직접 얻은 경험도 함께 이야기해요.</p>
      </div>
      <RouterLink to="/community/new" class="button button-primary"
        ><AppIcon name="plus" :size="17" />글쓰기</RouterLink
      >
    </div>
    <div class="community-toolbar">
      <div class="filter-tabs" role="group" aria-label="게시글 분류">
        <button
          :class="{ active: !category }"
          :aria-pressed="!category"
          @click="category = ''"
        >
          전체</button
        ><button
          v-for="(label, value) in categories"
          :key="value"
          :class="{ active: category === value }"
          :aria-pressed="category === value"
          @click="category = value"
        >
          {{ label }}
        </button>
      </div>
      <label class="search-field"
        ><AppIcon name="search" :size="17" /><span class="sr-only"
          >게시글 검색</span
        ><input
          v-model="search"
          type="search"
          placeholder="관심 있는 이야기 검색"
      /></label>
    </div>
    <p v-if="loading" class="loading-state" role="status">
      이야기를 불러오고 있어요.
    </p>
    <div v-else-if="error" class="panel empty-state" role="alert">
      <p>{{ error }}</p>
      <button class="button button-secondary" @click="load">다시 시도</button>
    </div>
    <div v-else class="panel post-list">
      <div v-if="!filtered.length" class="empty-state">
        <AppIcon name="search" :size="28" />
        <h2>아직 표시할 이야기가 없어요</h2>
        <p>다른 검색어나 분류를 선택하거나 첫 글을 남겨주세요.</p>
      </div>
      <RouterLink
        v-for="post in filtered"
        :key="post.id"
        :to="`/community/${post.id}`"
        class="post-row"
        ><div class="post-content">
          <span class="category-text">{{ categories[post.category] }}</span>
          <h2>{{ post.title }}</h2>
          <p>{{ post.content }}</p>
          <div class="post-meta">
            <span>{{
              typeof post.author === "object"
                ? post.author.nickname
                : post.author
            }}</span
            ><span>{{
              post.time || new Date(post.created_at).toLocaleDateString("ko-KR")
            }}</span>
          </div>
        </div>
        <span class="comment-count"
          ><AppIcon name="chat" :size="18" /><span class="sr-only">댓글</span
          >{{ post.comments ?? post.comment_count }}</span
        ></RouterLink
      >
    </div>
    <p v-if="isPreview" class="small muted list-footnote">
      위 게시글과 댓글 수는 화면 구성을 확인하기 위한 가상 예시예요.
    </p>
  </section>
</template>
