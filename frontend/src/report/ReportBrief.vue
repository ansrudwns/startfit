<script setup>
import { ref, computed, onBeforeUnmount } from "vue";
import logo from "./f3.svg";
import { BENCHMARK_POINTS, BENCHMARK_STATS } from "./startupBenchmark.js";
const props = defineProps({ report: Object, model: Object });
const busy = ref(false),
  failed = ref(false);
let active = true;
onBeforeUnmount(() => (active = false));

const pos = computed(() => props.model.positioning);
const fid = computed(() => props.model.fidelity);
const ringStyle = computed(() => {
  const score = Math.max(0, Math.min(100, fid.value.score || 0));
  const r = 60;
  const c = 2 * Math.PI * r;
  return {
    strokeDasharray: `${((score / 100) * c).toFixed(2)} ${c.toFixed(2)}`,
    stroke: fid.value.low_confidence ? "#F87171" : "#2563EB",
  };
});

// Scatter coordinate transform (SVG 320x250)
const SW = 320,
  SH = 250,
  PAD_L = 30,
  PAD_B = 26,
  PAD_T = 14,
  PAD_R = 14;
const PW = SW - PAD_L - PAD_R;
const PH = SH - PAD_T - PAD_B;
const sx = (v) => PAD_L + (Math.max(0, Math.min(5, v)) / 5) * PW;
const sy = (v) => PAD_T + PH - (Math.max(0, Math.min(5, v)) / 5) * PH;
const starPoints = computed(() => {
  const ux = sx(pos.value.x);
  const uy = sy(pos.value.y);
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? 10 : 4.2;
    const ang = (Math.PI / 5) * i - Math.PI / 2;
    pts.push(
      `${(ux + Math.cos(ang) * rad).toFixed(1)},${(uy + Math.sin(ang) * rad).toFixed(1)}`,
    );
  }
  return pts.join(" ");
});

