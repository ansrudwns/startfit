import { test, expect } from "@playwright/test";

const password = "River!74928sun";
const refresh = (page) =>
  page.evaluate(() => sessionStorage.getItem("startfit.refresh"));

test("예산 기간 삭제 후 초안을 다시 열어도 이전 금액과 미전송 답변은 저장되지 않는다", async ({
  page,
}) => {
  test.setTimeout(60000);
  const username = "budget_" + Date.now();
  const signup = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email: username + "@example.org",
      password1: password,
      password2: password,
      nickname: "예산테스터",
      startup_stage: "EARLY",
    },
  });
  expect(signup.status()).toBe(201);
  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    (await signup.json()).refresh,
  );
  await page.goto("/ideas/new");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const box = (name) => page.getByRole("textbox", { name, exact: true });
  const send = async (name, value) => {
    await box(name).fill(value);
    await box(name).press("Enter");
  };
  await send("평가할 아이디어", "판매자 문의 분류 서비스");
  await send("아이디어 이름", "예산 검증 도우미");
  await send("목표 고객", "판매자");
  await send("해결하려는 문제", "반복 문의");
  await click("건너뛰기");
  await click("건너뛰기");
  await click("아이디어 단계");
  await click("나중에 답할게요");
  await click("지원이 필요해요");
  await click("건너뛰기");
  await click("건너뛰기");
  await send("다음 준비 목표", "개발");
  await send("예산 기간", "1개월");
  await send("비용 용도", "개발비");
  await send("예상 비용", "500000");
  await box("가용 예산").fill("120000");
  await click("예산 기간 수정");
  await send("예산 기간", "2개월");
  await expect(box("예상 비용")).toHaveValue("");
  await send("예상 비용", "800000");
  page.once("dialog", (dialog) => dialog.accept());
  await send("가용 예산", "예산 기간 삭제");
  await expect(box("예산 기간")).toHaveValue("");
  await expect(page.getByText("저장 완료", { exact: true })).toBeVisible();
  await page.reload();
  const resumed = page.waitForResponse("**/ideas/drafts/*/");
  await page.getByRole("button", { name: /예산 검증 도우미/ }).click();
  const draft = await (await resumed).json();
  const answers = draft.inputs.supplemental_inputs.responses;
  expect(answers["funding.purpose"].value).toBe("개발비");
  for (const key of ["period", "expected_cost", "available_budget", "currency"])
    expect(answers["funding." + key]).toBeUndefined();
  expect(JSON.stringify(draft.conversation)).not.toMatch(
    /120000|500000|800000/,
  );
  await send("예산 기간", "3개월");
  await expect(box("예상 비용")).toHaveValue("");
  await send("예상 비용", "900000");
  await expect(box("가용 예산")).toHaveValue("");
});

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
  const created = page.waitForResponse("**/api/v1/accounts/signup/");
  await signup.click();
  expect((await created).status()).toBe(201);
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

