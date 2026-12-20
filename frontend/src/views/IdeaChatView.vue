<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref } from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { useWorkspaceStore } from "../stores/workspace";
import { api, apiError } from "../api/client";
import { usePreview } from "../composables/usePreview";
import { blankDraft } from "../data/preview";
import { interview as basic } from "../data/interview";
import { evidenceFields, invalidateEvidence } from "../data/evidence";
import AppIcon from "../components/common/AppIcon.vue";

import { useIdeaDraft } from "../composables/useIdeaDraft";
import { restoreInputs, snapshot, command } from "../data/ideaInputs";
import DraftList from "../components/DraftList.vue";
import IdeaSkeleton from "../components/IdeaSkeleton.vue";
import { onMounted } from "vue";

import { useAuthStore } from "../stores/auth";
const auth = useAuthStore();
const route = useRoute();
const isEdit = route.name === "idea-edit";
const version = ref(null);
const copiedFrom = history.state?.copiedFrom;
const loading = ref(isEdit);
const loadError = ref("");
const showDrafts = ref(!isEdit);
const answered = reactive(new Set());
const touched = new Set();
const summary = ref("");
const { state, failure, conflict, restore, flush, submit, unsaved } =
  useIdeaDraft();
const router = useRouter();
const workspace = useWorkspaceStore();
const { isPreview } = usePreview();
const draft = reactive(blankDraft());
const interview = computed(() => [
  ...basic,
  ...evidenceFields.filter((f) => !f.when || f.when(draft)),
]);
const savedInputs = ref({});
const step = ref(0);
const editing = ref(null);
const current = computed(() => interview.value[editing.value ?? step.value]);
const initial = computed(() => !answered.size && editing.value === null);
const input = ref("");
const error = ref("");
const saving = ref(false);
const thread = ref(null);
const dock = ref(null);
const textbox = ref(null);
const personalized = ref({});
const generating = ref(false);
const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
let request;
onBeforeUnmount(() => request?.abort());

async function prepareQuestions() {
  if (isPreview.value) return;
  request?.abort();
  const pending = new AbortController();
  request = pending;
  generating.value = true;
  personalized.value = {};
  try {
    const { data } = await api.post(
      "/ideas/draft-questions/",
      { solution_summary: draft.solution_summary, extract: true },
      { signal: pending.signal, timeout: 12000 },
    );
    if (pending.signal.aborted || saving.value) return;
    personalized.value = data.questions || {};
    if (editing.value !== null || isEdit || initial.value || !auth.user) return;
    summary.value = data.summary || "";
    for (const field of interview.value.slice(1, 6)) {
      const value = data.inputs?.[field.key];
      if (
        !answered.has(field.key) &&
        !(current.value?.key === field.key && input.value) &&
        value &&
        draft.solution_summary.includes(value)
      ) {
        prompts[field.key] = field.label + " · 설명에서 확인했어요";
        draft[field.key] = value;
        answered.add(field.key);
      }
    }
    if (current.value && !input.value && personalized.value[current.value.key])
      ask();
    if (current.value && answered.has(current.value.key)) {
      advance();
      await scrollToLatest();
    }
    persist();
  } catch {
    // 입력은 AI 응답 여부와 무관하게 기본 질문으로 계속할 수 있다.
  } finally {
    if (!pending.signal.aborted) generating.value = false;
  }
}

