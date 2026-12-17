<script setup>
import { computed, onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import { categories } from "../data/preview";
import { api, apiError } from "../api/client";
import AppIcon from "../components/common/AppIcon.vue";
const route = useRoute();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const post = ref(null);
const error = ref("");
const comment = ref("");
const loading = ref(true);
const comments = computed(() => workspace.comments[route.params.id] || []);
onMounted(async () => {
  try {
    if (isPreview.value)
      post.value = workspace.posts.find(
        (item) => String(item.id) === route.params.id,
      );
    else {
      const { data } = await api.get(`/community/posts/${route.params.id}/`);
      post.value = data;
    }
  } catch (e) {
    error.value = apiError(e);
  } finally {
    loading.value = false;
  }
});
function addComment() {
  if (!comment.value.trim() || !isPreview.value) return;
  if (!workspace.comments[route.params.id])
    workspace.comments[route.params.id] = [];
  workspace.comments[route.params.id].push({
    id: Date.now(),
    content: comment.value.trim(),
  });
  comment.value = "";
}
</script>
<template>
  <section class="container inner-page article-page">
    <RouterLink to="/community" class="back-link"
      ><AppIcon name="back" :size="16" />커뮤니티</RouterLink
    >
    <p v-if="loading" role="status">불러오고 있어요.</p>
    <div v-else-if="error || !post" class="panel empty-state">
      <p>{{ error || "게시글을 찾을 수 없어요." }}</p>
    </div>
    <template v-else
      ><article class="panel article-panel">
        <span class="category-text">{{ categories[post.category] }}</span>
        <h1>{{ post.title }}</h1>
        <p class="post-meta">
          {{
            typeof post.author === "object"
              ? post.author.nickname
              : post.author
          }}<span>{{ post.time || "게시글" }}</span>
        </p>
        <div class="article-body">{{ post.content }}</div>
        <RouterLink
          v-if="isPreview && post.author === '나'"
          :to="`/community/${post.id}/edit`"
          class="text-link"
          >글 수정<AppIcon :size="16"
        /></RouterLink>
      </article>
      <section v-if="isPreview" class="panel comments-panel">
        <h2>
          댓글 <span class="muted">{{ comments.length }}</span>
        </h2>
        <p v-if="!comments.length" class="muted small">
          검수용 댓글을 남겨보세요. 서버에는 저장되지 않아요.
        </p>
        <div v-for="entry in comments" :key="entry.id" class="comment">
          <span class="small muted">나 · 검수용</span>
          <p>{{ entry.content }}</p>
        </div>
        <form @submit.prevent="addComment">
          <label for="comment" class="sr-only">댓글 내용</label
          ><textarea
            id="comment"
            v-model="comment"
            rows="3"
            maxlength="3000"
            placeholder="경험이나 의견을 나눠주세요."
            required
          ></textarea
          ><button
            class="button button-primary button-small"
            :disabled="!comment.trim()"
          >
            검수용 댓글 등록
          </button>
        </form>
      </section>
      <div v-else class="notice-panel">
        <p>실제 댓글 등록·수정 기능은 다음 연동 단계에서 제공해요.</p>
      </div></template
    >
  </section>
</template>
