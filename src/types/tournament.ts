import { z } from "zod";

export const RichTextSpanSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  fontSize: z.number().min(8).max(36).optional(),
  color: z.string().max(32).optional(),
});

export const RichNoteSchema = z.object({
  spans: z.array(RichTextSpanSchema),
});

export const ParticipantSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  partnerName: z.string().max(80).optional(),
  rating: z.number().min(0).max(99999).optional(),
  club: z.string().max(80).optional(),
  seed: z.number().int().min(1).max(128).optional(),
  locked: z.boolean().optional(),
});

export const GroupSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(40),
  participantIds: z.array(z.string()),
  manualOrder: z.array(z.string()).optional(),
});

export const GameScoreSchema = z.object({
  p1: z.number().int().min(0).max(99),
  p2: z.number().int().min(0).max(99),
});

export const MatchStatusSchema = z.enum([
  "pending",
  "on_deck",
  "in_progress",
  "completed",
]);

export const RoundRobinMatchSchema = z.object({
  id: z.string().min(1),
  groupId: z.string().min(1),
  p1Id: z.string().min(1),
  p2Id: z.string().min(1),
  score1: z.number().int().min(0).max(99).nullable(),
  score2: z.number().int().min(0).max(99).nullable(),
  winnerId: z.string().nullable(),
  gameScores: z.array(GameScoreSchema).max(11).optional(),
  court: z.string().max(24).optional(),
  matchStatus: MatchStatusSchema.optional(),
  note: RichNoteSchema.optional(),
});

export const BracketSlotSchema = z.object({
  participantId: z.string().nullable(),
  label: z.string().max(40).optional(),
  customName: z.string().max(120).optional(),
  isBye: z.boolean().optional(),
});

export const BracketMatchSchema = z.object({
  id: z.string().min(1),
  round: z.number().int().min(0).max(12),
  position: z.number().int().min(0).max(64),
  slot1: BracketSlotSchema,
  slot2: BracketSlotSchema,
  score1: z.number().int().min(0).max(99).nullable(),
  score2: z.number().int().min(0).max(99).nullable(),
  winnerSlot: z.union([z.literal(1), z.literal(2)]).nullable(),
  gameScores: z.array(GameScoreSchema).max(11).optional(),
  court: z.string().max(24).optional(),
  matchStatus: MatchStatusSchema.optional(),
  note: RichNoteSchema.optional(),
  isThirdPlaceMatch: z.boolean().optional(),
  bracketSide: z.enum(["winners", "losers", "grand-final"]).optional(),
});

export const BracketSizeSchema = z.union([
  z.literal(4),
  z.literal(8),
  z.literal(16),
  z.literal(32),
  z.literal(64),
]);

export const BracketFormatSchema = z.enum([
  "single-elimination",
  "double-elimination",
]);

export const BracketConfigSchema = z.object({
  id: z.string().min(1),
  title: z.string().max(100),
  size: BracketSizeSchema,
  format: BracketFormatSchema.optional(),
  rankStart: z.number().int().min(1).max(32).optional(),
  rankCount: z.number().int().min(1).max(16).optional(),
  matches: z.array(BracketMatchSchema),
  thirdPlaceMatch: BracketMatchSchema.nullable().optional(),
  hasThirdPlacePlayoff: z.boolean(),
  losersMatches: z.array(BracketMatchSchema).optional(),
  grandFinalMatch: BracketMatchSchema.nullable().optional(),
});

export const ThemeIdSchema = z.enum([
  "arena-crimson",
  "arena-light",
  "washi-pine",
  "clean-light",
  "soft-rose",
  "tt-classic",
  "emerald-court",
  "midnight-pro",
]);

export const BracketLayoutSchema = z.enum(["bottom-up", "left-right"]);

export const TournamentDisplaySettingsSchema = z.object({
  theme: ThemeIdSchema,
  layout: BracketLayoutSchema,
  subtitle: z.string().max(160),
  watermark: z.string().max(120),
  showRankingsBox: z.boolean(),
  showGroupLabels: z.boolean(),
  showScores: z.boolean(),
});

export const TournamentSettingsSchema = z.object({
  mode: z.enum(["singles", "doubles"]),
  enableGroupStage: z.boolean(),
  enableConsolationBracket: z.boolean(),
  advancePerGroup: z.number().int().min(1).max(8),
  bestOf: z.union([z.literal(3), z.literal(5), z.literal(7)]),
  groupNamingStyle: z.enum(["chinese", "alpha", "custom"]),
  courtCount: z.number().int().min(1).max(24).optional(),
  eventDate: z.string().max(40).optional(),
});

export const TournamentDataSchema = z.object({
  schemaVersion: z.literal(1),
  title: z.string().min(1).max(120),
  archived: z.boolean().optional(),
  settings: TournamentSettingsSchema,
  display: TournamentDisplaySettingsSchema,
  participants: z.array(ParticipantSchema).max(128),
  groups: z.array(GroupSchema).max(32),
  roundRobinMatches: z.array(RoundRobinMatchSchema).max(2000),
  brackets: z.object({
    main: BracketConfigSchema,
    consolation: BracketConfigSchema.nullable().optional(),
    extra: z.array(BracketConfigSchema).max(8).optional(),
  }),
});

export const TournamentConfigFileSchema = z.object({
  app: z.literal("tt-scoreboard-pro"),
  exportedAt: z.string(),
  sourceSlug: z.string().optional(),
  data: TournamentDataSchema,
});

export const DEFAULT_TICKER_MESSAGES: string[] = [
  "歡迎使用快樂小周末賽程助手 — Friday Night Ping Pong Club Scheduler",
  "支援名單匯入、分組循環賽自動排名，與高解析度淘汰賽況圖一鍵匯出",
];