function body() {
  return snapshot(
    draft,
    answered,
    prompts,
    savedInputs.value,
    summary.value,
    touched,
  );
}
function persist() {
  if (!isPreview.value && !isEdit) flush(body());
}
function advance() {
  const index = interview.value.findIndex((f) => !answered.has(f.key));
  step.value = index < 0 ? interview.value.length : index;
  ask();
  if (restorePending()) return;
  const reuse = {
    "market_validation.first_customer": "target_customer",
    "market_validation.problem": "problem_statement",
    "technical_validation.core_function": "core_technology",
  };
  const original = reuse[current.value?.key];
  if (original && !input.value) input.value = draft[original] || "";
}
let resumeId;
const retryable = ref(false);
async function resume(id) {
  resumeId = id;
  retryable.value = false;
  loading.value = true;
  loadError.value = "";
  try {
    const { data } = await api.get(
      isEdit ? "/ideas/" + route.params.id + "/" : "/ideas/drafts/" + id + "/",
    );
    const source = isEdit
      ? data.versions.find(
          (v) =>
            v.version_no ===
            Number(route.query.version ?? data.latest_version_no),
        )
      : data.inputs;
    if (isEdit) {
      if (!source) {
        loadError.value = "선택한 버전이 없어요. 목록에서 다시 확인해 주세요.";
        return;
      }
      if (source.analysis_started_at || source.last_analysis_status) {
        loadError.value =
          "분석이 시작된 아이디어는 원본을 보존해요. 새 버전에서 수정해 주세요.";
        return;
      }
      version.value = { ...source, title: data.title };
    } else restore(data);
    savedInputs.value = source.supplemental_inputs || {};
    Object.assign(draft, restoreInputs(data.title, source));
    const conversation = isEdit ? source.conversation : data.conversation;
    const messages = conversation?.messages || [];
    let pos = 0;
    for (const field of interview.value) {
      const key =
        { mvp_answer: "has_mvp", funding_answer: "has_funding_need" }[
          field.key
        ] || field.key;
      if (
        (field.evidence
          ? field.key in draft
          : key === "title"
            ? data.title
            : key in source) &&
        (field.optional || draft[field.key])
      ) {
        answered.add(field.key);
        if (field.key !== "solution_summary") {
          prompts[field.key] =
            messages[pos]?.role === "assistant"
              ? messages[pos].content
              : field.question;
          pos++;
        }
        pos++;
      }
    }
    const saved = conversation?.summary || "";
    summary.value = saved.includes("아이디어 설명 · ")
      ? saved.split("아이디어 설명 · ")[0].trim()
      : saved;
    showDrafts.value = false;
    advance();
  } catch (e) {
    retryable.value = true;
    loadError.value = apiError(e);
  } finally {
    loading.value = false;
    scrollToLatest();
  }
}
onMounted(() => {
  if (isEdit) resume();
});
onBeforeRouteLeave(async (to) => {
  if (isPreview.value || to.name === "login" || !auth.user) return;
  request?.abort();
  generating.value = false;
  if (unsaved()) await flush();
  if (unsaved())
    return confirm("저장되지 않은 답변이 있어요. 이 화면에서 나갈까요?");
});
function display(field) {
  return field.choices?.[draft[field.key]] || draft[field.key] || "건너뜀";
}
const prompts = reactive({});
function ask() {
  const field = current.value;
  if (field)
    prompts[field.key] = personalized.value[field.key] || field.question;
}
async function scrollToLatest() {
  await nextTick();
  if (!thread.value) return;
  thread.value.scrollTo({
    top: thread.value.scrollHeight,
    behavior: reduced.matches ? "instant" : "smooth",
  });
  textbox.value?.focus({ preventScroll: true });
}
// Keep unsent text local to its question, even when an edit reopens earlier steps.
const pendingInputs = new Map();
function restorePending() {
  const key = current.value?.key;
  if (!pendingInputs.has(key)) return false;
  input.value = pendingInputs.get(key);
  pendingInputs.delete(key);
  return true;
}
function invalidateAnswers(key) {
  for (const affected of invalidateEvidence(key, draft, answered)) {
    pendingInputs.delete(affected);
  }
}
function edit(index) {
  if (current.value && !current.value.choices)
    pendingInputs.set(current.value.key, input.value);
  editing.value = index;
  input.value = current.value.choices ? "" : draft[current.value.key];
  error.value = "";
  scrollToLatest();
}
function cancelEdit() {
  editing.value = null;
  error.value = "";
  input.value = "";
  restorePending();
  scrollToLatest();
}

