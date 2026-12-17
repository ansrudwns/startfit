<script setup>
import { reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useAuthStore } from "../../stores/auth";
import { apiError } from "../../api/client";
import AppIcon from "./AppIcon.vue";
import { usePreview } from "../../composables/usePreview";
const props = defineProps({ signup: Boolean });
const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const { isPreview } = usePreview();
const fields = reactive({
  username: "",
  password: "",
  email: "",
  nickname: "",
  password2: "",
  startup_stage: "",
});
const busy = ref(false);
const error = ref("");
async function submit() {
  error.value = "";
  if (isPreview.value) {
    error.value =
      "화면 검수 모드에서는 실제 가입·로그인을 실행하지 않아요. 상단의 검수 종료 후 이용해주세요.";
    return;
  }
  if (props.signup && fields.password !== fields.password2) {
    error.value = "비밀번호가 일치하지 않아요.";
    return;
  }
  busy.value = true;
  try {
    const payload = props.signup
      ? {
          username: fields.username,
          email: fields.email,
          nickname: fields.nickname,
          password1: fields.password,
          password2: fields.password2,
          startup_stage: fields.startup_stage,
        }
      : { username: fields.username, password: fields.password };
    await auth.authenticate(props.signup ? "signup" : "login", payload);
    const target =
      typeof route.query.redirect === "string" &&
      /^\/(?!\/)/.test(route.query.redirect) &&
      !/^\/(login|signup)(\?|$)/.test(route.query.redirect)
        ? route.query.redirect
        : props.signup
          ? "/ideas"
          : "/mypage";
    await router.replace(target);
  } catch (e) {
    error.value = apiError(e);
  } finally {
    fields.password = "";
    fields.password2 = "";
    busy.value = false;
  }
}
</script>
<template>
  <section class="container inner-page auth-page">
    <div class="page-heading">
      <span class="eyebrow">WELCOME TO STARTFIT</span>
      <h1>{{ signup ? "근거 있는 시작을 함께해요" : "다시 만나 반가워요" }}</h1>
      <p>
        {{
          signup
            ? "아이디어를 평가하고 다음 단계를 준비해보세요."
            : "내 아이디어와 평가 이력을 이어서 확인하세요."
        }}
      </p>
    </div>
    <form class="panel auth-panel" @submit.prevent="submit">
      <label class="field"
        >아이디<input
          v-model="fields.username"
          autocomplete="username"
          maxlength="150"
          required /></label
      ><template v-if="signup"
        ><label class="field"
          >이메일<input
            v-model="fields.email"
            type="email"
            autocomplete="email"
            required /></label
        ><label class="field"
          >닉네임<input
            v-model="fields.nickname"
            autocomplete="nickname"
            maxlength="50"
            required /></label></template
      ><label class="field"
        >비밀번호<input
          v-model="fields.password"
          type="password"
          :autocomplete="signup ? 'new-password' : 'current-password'"
          :minlength="signup ? 8 : undefined"
          required /></label
      ><template v-if="signup"
        ><label class="field"
          >비밀번호 확인<input
            v-model="fields.password2"
            type="password"
            autocomplete="new-password"
            minlength="8"
            required /></label
        ><label class="field"
          >현재 창업 단계<select v-model="fields.startup_stage" required>
            <option disabled value="">직접 선택해주세요</option>
            <option value="PRE_STARTUP">예비 창업</option>
            <option value="EARLY">초기 창업</option>
            <option value="GROWTH">성장 단계</option>
            <option value="ETC">기타</option></select
          ><span class="field-hint"
            >준비 단계에 맞는 지원을 검토할 때 참고해요.</span
          ></label
        ></template
      >
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button
        class="button button-primary full-width"
        type="submit"
        :disabled="busy"
      >
        {{ busy ? "확인하고 있어요…" : signup ? "회원가입" : "로그인"
        }}<AppIcon :size="17" />
      </button>
      <p class="auth-switch">
        {{ signup ? "이미 계정이 있나요?" : "아직 계정이 없나요?"
        }}<RouterLink
          :to="{ path: signup ? '/login' : '/signup', query: route.query }"
          >{{ signup ? "로그인" : "회원가입" }}</RouterLink
        >
      </p>
    </form>
  </section>
</template>
