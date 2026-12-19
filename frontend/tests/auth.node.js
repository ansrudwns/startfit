import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createPinia } from "pinia";
import { createServer } from "vite";

let server, api, accountApi, auth;
const unauthorized = (config) =>
  Promise.reject({ config, response: { status: 401 } });

before(async () => {
  server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  ({ api, accountApi } = await server.ssrLoadModule("/src/api/client.js"));
  const { useAuthStore } = await server.ssrLoadModule("/src/stores/auth.js");
  auth = useAuthStore(createPinia());
});

after(async () => server?.close());

async function login(onRefresh) {
  accountApi.defaults.adapter = async (config) => {
    if (config.url === "/accounts/login/") {
      return {
        data: { user: { username: "tester" }, access: "old", refresh: "r1" },
      };
    }
    assert.equal(config.url, "/accounts/token/refresh/");
    assert.equal(JSON.parse(config.data).refresh, "r1");
    onRefresh();
    return { data: { access: "rotated", refresh: "r2" } };
  };
  await auth.authenticate("login", {});
}

test("동시 401은 한 번 갱신하고 회전된 토큰으로 로그아웃한다", async () => {
  let rotations = 0;
  let logoutBody;
  await login(() => rotations++);
  api.defaults.adapter = async (config) => {
    if (config.headers.Authorization === "Bearer old")
      return unauthorized(config);
    assert.equal(config.headers.Authorization, "Bearer rotated");
    if (config.url === "/accounts/logout/")
      logoutBody = JSON.parse(config.data);
    return { data: {} };
  };
  await Promise.all([
    api.get("/ideas/"),
    api.get("/community/posts/"),
    api.get("/accounts/me/"),
  ]);
  assert.equal(rotations, 1);
  await auth.logout();
  assert.deepEqual(logoutBody, { refresh: "r2" });
  assert.equal(auth.user, null);
});

test("새 액세스 토큰도 거절되면 반복 요청 없이 로그인 상태를 종료한다", async () => {
  let rotations = 0;
  await login(() => rotations++);
  api.defaults.adapter = unauthorized;
  await assert.rejects(api.get("/ideas/"));
  assert.equal(rotations, 1);
  assert.equal(auth.user, null);
  assert.equal(auth.expired, true);
});

test("잘못된 로그인 정보로 받은 401은 갱신 요청을 보내지 않는다", async () => {
  const calls = [];
  accountApi.defaults.adapter = (config) => {
    calls.push(config.url);
    return unauthorized(config);
  };
  await assert.rejects(auth.authenticate("login", {}));
  assert.deepEqual(calls, ["/accounts/login/"]);
  assert.equal(auth.user, null);
});