async function answer(value) {
  const field = current.value;
  if (saving.value) return;
  value = value.trim();
  const action =
    !initial.value && editing.value === null && command(value, interview.value);
  if (action) {
    const target = interview.value[action.index];
    if (
      !target ||
      !answered.has(target.key) ||
      (isEdit && target.key === "title")
    ) {
      error.value =
        "어떤 답변을 바꿀까요? 해당 답변 옆의 수정 버튼을 선택해 주세요.";
      return;
    }
    input.value = "";
    if (action.remove) {
      if (!confirm(target.label + " 답변을 삭제하고 다시 답할까요?")) return;
      answered.delete(target.key);
      touched.add(target.key);
      if (target.evidence) delete draft[target.key];
      else draft[target.key] = blankDraft()[target.key];
      invalidateAnswers(target.key);
      request?.abort();
      generating.value = false;
      summary.value = "";
      if (target.key === "mvp_answer") draft.has_mvp = null;
      if (target.key === "funding_answer") draft.has_funding_need = null;
      advance();
      persist();
      await scrollToLatest();
      return;
    }
    edit(action.index);
    return;
  }
  if (!field || (field.choices && !Object.hasOwn(field.choices, value))) {
    error.value = "수정하거나 삭제할 답변을 알려주세요.";
    return;
  }
  if (!value && !field.optional) {
    error.value = "답변을 입력해 주세요.";
    return;
  }
  if (field.amount && value) {
    if (
      !/^(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)$/.test(value) ||
      !Number.isSafeInteger(Number(value.replaceAll(",", "")))
    ) {
      error.value = "금액은 0 이상의 원 단위 정수로 입력해 주세요.";
      return;
    }
    value = String(Number(value.replaceAll(",", "")));
  }
  const firstTop = initial.value
    ? dock.value.getBoundingClientRect().top
    : null;
  const stage =
    field.key === "preparation_stage" ? value : draft.preparation_stage;
  let mvp = field.key === "mvp_answer" ? value : draft.mvp_answer;
  if (
    field.key === "preparation_stage" &&
    ((stage === "MVP" && mvp === "NONE") ||
      (stage === "IDEA" && mvp === "ANSWERED"))
  ) {
    answered.delete("mvp_answer");
    draft.has_mvp = null;
    draft.mvp_answer = mvp = "UNANSWERED";
  }
  if (
    (stage === "MVP" && mvp === "NONE") ||
    (stage === "IDEA" && mvp === "ANSWERED")
  ) {
    error.value =
      "준비 단계와 시제품 보유 여부가 맞지 않아요. 두 답변을 다시 확인해 주세요.";
    await scrollToLatest();
    return;
  }
  const changed = draft[field.key] !== value;
  draft[field.key] = value;
  touched.add(field.key);
  answered.add(field.key);
  if (changed && editing.value !== null) {
    invalidateAnswers(field.key);
    request?.abort();
    generating.value = false;
    summary.value = "";
  }
  if (field.key === "mvp_answer")
    draft.has_mvp = { ANSWERED: true, NONE: false }[value] ?? null;
  if (field.key === "funding_answer")
    draft.has_funding_need = { NEEDED: true, COVERED: false }[value] ?? null;
  if (
    changed &&
    field.key === "solution_summary" &&
    !isEdit &&
    editing.value === null &&
    step.value === 0
  )
    prepareQuestions();
  error.value = "";
  editing.value = null;
  input.value = "";
  advance();
  persist();
  await nextTick();
  if (firstTop !== null && !reduced.matches) {
    const distance = firstTop - dock.value.getBoundingClientRect().top;
    dock.value.animate(
      [
        { transform: "translateY(" + distance + "px)" },
        { transform: "translateY(0)" },
      ],
      { duration: 620, easing: "cubic-bezier(.22,.75,.18,1)" },
    );
  }
  await scrollToLatest();
}

function onKey(event) {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    answer(input.value);
  }
}
async function save() {
  if (saving.value || current.value) return;
  saving.value = true;
  error.value = "";
  try {
    let id;
    if (isPreview.value) {
      workspace.draft = { ...draft };
      id = workspace.savePreview();
    } else {
      if (isEdit) {
        const { inputs, conversation } = body();
        const v = version.value;
        await api.patch(
          "/ideas/" + route.params.id + "/versions/" + v.version_no + "/",
          { ...inputs, conversation, revision: v.revision },
        );
        id = route.params.id;
      } else {
        const result = await submit();
        if (!result) {
          saving.value = false;
          return;
        }
        id = result.idea_id;
      }
    }
    await router.replace({
      name: "idea-detail",
      params: { id },
      query: isEdit ? { version: version.value.version_no } : {},
      state: { startAnalysis: !isPreview.value && !isEdit },
    });
  } catch (err) {
    error.value =
      err.response?.status === 409
        ? err.response.data.error.message
        : apiError(err);
    saving.value = false;
  }
}
</script>

