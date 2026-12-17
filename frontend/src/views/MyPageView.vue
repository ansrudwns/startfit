<script setup>
import { useAuthStore } from "../stores/auth";
import { usePreview } from "../composables/usePreview";
import { useWorkspaceStore } from "../stores/workspace";
import AppIcon from "../components/common/AppIcon.vue";
const auth = useAuthStore();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
</script>
<template>
  <section class="container inner-page">
    <div class="page-heading">
      <span class="eyebrow">MY PAGE</span>
      <h1>
        {{
          isPreview ? "검수자" : auth.user?.nickname || auth.user?.username
        }}님의 공간
      </h1>
      <p>아이디어와 기록을 이어서 확인해보세요.</p>
    </div>
    <div class="shortcut-grid">
      <RouterLink to="/ideas" class="shortcut-card"
        ><span class="icon-tile"><AppIcon name="idea" :size="28" /></span>
        <div>
          <h2>내 아이디어</h2>
          <p>
            {{
              isPreview
                ? workspace.ideas.length + "개의 검수용 아이디어"
                : "내가 등록한 아이디어 확인"
            }}
          </p>
        </div>
        <AppIcon class="card-arrow" :size="20" /></RouterLink
      ><RouterLink to="/community" class="shortcut-card"
        ><span class="icon-tile"><AppIcon name="chat" :size="28" /></span>
        <div>
          <h2>커뮤니티</h2>
          <p>창업의 질문과 경험 나누기</p>
        </div>
        <AppIcon class="card-arrow" :size="20"
      /></RouterLink>
    </div>
    <div class="notice-panel">
      <p>
        프로필 수정·평가 이력 통합·작성 글 모아보기는 다음 개발 단계에서
        연결해요.
      </p>
    </div>
  </section>
</template>
