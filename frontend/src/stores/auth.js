import { defineStore } from "pinia";
import { ref } from "vue";
import { api, setAccessToken } from "../api/client";

export const useAuthStore = defineStore("auth", () => {
  // 초기 UI 단계: 토큰은 메모리에만 유지하며 새로고침하면 다시 로그인합니다.
  const user = ref(null);
  const refreshToken = ref("");
  async function authenticate(kind, fields) {
    const { data } = await api.post(`/accounts/${kind}/`, fields);
    setAccessToken(data.access);
    refreshToken.value = data.refresh;
    user.value = data.user;
  }
  async function logout() {
    try {
      if (refreshToken.value)
        await api.post("/accounts/logout/", { refresh: refreshToken.value });
    } finally {
      setAccessToken("");
      user.value = null;
      refreshToken.value = "";
    }
  }
  return { user, authenticate, logout };
});