<template>
  <IdeaSkeleton v-if="loading" />
  <div v-else-if="loadError" class="panel empty-state" role="alert">
    {{ loadError }}
    <button class="quiet-button" v-if="retryable" @click="resume(resumeId)">
      다시 시도
    </button>
    <RouterLink to="/ideas">목록으로</RouterLink>
  </div>
  <section v-else class="idea-chat" :class="{ initial }">
    <div v-if="initial" class="opening">
      <h1>{{ current.question }}</h1>
      <p>{{ current.hint }}</p>
    </div>
    <template v-else>
      <div class="progress">
        <span
          >{{ isEdit ? "v" + version.version_no + " · " : ""
          }}{{ current ? "아이디어 정리" : "답변 확인" }}</span
        >
        <progress
          :max="interview.length"
          :value="answered.size"
          aria-label="답변 진행 상황"
        />
        <span>{{ answered.size }} / {{ interview.length }}</span>
      </div>
      <div
        class="thread"
        ref="thread"
        role="log"
        aria-label="아이디어 대화"
        aria-live="polite"
      >
        <template v-for="(field, index) in interview" :key="field.key">
          <template v-if="answered.has(field.key)">
            <div v-if="index" class="guide past">
              <p>{{ prompts[field.key] || field.question }}</p>
            </div>
            <div class="reply">
              <p>{{ display(field) }}</p>
              <button
                type="button"
                :disabled="
                  saving ||
                  editing !== null ||
                  (isEdit && field.key === 'title')
                "
                :aria-label="field.label + ' 수정'"
                @click="edit(index)"
              >
                수정
              </button>
            </div>
          </template></template
        >
        <p v-if="isEdit && copiedFrom && version" role="status" class="hint">
          v{{ copiedFrom }}의 답변을 v{{ version.version_no }}에 복사해
          저장했어요. 비용과 자격 정보가 지금도 같은지 확인해 주세요.
        </p>
        <div v-if="current" class="guide latest" :key="current.key">
          <div>
            <span class="speaker">{{
              editing !== null
                ? "답변 수정"
                : personalized[current.key] &&
                    prompts[current.key] === personalized[current.key]
                  ? "StartFit AI"
                  : "StartFit"
            }}</span>
            <h2>
              {{ editing !== null ? current.question : prompts[current.key] }}
            </h2>
            <p class="hint">
              {{
                current.optional || current.key === "mvp_answer"
                  ? "선택"
                  : "필수"
              }}
              · {{ current.hint }}
            </p>
          </div>
        </div>
        <div v-else class="review">
          <p v-if="summary" class="hint">{{ summary }}</p>
          <h2>답변을 이렇게 정리했어요.</h2>
          <p
            v-if="
              interview.some(
                (f) =>
                  f.evidence &&
                  f.key !== 'program_opt_in' &&
                  (!draft[f.key] || ['SKIP', 'UNKNOWN'].includes(draft[f.key])),
              )
            "
            class="hint"
          >
            확인하지 못한 근거가 있으면 해당 영역과 종합점수는 보류될 수 있어요.
          </p>
          <p class="hint">수정할 항목을 누르면 다시 답할 수 있어요.</p>
          <button
            v-for="(field, index) in interview"
            :key="field.key"
            :disabled="saving || (isEdit && field.key === 'title')"
            @click="edit(index)"
          >
            <span>{{ field.label }}</span><strong>{{ display(field) }}</strong
            ><AppIcon :size="16" />
          </button>
        </div>
      </div>
    </template>
    <div ref="dock" class="dock">
      <div v-if="state" class="actions" role="status">
        {{ failure || state }}
        <RouterLink v-if="conflict" to="/ideas/new" target="_blank"
          >최신본 확인</RouterLink
        >
        <button v-else-if="failure" @click="flush()">다시 시도</button>
      </div>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div v-if="editing !== null" class="actions">
        <span>{{ current.label }} 수정 중</span>
        <button type="button" @click="cancelEdit">취소</button>
      </div>
      <div v-if="!current" class="finish">
        <span><AppIcon name="lock" :size="14" /> 나만 볼 수 있어요</span>
        <button
          type="button"
          class="button button-primary"
          :disabled="saving"
          @click="save"
        >
          {{
            saving
              ? "저장하고 있어요…"
              : isPreview
                ? "검수용으로 저장"
                : isEdit
                  ? "수정 저장"
                  : "저장하고 분석 시작"
          }}<AppIcon :size="17" />
        </button>
      </div>
      <div
        v-else-if="current.choices"
        class="choices"
        role="group"
        :aria-label="current.label"
      >
        <button
          v-for="(label, key) in current.choices"
          :key="key"
          type="button"
          :class="{ selected: editing !== null && draft[current.key] === key }"
          @click="answer(key)"
        >
          {{ label }}
        </button>
      </div>
      <form v-else class="idea-composer" @submit.prevent="answer(input)">
        <textarea
          ref="textbox"
          v-model="input"
          :aria-label="initial ? '평가할 아이디어' : current.label"
          :maxlength="current.limit"
          :placeholder="current.example"
          :rows="initial ? 3 : 2"
          @keydown="onKey"
          @input="error = ''"
        ></textarea>
        <div class="composer-bottom">
          <span
            >{{ initial ? "한 문장으로 시작해도 괜찮아요" : current.label
            }}<span class="keyboard-hint"> · Shift + Enter 줄바꿈</span></span
          >
          <button
            v-if="current.optional"
            class="skip"
            type="button"
            @click="answer('')"
          >
            건너뛰기
          </button>
          <button
            class="send-button"
            type="submit"
            :disabled="!input.trim()"
            :aria-label="initial ? '아이디어 보내기' : '답변 보내기'"
          >
            <AppIcon name="send" :size="22" />
          </button>
        </div>
      </form>
      <form
        v-if="(!current || current.choices) && !isPreview && editing === null"
        class="actions"
        @submit.prevent="answer(input)"
      >
        <input
          aria-label="답변 변경 요청"
          v-model="input"
          placeholder="예: 목표 고객 수정할래"
        />
        <button type="submit" :disabled="saving || !input.trim()">
          보내기
        </button>
      </form>
      <p v-if="initial && !isPreview" class="footnote">
        입력 내용은 비공개로 자동저장돼요. 질문 생성 시 첫 설명을, 분석 시
        아이디어와 평가 근거를 외부 AI에 전달해요. 개인정보는 적지 마세요.
      </p>
      <p v-else-if="generating" class="footnote" role="status">
        아이디어에 맞는 질문을 준비하고 있어요…
      </p>
    </div>
    <DraftList
      v-if="initial && !isPreview && showDrafts"
      @start="showDrafts = false"
      @resume="resume"
    />
  </section>