test("마이페이지 프로필 변경·취소·재시도와 선택 항목 삭제", async ({
  page,
}) => {
  const username = "profile_" + Date.now();
  const email = username + "@example.org";
  const signup = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email,
      password1: password,
      password2: password,
      nickname: "기존대표",
      startup_stage: "EARLY",
      interest_fields: ["AI/ML"],
    },
  });
  expect(signup.status()).toBe(201);
  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    (await signup.json()).refresh,
  );
  const patches = [];
  let reads = 0;
  await page.route("**/api/v1/accounts/me/", async (route) => {
    const request = route.request();
    if (request.method() === "GET") reads++;
    if (request.method() === "PATCH") {
      patches.push(request.postDataJSON());
      if (patches.length === 1)
        return route.fulfill({
          status: 503,
          json: { detail: "잠시 후 다시 시도해주세요." },
        });
    }
    await route.continue();
  });
  await page.goto("/mypage");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const nickname = page.getByLabel("닉네임", { exact: true });
  const bio = page.getByLabel("소개", { exact: true });
  await expect(page.getByText(email)).toBeVisible();
  expect(reads).toBe(1);
  await page.getByRole("link", { name: "StartFit 홈" }).click();
  await expect(page.getByRole("link", { name: "시작하기" })).toBeVisible();
  await page.getByRole("link", { name: "마이페이지" }).click();
  await expect(page.getByText(email)).toBeVisible();
  expect(reads).toBe(2);
  await button("프로필 수정").click();
  await nickname.fill("변경취소");
  await button("AI/ML").click();
  await button("취소").click();
  await button("프로필 수정").click();
  await expect(nickname).toHaveValue("기존대표");
  await expect(button("AI/ML")).toHaveAttribute("aria-pressed", "true");
  await nickname.fill("   ");
  await button("저장").click();
  await expect(page.getByRole("alert")).toContainText("닉네임");
  expect(patches).toHaveLength(0);
  await nickname.fill(" 새대표 ");
  await page.getByRole("combobox").selectOption("GROWTH");
  await button("FinTech").click();
  await bio.fill("결제 서비스 개발 중");
  await button("저장").click();
  await expect(page.getByRole("alert")).toContainText("다시 시도");
  await expect(bio).toHaveValue("결제 서비스 개발 중");
  await button("저장").click();
  await expect(
    page.getByRole("heading", { name: "새대표님의 공간" }),
  ).toBeVisible();
  expect(patches[1]).toEqual({
    nickname: "새대표",
    startup_stage: "GROWTH",
    interest_fields: ["AI/ML", "FinTech"],
    bio: "결제 서비스 개발 중",
  });
  await page.reload();
  await expect(page.getByText("성장·확장 중")).toBeVisible();
  expect(reads).toBe(3);
  await expect(page.getByText("AI/ML, FinTech")).toBeVisible();
  await expect(page.getByText("결제 서비스 개발 중")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await button("프로필 수정").click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await button("AI/ML").click();
  await button("FinTech").click();
  await bio.fill("");
  await button("저장").click();
  await expect(page.getByText("미선택")).toBeVisible();
  expect(patches[2]).toEqual({ interest_fields: [], bio: "" });
});

test("비공개 초안 이어쓰기, 저장·구조화·분석 실패 후 수정 및 삭제", async ({
  page,
}) => {
  test.setTimeout(60000);
  const username = "idea_" + Date.now();
  const signup = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email: username + "@example.org",
      password1: password,
      password2: password,
      nickname: "창업자",
      startup_stage: "EARLY",
    },
  });
  expect(signup.status()).toBe(201);
  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    (await signup.json()).refresh,
  );
  const button = (name) => page.getByRole("button", { name, exact: true });
  const send = async (name, value) => {
    const field = page.getByRole("textbox", { name, exact: true });
    await field.fill(value);
    await field.press("Enter");
  };
  let analyses = 0;
  await page.route("**/ideas/*/analyze/", async (route) => {
    analyses++;
    await route.fulfill({
      status: 503,
      json: { error: { message: "분석 서버 점검 중" } },
    });
  });
  await page.goto("/ideas/new");
  await send("평가할 아이디어", "문의 분류 서비스");
  await send("아이디어 이름", "분류 도우미");
  await expect(page.getByText("저장 완료", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: /분류 도우미/ }).click();
  await send("목표 고객", "판매자");
  await send("해결하려는 문제", "반복 문의");
  await button("건너뛰기").click();
  await button("건너뛰기").click();
  await button("아이디어 단계").click();
  await button("나중에 답할게요").click();
  await button("아직 필요한 비용을 계산해보지 않았어요").click();
  await button("잘 모르겠어요").click();
  await button("건너뛰기").click();
  await button("추천받을게요").click();
  page.once("dialog", (d) => d.accept());
  await send("답변 변경 요청", "목표 고객 지워줘");
  await send("목표 고객", "소상공인");
  await button("건너뛰기").click();
  await button("저장하고 분석 시작").click();
  await expect(page.getByRole("alert")).toContainText("분석 서버 점검 중", {
    timeout: 15000,
  });
  expect(analyses).toBe(1);
  await expect(page.getByText("소상공인", { exact: true })).toBeVisible();
  await button("제목 수정").click();
  await page.getByLabel("아이디어 이름").fill("문의 도우미");
  await button("저장").click();
  await expect(
    page.getByRole("heading", { name: "문의 도우미" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "내용 수정" }).click();
  await button("목표 고객 수정").click();
  await send("목표 고객", "고객 지원팀");
  await button("건너뛰기").click();
  await button("수정 저장").click();
  await expect(
    page.locator("dd").filter({ hasText: "고객 지원팀" }),
  ).toBeVisible();
  expect(analyses).toBe(1);
  page.on("dialog", (d) => d.accept());
  await button("아이디어 삭제").click();
  await expect(page).toHaveURL("/ideas");
  await expect(page.getByText("첫 아이디어를 남겨보세요")).toBeVisible();
});

