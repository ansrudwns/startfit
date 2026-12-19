<script setup>
import { usePreview } from "./composables/usePreview";
import AppHeader from "./components/common/AppHeader.vue";
import { useAuthStore } from "./stores/auth";
const auth = useAuthStore();
const { isPreview } = usePreview();
</script>
<template>
  <AppHeader />
  <div v-if="isPreview" class="review-bar" role="status">
    <span class="status-dot"></span>화면 검수 모드<span
      class="review-description"
      >예시 데이터 · 서버 저장과 실제 평가는 실행되지 않아요</span
    >
  </div>
  <main id="main" tabindex="-1">
    <p v-if="!isPreview && auth.notice" role="status" class="auth-notice">
      {{ auth.notice }}
      <button class="quiet-button" @click="auth.notice = ''">닫기</button>
    </p>
    <RouterView v-slot="{ Component }"
      ><Transition name="page" mode="out-in"
        ><component
          :is="Component"
          :key="
            $route.path.startsWith('/community') ? $route.fullPath : undefined
          " /></Transition
    ></RouterView>
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <span>StartFit</span>
      <p>가능성은 근거로, 다음 단계는 구체적으로.</p>
      <span class="footer-note">기업·시장 데이터 기반 아이디어 평가</span>
    </div>
  </footer>
</template>
