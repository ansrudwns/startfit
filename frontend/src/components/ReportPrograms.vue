<script setup>
import { ref, onMounted } from "vue";
import { api, apiError } from "../api/client";
import ReportSource from "./ReportSource.vue";
import IdeaSkeleton from "./IdeaSkeleton.vue";

const props = defineProps({ report: Object });
const periods = {
  OPEN: "접수 중",
  SCHEDULED: "접수 예정",
  CLOSED: "접수 종료",
  UNKNOWN: "접수 상태 미확인",
};
const archive = ref(null),
  loading = ref(false),
  error = ref("");
const selected = ref(null),
  detail = ref(null),
  detailError = ref("");
let ticket = 0;
async function loadArchive() {
  if (loading.value || archive.value) return;
  loading.value = true;
  error.value = "";
  try {
    // Only the saved Track B snapshot distinguishes "not requested" from a successful empty search.
    const { data } = await api.get("/reports/" + props.report.id + "/track-b/");
    archive.value = {
      status: data.result?.component_status?.program_recommendations,
      reference_programs: data.reference_programs,
      upcoming_programs: data.upcoming_programs,
    };
  } catch (e) {
    error.value = apiError(e);
  } finally {
    loading.value = false;
  }
}
onMounted(loadArchive);
async function select(id) {
  const token = ++ticket;
  selected.value = id === selected.value && !detailError.value ? null : id;
  detail.value = null;
  detailError.value = "";
  if (!selected.value) return;
  try {
    const { data } = await api.get(
      "/reports/" + props.report.id + "/programs/" + id + "/",
    );
    if (token === ticket) detail.value = data;
  } catch (e) {
    if (token === ticket) detailError.value = apiError(e);
  }
}
</script>
<template>
  <section class="panel detail-panel">
    <h2>지원사업</h2>
    <p class="small muted">
      분석 당시의 접수 상태예요. 신청 전 최신 공고에서 자격과 일정을 확인해
      주세요.
    </p>
    <IdeaSkeleton v-if="loading" label="공고를 불러오고 있어요" />
    <p v-else-if="archive?.status === 'NOT_REQUESTED'">
      이 분석에서는 지원사업 추천을 요청하지 않았어요.
    </p>
    <template v-else>
      <p v-if="error" role="alert">
        공고 조회 상태와 추가 모집 정보를 확인하지 못했어요. {{ error }}
        <button class="quiet-button" @click="loadArchive">다시 시도</button>
      </p>
      <template
        v-for="(label, key) in {
          program_recommendations: '추천 공고',
          upcoming_programs: '공식 접수 예정',
          reference_programs: '지난 모집 참고',
        }"
        :key="key"
      >
        <h3>{{ label }}</h3>
        <p v-if="!(archive?.[key] ?? report[key])?.length">
          {{
            archive?.status === "COMPLETED" &&
            (archive?.[key] ?? report[key]) != null
              ? "해당하는 공고가 없어요."
              : "조회 결과를 확인할 수 없어요."
          }}
        </p>
        <article
          v-for="p in archive?.[key] ?? report[key]"
          :key="p.support_program_id"
        >
          <strong>{{ p.title }}</strong>
          <div class="small">
            {{ periods[p.application_status] || periods.UNKNOWN }} ·
            {{ p.start_date || "시작일 미확인" }} ~
            {{ p.deadline || "마감일 미확인" }}
          </div>
          <p v-if="p.support_summary">{{ p.support_summary }}</p>
          <p v-if="p.match_reason">추천 이유 · {{ p.match_reason }}</p>
          <p class="small muted">
            {{
              p.schedule_note ||
              p.condition_summary?.message ||
              "신청 전 조건을 확인해 주세요."
            }}
          </p>
          <ReportSource :source="p" />
          <button
            v-if="p.detail_available"
            class="quiet-button"
            :aria-expanded="selected === p.support_program_id"
            @click="select(p.support_program_id)"
          >
            {{
              selected === p.support_program_id ? "조건 접기" : "신청 조건 확인"
            }}
          </button>
          <div v-if="selected === p.support_program_id">
            <p v-if="detailError" role="alert">
              {{ detailError }}
              <button
                class="quiet-button"
                @click="select(p.support_program_id)"
              >
                다시 시도
              </button>
            </p>
            <IdeaSkeleton
              v-else-if="!detail"
              label="신청 조건을 확인하고 있어요"
            />
            <template v-else>
              <p v-if="p.application_target">
                지원 대상 · {{ p.application_target }}
              </p>
              <p
                v-if="
                  detail.eligibility_status === 'NEEDS_REVIEW' &&
                  !detail.questions?.length
                "
              >
                저장된 정보만으로는 자격을 확정할 수 없어요.
              </p>
              <strong v-if="detail.questions?.length"
                >신청자가 확인할 내용</strong
              >
              <p v-for="q in detail.questions" :key="q.field">
                {{ q.label }} · {{ q.why_needed }}<br />{{ q.evidence_quote }}
              </p>
              <p v-if="detail.source_items_to_verify?.length">
                공식 원문 확인 · {{ detail.source_note }}
              </p>
              <p class="small muted">{{ detail.detail_note }}</p>
            </template>
          </div>
        </article>
      </template>
    </template>
  </section>
</template>
<style scoped>
article {
  padding: 14px 0;
  border-top: 1px solid var(--border);
  line-height: 1.7;
}
button {
  margin-top: 8px;
}
h3,
details {
  margin: 16px 0;
}
</style>