const isFallbackSummary = computed(
  () => props.report.market_tech_analysis?.ai04_status === "fallback",
);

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
        <a @click="jump" href="#market">시장과 고객</a
        ><a @click="jump" href="#landscape">경쟁·특허</a
        ><a @click="jump" href="#risks">리스크·실행</a
        ><a v-if="report.result_available" @click="jump" href="#programs"
          >지원사업</a
        ><a @click="jump" href="#scores">평가 방법</a>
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
        <b class="eyebrow">●　창업전략가이드 · 사업화 가능성 진단 보고서</b>
        <h1>{{ model.title }}</h1>
        <p>{{ model.lead }}</p>
        <small
          >{{ model.authorNickname }} · {{ model.date }}　 /　 평가 보고서 · v{{
            report.version_no
          }}</small
        >
        <div class="archetype-banner">
          <span>나의 창업준비 유형</span>
          <strong>{{ pos.archetype }}</strong>
        </div>
      </div>
      <div class="fidelity-card">
        <div class="rule">
          <b>사용자 답변 성실도</b>
        </div>
        <div class="plot">
          <div class="ring" aria-hidden="true">
            <svg viewBox="0 0 150 150">
              <circle
                cx="75"
                cy="75"
                r="60"
                fill="none"
                stroke="#E2E8F0"
                stroke-width="18"
              />
              <circle
                cx="75"
                cy="75"
                r="60"
                fill="none"
                stroke-width="18"
                :style="ringStyle"
                transform="rotate(-90 75 75)"
              />
            </svg>
            <span
              ><strong>{{ fid.score }}</strong
              ><small>/ 100점</small></span
            >
          </div>
          <div class="legend">
            <div v-for="p in fid.parts" :key="p.key">
              <span>{{ p.label }}</span>
              <b :class="{ good: p.score >= 16, low: p.score < 10 }"
                >{{ p.score }}/{{ p.max }}</b
              >
            </div>
          </div>
        </div>
        <p class="fid-note" :class="{ warn: fid.low_confidence }">
          • 기준 점수({{ fid.threshold }}점) 이하이면 분석이 정확하지 않을 수도
          있습니다.
        </p>
      </div>
    </div>

    <div class="pos-section">
      <h2>
        영역별 준비도
        <small class="sub-head"
          >스타트업 {{ BENCHMARK_STATS.total.toLocaleString("ko-KR") }}곳 대비
          포지셔닝</small
        >
      </h2>
      <div class="pos-grid">
        <div class="scatter-wrap">
          <svg
            :viewBox="`0 0 ${SW} ${SH}`"
            class="scatter"
            aria-label="스타트업 임베딩 4사분면 포지셔닝 차트"
          >
            <rect
              :x="PAD_L"
              :y="PAD_T"
              :width="PW"
              :height="PH"
              fill="#F8FAFC"
              stroke="#CBD5E1"
            />
            <g v-for="t in [1, 2, 3, 4]" :key="t">
              <line
                :x1="sx(t)"
                :y1="PAD_T"
                :x2="sx(t)"
                :y2="PAD_T + PH"
                stroke="#E2E8F0"
              />
              <line
                :x1="PAD_L"
                :y1="sy(t)"
                :x2="PAD_L + PW"
                :y2="sy(t)"
                stroke="#E2E8F0"
              />
            </g>
            <circle
              v-for="(pt, i) in BENCHMARK_POINTS"
              :key="i"
              :cx="sx(pt[0])"
              :cy="sy(pt[1])"
              r="2.2"
              fill="#60A5FA"
              fill-opacity="0.38"
            />
            <line
              :x1="sx(pos.mean_x)"
              :y1="PAD_T"
              :x2="sx(pos.mean_x)"
              :y2="PAD_T + PH"
              stroke="#2563EB"
              stroke-opacity="0.6"
              stroke-width="1.3"
            />
            <line
              :x1="PAD_L"
              :y1="sy(pos.mean_y)"
              :x2="PAD_L + PW"
              :y2="sy(pos.mean_y)"
              stroke="#2563EB"
              stroke-opacity="0.6"
              stroke-width="1.3"
            />
            <circle
              :cx="sx(pos.x)"
              :cy="sy(pos.y)"
              r="14"
              fill="#2563EB"
              fill-opacity="0.16"
            />
            <polygon
              :points="starPoints"
              fill="#2563EB"
              stroke="#FFFFFF"
              stroke-width="1.6"
            />
          </svg>
          <div class="axis-x">
            <span>← 경쟁 밀집 (레드오션)</span>
            <span class="blue">차별화 여지 (블루오션) →</span>
          </div>
          <p class="pos-caption">
            ★ 나의 위치 ({{ pos.x.toFixed(1) }}, {{ pos.y.toFixed(1) }}) · Y축:
            사업화 준비도
          </p>
        </div>

        <div class="delta-col">
          <div class="delta-card">
            <span class="d-title">시장 차별화 지수</span>
            <div class="d-val" :class="pos.delta_x >= 0 ? 'up' : 'down'">
              {{ pos.delta_x >= 0 ? "▲" : "▼" }}
              {{ Math.abs(pos.delta_x).toFixed(1) }}
              <small>스타트업 평균 대비</small>
            </div>
            <p>
              {{
                pos.delta_x >= 0
                  ? "유사 기업 밀집도가 평균보다 낮아 차별화 여지가 있습니다."
                  : "유사 기업이 많은 편이라 뾰족한 차별화가 핵심입니다."
              }}
            </p>
          </div>
          <div class="delta-card">
            <span class="d-title">사업화 준비도</span>
            <div class="d-val" :class="pos.delta_y >= 0 ? 'up' : 'down'">
              {{ pos.delta_y >= 0 ? "▲" : "▼" }}
              {{ Math.abs(pos.delta_y).toFixed(1) }}
              <small>스타트업 평균 대비</small>
            </div>
            <p>
              {{
                pos.delta_y >= 0
                  ? "평가 점수와 입력 구체성이 평균보다 높은 편입니다."
                  : "고객·기술·자금 검증을 채워 준비도를 끌어올려 보세요."
              }}
            </p>
          </div>
        </div>

        <div class="mini-scores">
          <h3>5개 영역 점수</h3>
          <div class="score" v-for="item in model.scores" :key="item.key">
            <span>{{ item.label }}</span>
            <b :class="{ pending: item.value == null }">{{
              item.value == null ? "보류" : item.value + "점"
            }}</b>
          </div>
          <div class="total-line">
            <strong>{{ model.total }}</strong>
            <p v-if="model.shortReason || model.reason">
              {{ model.shortReason || model.reason }}
            </p>
          </div>
        </div>
      </div>
    </div>

    <details
      v-if="report.executive_summary && isFallbackSummary"
      class="summary-hero fallback"
    >
      <summary>{{ model.summaryLabel }}</summary>
      <p>{{ report.executive_summary }}</p>
    </details>
    <section v-else-if="report.executive_summary" class="summary-hero">
      <h3>{{ model.summaryLabel }}</h3>
      <p>{{ report.executive_summary }}</p>
    </section>

    <aside class="caution">
      <strong
        >지금 바로 해볼 일<span v-if="model.focusTitle">
          / {{ model.focusTitle }}</span
        ></strong
      >
      <p>{{ model.focusNext }}</p>
    </aside>
  </div>
