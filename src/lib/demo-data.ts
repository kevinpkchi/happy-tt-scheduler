import { TournamentData } from "@/types/tournament";
import { createSpan } from "@/lib/rich-note";
import {
  propagateBracket,
  seedBracketFromGroups,
  syncRoundRobinMatches,
} from "@/lib/tournament-engine";

/**
 * Demo tournament faithfully modeled on the user's reference image:
 * 「2026快樂小週末菁英賽成績」
 * Complete with 4 groups (甲/乙/丙/丁), round-robin scores producing
 * 甲冠 劉士銘, 甲亞 莊哲偉, 乙冠 王宥閎, 乙亞 張峻林, 丙冠 陳聖武, 丙亞 賴竑亦, 丁冠 黎昕祐, 丁亞 劉如紜
 * and the exact knockout progression + red bold "43" rich-text note!
 */
export function createDemoTournamentData(): TournamentData {
  const participants = [
    // 甲組
    { id: "p_a1", name: "劉士銘", rating: 2150, club: "快樂球館", seed: 1 },
    { id: "p_a2", name: "莊哲偉", rating: 1980, club: "東區桌球" },
    { id: "p_a3", name: "林柏翰", rating: 1760, club: "快樂球館" },
    // 乙組
    { id: "p_b1", name: "王宥閎", rating: 2080, club: "松山桌訓", seed: 2 },
    { id: "p_b2", name: "張峻林", rating: 1920, club: "新北菁英" },
    { id: "p_b3", name: "陳家豪", rating: 1720, club: "板橋球友" },
    // 丙組
    { id: "p_c1", name: "陳聖武", rating: 2050, club: "大安桌球", seed: 3 },
    { id: "p_c2", name: "賴竑亦", rating: 1990, club: "內湖球館" },
    { id: "p_c3", name: "黃建志", rating: 1740, club: "大安桌球" },
    // 丁組
    { id: "p_d1", name: "黎昕祐", rating: 2010, club: "信義桌球", seed: 4 },
    { id: "p_d2", name: "劉如紜", rating: 1950, club: "快樂球館" },
    { id: "p_d3", name: "吳冠宇", rating: 1710, club: "士林桌訓" },
  ];

  const groups = [
    { id: "grp_1", name: "甲", participantIds: ["p_a1", "p_a2", "p_a3"] },
    { id: "grp_2", name: "乙", participantIds: ["p_b1", "p_b2", "p_b3"] },
    { id: "grp_3", name: "丙", participantIds: ["p_c1", "p_c2", "p_c3"] },
    { id: "grp_4", name: "丁", participantIds: ["p_d1", "p_d2", "p_d3"] },
  ];

  let rr = syncRoundRobinMatches(groups, []);
  const setRR = (p1: string, p2: string, s1: number, s2: number) => {
    const m = rr.find(
      (x) => (x.p1Id === p1 && x.p2Id === p2) || (x.p1Id === p2 && x.p2Id === p1)
    );
    if (!m) return;
    if (m.p1Id === p1) {
      m.score1 = s1;
      m.score2 = s2;
    } else {
      m.score1 = s2;
      m.score2 = s1;
    }
    m.winnerId = s1 > s2 ? p1 : p2;
  };

  // 甲組: 劉士銘 2勝, 莊哲偉 1勝, 林柏翰 0勝
  setRR("p_a1", "p_a2", 3, 1);
  setRR("p_a1", "p_a3", 3, 0);
  setRR("p_a2", "p_a3", 3, 1);

  // 乙組: 王宥閎 2勝, 張峻林 1勝, 陳家豪 0勝
  setRR("p_b1", "p_b2", 3, 1);
  setRR("p_b1", "p_b3", 3, 0);
  setRR("p_b2", "p_b3", 3, 2);

  // 丙組: 陳聖武 2勝, 賴竑亦 1勝, 黃建志 0勝
  setRR("p_c1", "p_c2", 3, 2);
  setRR("p_c1", "p_c3", 3, 0);
  setRR("p_c2", "p_c3", 3, 1);

  // 丁組: 黎昕祐 2勝, 劉如紜 1勝, 吳冠宇 0勝
  setRR("p_d1", "p_d2", 3, 1);
  setRR("p_d1", "p_d3", 3, 0);
  setRR("p_d2", "p_d3", 3, 1);

  // Build 8-player bracket from group standings
  let mainBracket = seedBracketFromGroups({
    bracketId: "main",
    title: "菁英決賽單淘汰",
    groups,
    roundRobinMatches: rr,
    rankStart: 1,
    rankCount: 2,
    hasThirdPlacePlayoff: false,
    includeGroupLabels: true,
  });

  // Apply match results matching the uploaded reference image!
  const setMatch = (
    round: number,
    pos: number,
    winnerSlot: 1 | 2,
    score1: number | null,
    score2: number | null,
    noteSpans?: ReturnType<typeof createSpan>[]
  ) => {
    const m = mainBracket.matches.find((x) => x.round === round && x.position === pos);
    if (!m) return;
    m.winnerSlot = winnerSlot;
    m.score1 = score1;
    m.score2 = score2;
    if (noteSpans) {
      m.note = { spans: noteSpans };
    }
    mainBracket = propagateBracket(mainBracket);
  };

  // Quarterfinals (Round 0)
  // 0: 丁冠 黎昕祐 vs 丙亞 賴竑亦 -> 賴竑亦 wins (slot 2)
  setMatch(0, 0, 2, 1, 3);
  // 1: 乙冠 王宥閎 vs 甲亞 莊哲偉 -> 莊哲偉 wins (slot 2)
  setMatch(0, 1, 2, 2, 3);
  // 2: 甲冠 劉士銘 vs 丁亞 劉如紜 -> 劉士銘 wins (slot 1), with red bold "43" note like the image!
  setMatch(0, 2, 1, 4, 3, [
    createSpan("43", { bold: true, fontSize: 16, color: "#dc2626" }),
  ]);
  // 3: 丙冠 陳聖武 vs 乙亞 張峻林 -> 陳聖武 wins (slot 1)
  setMatch(0, 3, 1, 3, 1);

  // Semifinals (Round 1)
  // 0: 賴竑亦 vs 莊哲偉 -> 賴竑亦 wins (slot 1)
  setMatch(1, 0, 1, 3, 2);
  // 1: 劉士銘 vs 陳聖武 -> 劉士銘 wins (slot 1)
  setMatch(1, 1, 1, 3, 1);

  // Final (Round 2)
  // 0: 賴竑亦 vs 劉士銘 -> 劉士銘 wins (slot 2)
  setMatch(2, 0, 2, 2, 3);

  return {
    schemaVersion: 1,
    title: "2026快樂小週末菁英賽成績",
    settings: {
      mode: "singles",
      enableGroupStage: true,
      enableConsolationBracket: false,
      advancePerGroup: 2,
      bestOf: 5,
      groupNamingStyle: "chinese",
    },
    display: {
      theme: "arena-crimson",
      layout: "bottom-up",
      subtitle: "2026.12.19 ・ 快樂小週末桌球菁英賽 ・ 單打決賽",
      watermark: "2026快樂小週末菁英賽",
      showRankingsBox: true,
      showGroupLabels: true,
      showScores: true,
    },
    participants,
    groups,
    roundRobinMatches: rr,
    brackets: {
      main: mainBracket,
      consolation: null,
    },
  };
}
