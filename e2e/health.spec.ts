import { expect, test } from "@playwright/test";

// No session: what Docker sees.
test.use({ storageState: { cookies: [], origins: [] } });

test("the health route answers without a session and shows only a status", async ({ request }) => {
  const response = await request.get("/health", { maxRedirects: 0 });

  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("a path that starts with the health route still needs a session", async ({ request }) => {
  const response = await request.get("/health/details", { maxRedirects: 0 });

  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toMatch(/\/login$/);
});
