<script setup>
import { samplePosts, categories } from "../data/preview";
import AppIcon from "../components/common/AppIcon.vue";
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
      <RouterLink to="/ideas/new" class="button button-primary start-idea">
        시작하기 <AppIcon :size="20" />
      </RouterLink>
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
          ><span class="icon-tile tile-green"
            ><AppIcon name="chart" :size="29"
          /></span>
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
            <span class="icon-tile tile-coral"
              ><AppIcon name="chat" :size="29"
            /></span>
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
