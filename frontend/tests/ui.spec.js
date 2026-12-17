import { test, expect } from "@playwright/test";
const production = process.env.TEST_PRODUCTION === "1";

test("비로그인 사용자의 비공개 화면은 로그인으로 안내한다", async ({
  page,
}) => {
  await page.goto("/community");
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(
    page.getByRole("heading", { name: "다시 만나 반가워요" }),
  ).toBeVisible();
});

test("홈에서 작성한 아이디어는 로그인 이동 중 유지된다", async ({ page }) => {
  await page.route("**/api/v1/accounts/login/", async (route) =>
    route.fulfill({
      json: {
        access: "test-token",
        refresh: "test-refresh",
        user: { username: "tester", nickname: "테스터" },
      },
    }),
  );
  await page.goto("/");
  await page
    .getByLabel("평가할 아이디어", { exact: true })
    .fill("반복 문의를 분류하는 서비스");
  await page.getByRole("button", { name: "아이디어 평가 시작" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.getByLabel("아이디", { exact: true }).fill("tester");
  await page.getByLabel("비밀번호", { exact: true }).fill("test-password");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await expect(page.getByLabel("아이디어 설명", { exact: false })).toHaveValue(
    "반복 문의를 분류하는 서비스",
  );
});

test("빌드에서는 preview 쿼리로 인증을 우회하지 못한다", async ({ page }) => {
  test.skip(!production, "배포 빌드에서 별도 실행");
  await page.goto("/ideas/new?preview=1");
  await expect(page).toHaveURL(/\/login\?redirect=/);
  await expect(page.getByRole("status")).toHaveCount(0);
});

test.describe("개발 전용 화면 검수", () => {
  test.skip(production, "검수 모드는 개발 서버 전용");

  test("순수 검정과 데스크톱 여백, 상단 내비게이션을 적용한다", async ({
    page,
  }) => {
    await page.goto("/?preview=1");
    await expect(page.locator("body")).toHaveCSS(
      "background-color",
      "rgb(0, 0, 0)",
    );
    await expect(
      page.getByRole("navigation", { name: "주 메뉴" }),
    ).toBeVisible();
    const bounds = await page.locator(".home-page").boundingBox();
    expect(bounds.x).toBeGreaterThanOrEqual(100);
    await expect(page.locator("aside")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "내 아이디어, 사업으로 가능할까요?" }),
    ).toBeVisible();
  });

  test("목적 설명형 질문과 미확인 응답을 보존하고 서버 요청 없이 저장한다", async ({
    page,
  }) => {
    const requests = [];
    page.on("request", (request) => {
      if (new URL(request.url()).pathname.startsWith("/api/v1/"))
        requests.push(request.url());
    });
    await page.goto("/?preview=1");
    await page
      .getByLabel("평가할 아이디어", { exact: true })
      .fill("판매자 반복 문의를 분류해주는 서비스");
    await page.getByRole("button", { name: "아이디어 평가 시작" }).click();
    await page.getByLabel("아이디어 이름", { exact: false }).fill("셀러메이트");
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByLabel("해결하려는 문제", { exact: false })
      .fill("반복 문의 대응에 시간이 오래 걸려요");
    await page
      .getByLabel("목표 고객", { exact: false })
      .fill("1인 온라인 판매자");
    await page.getByRole("button", { name: "다음", exact: true }).click();
    await page
      .getByRole("combobox", { name: "현재 준비 단계", exact: true })
      .selectOption("IDEA");
    await page
      .getByLabel("아직 필요한 비용을 계산해보지 않았어요", { exact: true })
      .check();
    await page.getByRole("button", { name: "검수용으로 저장" }).click();
    await expect(
      page.getByRole("heading", { name: "셀러메이트" }),
    ).toBeVisible();
    const mvp = page
      .locator(".detail-list > div")
      .filter({ has: page.locator("dt", { hasText: /^MVP$/ }) });
    await expect(mvp.locator("dd")).toHaveText("미확인");
    const funding = page
      .locator(".detail-list > div")
      .filter({ has: page.locator("dt", { hasText: "자금 지원 필요 여부" }) });
    await expect(funding.locator("dd")).toHaveText("미확인");
    expect(requests).toEqual([]);
  });

  test("커뮤니티 분류와 검색 결과 없음 상태를 표시한다", async ({ page }) => {
    await page.goto("/community?preview=1");
    await expect(page.locator(".post-row")).toHaveCount(4);
    await page.getByRole("button", { name: "질문·답변", exact: true }).click();
    await expect(page.locator(".post-row")).toHaveCount(2);
    await page
      .getByLabel("게시글 검색", { exact: true })
      .fill("없는 검색어 1234");
    await expect(page.getByText("아직 표시할 이야기가 없어요")).toBeVisible();
  });

  test("검수용 글과 댓글을 작성할 수 있고 HTML을 실행하지 않는다", async ({
    page,
  }) => {
    await page.goto("/community/new?preview=1");
    await page.getByLabel("제목", { exact: true }).fill("검수용 질문");
    await page
      .getByLabel("내용", { exact: true })
      .fill(
        "<script>window.__unsafe = true</script>고객 인터뷰 경험이 궁금해요",
      );
    await page.getByRole("button", { name: "검수용으로 등록" }).click();
    await expect(
      page.getByRole("heading", { name: "검수용 질문", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".article-body")).toContainText("<script>");
    expect(await page.evaluate(() => window.__unsafe)).toBeUndefined();
    await page.getByLabel("댓글 내용").fill("검수용 댓글이에요");
    await page.getByRole("button", { name: "검수용 댓글 등록" }).click();
    await expect(page.locator(".comment")).toContainText("검수용 댓글이에요");
  });

  test("375px 화면에서도 상단 메뉴와 카드가 가로로 넘치지 않는다", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    for (const path of [
      "/?preview=1",
      "/ideas/new?preview=1",
      "/community?preview=1",
      "/signup?preview=1",
    ]) {
      await page.goto(path);
      await expect(
        page.getByRole("navigation", { name: "주 메뉴" }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true);
      await expect(page.locator("aside")).toHaveCount(0);
    }
  });

  test("종료한 검수 모드는 다음 이동에서 되살아나지 않는다", async ({
    page,
  }) => {
    await page.goto("/?preview=1");
    await page.getByRole("button", { name: "검수 종료" }).click();
    await expect(
      page.getByText("화면 검수 모드", { exact: false }),
    ).toHaveCount(0);
    await page
      .getByRole("navigation")
      .getByRole("link", { name: "커뮤니티", exact: true })
      .click();
    await expect(page).toHaveURL(/\/login\?redirect=/);
  });
});