test("복사본 편집·비교·재분석과 버전 삭제 후 번호 보존", async ({ page }) => {
  test.setTimeout(60000);
  const username = "version_" + Date.now();
  const res = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email: username + "@example.org",
      nickname: "테스터",
      startup_stage: "EARLY",
      password1: password,
      password2: password,
    },
  });
  const { access, refresh } = await res.json();
  const created = await page.request.post("/api/v1/ideas/", {
    headers: { Authorization: "Bearer " + access },
    data: {
      title: "문의 도우미",
      revenue_model: "월 구독",
      solution_summary: "분류 서비스",
      problem_statement: "반복 문의",
      target_customer: "판매자",
      preparation_stage: "IDEA",
      has_funding_need: false,
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    refresh,
  );
  await page.goto("/ideas/" + id);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const select = page.getByLabel("아이디어 버전");
  await expect(select).toHaveValue("1");
  page.on("dialog", (d) => d.accept());
  await button("새 버전").click();
  await button("아니요").click();
  await button("답변 보내기").click();
  await button("답변 보내기").click();
  await page.getByLabel("고객 접근 방법", { exact: true }).fill("판매자 모임");
  await button("답변 보내기").click();
  await button("네").click();
  await button("아니요").click();
  await button("아니요").click();
  await page.getByLabel("시험 대상 기능", { exact: true }).fill("문의 분류");
  await button("답변 보내기").click();
  await button("계속 진행할 수 있어요").click();
  for (const value of ["베타 출시", "3개월", "개발", "-10", "300,000", "0"]) {
    const box = page.locator(".idea-composer textarea");
    await box.fill(value);
    await box.press("Enter");
    if (value === "-10")
      await expect(page.getByRole("alert")).toContainText("정수");
  }
  await button("필수 준비가 멈춰요").click();
  await button("추천받을게요").click();
  await expect(page.getByText(/v1의 답변을 v2/)).toBeVisible();
  await button("목표 고객 수정").click();
  const input = page.getByRole("textbox", { name: "목표 고객", exact: true });
  await input.fill("온라인 브랜드");
  await input.press("Enter");
  await button("건너뛰기").click();
  await button("수정 저장").click();
  await expect(select).toHaveValue("2");
  const saved = await page.request.get("/api/v1/ideas/" + id + "/", {
    headers: { Authorization: "Bearer " + access },
  });
  const versions = (await saved.json()).versions;
  const responses = versions.find((v) => v.version_no === 2).supplemental_inputs
    .responses;
  expect(responses["funding.expected_cost"].value).toBe(300000);
  expect(responses["funding.available_budget"].value).toBe(0);
  expect(responses["funding.blocking_next_step"].value).toBe(true);
  expect(responses["technical_validation.tested"].value).toBe(false);
  expect(responses["market_validation.validated"].answer_status).toBe(
    "UNANSWERED",
  );
  expect(responses["market_validation.first_customer"]).toBeUndefined();
  expect(responses["market_validation.price_is_core"].value).toBe(true);
  expect(responses["market_validation.price_validated"].value).toBe(false);
  expect(responses.program_opt_in.value).toBe(true);
  const confirmed = versions.find((v) => v.version_no === 2).supplemental_inputs
    .confirmed_fields;
  expect(confirmed).toContain("funding.available_budget");
  expect(confirmed).not.toContain("market_validation.first_customer");
  expect(confirmed).not.toContain("market_validation.validated");
  await page.getByRole("link", { name: "버전 비교" }).click();
  await expect(page.getByText("판매자 → 온라인 브랜드")).toBeVisible();
  await expect(page.getByText(/최종 보고서가 필요/)).toBeVisible();
  await expect(page.getByText("종합 점수")).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "v1 상세·분석" }).click();
  await expect(page.locator("dd").filter({ hasText: "판매자" })).toBeVisible();
  await select.selectOption("2");
  await expect(
    page.locator("dd").filter({ hasText: "온라인 브랜드" }),
  ).toBeVisible();
  const calls = [];
  await page.route("**/ideas/*/analyze/", async (r) => {
    calls.push(r.request().postDataJSON());
    await r.fulfill({ json: { status: "TRACK_A_COMPLETED", report_id: 101 } });
  });
  await button("분석 시작").click();
  await button("재분석").click();
  await expect.poll(() => calls.length).toBe(2);
  expect(calls[1]).toMatchObject({ version_no: 2, force_refresh: true });
  await button("버전 삭제").click();
  await expect(select).toHaveValue("1");
  await button("새 버전").click();
  await expect(page.getByText(/v1의 답변을 v3/)).toBeVisible();
});