</template>

<style scoped>
.idea-chat {
  width: min(760px, calc(100% - 40px));
  overflow-wrap: anywhere;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  padding-bottom: max(28px, env(safe-area-inset-bottom));
}
.initial {
  justify-content: safe center;
  padding-bottom: 10vh;
  overflow-y: auto;
}
.opening {
  text-align: center;
}
.opening h1 {
  font-size: clamp(24px, 3vw, 34px);
  margin: 15px auto 12px;
  font-weight: 500;
}
.opening p,
.hint {
  color: #a9a4b0;
  font-size: 14px;
  line-height: 1.75;
}
.footnote {
  font-size: 12px;
  text-align: center;
  color: var(--muted);
  margin-top: 14px;
}
.progress,
.actions,
.finish {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  font-size: 12px;
  color: #b4aebf;
}
.progress {
  padding: 24px 0 18px;
}
.progress progress {
  appearance: none;
  flex: 1;
  min-width: 0;
  height: 3px;
  accent-color: var(--purple);
  border: none;
  background: #25232b;
}
progress::-webkit-progress-bar {
  background: #25232b;
}
progress::-webkit-progress-value {
  background: var(--purple);
  transition: width 0.35s ease;
}
.thread {
  flex: 1;
  min-height: 6rem;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 6px 10px 14px 0;
  scrollbar-width: thin;
  scrollbar-color: #35313c transparent;
}
.guide {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  margin: 20px 0;
}
.guide h2 {
  font-size: 19px;
  margin: 6px 0 8px;
}
.speaker {
  font-size: 12px;
  font-weight: 600;
  color: var(--lavender);
}
.past {
  font-size: 15px;
  color: #dbd7e2;
  align-items: center;
}
.reply {
  display: flex;
  align-items: flex-end;
  flex-direction: column;
  gap: 4px;
  margin: 8px 0 24px;
}
.reply p {
  white-space: pre-wrap;
  max-width: 85%;
  padding: 14px 20px;
  border-radius: 22px 22px 5px 22px;
  background: #241c31;
  color: #f3ebff;
  font-size: 15px;
  line-height: 1.8;
}
.reply button,
.actions button,
.skip {
  background: transparent;
  font-size: 12px;
  color: #aaa4b4;
  padding: 4px 8px;
}
.reply button:hover,
.actions button:hover,
.skip:hover {
  color: var(--lavender);
}
.skip {
  margin-left: auto;
}
.actions,
.form-error {
  margin: 6px 0 12px;
}
.idea-composer textarea:focus-visible {
  outline: none;
}
.dock {
  flex: none;
}
.idea-chat:not(.initial) .idea-composer {
  margin-top: 8px;
  padding: 16px 19px 12px;
}
.idea-chat:not(.initial) textarea {
  min-height: 48px;
}
.choices {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  padding: 15px 0 0;
  border-top: 1px solid var(--border);
}
.choices button {
  background: var(--surface);
  border: 1px solid #443954;
  border-radius: 18px;
  padding: 12px 18px;
  font-size: 14px;
  text-align: left;
  word-break: keep-all;
}
.choices button:hover,
.choices .selected {
  border-color: var(--purple);
  background: #251c33;
}
.review {
  border: 1px solid var(--border);
  border-radius: 20px;
  padding: 24px;
  background: var(--surface);
}
.review h2 {
  font-size: 20px;
}
.review p {
  margin: 6px 0 18px;
}
.review button {
  border-top: 1px solid var(--border);
  width: 100%;
  display: grid;
  grid-template-columns: 132px 1fr 18px;
  gap: 8px;
  align-items: center;
  padding: 13px 0;
  text-align: left;
  background: none;
}
.review button span,
.review svg {
  font-size: 12px;
  color: var(--muted);
}
.review button strong {
  font-weight: 400;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
.review button:hover strong {
  color: var(--lavender);
}
.finish {
  padding-top: 14px;
}
@media (prefers-reduced-motion: no-preference) {
  .reply,
  .latest,
  .review {
    animation: appear 0.32s ease-out both;
  }
  .latest {
    animation-delay: 0.16s;
  }
  .initial .opening {
    animation: appear 0.4s ease-out both;
  }
  @keyframes appear {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
}
@media (max-width: 640px) {
  .idea-chat {
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
  .initial {
    padding-bottom: 6vh;
  }
  .opening p,
  .hint {
    font-size: 13px;
  }
  .progress {
    padding: 14px 0;
  }
  .guide {
    gap: 9px;
    margin: 12px 0;
  }
  .guide h2 {
    font-size: 17px;
  }
  .reply p {
    font-size: 14px;
    padding: 12px 16px;
    max-width: 92%;
  }
  .idea-chat .idea-composer textarea {
    font-size: 16px;
    line-height: 1.5;
  }
  .choices {
    gap: 6px;
    padding-top: 10px;
  }
  .choices button {
    padding: 10px 12px;
    font-size: 13px;
  }
  .review {
    padding: 16px;
  }
  .review button {
    grid-template-columns: 1fr 16px;
  }
  .review button strong {
    grid-column: 1;
  }
  .review svg {
    grid-column: 2;
    grid-row: 1/3;
  }
}
@media (max-height: 550px) {
  .opening p,
  .keyboard-hint {
    display: none;
  }
  .opening h1 {
    font-size: 20px;
  }
  .initial .idea-composer {
    margin-top: 10px;
  }
  .progress {
    padding: 6px 0;
  }
  .idea-chat:not(.initial) textarea {
    height: 32px;
    min-height: 32px;
  }
}
</style>