export const AdvancedUserEntrySchema = z.object({
  email: z.string().trim().toLowerCase().email("請輸入有效的電子郵件格式"),
  note: z.string().trim().max(80).default(""),
  addedAt: z.string().default(""),
});

export type AdvancedUserEntry = z.infer<typeof AdvancedUserEntrySchema>;

export const SystemSettingsSchema = z.object({
  showHomeLivePreview: z.boolean().default(true),
  livePollIntervalSeconds: z.number().int().min(5).max(300).default(20),
  enableAutoRefreshDefault: z.boolean().default(true),
  enablePublicCreation: z.boolean().default(true),
  enableOgBracketPreview: z.boolean().default(true),
  siteAnnouncement: z.string().max(240).default(""),
  tickerMessages: z
    .array(z.string().trim().min(1).max(240))
    .max(30)
    .default(DEFAULT_TICKER_MESSAGES),
  tickerIntervalSeconds: z.number().int().min(2).max(60).default(5),
  advancedUsers: z.array(AdvancedUserEntrySchema).max(200).default([]),
  pinnedTournamentSlug: z.string().max(64).nullable().default(null),
});

export type SystemSettings = z.infer<typeof SystemSettingsSchema>;

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  showHomeLivePreview: true,
  livePollIntervalSeconds: 20,
  enableAutoRefreshDefault: true,
  enablePublicCreation: true,
  enableOgBracketPreview: true,
  siteAnnouncement: "",
  tickerMessages: [...DEFAULT_TICKER_MESSAGES],
  tickerIntervalSeconds: 5,
  advancedUsers: [],
  pinnedTournamentSlug: null,
};

export function resolveTickerMessages(
  settings: Pick<SystemSettings, "tickerMessages" | "siteAnnouncement">
): string[] {
  const cleaned = (settings.tickerMessages ?? [])
    .map((m) => m.trim())
    .filter((m) => m.length > 0);
  if (cleaned.length > 0) return cleaned;
  const legacy = (settings.siteAnnouncement ?? "").trim();
  return legacy ? [legacy] : [];
}

export type GameScore = z.infer<typeof GameScoreSchema>;
export type MatchStatus = z.infer<typeof MatchStatusSchema>;
export type BracketFormat = z.infer<typeof BracketFormatSchema>;
export type RichTextSpan = z.infer<typeof RichTextSpanSchema>;
export type RichNote = z.infer<typeof RichNoteSchema>;
export type Participant = z.infer<typeof ParticipantSchema>;
export type Group = z.infer<typeof GroupSchema>;
export type RoundRobinMatch = z.infer<typeof RoundRobinMatchSchema>;
export type BracketSlot = z.infer<typeof BracketSlotSchema>;
export type BracketMatch = z.infer<typeof BracketMatchSchema>;
export type BracketSize = z.infer<typeof BracketSizeSchema>;
export type BracketConfig = z.infer<typeof BracketConfigSchema>;
export type ThemeId = z.infer<typeof ThemeIdSchema>;
export type BracketLayout = z.infer<typeof BracketLayoutSchema>;
export type TournamentDisplaySettings = z.infer<typeof TournamentDisplaySettingsSchema>;
export type TournamentSettings = z.infer<typeof TournamentSettingsSchema>;
export type TournamentData = z.infer<typeof TournamentDataSchema>;
export type TournamentConfigFile = z.infer<typeof TournamentConfigFileSchema>;
export type MatchMode = TournamentSettings["mode"];

export interface GroupStandingRow {
  participantId: string;
  rank: number;
  rankLabel: string; // e.g., 甲冠, 甲亞, 甲季, 甲四
  played: number;
  wins: number;
  losses: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;
  pointsWon: number;
  pointsLost: number;
  pointDiff: number;
  pointRatio: number | null;
}

export interface BracketRankingSummary {
  champion: string | null;
  runnerUp: string | null;
  thirdPlace: string[]; // 1 item if 3rd-place playoff, 2 items if tied 3rd
  fourthPlace: string | null; // only if 3rd-place playoff
  fifthPlace: string[]; // quarterfinal losers
  ninthPlace: string[]; // round of 16 losers (if bracket >= 16)
}

export interface TournamentCompletionStatus {
  completed: boolean;
  champion: string | null;
  runnerUp: string | null;
  thirdPlace: string[];
  fifthPlace: string[];
}

export interface PlayerMatchRecord {
  id: string;
  stage: string;
  stageCategory: "group" | "main-bracket" | "consolation" | "extra";
  opponentId: string | null;
  opponentName: string;
  result: "win" | "loss";
  myScore: number | null;
  opponentScore: number | null;
  gameScoresSummary?: string;
}

export interface DetailedPlayerResult {
  participantId: string;
  displayName: string;
  groupLabel: string | null;
  seed?: number;
  rating?: number;
  club?: string;
  finalRank: number;
  rankTierLabel: string;
  orderIndex: number;
  played: number;
  wins: number;
  losses: number;
  winRate: number;
  gamesWon: number;
  gamesLost: number;
  gameDiff: number;
  pointsWon: number;
  pointsLost: number;
  pointRatio: number | null;
  records: PlayerMatchRecord[];
}

export interface SiteAnalyticsRecord {
  totalVisits: number;
  dailyVisits: Record<string, number>;
  activeSessions: Record<string, number>;
  updatedAt: string;
}

export interface SiteAnalyticsSummary {
  totalVisits: number;
  todayVisits: number;
  onlineUsers: number;
  todayDate: string;
  updatedAt: string;
}
