import { expect, Page, test } from "@playwright/test";

async function qaSignIn(page: Page, email: string, name?: string) {
  const res = await page.request.post("/api/auth/qa-login", {
    data: { email, name },
  });
  expect(res.status()).toBe(200);
}

async function openCreateFormOnHome(page: Page) {
  await page.goto("/");
  const expandBtn = page.getByRole("button", { name: "展開建立新賽事表單" });
  if (await expandBtn.isVisible()) {
    await expandBtn.click();
  }
}

test.describe("Friday Night Ping Pong Club Scheduler — Pre-Release QA Suite", () => {
  test("1. Home page, dual UI style & dark/light switching, localization, PWA manifest/SW, and /guide daily changelog", async ({
    page,
    request,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // Verify PWA Manifest, Service Worker, Icons & Offline page
    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.short_name).toBe("快樂小周末");
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(4);

    const swRes = await request.get("/sw.js");
    expect(swRes.status()).toBe(200);
    expect(swRes.headers()["content-type"]).toContain("javascript");
    expect(swRes.headers()["cache-control"]).toContain("no-cache");

    const iconRes = await request.get("/icons/icon-192.png");
    expect(iconRes.status()).toBe(200);
    const iconBytes = await iconRes.body();
    expect(iconBytes.subarray(0, 4).toString("hex")).toBe("89504e47");

    const offlineRes = await request.get("/offline");
    expect(offlineRes.status()).toBe(200);

    const privacyRes = await request.get("/privacy");
    expect(privacyRes.status()).toBe(200);

    // Unauthenticated POST /api/tournaments must return 401
    const unauthCreateRes = await request.post("/api/tournaments", {
      data: { title: "未登入測試", password: "1234" },
    });
    expect(unauthCreateRes.status()).toBe(401);

    await page.goto("/");
    await expect(page.getByText("快樂小周末賽程助手").first()).toBeVisible();
    await expect(
      page.getByText("Friday Night Ping Pong Club Scheduler").first()
    ).toBeVisible();
    await expect(page.getByTestId("home-big-logo")).toBeVisible();
    await expect(page.getByTestId("home-login-card")).toBeVisible();
    await expect(page.getByTestId("google-sso-login-btn")).toBeVisible();
    await expect(page.getByText("LIVE PREVIEW")).toBeVisible();
    await expect(page.getByText(/Developed by K Chi/)).toBeVisible();

    // Test PWA install button opens the install guide modal cleanly
    await page.getByTestId("pwa-install-btn").click();
    await expect(page.getByRole("heading", { name: /安裝「快樂小周末」到手機/ })).toBeVisible();
    await page.getByRole("button", { name: "我知道了" }).click();
    await expect(page.getByRole("heading", { name: /安裝「快樂小周末」到手機/ })).toHaveCount(0);

    // Ensure non-Taiwanese phrases and removed homepage filler are absent
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("高清");
    expect(bodyText).not.toContain("富文本");
    expect(bodyText).not.toContain("防暴力破解管理者密碼鎖定");
    expect(bodyText).not.toContain("支援完整 Config 檔匯出還原");

    // Verify default Arena Dark Mode -> toggle to Washi Paper & Light Mode
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-ui-style", "arena");
    await expect(html).toHaveAttribute("data-mode", "dark");

    await page.getByRole("button", { name: "宣紙手札" }).click();
    await expect(html).toHaveAttribute("data-ui-style", "washi");

    await page.getByRole("button", { name: /切換至淺色模式|切換至深色模式/ }).click();
    const toggledMode = await html.getAttribute("data-mode");
    expect(["light", "dark"]).toContain(toggledMode);

    // Navigate to /guide and verify Features Catalog + Daily Changelog
    await page.getByRole("link", { name: /功能說明與日誌|功能說明與更新日誌/ }).first().click();
    await expect(page).toHaveURL(/\/guide$/);
    await expect(page.getByRole("heading", { name: /全站完整功能一覽/ })).toBeVisible();
    await expect(page.getByRole("heading", { name: /每日改動日誌/ })).toBeVisible();
    await expect(page.getByText("2026-12-20", { exact: true })).toBeVisible();
    await expect(page.getByText("2026-12-19", { exact: true })).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("2. Demo creation (8-letter English slug), lock/unlock, and anti-brute-force 429 lockout", async ({
    page,
  }) => {
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.getByLabel("比賽日期").fill("2026-12-25");
    await page.locator('input[type="password"]').fill("qa1234");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();

    await page.waitForURL(/\/t\/[a-z]{8}$/);
    const slug = page.url().split("/t/")[1];
    expect(slug).toMatch(/^[a-z]{8}$/);

    // Verify user-entered eventDate is persisted and editable in Settings
    await page.getByRole("tab", { name: "設定與安全" }).click();
    await expect(page.getByLabel("比賽日期")).toHaveValue("2026-12-25");
    await page.getByLabel("比賽日期").fill("2026-12-31");
    await expect(page.getByLabel("比賽日期")).toHaveValue("2026-12-31");

    // Lock editing mode -> confirm public viewer mode
    await page.getByRole("button", { name: /編輯中/ }).click();
    await expect(page.getByRole("button", { name: /解鎖編輯/ })).toBeVisible();

    // Attempt 5 wrong passwords -> verify anti-brute-force lockout triggers (429)
    await page.getByRole("button", { name: "解鎖編輯" }).click();
    const pwdInput = page.getByPlaceholder("請輸入密碼...");
    const submitUnlockBtn = page.locator("form button[type='submit']");
    for (let i = 0; i < 5; i++) {
      await pwdInput.fill(`wrong${i}`);
      const [authRes] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.url().includes(`/api/tournaments/${slug}/auth`) &&
            r.request().method() === "POST"
        ),
        submitUnlockBtn.click(),
      ]);
      if (i < 4) {
        expect(authRes.status()).toBe(401);
      } else {
        expect(authRes.status()).toBe(429);
      }
    }
    await expect(page.getByText(/剩餘解鎖倒數：/)).toBeVisible();
  });

  test("3. Interactive Bracket SVG editing, Undo/Redo, Double-Elimination & Multi-Tier brackets", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.locator('input[type="password"]').fill("qa1234");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);

    // Verify clean Bracket SVG: no "CHAMPIONSHIP KNOCKOUT BRACKET" kicker, Option B 3-step Podium Honor Board visible
    const bracketSvg = page.locator("svg:has([data-testid='bracket-podium-honor-board'])").first();
    await expect(bracketSvg).toBeVisible();
    await expect(bracketSvg).not.toContainText("CHAMPIONSHIP KNOCKOUT BRACKET");
    await expect(page.getByTestId("bracket-podium-honor-board")).toContainText("★ 冠軍 ★");
    await expect(page.getByTestId("bracket-podium-honor-board")).toContainText("劉士銘");

    // Click an individual interactive SVG match edit hitbox (✎) to verify zero occlusion
    const editNode = page.locator('svg g[data-export-hide="true"] g.cursor-pointer').first();
    await expect(editNode).toBeVisible();
    await editNode.click();

    await expect(page.getByRole("heading", { name: "編輯對戰結果與備註" })).toBeVisible();
    // Add one small-point game and apply
    await page.getByRole("button", { name: /加一局小分/ }).click();
    await page.getByRole("button", { name: "套用至賽況圖" }).click();
    await expect(page.getByRole("heading", { name: "編輯對戰結果與備註" })).toBeHidden();

    // Verify Undo & Redo buttons work smoothly
    const undoBtn = page.getByTitle(/復原上一步/);
    const redoBtn = page.getByTitle(/重做/);
    await expect(undoBtn).toBeEnabled();
    await undoBtn.click();
    await expect(redoBtn).toBeEnabled();
    await redoBtn.click();

    // Switch to Double-Elimination and verify Losers Bracket + Grand Final appear
    await page.getByLabel("淘汰賽制").selectOption("double-elimination");
    await expect(
      page.getByRole("heading", { name: /雙敗淘汰：敗部復活賽程與總決賽/ })
    ).toBeVisible();
    await expect(page.getByText(/總決賽（勝部冠軍 vs 敗部冠軍）/)).toBeVisible();

    // Add a custom multi-tier bracket (丙組決賽)
    await page.getByRole("button", { name: /新增分級決賽/ }).click();
    await page.getByRole("button", { name: "建立", exact: true }).click();
    await expect(page.getByRole("button", { name: /丙組決賽/ })).toBeVisible();

    // Verify exporting bracket PNG opens the in-app Image Share Modal (never navigates away)
    const bracketUrlBefore = page.url();
    await page.getByRole("button", { name: "匯出高解析度 PNG" }).click();
    await expect(page.getByTestId("image-share-modal")).toBeVisible();
    await expect(page.getByTestId("image-share-preview")).toBeVisible();
    expect(page.url()).toBe(bracketUrlBefore);
    await page.getByRole("button", { name: "關閉分享視窗" }).click();
    await expect(page.getByTestId("image-share-modal")).toHaveCount(0);

    expect(pageErrors).toEqual([]);
  });

  test("4. Roster LINE paste import, snake grouping, and Round-Robin small-point scoring", async ({
    page,
  }) => {
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await page.getByPlaceholder("例如：2026快樂小週末菁英賽").fill("QA 自動化循環測試賽");
    await page.locator('input[type="password"]').fill("qa1234");
    await page.getByRole("button", { name: "建立賽事並產生獨立網址" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);

    // Blank tournament opens directly on Roster tab
    await page.getByRole("button", { name: "LINE 接龍貼上匯入" }).click();
    await page
      .locator("textarea")
      .fill(
        "1. 王小明 1800\n2. 李大華 1700\n3. 張小美 1600\n4. 陳志強 1500\n5. 林阿忠 1450\n6. 黃小玉 1400\n7. 周杰倫 1350\n8. 蔡依林 1300"
      );
    await page.getByRole("button", { name: "確認匯入名單" }).click();
    await expect(page.getByRole("tab", { name: "選手與分組 (8)" })).toBeVisible();

    // Snake balance distribution across groups (8 players across 4 groups = 2 per group)
    await page.getByRole("button", { name: "種子／積分蛇形平衡分組" }).click();

    // Verify new Export Grouped Roster buttons (Excel, PNG, LINE text) work cleanly
    await expect(page.getByRole("button", { name: "匯出分組名單 Excel" })).toBeVisible();
    await expect(page.getByRole("button", { name: "匯出分組圖 PNG" })).toBeVisible();
    await expect(page.getByRole("button", { name: "複製 LINE 分組名單" })).toBeVisible();
    const [xlsxDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "匯出分組名單 Excel" }).click(),
    ]);
    expect(xlsxDownload.suggestedFilename()).toContain("選手分組名單.xlsx");

    // Clicking 匯出分組圖 PNG opens the in-app Image Share Modal with preview & download button
    const rosterUrlBefore = page.url();
    await page.getByRole("button", { name: "匯出分組圖 PNG" }).click();
    await expect(page.getByTestId("image-share-modal")).toBeVisible();
    await expect(page.getByTestId("image-share-preview")).toBeVisible();
    expect(page.url()).toBe(rosterUrlBefore);
    const [pngDownload] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("image-share-download-btn").click(),
    ]);
    expect(pngDownload.suggestedFilename()).toContain("選手分組名單.png");
    await page.getByRole("button", { name: "關閉分享視窗" }).click();
    await expect(page.getByTestId("image-share-modal")).toHaveCount(0);

    // Switch to Round-Robin tab and enter a match score with per-game small points
    await page.getByRole("tab", { name: /分組循環賽/ }).click();
    const firstScoreCell = page.locator("td.cursor-pointer").first();
    await expect(firstScoreCell).toBeVisible();
    await firstScoreCell.click();

    await expect(page.getByRole("heading", { name: "輸入循環賽比分與備註" })).toBeVisible();
    await page.getByRole("button", { name: /新增一局/ }).click();
    await page.getByRole("button", { name: /新增一局/ }).click();
    await page.getByRole("button", { name: /新增一局/ }).click();
    await page.getByRole("button", { name: "儲存比分與備註" }).click();

    // Verify auto-tallied 3:0 and 小分率 appear in standings
    await expect(page.getByText("3:0").first()).toBeVisible();
    await expect(page.getByText(/小分率/).first()).toBeVisible();

    // Verify unfinished tournament shows 「進行中」 on homepage list
    const blankSlug = page.url().split("/t/")[1];
    await page.goto("/");
    await expect(page.getByTestId(`tournament-status-${blankSlug}`)).toHaveText("進行中");
  });

  test("5. QR Poster Modal, Player Highlight Search, Court Dispatch Board & Mobile Quick Score", async ({
    page,
  }) => {
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.locator('input[type="password"]').fill("qa1234");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);

    // QR Code Poster modal renders real data URL QR image
    await page.getByRole("button", { name: /QR 海報/ }).click();
    const qrImg = page.getByAltText("賽事 QR Code");
    await expect(qrImg).toBeVisible();
    await expect(qrImg).toHaveAttribute("src", /^data:image\/png;base64,/);
    await page.locator('button:has(svg.lucide-x)').click();

    // Player highlight search ("找選手高亮")
    await page.getByLabel("選擇要高亮標示的選手").selectOption({ label: "劉士銘" });
    await expect(page.getByText(/甲組 · .*甲冠/)).toBeVisible();

    // Detailed Results tab: verify 1st-to-last ranking & per-player W/L records
    await page.getByRole("tab", { name: "詳細成績" }).click();
    await expect(page.getByTestId("detailed-results-panel")).toBeVisible();
    await expect(page.getByTestId("detailed-completion-badge")).toHaveText("比賽已完成");
    await expect(page.getByTestId("detailed-rank-row-1")).toContainText("劉士銘");
    await expect(page.getByTestId("detailed-rank-row-1")).toContainText("冠軍");
    await expect(page.getByTestId("detailed-rank-row-1")).toContainText("5 勝");
    await expect(page.getByTestId("detailed-rank-row-1")).toContainText("0 敗");
    await expect(page.getByTestId("detailed-rank-row-2")).toContainText("賴竑亦");
    await expect(page.getByTestId("detailed-rank-row-12")).toBeVisible();

    // Court Dispatch Board: assign a bracket/RR match to Table 1
    await page.getByRole("tab", { name: "球桌叫號看板" }).click();
    await expect(page.getByRole("heading", { name: "球桌調度與即時叫號看板" })).toBeVisible();
    const dispatchSelect = page.getByLabel("指派桌號開打").first();
    if (await dispatchSelect.isVisible()) {
      await dispatchSelect.selectOption("play:1");
      await expect(page.getByText("比賽進行中").first()).toBeVisible();
    }

    // Mobile Quick Score Panel: atomic single-match PATCH
    await page.getByRole("tab", { name: "手機快速記分" }).click();
    await expect(page.getByRole("heading", { name: "手機裁判快速記分模式" })).toBeVisible();
    await page.getByLabel("僅顯示未完賽").uncheck();
    const scorePresetBtn = page.getByRole("button", { name: "3 : 1" }).first();
    await expect(scorePresetBtn).toBeVisible();
    await scorePresetBtn.click();
    await expect(page.getByText(/已同步：/)).toBeVisible();
  });

  test("6. API Contracts: CDN /live cache header, 409 conflict guard, Config restore & OG PNGs", async ({
    page,
    request,
  }) => {
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    // Create demo via UI so page context carries authenticated cookie
    await openCreateFormOnHome(page);
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.locator('input[type="password"]').fill("qa1234");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);
    const slug = page.url().split("/t/")[1];

    // 1. CDN /live endpoint check
    const liveRes = await request.get(`/api/tournaments/${slug}/live`);
    expect(liveRes.status()).toBe(200);
    expect(liveRes.headers()["cdn-cache-control"]).toContain("s-maxage=15");
    const liveBody = await liveRes.json();
    expect(liveBody.slug).toBe(slug);

    // 2. Optimistic lock 409 conflict check using page's authenticated session
    const conflictStatus = await page.evaluate(
      async ({ s, d }) => {
        const res = await fetch(`/api/tournaments/${s}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            baseUpdatedAt: "2020-01-01T00:00:00.000Z",
            data: d,
          }),
        });
        return res.status;
      },
      { s: slug, d: liveBody.data }
    );
    expect(conflictStatus).toBe(409);

    // 3. Config restore rejects invalid payload (400) and accepts valid payload (200)
    const badConfigStatus = await page.evaluate(async (s) => {
      const res = await fetch(`/api/tournaments/${s}/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ app: "invalid", data: {} }),
      });
      return res.status;
    }, slug);
    expect(badConfigStatus).toBe(400);

    const goodConfigStatus = await page.evaluate(
      async ({ s, d }) => {
        const res = await fetch(`/api/tournaments/${s}/config`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            app: "tt-scoreboard-pro",
            exportedAt: new Date().toISOString(),
            data: d,
          }),
        });
        return res.status;
      },
      { s: slug, d: liveBody.data }
    );
    expect(goodConfigStatus).toBe(200);

    // 4. Dynamic OG PNG endpoints (/api/og & /api/tournaments/[slug]/og) return valid PNG bytes
    for (const ogPath of ["/api/og", `/api/tournaments/${slug}/og`]) {
      const ogRes = await request.get(ogPath);
      expect(ogRes.status()).toBe(200);
      expect(ogRes.headers()["content-type"]).toContain("image/png");
      const buf = await ogRes.body();
      expect(buf.length).toBeGreaterThan(20_000);
      // PNG magic bytes: 89 50 4E 47
      expect(buf[0]).toBe(0x89);
      expect(buf[1]).toBe(0x50);
      expect(buf[2]).toBe(0x4e);
      expect(buf[3]).toBe(0x47);
    }
  });

  test("7. Owner-Only Admin (/admin): kevinpkchi@gmail.com Google SSO guard, Advanced Users whitelist, Sessions & Ticker", async ({
    page,
    request,
  }) => {
    // 1. Unauthenticated /api/admin/sessions & /api/admin/users MUST return 401
    expect((await request.get("/api/admin/sessions")).status()).toBe(401);
    expect((await request.get("/api/admin/users")).status()).toBe(401);

    // 2. Non-owner regular user MUST be blocked from /admin (403) and creating tournaments (403)
    await qaSignIn(page, "regular@example.com", "一般球友");
    await page.goto("/");
    await expect(page.getByTestId("home-authenticated-portal")).toBeVisible();
    await expect(page.getByTestId("user-role-badge")).toHaveText("一般球友");
    await expect(page.getByTestId("standard-user-notice")).toBeVisible();
    const regularCreateRes = await page.request.post("/api/tournaments", {
      data: { title: "無權限測試賽", password: "1234" },
    });
    expect(regularCreateRes.status()).toBe(403);

    await page.goto("/admin");
    await expect(page.getByTestId("admin-forbidden-notice")).toBeVisible();
    expect((await page.request.get("/api/admin/users")).status()).toBe(403);

    // 3. Sign in as exclusive owner admin (kevinpkchi@gmail.com)
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.getByPlaceholder("2026快樂小週末菁英賽成績").fill("後台管理實測賽");
    await page.locator('input[type="password"]').fill("club9876");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);
    const createdSlug = page.url().split("/t/")[1];
    await page.getByRole("button", { name: /編輯中/ }).click();

    // 4. Open /admin -> default tab is Advanced Users Whitelist -> add coach@example.com
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "進階使用者白名單管理" })).toBeVisible();
    await expect(page.getByText("kevinpkchi@gmail.com").first()).toBeVisible();

    await page.getByLabel("進階使用者 Email").fill("coach@example.com");
    await page.getByLabel("進階使用者備註").fill("王教練");
    await page.getByRole("button", { name: "授權加入" }).click();
    await expect(page.getByTestId("advanced-user-row-coach@example.com")).toBeVisible();

    // 5. Sign in as approved advanced user coach@example.com -> verify advanced access on Home & Tournament page
    await qaSignIn(page, "coach@example.com", "王教練");
    await page.goto("/");
    await expect(page.getByTestId("user-role-badge")).toHaveText("進階使用者");
    await expect(page.getByTestId(`home-tournament-card-${createdSlug}`)).toBeVisible();
    await expect(page.getByTestId(`tournament-status-${createdSlug}`)).toHaveText("已完成");
    await expect(page.getByTestId(`home-tournament-card-${createdSlug}`)).toContainText("冠軍：劉士銘");

    // Advanced users CAN pin & archive, CANNOT see Delete button, and API delete MUST return 403!
    await expect(page.getByTestId(`pin-btn-${createdSlug}`)).toBeVisible();
    await expect(page.getByTestId(`archive-btn-${createdSlug}`)).toBeVisible();
    await expect(page.getByTestId(`delete-btn-${createdSlug}`)).toHaveCount(0);
    const advDeleteRes = await page.request.post(`/api/tournaments/${createdSlug}/manage`, {
      data: { action: "delete" },
    });
    expect(advDeleteRes.status()).toBe(403);

    // Pin tournament to homepage -> verify pinned showcase is visible publicly (clean header without 置頂分享賽況 / 已完成 badges)
    await page.getByTestId(`pin-btn-${createdSlug}`).click();
    await expect(page.getByTestId(`tournament-pinned-badge-${createdSlug}`)).toBeVisible();
    await expect(page.getByTestId("home-pinned-tournament-card")).toBeVisible();
    await expect(page.getByTestId("home-pinned-tournament-card")).toContainText("後台管理實測賽");
    await expect(page.getByTestId("home-pinned-tournament-card")).not.toContainText("置頂分享賽況");
    await expect(page.getByTestId("home-pinned-tournament-card")).not.toContainText("已完成");

    // Archive tournament -> moves into "已封存的比賽清單" & automatically unpins
    await page.getByTestId(`archive-btn-${createdSlug}`).click();
    await expect(page.getByTestId(`archived-tournament-card-${createdSlug}`)).toBeVisible();
    await expect(page.getByTestId("home-pinned-tournament-card")).toHaveCount(0);

    // Test "從過往賽事沿用" (including archived tournaments!) inside CreateTournamentForm
    const expandCreate = page.getByRole("button", { name: "展開建立新賽事表單" });
    if (await expandCreate.isVisible()) {
      await expandCreate.click();
    }
    await page.getByRole("tab", { name: "沿用過往 / Config" }).click();
    await expect(page.getByTestId("reuse-source-past-btn")).toBeVisible();
    await page.getByLabel("選擇要沿用的過往賽事").selectOption(createdSlug);
    await page.getByPlaceholder("例如：2026快樂小週末菁英賽").fill("從過往沿用新一屆");
    await page.locator('input[type="password"]').fill("reuse99");
    await page.getByRole("button", { name: "從過往賽事建立獨立賽事網址" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);
    await expect(page.getByRole("tab", { name: "選手與分組 (12)" })).toBeVisible();

    // Return home & unarchive createdSlug, then open edit as advanced user
    await page.goto("/");
    await page.getByTestId(`unarchive-btn-${createdSlug}`).click();
    await expect(page.getByTestId(`home-tournament-card-${createdSlug}`)).toBeVisible();
    await page
      .getByTestId(`home-tournament-card-${createdSlug}`)
      .getByRole("button", { name: "進入編輯" })
      .click();
    await page.waitForURL(new RegExp(`/t/${createdSlug}$`));
    await expect(page.getByRole("button", { name: /編輯中/ })).toBeVisible();
    await expect(page.getByRole("button", { name: "匯出高解析度 PNG" })).toBeVisible();

    // Even approved advanced users CANNOT enter /admin or /api/admin/analytics (only kevinpkchi@gmail.com!)
    await page.goto("/admin");
    await expect(page.getByTestId("admin-forbidden-notice")).toBeVisible();
    expect((await page.request.get("/api/admin/analytics")).status()).toBe(403);

    // 6. Switch back to owner kevinpkchi@gmail.com -> verify Traffic Analytics Dashboard + remove coach@example.com
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await page.goto("/admin");
    await expect(page.getByTestId("admin-traffic-stats")).toBeVisible();
    await expect(page.getByTestId("admin-online-users")).not.toHaveText("—");
    await expect(page.getByTestId("admin-today-visits")).not.toHaveText("—");
    await expect(page.getByTestId("admin-total-visits")).not.toHaveText("—");
    expect(Number((await page.getByTestId("admin-total-visits").innerText()).replace(/,/g, ""))).toBeGreaterThanOrEqual(1);
    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByTestId("advanced-user-row-coach@example.com")
      .getByRole("button", { name: "移除權限" })
      .click();
    await expect(page.getByTestId("advanced-user-row-coach@example.com")).toHaveCount(0);

    // 7. Verify created session in Sessions tab (reveal password)
    await page.getByRole("tab", { name: /全部賽事 Session/ }).click();
    await expect(page.getByRole("heading", { name: "全部賽事 Session 管理清單" })).toBeVisible();
    const targetRow = page.locator("tr", { hasText: createdSlug });
    await expect(targetRow).toBeVisible();
    await expect(targetRow).toContainText("後台管理實測賽");
    await targetRow.getByRole("button", { name: "顯示密碼" }).click();
    await expect(page.getByTestId(`pwd-value-${createdSlug}`)).toHaveText("club9876");

    // 8. Test system feature switches & top rotating ticker list management (add, reorder, interval)
    await page.getByRole("tab", { name: "系統功能開關與查詢頻率" }).click();
    await page.getByText("首頁顯示「LIVE PREVIEW」範例賽程預覽圖").click();
    await page.getByLabel("向後端查詢頻率（秒）").fill("45");

    const clearTickerBtn = page.getByRole("button", { name: "清空全部跑馬燈文字" });
    if (await clearTickerBtn.isVisible()) {
      await clearTickerBtn.click();
    }
    await page.getByLabel("新增跑馬燈公告文字").fill("跑馬燈第一則：週五 19:30 開打");
    await page.getByRole("button", { name: "新增至清單" }).click();
    await page.getByLabel("新增跑馬燈公告文字").fill("跑馬燈第二則：冠軍獎品加碼");
    await page.getByRole("button", { name: "新增至清單" }).click();
    await page.getByRole("button", { name: "將第 2 則上移" }).click();
    await expect(page.getByLabel("第 1 則跑馬燈文字")).toHaveValue("跑馬燈第二則：冠軍獎品加碼");
    await expect(page.getByLabel("第 2 則跑馬燈文字")).toHaveValue("跑馬燈第一則：週五 19:30 開打");
    await page.getByLabel("跑馬燈翻頁秒數").fill("2");

    await page.getByRole("button", { name: "儲存系統功能設定" }).click();
    await expect(page.getByText(/已儲存並即時生效/)).toBeVisible();

    await page.goto("/");
    await expect(page.getByText("LIVE PREVIEW")).toHaveCount(0);
    await expect(page.getByTestId("announcement-ticker-bar")).toBeVisible();
    await expect(page.getByTestId("ticker-active-message")).toHaveText(
      "跑馬燈第二則：冠軍獎品加碼"
    );
    await expect(page.getByTestId("ticker-page-indicator")).toHaveText("1/2");
    await expect(page.getByTestId("ticker-active-message")).toHaveText(
      "跑馬燈第一則：週五 19:30 開打",
      { timeout: 6000 }
    );
    await expect(page.getByTestId("ticker-page-indicator")).toHaveText("2/2");

    // Restore Home Live Preview to ON & delete the test session
    await page.goto("/admin");
    await page.getByRole("tab", { name: "系統功能開關與查詢頻率" }).click();
    await page.getByText("首頁顯示「LIVE PREVIEW」範例賽程預覽圖").click();
    await page.getByRole("button", { name: "儲存系統功能設定" }).click();
    await expect(page.getByText(/已儲存並即時生效/)).toBeVisible();

    await page.getByRole("tab", { name: /全部賽事 Session/ }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator("tr", { hasText: createdSlug }).getByRole("button", { name: "刪除" }).click();
    await expect(page.locator("tr", { hasText: createdSlug })).toHaveCount(0);
    const deletedCheck = await request.get(`/api/tournaments/${createdSlug}`);
    expect(deletedCheck.status()).toBe(404);
  });

  test("8. Mobile Viewport (375x812) Layout & Button Text Anti-Compression Audit", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });

    const assertNoSquishedButtonsOrOverflow = async (label: string) => {
      const report = await page.evaluate(() => {
        const docOverflow =
          document.documentElement.scrollWidth - window.innerWidth;
        const issues: string[] = [];
        const buttons = Array.from(
          document.querySelectorAll("button, header a")
        ) as HTMLElement[];

        for (const el of buttons) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          const style = window.getComputedStyle(el);
          if (style.visibility === "hidden" || style.display === "none") continue;
          const text = (el.innerText || "").trim();
          if (!text) continue; // icon-only buttons

          // Ensure button text is not horizontally clipped/squished or vertically crushed
          if (el.scrollWidth > el.clientWidth + 4) {
            issues.push(
              `CLIPPED_X("${text.slice(0, 20)}"): scrollW=${el.scrollWidth} > clientW=${el.clientWidth}`
            );
          }
          if (rect.height > 72) {
            issues.push(
              `WRAPPED_TALL("${text.slice(0, 20)}"): h=${Math.round(rect.height)} w=${Math.round(rect.width)}`
            );
          }
          if (rect.width < 24 || rect.height < 24) {
            issues.push(
              `TOO_SMALL("${text.slice(0, 20)}"): ${Math.round(rect.width)}x${Math.round(rect.height)}`
            );
          }
        }
        return { docOverflow, issues };
      });

      expect(
        report.docOverflow,
        `[${label}] horizontal page overflow detected (${report.docOverflow}px)`
      ).toBeLessThanOrEqual(2);
      expect(
        report.issues,
        `[${label}] squished/clipped buttons: ${report.issues.join("; ")}`
      ).toEqual([]);
    };

    // 1. Audit Home Page on 375px phone
    await page.goto("/");
    await expect(page.getByText("快樂小周末賽程助手").first()).toBeVisible();
    await assertNoSquishedButtonsOrOverflow("Home");

    // 1b. Simulate iPhone Dynamic Island (59px top safe-area inset) on initial load AND after scrolling
    const islandCheck = await page.evaluate(() => {
      document.documentElement.style.setProperty("--safe-top", "59px");
      const shield = document.querySelector('[data-testid="safe-area-top-shield"]');
      const header = document.querySelector("header");
      const shieldH = shield ? shield.getBoundingClientRect().height : 0;
      const headerTopBefore = header ? header.getBoundingClientRect().top : 0;
      window.scrollTo(0, 350);
      const headerTopAfter = header ? header.getBoundingClientRect().top : 0;
      window.scrollTo(0, 0);
      document.documentElement.style.removeProperty("--safe-top");
      return { shieldH, headerTopBefore, headerTopAfter };
    });
    expect(islandCheck.shieldH).toBeGreaterThanOrEqual(58);
    expect(islandCheck.headerTopBefore).toBeGreaterThanOrEqual(58);
    expect(islandCheck.headerTopAfter).toBeGreaterThanOrEqual(58);

    // 2. Audit /guide on 375px phone
    await page.goto("/guide");
    await expect(page.getByRole("heading", { name: /全站完整功能一覽/ })).toBeVisible();
    await assertNoSquishedButtonsOrOverflow("Guide");

    // 3. Sign in as owner admin and audit authenticated Home + every workspace tab on 375px phone
    await qaSignIn(page, "kevinpkchi@gmail.com", "K Chi");
    await openCreateFormOnHome(page);
    await assertNoSquishedButtonsOrOverflow("Home-SignedIn");
    await page.getByRole("tab", { name: "一鍵體驗範例" }).click();
    await page.getByPlaceholder("2026快樂小週末菁英賽成績").fill("手機排版實測賽");
    await page.locator('input[type="password"]').fill("mob1234");
    await page.getByRole("button", { name: "建立範例賽事並立即體驗" }).click();
    await page.waitForURL(/\/t\/[a-z]{8}$/);
    await assertNoSquishedButtonsOrOverflow("Workspace-Bracket");

    await page.getByRole("tab", { name: "詳細成績" }).click();
    await expect(page.getByTestId("detailed-results-panel")).toBeVisible();
    await assertNoSquishedButtonsOrOverflow("Workspace-Results");

    await page.getByRole("tab", { name: /選手與分組/ }).click();
    await assertNoSquishedButtonsOrOverflow("Workspace-Roster");

    await page.getByRole("tab", { name: /分組循環/ }).click();
    await assertNoSquishedButtonsOrOverflow("Workspace-RoundRobin");

    await page.getByRole("tab", { name: /球桌叫號看板/ }).click();
    await assertNoSquishedButtonsOrOverflow("Workspace-Dispatch");

    await page.getByRole("tab", { name: /手機快速記分/ }).click();
    await assertNoSquishedButtonsOrOverflow("Workspace-QuickScore");

    // 4. Audit /admin (Users, Sessions mobile cards, Settings) on 375px phone
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "進階使用者白名單管理" })).toBeVisible();
    await assertNoSquishedButtonsOrOverflow("Admin-Users");

    await page.getByRole("tab", { name: /全部賽事 Session/ }).click();
    await expect(page.getByRole("heading", { name: "全部賽事 Session 管理清單" })).toBeVisible();
    await assertNoSquishedButtonsOrOverflow("Admin-Sessions");

    await page.getByRole("tab", { name: "系統功能開關與查詢頻率" }).click();
    await assertNoSquishedButtonsOrOverflow("Admin-Settings");
  });
});