test("커뮤니티 게시글·공개 요약·댓글·답글·반응과 필터", async ({ page }) => {
  test.setTimeout(60000);
  const username = "writer_" + Date.now();
  const res = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email: username + "@example.org",
      nickname: "테스터",
      startup_stage: "EARLY",
      password1: password,
      password2: password,
    },
  });
  const { refresh } = await res.json();

  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    refresh,
  );
  await page.goto("/community/new");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await page.getByLabel("제목", { exact: true }).fill("팀원 구해요");
  await page.getByLabel("내용", { exact: true }).fill("본문");
  await page.getByLabel("태그", { exact: true }).fill("팀, 개발");
  await page.getByLabel("아이디어·보고서 요약 공유").check();
  await page.getByLabel("공개 요약").fill("회원용 요약");
  await button("등록").click();
  await expect(page.getByText("회원용 요약")).toBeVisible();
  await page.goto("/mypage");
  const activity = page.getByRole("region", { name: "내 활동" });
  await button("공유한 요약").click();
  await activity.getByRole("link", { name: /회원용 요약/ }).click();
  await expect(page.locator("article h1")).toHaveText("팀원 구해요");
  await button("좋아요 0").click();
  await expect(button("좋아요 1")).toHaveAttribute("aria-pressed", "true");
  await button("북마크").click();
  await expect(button("북마크 해제")).toBeVisible();
  await page.getByLabel("댓글 내용").fill("질문");
  await button("댓글 등록").click();
  await button("답글").click();
  await page.getByLabel("답글 내용").fill("답변");
  await button("답글 등록").click();
  await page.locator(".reply").getByText("수정").click();
  await page.getByLabel("댓글 수정 내용").fill("수정된 답변");
  await button("수정 저장").click();
  await expect(page.locator(".reply")).toContainText("수정된 답변");
  await page.getByText("글 수정", { exact: true }).click();
  await page.getByLabel("아이디어·보고서 요약 공유").uncheck();
  await page.getByLabel("제목", { exact: true }).fill("모집 완료");
  await button("수정 저장").click();
  await expect(page.locator("article h1")).toHaveText("모집 완료");
  await expect(page.getByText("회원용 요약")).toHaveCount(0);
  await expect(page.locator(".reply")).toContainText("수정된 답변");
  page.on("dialog", (dialog) => dialog.accept());
  await button("삭제").first().click();
  await expect(page.locator(".comment")).toHaveCount(0);
  await page.goto("/mypage");
  await button("공유한 요약").click();
  await expect(activity).toContainText("현재 공유 중인 요약이 없어요.");
  await button("작성한 글").click();
  await activity.getByRole("link", { name: /모집 완료/ }).click();
  await expect(page.locator("article h1")).toHaveText("모집 완료");
  await page.goto("/community");
  await page.getByLabel("북마크").check();
  await page.getByLabel("내 글", { exact: true }).check();
  await page.getByLabel("게시글 검색").fill("#없는태그");
  await expect(page.locator(".empty-state")).toBeVisible();
  await page.getByLabel("게시글 검색").fill("#개발");
  await page.locator(".post-row").filter({ hasText: "모집 완료" }).click();
  await button("글 삭제").click();
  await expect(page).toHaveURL("/community");
  await expect(page.locator(".empty-state")).toBeVisible();
});

