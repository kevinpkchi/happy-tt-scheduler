import { describe, expect, it } from "vitest";
import {
  decryptPasswordForAdmin,
  encryptPasswordForAdmin,
  generateTournamentSlug,
  hashPassword,
  isOwnerAdminEmail,
  OWNER_ADMIN_EMAIL,
  sanitizeCustomSlug,
  signAdminToken,
  signEditToken,
  signOAuthStatePayload,
  signUserSessionToken,
  verifyAdminToken,
  verifyEditToken,
  verifyOAuthStatePayload,
  verifyPassword,
  verifyUserSessionToken,
} from "@/lib/auth";
import { noteHasContent, noteToPlainText, splitRichNoteIntoLines } from "@/lib/rich-note";
import { createDemoTournamentData } from "@/lib/demo-data";
import {
  buildGroupedRosterExportData,
  formatGroupedRosterLineText,
} from "@/lib/export-utils";
import {
  resolveTickerMessages,
  SystemSettingsSchema,
  TournamentConfigFileSchema,
  TournamentDataSchema,
} from "@/types/tournament";
import { getTaipeiDateKey, summarizeSiteAnalytics } from "@/lib/db";

describe("Short Slugs & Security Auth Utilities", () => {
  it("generates strictly 8-character lowercase English slugs with low collision rate", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const slug = generateTournamentSlug();
      expect(slug).toMatch(/^[a-z]{8}$/);
      seen.add(slug);
    }
    expect(seen.size).toBe(500);
  });

  it("sanitizes custom slugs safely", () => {
    expect(sanitizeCustomSlug("  Spring_2026!!  ")).toBe("spring_2026");
    expect(sanitizeCustomSlug("---hello world---")).toBe("hello-world");
    expect(sanitizeCustomSlug("")).toBe("");
  });

  it("hashes and verifies passwords with scrypt and timing-safe comparison", () => {
    const hash = hashPassword("happy2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("happy2026", hash)).toBe(true);
    expect(verifyPassword("wrongpass", hash)).toBe(false);
    expect(verifyPassword("happy2026", "invalid-hash")).toBe(false);
  });

  it("signs edit tokens bound to slug and password version, rejecting tampering", () => {
    const hash1 = hashPassword("secret1");
    const hash2 = hashPassword("secret2");
    const token = signEditToken("abcdefgh", hash1);

    expect(verifyEditToken(token, "abcdefgh", hash1)).toBe(true);
    expect(verifyEditToken(token, "otherabc", hash1)).toBe(false);
    // Rotating password immediately invalidates old token!
    expect(verifyEditToken(token, "abcdefgh", hash2)).toBe(false);
    // Tampering with signature invalidates token
    expect(verifyEditToken(`${token}x`, "abcdefgh", hash1)).toBe(false);
    expect(verifyEditToken(undefined, "abcdefgh", hash1)).toBe(false);
  });
});

