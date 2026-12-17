<script setup>
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useWorkspaceStore } from "../stores/workspace";
import { samplePosts, categories } from "../data/preview";
import AppIcon from "../components/common/AppIcon.vue";
const router = useRouter();
const workspace = useWorkspaceStore();
const idea = ref("");
const error = ref("");
function start() {
  if (!idea.value.trim()) {
    error.value = "평가할 아이디어를 한 문장 이상 적어주세요.";
    return;
  }
  error.value = "";
  workspace.startDraft(idea.value);
  router.push("/ideas/new");
}
function onKey(event) {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    start();
  }
}
</script>
<template>
  <div class="container home-page">
    <section class="hero" aria-labelledby="hero-title">
      <span class="eyebrow hero-eyebrow"
        ><span class="status-dot"></span>생각을 넘어, 근거로 판단하는 시작</span
      >
      <h1 id="hero-title">내 아이디어,<br />사업으로 가능할까요?</h1>
      <p class="hero-description">
        유사 기업과 시장 근거를 바탕으로<br class="mobile-break" />
        가능성과 리스크를 살펴보세요.
      </p>
      <form class="idea-composer" @submit.prevent="start">
        <label for="home-idea" class="sr-only">평가할 아이디어</label>
        <textarea
          id="home-idea"
          v-model="idea"
          placeholder="어떤 고객의, 어떤 문제를 해결하는 아이디어인가요?"
          maxlength="10000"
          :aria-invalid="Boolean(error)"
          :aria-describedby="error ? 'home-error' : 'composer-help'"
          @keydown="onKey"
          @input="error = ''"
        ></textarea>
        <div class="composer-bottom">
          <span id="composer-help"
            >한 문장으로 시작해도 괜찮아요<span class="keyboard-hint">
              · Shift + Enter 줄바꿈</span
            ></span
          ><button
            class="send-button"
            type="submit"
            aria-label="아이디어 평가 시작"
          >
            <AppIcon name="send" :size="23" />
          </button>
        </div>
      </form>
      <p v-if="error" id="home-error" class="form-error" role="alert">
        {{ error }}
      </p>
      <div class="feature-labels">
        <span>유사 기업 비교</span><i></i><span>리스크 진단</span><i></i
        ><span>맞춤 지원사업</span>
      </div>
    </section>
    <section class="home-services" aria-label="나의 작업과 커뮤니티">
      <div class="shortcut-grid">
        <RouterLink to="/ideas" class="shortcut-card"
          ><span class="icon-tile"><AppIcon name="idea" :size="29" /></span>
          <div>
            <h2>내 아이디어</h2>
            <p>등록한 아이디어와 평가를 확인해요.</p>
          </div>
          <AppIcon class="card-arrow" :size="21"
        /></RouterLink>
        <RouterLink to="/ideas" class="shortcut-card"
          ><span class="icon-tile"><AppIcon name="chart" :size="29" /></span>
          <div>
            <h2>평가 보고서</h2>
            <p>경쟁 현황과 주요 리스크를 살펴봐요.</p>
          </div>
          <AppIcon class="card-arrow" :size="21"
        /></RouterLink>
      </div>
      <section class="community-preview panel">
        <div class="section-header">
          <div class="section-title">
            <span class="icon-tile"><AppIcon name="chat" :size="29" /></span>
            <div>
              <h2>커뮤니티</h2>
              <span class="muted small">창업의 고민과 경험을 나누는 곳</span>
            </div>
          </div>
          <RouterLink to="/community" class="text-link"
            >전체 보기<AppIcon :size="16"
          /></RouterLink>
        </div>
        <p class="sample-note">이런 이야기를 나눠보세요 · 예시 게시글</p>
        <RouterLink
          v-for="post in samplePosts.slice(0, 2)"
          :key="post.id"
          to="/community"
          class="preview-post"
          ><span class="category-text">{{ categories[post.category] }}</span
          ><span class="preview-post-title">{{ post.title }}</span
          ><AppIcon :size="17"
        /></RouterLink>
      </section>
    </section>
    <p class="home-footnote">
      <AppIcon name="lock" :size="14" />아이디어와 평가 보고서는 기본적으로
      나에게만 공개돼요.
    </p>
  </div>
</template>
