import { expect, type Page, test } from "@playwright/test";

const phase = (page: Page, name: string) => page.locator(`[data-phase="${name}"]`);

/** 좁은 화면에서는 묶음을 먼저 골라야 그 안의 조작이 보입니다. */
async function openGroup(page: Page, name: string) {
  const tab = page
    .getByRole("group", { name: "조작 묶음" })
    .getByRole("button", { name, exact: true });
  if (await tab.isVisible()) await tab.click();
}

async function openFinishedCar(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "완성된 차 바로 보기" }).click();
  await expect(phase(page, "ready")).toBeVisible();
}

/** 조작한 뒤 3D 화면이 실제로 달라지는지 봅니다. 위에 겹친 조작 화면은 빼고 찍습니다. */
async function expectCarToChange(page: Page, action: () => Promise<void>) {
  const style = `
    [role="application"] { outline: none !important }
    [role="application"] ~ * { opacity: 0 !important }
  `;
  const capture = () => page.locator("canvas").screenshot({ style });
  // 이전 움직임이 멈출 때까지 기다립니다.
  let before = await capture();
  await expect
    .poll(async () => {
      const next = await capture();
      const still = next.equals(before);
      before = next;
      return still;
    })
    .toBe(true);
  await action();
  await expect.poll(async () => before.equals(await capture())).toBe(false);
}

test("스크롤하면 단계대로 조립되고 되돌리면 다시 흩어진다", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.text().includes("[모델링 규칙]")) problems.push(message.text());
  });

  await page.goto("/");
  await expect(phase(page, "assembling")).toBeVisible();
  const scrollTo = (ratio: number) =>
    page.evaluate((r) => {
      const { scrollHeight } = document.documentElement;
      window.scrollTo(0, (scrollHeight - window.innerHeight) * r);
    }, ratio);

  for (const [ratio, title] of [
    [0.15, "뼈대와 구동계"],
    [0.32, "실내"],
    [0.5, "차체와 유리"],
    [0.68, "휠과 타이어"],
    [0.85, "점등"],
  ] as const) {
    await scrollTo(ratio);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
  }
  await scrollTo(1);
  await expect(phase(page, "ready")).toBeVisible();
  await scrollTo(0);
  await expect(phase(page, "assembling")).toBeVisible();
  await expect(page.getByText("아래로 스크롤하면 조립이 시작됩니다")).toBeVisible();
  expect(problems).toEqual([]);
});

test("드래그와 화살표 키로 차량이 돌아간다", async ({ page }) => {
  await openFinishedCar(page);
  await expectCarToChange(page, async () => {
    await page.getByRole("application").focus();
    await page.keyboard.press("ArrowRight");
  });
  await expectCarToChange(page, async () => {
    const { width, height } = page.viewportSize()!;
    await page.mouse.move(width * 0.4, height * 0.35);
    await page.mouse.down();
    await page.mouse.move(width * 0.4 + 120, height * 0.35, { steps: 5 });
    await page.mouse.up();
  });
});

test("외장, 램프, 실내를 바꾸면 차에 나타난다", async ({ page }) => {
  await openFinishedCar(page);
  await openGroup(page, "외장");
  await expectCarToChange(page, () => page.getByRole("radio", { name: "화이트" }).click());
  await expectCarToChange(page, () => page.getByLabel("유리 투명도").fill("100"));
  await openGroup(page, "램프");
  await expectCarToChange(page, () => page.getByRole("switch", { name: "헤드램프" }).click());
  await openGroup(page, "실내");
  await expectCarToChange(page, () => page.getByRole("switch", { name: "실내 보이기" }).click());
});

test("스티어링 휠과 분해를 바꾸면 차에 나타난다", async ({ page }) => {
  await openFinishedCar(page);
  await openGroup(page, "바퀴");
  await expectCarToChange(page, () => page.getByLabel("스티어링 휠").fill("90"));
  await openGroup(page, "분해");
  await expectCarToChange(page, () => page.getByLabel("부품 펼치기").fill("100"));
  await expectCarToChange(page, () => page.getByRole("button", { name: "되돌리기" }).click());
});

test("바퀴를 굴리면 차에 나타난다", async ({ page }) => {
  await openFinishedCar(page);
  await openGroup(page, "바퀴");
  const roll = page.getByRole("switch", { name: "바퀴 굴리기" });
  // 구르는 동안에는 화면 캡처가 오래 걸려서, 멈춘 뒤 바퀴가 돌아간 각도를 비교합니다.
  await expectCarToChange(page, async () => {
    await roll.click();
    await expect(roll).toBeChecked();
    await page.waitForTimeout(500);
    await roll.click();
    await expect(roll).not.toBeChecked();
  });
});

test("도어와 휠을 바꾸면 차에 나타난다", async ({ page }) => {
  await openFinishedCar(page);
  await openGroup(page, "외장");
  await expectCarToChange(page, () => page.getByRole("button", { name: "앞 왼쪽" }).click());
  await openGroup(page, "바퀴");
  await expectCarToChange(page, () => page.getByRole("radio", { name: "2번" }).click());
});

test("부품 보기에서 부품을 하나씩 고를 수 있다", async ({ page }) => {
  await openFinishedCar(page);
  await page.getByRole("button", { name: "부품 보기" }).click();
  await expect(page.getByRole("heading", { name: "부품 17가지" })).toBeVisible();
  await expectCarToChange(page, () =>
    page.getByRole("button", { name: "배터리", exact: true }).click(),
  );
  await expect(page.getByRole("heading", { name: "배터리" })).toBeVisible();
});

test("모델을 받지 못하면 안내가 나온다", async ({ page }) => {
  await page.route("**/*.glb", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("3D 차량을 불러오지 못했습니다")).toBeVisible();
});
