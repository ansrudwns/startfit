<script setup>
import { reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { categories } from "../data/preview";
import { useWorkspaceStore } from "../stores/workspace";
import { usePreview } from "../composables/usePreview";
import AppIcon from "../components/common/AppIcon.vue";
const route = useRoute();
const router = useRouter();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const existing =
  route.name === "post-edit"
    ? workspace.posts.find(
        (post) => String(post.id) === route.params.id && post.author === "나",
      )
    : null;
const form = reactive({
  category: existing?.category || "QNA",
  title: existing?.title || "",
  content: existing?.content || "",
});
const error = ref("");
function save() {
  if (!form.title.trim() || !form.content.trim()) {
    error.value = "제목과 내용을 입력해주세요.";
    return;
  }
  if (!isPreview.value) {
    error.value = "실제 게시글 저장은 다음 API 연동 단계에서 제공해요.";
    return;
  }
  if (route.name === "post-edit" && !existing) {
    error.value = "수정할 수 있는 검수용 게시글이 없어요.";
    return;
  }
  const post = {
    ...form,
    title: form.title.trim(),
    content: form.content.trim(),
    id: existing?.id || `local-${Date.now()}`,
    author: "나",
    comments: 0,
    time: "검수용 게시글",
  };
  if (existing) Object.assign(existing, post);
  else workspace.posts.unshift(post);
  router.push(`/community/${post.id}`);
}
</script>
<template>
  <section class="container inner-page form-page">
    <RouterLink to="/community" class="back-link"
      ><AppIcon name="back" :size="16" />커뮤니티</RouterLink
    >
    <div class="page-heading">
      <span class="eyebrow">COMMUNITY</span>
      <h1>
        {{ route.name === "post-edit" ? "이야기 수정하기" : "이야기 남기기" }}
      </h1>
      <p>
        질문이나 경험을 나눠보세요. 비공개 아이디어는 자동으로 공유되지 않아요.
      </p>
    </div>
    <form class="panel question-panel" @submit.prevent="save">
      <label class="field"
        >분류<select v-model="form.category">
          <option
            v-for="(label, value) in categories"
            :key="value"
            :value="value"
          >
            {{ label }}
          </option>
        </select></label
      ><label class="field"
        >제목<input
          v-model="form.title"
          maxlength="200"
          required
          placeholder="이야기의 제목을 적어주세요." /></label
      ><label class="field"
        >내용<textarea
          v-model="form.content"
          rows="9"
          maxlength="20000"
          required
          placeholder="함께 나누고 싶은 내용을 적어주세요."
        ></textarea>
      </label>
      <p class="field-hint">
        이번 UI 단계에서는 아이디어·보고서 요약 공유 기능을 연결하지 않았어요.
      </p>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div class="form-actions">
        <RouterLink to="/community" class="button button-secondary"
          >취소</RouterLink
        ><button type="submit" class="button button-primary">
          {{ isPreview ? "검수용으로 등록" : "등록" }}
        </button>
      </div>
    </form>
  </section>
</template>
