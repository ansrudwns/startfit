import { test, expect } from "@playwright/test";

const password = "River!74928sun";
const refresh = (page) =>
  page.evaluate(() => sessionStorage.getItem("startfit.refresh"));

test("가입과 로그인, 세션 복원, 로그아웃, 원래 보호 화면 복귀", async ({
  page,
}) => {
  const username = "founder_" + Date.now();
  const id = page.getByLabel("아이디", { exact: true });
  const secret = page.getByLabel("비밀번호", { exact: true });
  const login = page.getByRole("button", { name: "로그인", exact: true });
  const logout = page.getByRole("button", { name: "로그아웃" });
  await page.goto("/signup");
  await id.fill(username);
  await page.getByLabel("이메일").fill(username + "@example.org");
  await page.getByLabel("닉네임").fill("창업테스터");
  await secret.fill(password);
  await page.getByLabel("비밀번호 확인").fill(password);
  const stage = page.getByRole("combobox");
  await expect(stage).toHaveValue("");
  await expect(stage).toHaveJSProperty("required", true);
  await stage.selectOption("EARLY");
  const signup = page.getByRole("button", { name: "가입하고 시작하기" });
  await signup.scrollIntoViewIfNeeded();
  await signup.click();
  await expect(page).toHaveURL("/ideas/new");
  await expect(page.getByLabel("평가할 아이디어")).toBeVisible();

  const first = await refresh(page);
  expect(Boolean(first)).toBe(true);
  const me = page.waitForResponse("**/api/v1/accounts/me/");
  await page.reload();
  expect((await me).status()).toBe(200);
  const renewed = await refresh(page);
  expect(Boolean(renewed && renewed !== first)).toBe(true);
  await logout.click();
  await expect(page).toHaveURL("/");
  expect(await refresh(page)).toBeNull();
  const rejected = await page.request.post("/api/v1/accounts/token/refresh/", {
    data: { refresh: renewed },
  });
  expect(rejected.status()).toBe(401);

  await page.goto("/login");
  await id.fill(username);
  await secret.fill("incorrect-password");
  await login.click();
  await expect(page.getByRole("alert")).toContainText("아이디 또는 비밀번호");
  await secret.fill(password);
  await login.click();
  await expect(page).toHaveURL("/ideas/new");
  await page.goto("/signup?redirect=https%3A%2F%2Fexample.org");
  await expect(page).toHaveURL("/ideas/new");
  await logout.click();
  await expect(page).toHaveURL("/");

  const original = "/community?category=question#posts";
  await page.goto(original);
  await page.locator(".auth-switch").getByText("회원가입").click();
  await expect(page).toHaveURL(/\/signup\?redirect=/);
  await page.locator(".auth-switch").getByText("로그인").click();
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(login).toBeVisible();
  await id.fill(username);
  await secret.fill(password);
  await login.click();
  await expect(page).toHaveURL(original);
});

test("만료된 세션에서 보호 화면에 접근하면 로그인으로 안내한다", async ({
  page,
}) => {
  await page.goto("/");
  await page.evaluate(() =>
    sessionStorage.setItem("startfit.refresh", "expired"),
  );
  await page.goto("/ideas");
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByText(/로그인이 만료됐어요/)).toBeVisible();
  expect(await refresh(page)).toBeNull();
});
