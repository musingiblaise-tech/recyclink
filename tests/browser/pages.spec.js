import { expect, test } from '@playwright/test';

// React logs this in development; it is not an application fault.
const NOISE = [/Download the React DevTools/i, /favicon/i];

const collect = (page) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const text = m.text();
    if (NOISE.some((re) => re.test(text))) return;
    problems.push(`console: ${text}`);
  });
  return problems;
};

test('home page renders without a runtime error', async ({ page }) => {
  const problems = collect(page);
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('#root')).toBeVisible();
  const text = await page.locator('#root').innerText();
  expect(text.length).toBeGreaterThan(200);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('marketplace renders listings or a clear empty state', async ({ page }) => {
  const problems = collect(page);
  await page.goto('/marketplace', { waitUntil: 'networkidle' });
  await expect(page.locator('#root')).toBeVisible();
  const text = await page.locator('#root').innerText();
  expect(text.length).toBeGreaterThan(200);
  expect(problems, problems.join('\n')).toEqual([]);
});

test('sign in shows a password field with a working eye', async ({ page }) => {
  await page.goto('/signin', { waitUntil: 'networkidle' });
  const password = page.locator('input[type="password"]').first();
  await expect(password).toBeVisible();
  await password.fill('example-password');
  const toggle = page.getByRole('button', { name: /show password/i }).first();
  await toggle.click();
  const revealed = page.locator('input[type="text"]').first();
  await expect(revealed).toHaveValue('example-password');
  await page.getByRole('button', { name: /hide password/i }).first().click();
  await expect(page.locator('input[type="password"]').first()).toHaveValue('example-password');
});

test('an unknown route explains itself instead of going blank', async ({ page }) => {
  const problems = collect(page);
  const response = await page.goto('/this-page-does-not-exist', { waitUntil: 'networkidle' });
  expect(response?.status()).toBeLessThan(500);
  const text = await page.locator('#root').innerText();
  expect(text.trim().length).toBeGreaterThan(20);
  expect(problems, problems.join('\n')).toEqual([]);
});
