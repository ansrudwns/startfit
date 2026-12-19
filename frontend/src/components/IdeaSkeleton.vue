<script setup>
defineProps({ label: { type: String, default: "아이디어를 불러오고 있어요" } });
</script>
<template>
  <div class="panel detail-panel placeholder" role="status" :aria-label="label">
    <div v-for="n in 3" :key="n" aria-hidden="true"><i></i><i></i></div>
  </div>
</template>
<style scoped>
.placeholder div {
  padding: 18px 0;
}
i {
  display: block;
  background: #302d35;
  height: 12px;
  width: 32%;
  border-radius: 6px;
}
i + i {
  margin-top: 14px;
  width: 76%;
}
@media (prefers-reduced-motion: no-preference) {
  .placeholder i {
    animation: pulse 1.3s ease-in-out infinite alternate;
  }
}
@keyframes pulse {
  to {
    opacity: 0.52;
  }
}
</style>
