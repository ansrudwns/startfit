<script setup>
import { ref, onBeforeUnmount } from "vue";
import logo from "./f3.svg";
const props = defineProps({ report: Object, model: Object });
const busy = ref(false),
  failed = ref(false);
let active = true;
onBeforeUnmount(() => (active = false));
function jump(event) {
  const target = document.getElementById(event.currentTarget.hash.slice(1));
  if (!target) return;
  event.preventDefault();
  target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
}
async function download() {
  if (busy.value) return;
  busy.value = true;
  failed.value = false;
  try {
    const { makePdf } = await import("./pdf");
    const blob = await makePdf(props.report, props.model);
    if (!active) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "StartFit-report-" +
      props.report.id +
      "-v" +
      props.report.version_no +
      ".pdf";
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    failed.value = true;
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <div class="brief">
    <div class="toolbar">
      <img :src="logo" alt="StartFit" width="108" />
      <div class="jump">
        <a @click="jump" href="#scores">평가 방법</a
        ><a @click="jump" href="#market">시장과 경쟁</a
        ><a @click="jump" href="#risks">리스크</a
        ><a @click="jump" href="#plan">실행 계획</a
        ><a v-if="report.result_available" @click="jump" href="#programs"
          >지원사업</a
        >
      </div>
      <button :disabled="busy" @click="download">
        {{
          busy
            ? "PDF 생성 중…"
            : failed
              ? "PDF 다시 다운로드"
              : "PDF 다운로드　↓"
        }}
      </button>
    </div>
    <p role="alert" v-if="failed">
      PDF를 만들지 못했습니다. 연결을 확인하고 다시 시도해 주세요.
    </p>
    <p role="status" v-for="flag in model.flags" :key="flag">{{ flag }}</p>
    <div class="report-intro">
      <div>
        <b>●　사업화 가능성 진단 보고서</b>
        <h1>{{ model.title }}</h1>
        <p>{{ model.lead }}</p>
        <small
          >{{ model.date }}　 /　 평가 보고서 · v{{ report.version_no }}</small
        >
      </div>
      <div class="distribution">
        <div class="rule">
          <b>리스크 진단 분포</b>
        </div>
        <div v-if="model.risks.length" class="plot">
          <div class="ring" aria-hidden="true">
            <svg viewBox="0 0 160 160">
              <path
                v-for="(arc, i) in model.profile.arcs"
                :key="i"
                :d="arc.path"
                fill="none"
                :stroke="arc.color"
                stroke-width="24"
              /></svg
            ><span
              ><strong>{{ model.risks.length }}</strong
              >진단 항목</span
            >
          </div>
          <div class="legend">
            <div v-for="g in model.profile.legend" :key="g.key">
              <i :style="{ background: g.color }"></i>{{ g.label
              }}<b>{{ g.count }}건</b>
            </div>
          </div>
        </div>
        <p v-else>진단 결과 미확인</p>
      </div>
    </div>
    <div class="columns">
      <div>
        <h2>영역별 준비도</h2>
        <div class="rule">
          <span>평가 영역 · 가중치</span><span>100점 기준</span>
        </div>
        <div class="score" v-for="item in model.scores" :key="item.key">
          <span>{{ item.label }}</span><small>{{ item.weight }}%</small>
          <div
            aria-hidden="true"
            class="track"
            :class="{ pending: item.value == null }"
          >
            <i :style="{ width: (item.value ?? 0) + '%' }"></i>
          </div>
          <b>{{ item.value ?? "보류" }}</b>
        </div>
        <h3>{{ model.total }}</h3>
        <p v-if="model.shortReason || model.reason">
          {{ model.shortReason || model.reason }}
        </p>
      </div>
      <div>
        <h2>핵심 진단 의견</h2>
        <div
          class="finding"
          v-for="(finding, i) in model.findings"
          :key="finding.title"
        >
          <b>0{{ i + 1 }}</b>
          <div>
            <strong>{{ finding.title }}</strong>
            <p>{{ finding.text }}</p>
          </div>
        </div>
      </div>
    </div>
    <aside class="caution">
      <strong
        >지금 바로 해볼 일<span v-if="model.focusTitle"
          >　/　{{ model.focusTitle }}</span
        ></strong
      >
      <p>{{ model.focusNext }}</p>
    </aside>
    <details v-if="report.executive_summary">
      <summary>{{ model.summaryLabel }}</summary>
      <p>{{ report.executive_summary }}</p>
    </details>
  </div>
</template>
<style scoped>
.toolbar,
.rule,
.plot,
.legend > div {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.toolbar {
  border-bottom: 1px solid #ddd;
  padding: 16px 0;
}
.jump {
  display: flex;
  gap: 26px;
  font-size: 15px;
}
.jump a:hover {
  text-decoration: underline;
}
button {
  background: #111;
  color: white;
  border-radius: 6px;
  font-weight: 600;
  padding: 11px 18px;
  font-size: 14px;
}
.report-intro,
.columns {
  display: grid;
  align-items: center;
  grid-template-columns: 1.4fr 1fr;
  gap: 6%;
  padding: 48px 0;
  border-bottom: 2px solid;
}
.report-intro > *,
.columns > * {
  min-width: 0;
}
h1 {
  font-size: clamp(34px, 3.9vw, 56px);
  letter-spacing: -0.055em;
  font-weight: 750;
  line-height: 1.24;
  margin: 18px 0;
}
p {
  color: #484848;
  margin-top: 10px;
}
.report-intro p {
  font-size: 19px;
  line-height: 1.6;
}
small {
  font-size: 13px;
  letter-spacing: 0.05em;
}
.report-intro p + small {
  display: block;
  margin-top: 21px;
  color: #555;
}
.rule {
  border-bottom: 1px solid;
  padding-bottom: 10px;
}
.plot {
  margin-top: 18px;
}
.ring {
  position: relative;
  width: 48%;
  line-height: 1.15;
}
.ring svg {
  width: 100%;
}
.ring span {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  text-align: center;
  font-size: 14px;
}
.ring strong {
  font-size: 42px;
}
.legend {
  flex: 1;
  font-size: 15px;
}
.legend > div {
  padding: 10px 0;
  border-bottom: 1px solid #ddd;
  gap: 7px;
}
.legend i {
  width: 12px;
  height: 12px;
}
.legend b {
  margin-left: auto;
  white-space: nowrap;
}
.columns {
  grid-template-columns: 1fr 1fr;
  align-items: start;
  gap: 0;
}
.columns > div:first-child {
  padding-right: 8%;
}
.columns > div + div {
  border-left: 1px solid #ddd;
  padding-left: 8%;
}
.columns > div > small {
  font: bold 12px Arial;
  letter-spacing: 0.15em;
}
.columns .rule {
  font-size: 13px;
  color: #555;
  border-color: #ddd;
}
h2 {
  font-size: 26px;
  font-weight: 700;
  margin: 6px 0 16px;
}
h3 {
  border-top: 1px solid;
  padding-top: 15px;
  margin-top: 18px;
  font-size: 19px;
}
.score {
  display: grid;
  grid-template-columns: 118px 48px 1fr 46px;
  align-items: center;
  min-height: 43px;
}
.score small {
  color: #555;
}
.score b {
  text-align: right;
  font-size: 18px;
}
.track {
  background: #eee;
  height: 10px;
}
.track i {
  display: block;
  height: 100%;
  background: #111;
}
.pending {
  background: repeating-linear-gradient(120deg, #eee 0 3px, #ccc 3px 4px);
}
.finding {
  display: grid;
  grid-template-columns: 2.5em 1fr;
  padding: 16px 0;
  border-top: 1px solid #ddd;
}
.finding p {
  font-size: 15px;
  line-height: 1.65;
  margin-top: 4px;
}
.brief details {
  margin-top: 20px;
}
.caution {
  margin-top: 24px;
  padding: 16px;
  border-left: 3px solid #111;
  background: #f5f5f5;
}
@media (max-width: 960px) {
  .jump {
    display: none;
  }
  .report-intro,
  .columns {
    grid-template-columns: 1fr;
    gap: 28px;
    padding: 28px 0;
  }
  .distribution {
    width: min(100%, 460px);
    margin: auto;
  }
  .columns > div:first-child,
  .columns > div + div {
    padding: 0;
    border: none;
  }
  .score {
    grid-template-columns: 105px 38px 1fr 44px;
    font-size: 14px;
  }
  h1 {
    font-size: clamp(27px, 6vw, 39px);
  }
  .report-intro p {
    font-size: 17px;
  }
  .legend {
    font-size: 13px;
  }
  .ring {
    width: 43%;
  }
  .ring strong {
    font-size: 30px;
  }
  .ring span {
    font-size: 12px;
  }
  .toolbar img {
    width: 88px;
  }
  button {
    padding: 10px 12px;
  }
}
</style>
