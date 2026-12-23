import { expect, test } from "@playwright/test";

test("차량을 불러오고 오프닝이 끝나면 조작할 수 있다", async ({ page }) => {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("console", (message) => {
    if (message.text().includes("[모델링 규칙]")) problems.push(message.text());
  });

  await page.goto("/");
  await expect(page.locator("canvas")).toBeVisible();
  const replay = page.getByRole("button", { name: "점등 다시 보기" });
  await expect(replay).toBeEnabled();

  await replay.click();
  await expect(replay).toBeDisabled();
  await expect(replay).toBeEnabled();
  expect(problems).toEqual([]);
});

test("드래그와 화살표 키로 차량이 돌아간다", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "점등 다시 보기" })).toBeEnabled();

  const viewer = page.getByRole("application");
  const before = await viewer.screenshot();
  await viewer.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => before.equals(await viewer.screenshot())).toBe(false);

  const afterKey = await viewer.screenshot();
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  await page.mouse.down();
  await page.mouse.move(width / 2 + 120, height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => afterKey.equals(await viewer.screenshot())).toBe(false);
});

test("모델을 받지 못하면 안내가 나온다", async ({ page }) => {
  await page.route("**/*.glb", (route) => route.abort());
  await page.goto("/");
  await expect(page.getByText("3D 차량을 불러오지 못했습니다")).toBeVisible();
});