</template>
<style scoped>
.toolbar,
.rule,
.plot,
.legend > div,
.axis-x,
.archetype-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.toolbar {
  border-bottom: 1px solid #bfdbfe;
  padding: 16px 0;
}
.jump {
  display: flex;
  gap: 24px;
  font-size: 15px;
  color: #1e3a8a;
}
.jump a:hover {
  text-decoration: underline;
}
button {
  background: #2563eb;
  color: white;
  border-radius: 8px;
  font-weight: 600;
  padding: 11px 18px;
  font-size: 14px;
}
.report-intro {
  display: grid;
  align-items: center;
  grid-template-columns: 1.35fr 1fr;
  gap: 5%;
  padding: 36px 0 32px;
  border-bottom: 2px solid #2563eb;
}
.report-intro > *,
.pos-grid > * {
  min-width: 0;
}
.eyebrow {
  color: #2563eb;
  font-size: 13px;
}
h1 {
  font-size: clamp(30px, 3.5vw, 48px);
  letter-spacing: -0.045em;
  font-weight: 800;
  line-height: 1.22;
  margin: 12px 0;
  color: #0f172a;
}
p {
  color: #334155;
  margin-top: 8px;
}
.report-intro p {
  font-size: 17px;
  line-height: 1.55;
}
small {
  font-size: 13px;
}
.report-intro p + small {
  display: block;
  margin-top: 12px;
  color: #64748b;
}
.archetype-banner {
  margin-top: 18px;
  padding: 14px 20px;
  background: #2563eb;
  color: #ffffff;
  border-radius: 8px;
}
.archetype-banner span {
  font-size: 13px;
  font-weight: 600;
  opacity: 0.9;
}
.archetype-banner strong {
  font-size: 20px;
  font-weight: 800;
}
.fidelity-card {
  background: #f8fafc;
  border: 1px solid #bfdbfe;
  border-radius: 10px;
  padding: 18px 20px;
}
.rule {
  border-bottom: 1px solid #bfdbfe;
  padding-bottom: 8px;
  color: #1e3a8a;
}
.plot {
  margin-top: 14px;
  gap: 14px;
}
.ring {
  position: relative;
  width: 42%;
  max-width: 140px;
  line-height: 1.1;
}
.ring svg {
  width: 100%;
  display: block;
}
.ring span {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  text-align: center;
}
.ring strong {
  font-size: 32px;
  color: #0f172a;
}
.ring small {
  font-size: 11px;
  color: #64748b;
}
.legend {
  flex: 1;
  font-size: 13px;
}
.legend > div {
  padding: 5px 0;
  border-bottom: 1px solid #e2e8f0;
}
.legend b {
  color: #475569;
  white-space: nowrap;
}
.legend b.good {
  color: #2563eb;
}
.legend b.low {
  color: #dc2626;
}
.fid-note {
  margin-top: 10px;
  font-size: 12px;
  color: #64748b;
}
.fid-note.warn {
  color: #dc2626;
  font-weight: 600;
}
.pos-section {
  padding: 30px 0 18px;
}
h2 {
  font-size: 24px;
  font-weight: 750;
  color: #0f172a;
  margin-bottom: 16px;
}
.sub-head {
  font-size: 14px;
  font-weight: 500;
  color: #64748b;
  margin-left: 10px;
}
.pos-grid {
  display: grid;
  grid-template-columns: 1.25fr 0.95fr 0.72fr;
  gap: 20px;
  align-items: start;
}
.scatter {
  width: 100%;
  display: block;
}
.axis-x {
  font-size: 12px;
  color: #64748b;
  padding: 0 10px;
}
.axis-x .blue {
  color: #2563eb;
  font-weight: 600;
}
.pos-caption {
  font-size: 12.5px;
  font-weight: 600;
  color: #1e3a8a;
  margin-top: 4px;
  padding-left: 10px;
}
.delta-col {
  display: grid;
  gap: 14px;
}
.delta-card {
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 8px;
  padding: 16px 18px;
}
.d-title {
  font-size: 13px;
  font-weight: 700;
  color: #1e3a8a;
}
.d-val {
  font-size: 28px;
  font-weight: 800;
  margin: 6px 0 4px;
}
.d-val.up {
  color: #2563eb;
}
.d-val.down {
  color: #dc2626;
}
.d-val small {
  font-size: 12.5px;
  font-weight: 500;
  color: #475569;
  margin-left: 4px;
}
.delta-card p {
  font-size: 13px;
  line-height: 1.45;
  color: #1f2937;
  margin: 0;
}
.mini-scores {
  border-left: 1px solid #cbd5e1;
  padding-left: 18px;
}
.mini-scores h3 {
  font-size: 14px;
  font-weight: 700;
  color: #1e3a8a;
  margin-bottom: 10px;
}
.score {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #e2e8f0;
  font-size: 14px;
}
.score b {
  color: #2563eb;
}
.score b.pending {
  color: #64748b;
}
.total-line {
  margin-top: 12px;
}
.total-line strong {
  font-size: 18px;
  color: #0f172a;
}
.total-line p {
  font-size: 12.5px;
  color: #64748b;
  margin-top: 4px;
}
.summary-hero {
  margin-top: 22px;
  padding: 22px 26px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-left: 5px solid #2563eb;
  border-radius: 6px;
}
.summary-hero h3,
.summary-hero summary {
  font-size: 16px;
  font-weight: 800;
  color: #1e3a8a;
  cursor: pointer;
}
.summary-hero p {
  font-size: 17px;
  line-height: 1.7;
  color: #0f172a;
  margin-top: 10px;
}
.caution {
  margin-top: 16px;
  padding: 16px 20px;
  border-left: 4px solid #1e3a8a;
  background: #f3f4f6;
  border-radius: 4px;
}
.caution strong {
  color: #1e3a8a;
}
@media (max-width: 960px) {
  .jump {
    display: none;
  }
  .report-intro,
  .pos-grid {
    grid-template-columns: 1fr;
    gap: 20px;
  }
  .mini-scores {
    border-left: none;
    border-top: 1px solid #cbd5e1;
    padding-left: 0;
    padding-top: 14px;
  }
  .sub-head {
    display: block;
    margin-left: 0;
    margin-top: 4px;
  }
}
</style>
