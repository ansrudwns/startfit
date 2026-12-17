import axios from "axios";

// 외부 API 인증키는 서버에서만 취급합니다.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "/api/v1",
  timeout: 15000,
});
let accessToken = "";
export function setAccessToken(token) {
  accessToken = token || "";
}
api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});
export function apiError(error) {
  if (!error.response)
    return "서버에 연결하지 못했어요. 백엔드 실행 상태를 확인해주세요.";
  const data = error.response.data;
  if (typeof data?.detail === "string") return data.detail;
  if (data && typeof data === "object") {
    const messages = Object.values(data)
      .flat()
      .filter((value) => typeof value === "string");
    if (messages.length) return messages.join(" ");
  }
  return "요청을 처리하지 못했어요. 잠시 후 다시 시도해주세요.";
}