test("백그라운드 분석·보고서·맞춤 추천·과제 완료와 공고 답변 재분석", async ({
  page,
}) => {
  test.setTimeout(90000);
  const username = "async_" + Date.now();
  const res = await page.request.post("/api/v1/accounts/signup/", {
    data: {
      username,
      email: username + "@example.org",
      nickname: "테스터",
      startup_stage: "EARLY",
      password1: password,
      password2: password,
    },
  });
  const { access, refresh } = await res.json();
  const created = await page.request.post("/api/v1/ideas/", {
    headers: { Authorization: "Bearer " + access },
    data: {
      title: "문의 도우미",
      solution_summary: "분류 서비스",
      supplemental_inputs: {
        responses: {
          program_opt_in: { answer_status: "ANSWERED", value: true },
        },
      },
      problem_statement: "반복 문의",
      target_customer: "판매자",
      preparation_stage: "IDEA",
      has_funding_need: false,
    },
  });
  expect(created.status()).toBe(201);
  const { id } = await created.json();
  await page.goto("/");
  await page.evaluate(
    (token) => sessionStorage.setItem("startfit.refresh", token),
    refresh,
  );
  await page.goto("/ideas/" + id);
  const button = (name) => page.getByRole("button", { name, exact: true });

  const sent = page.waitForResponse("**/ideas/*/analyze/");
  await button("분석 시작").click();
  expect((await sent).status()).toBe(202);
  await expect(page.locator(".job-stages li")).toHaveCount(5);
  await page.getByRole("link", { name: /내 평가 내역/ }).click();
  await expect(page.locator(".idea-card progress")).toBeVisible();
  await page.reload();
  await expect(page.locator(".job-count")).toHaveText("● 1");
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "커뮤니티", exact: true }).click();
  await expect(page.locator(".job-notices")).toContainText(
    "분석이 완료되었어요",
    { timeout: 20000 },
  );
  await expect(page).toHaveURL("/community");
  await page.locator(".job-notices a").click();
  await expect(page.locator("main h1")).toContainText("문의 도우미");
  await expect(page.getByText("종합점수 보류", { exact: true })).toBeVisible();
  await expect(page.locator("main dl").first().locator("dt")).toHaveCount(5);
  await expect(
    page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "리스크 진단" }) })
      .last()
      .locator("dt"),
  ).toHaveCount(5);
  await page.getByText("실행 준비도 평가 근거").click();
  await expect(page.getByText(/MVP 보유 · 미확인/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "실행 로드맵" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  const reportUrl = page.url();
  await page.goto("/mypage");
  const activity = page.getByRole("region", { name: "내 활동" });
  await expect(
    activity.getByRole("link", { name: /문의 도우미/ }),
  ).toBeVisible();
  await activity
    .getByRole("button", { name: /문의 도우미 평가 보고서 이력/ })
    .click();
  await activity.getByRole("link", { name: /보고서 보기/ }).click();
  await expect(page).toHaveURL(reportUrl);
  await page.getByRole("link", { name: "보고서 이력" }).click();
  await page
    .getByRole("button", { name: /문의 도우미 평가 보고서 이력/ })
    .click();
  await page.getByRole("link", { name: /종합점수 보류 · 보고서 보기/ }).click();
  await expect(page).toHaveURL(reportUrl);
  await expect(
    page.getByRole("heading", { name: "출처 및 분석 한계" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator(".job-count")).toHaveCount(0);
  await page.getByRole("link", { name: /유사 기업 목록 보기/ }).click();
  await expect(
    page.getByRole("heading", { name: "유사 기업", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "문의 도우미 기업 상세 보기" }).click();
  await expect(page.getByText("고객 응대 도구 출시").first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: "기업 홈페이지 ↗", exact: true }),
  ).toHaveAttribute("href", "https://example.org/home");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("link", { name: "평가 보고서 보기", exact: true })
    .click();
  await expect(page).toHaveURL(reportUrl);
  await page.getByRole("link", { name: /맞춤 추천 보기/ }).click();
  await expect(page.getByRole("heading", { name: "맞춤 추천" })).toBeVisible();
  const firstTask = page.locator("article[id^='task-']").first();
  const taskId = await firstTask.getAttribute("id");
  await firstTask.getByRole("button", { name: /완료 표시/ }).click();
  await expect(
    firstTask.getByRole("button", { name: /완료 취소/ }),
  ).toBeVisible();
  await page.reload();
  await page
    .locator("#" + taskId)
    .getByRole("button", { name: /완료 취소/ })
    .click();
  await expect(
    page.locator("#" + taskId).getByRole("button", { name: /완료 표시/ }),
  ).toBeVisible();
  await expect(
    page.getByText("판매자 문의 분류 서비스 개발 지원", { exact: true }),
  ).toBeVisible();
  await firstTask.getByRole("button", { name: /완료 표시/ }).click();
  await expect(
    firstTask.getByRole("button", { name: /완료 취소/ }),
  ).toBeVisible();
  await button("신청 조건 확인").click();
  await page
    .getByRole("combobox", { name: /답변 방식/ })
    .selectOption("ANSWERED");
  await page.locator("fieldset input").fill("광주");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  page.once("dialog", (d) => d.accept());
  const saved = page.waitForResponse("**/ideas/*/versions/");
  const started = page.waitForResponse("**/ideas/*/analyze/");
  await button("새 버전에 저장하고 분석").click();
  const next = await (await saved).json();
  expect(next.version_no).toBe(2);
  expect(next.applicant_context.business_region).toBe("광주");
  expect(
    next.supplemental_inputs.responses["applicant_context.business_region"]
      .value,
  ).toBe("광주");
  expect((await started).status()).toBe(202);
  await expect(page).toHaveURL("/ideas/" + id + "?version=2");
  await expect(page.locator(".job-notices")).toContainText(
    "분석이 완료되었어요",
    { timeout: 20000 },
  );
  await page.locator(".job-notices a").click();
  await expect(page.getByText(/평가 보고서 · v2/)).toBeVisible();
  await page.getByRole("link", { name: /맞춤 추천 보기/ }).click();
  await expect(page.getByText(/개 중 0개 완료/)).toBeVisible();
  await button("신청 조건 확인").click();
  await expect(page.getByText(/저장 당시 결과예요/)).toBeVisible();
  await expect(page.getByRole("combobox", { name: /답변 방식/ })).toHaveCount(
    0,
  );
  await page.goto(reportUrl + "/actions");
  await expect(
    page.locator("#" + taskId).getByRole("button", { name: /완료 취소/ }),
  ).toBeVisible();
  await button("신청 조건 확인").click();
  await expect(page.getByRole("combobox", { name: /답변 방식/ })).toHaveValue(
    "",
  );
});