describe("Rich Note & Schema Validation", () => {
  it("parses multi-line rich text notes preserving styling attributes", () => {
    const note = {
      spans: [
        { id: "1", text: "第43場\n19:30", bold: true, color: "#dc2626", fontSize: 16 },
        { id: "2", text: " 第2桌", italic: true, underline: true },
      ],
    };
    expect(noteHasContent(note)).toBe(true);
    expect(noteToPlainText(note)).toBe("第43場\n19:30 第2桌");
    const lines = splitRichNoteIntoLines(note);
    expect(lines).toHaveLength(2);
    expect(lines[0][0]).toMatchObject({ text: "第43場", bold: true, color: "#dc2626" });
    expect(lines[1]).toHaveLength(2);
    expect(noteHasContent({ spans: [{ id: "e", text: "   " }] })).toBe(false);
  });

  it("validates TournamentData and Config JSON schemas including new fields", () => {
    const demo = createDemoTournamentData();
    demo.settings.courtCount = 8;
    demo.roundRobinMatches[0].court = "2";
    demo.roundRobinMatches[0].matchStatus = "in_progress";
    demo.roundRobinMatches[0].gameScores = [
      { p1: 11, p2: 8 },
      { p1: 11, p2: 6 },
    ];

    expect(TournamentDataSchema.safeParse(demo).success).toBe(true);
    expect(
      TournamentConfigFileSchema.safeParse({
        app: "tt-scoreboard-pro",
        exportedAt: new Date().toISOString(),
        sourceSlug: "abcdefgh",
        data: demo,
      }).success
    ).toBe(true);

    // Rejects malformed config
    expect(
      TournamentConfigFileSchema.safeParse({
        app: "wrong-app",
        exportedAt: "now",
        data: {},
      }).success
    ).toBe(false);
  });

  it("encrypts and decrypts tournament passwords for Super-Admin vault and rejects tampering", () => {
    const enc = encryptPasswordForAdmin("clubPass!2026");
    expect(enc.startsWith("v1$")).toBe(true);
    expect(enc).not.toContain("clubPass");
    expect(decryptPasswordForAdmin(enc)).toBe("clubPass!2026");
    // Tampering with ciphertext or auth tag fails decryption
    expect(decryptPasswordForAdmin(`${enc}ff`)).toBeNull();
    expect(decryptPasswordForAdmin("invalid")).toBeNull();
  });

  it("signs and verifies Super-Admin tokens and validates SystemSettings bounds", () => {
    const token = signAdminToken("fp1234567890");
    expect(verifyAdminToken(token, "fp1234567890")).toBe(true);
    expect(verifyAdminToken(token, "otherfp12345")).toBe(false);
    expect(verifyAdminToken(`${token}a`, "fp1234567890")).toBe(false);

    expect(
      SystemSettingsSchema.safeParse({
        showHomeLivePreview: false,
        livePollIntervalSeconds: 45,
        enableAutoRefreshDefault: true,
        enablePublicCreation: true,
        enableOgBracketPreview: true,
        siteAnnouncement: "週五開打",
        tickerMessages: ["週五開打", "請準時報到"],
        tickerIntervalSeconds: 6,
      }).success
    ).toBe(true);

    // Rejects out-of-range polling interval (<5s or >300s) and ticker interval (<2s or >60s)
    expect(
      SystemSettingsSchema.safeParse({ livePollIntervalSeconds: 1 }).success
    ).toBe(false);
    expect(
      SystemSettingsSchema.safeParse({ livePollIntervalSeconds: 999 }).success
    ).toBe(false);
    expect(
      SystemSettingsSchema.safeParse({ tickerIntervalSeconds: 1 }).success
    ).toBe(false);
    expect(
      SystemSettingsSchema.safeParse({ tickerIntervalSeconds: 120 }).success
    ).toBe(false);

    // resolveTickerMessages prefers tickerMessages, falls back to legacy siteAnnouncement, or returns []
    expect(
      resolveTickerMessages({
        tickerMessages: [" 第一則 ", "第二則"],
        siteAnnouncement: "舊公告",
      })
    ).toEqual(["第一則", "第二則"]);
    expect(
      resolveTickerMessages({
        tickerMessages: [],
        siteAnnouncement: "舊公告相容",
      })
    ).toEqual(["舊公告相容"]);
    expect(
      resolveTickerMessages({
        tickerMessages: [],
        siteAnnouncement: "",
      })
    ).toEqual([]);
  });

  it("builds grouped roster export tables and LINE text accurately", () => {
    const demo = createDemoTournamentData();
    const { listRows, matrixRows, unassigned } = buildGroupedRosterExportData(demo);
    expect(unassigned).toHaveLength(0);
    expect(listRows).toHaveLength(12);
    expect(matrixRows).toHaveLength(3);
    expect(Object.keys(matrixRows[0])).toEqual(["順位", "甲組", "乙組", "丙組", "丁組"]);

    const lineText = formatGroupedRosterLineText(demo);
    expect(lineText).toContain(`【${demo.title} - 選手分組名單】`);
    expect(lineText).not.toContain("比賽日期：");
    expect(lineText).toContain("甲組");
    expect(lineText).toContain("劉士銘");

    const withDate = {
      ...demo,
      settings: { ...demo.settings, eventDate: "2026-12-25" },
    };
    expect(formatGroupedRosterLineText(withDate)).toContain("比賽日期：2026/12/25");
    expect(lineText).toContain("丁組");
  });

  it("signs & verifies Google SSO user sessions, OAuth PKCE state, and owner admin email check", () => {
    expect(isOwnerAdminEmail(OWNER_ADMIN_EMAIL)).toBe(true);
    expect(isOwnerAdminEmail("KEVINPKCHI@GMAIL.COM")).toBe(true);
    expect(isOwnerAdminEmail("other@gmail.com")).toBe(false);
    expect(isOwnerAdminEmail(null)).toBe(false);

    const userTok = signUserSessionToken({
      email: "Coach@Gmail.com",
      name: "王教練",
      picture: "https://example.com/p.png",
    });
    const verified = verifyUserSessionToken(userTok);
    expect(verified?.email).toBe("coach@gmail.com");
    expect(verified?.name).toBe("王教練");
    expect(verifyUserSessionToken(`${userTok}x`)).toBeNull();

    const stateTok = signOAuthStatePayload({
      state: "abc123",
      verifier: "ver456",
      next: "/admin",
    });
    const verifiedState = verifyOAuthStatePayload(stateTok);
    expect(verifiedState).toEqual({
      state: "abc123",
      verifier: "ver456",
      next: "/admin",
    });
    expect(verifyOAuthStatePayload(`${stateTok}bad`)).toBeNull();

    const parsedSettings = SystemSettingsSchema.safeParse({
      advancedUsers: [{ email: "Coach@Example.COM", note: "王教練" }],
      pinnedTournamentSlug: "yqbxogux",
    });
    expect(parsedSettings.success).toBe(true);
    if (parsedSettings.success) {
      expect(parsedSettings.data.advancedUsers[0].email).toBe("coach@example.com");
      expect(parsedSettings.data.pinnedTournamentSlug).toBe("yqbxogux");
    }
  });

  it("summarizes site traffic analytics (total visits, Taipei daily visits, and 5-min online users)", () => {
    const nowMs = Date.parse("2026-12-21T10:00:00.000Z"); // 2026-12-21 18:00 Asia/Taipei
    expect(getTaipeiDateKey(new Date(nowMs))).toBe("2026-12-21");

    const summary = summarizeSiteAnalytics(
      {
        totalVisits: 128,
        dailyVisits: {
          "2026-12-20": 40,
          "2026-12-21": 15,
        },
        activeSessions: {
          v_active_1: nowMs - 30_000, // 30s ago -> online
          v_active_2: nowMs - 4 * 60_000, // 4m ago -> online
          v_expired: nowMs - 6 * 60_000, // 6m ago -> offline
        },
        updatedAt: new Date(nowMs).toISOString(),
      },
      nowMs
    );

    expect(summary.totalVisits).toBe(128);
    expect(summary.todayVisits).toBe(15);
    expect(summary.onlineUsers).toBe(2);
    expect(summary.todayDate).toBe("2026-12-21");
  });
});
