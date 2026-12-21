import { describe, expect, it } from "vitest";
import {
  computeBracketRankings,
  computeGroupStandings,
  computeTournamentDetailedStandings,
  createBlankTournamentData,
  createEmptyBracket,
  distributeParticipantsToGroups,
  formatGameScoresSummary,
  getTournamentCompletionStatus,
  propagateBracket,
  seedBracketFromGroups,
  smartMergeTournamentData,
  syncRoundRobinMatches,
  tallyGameScores,
} from "@/lib/tournament-engine";
import { createDemoTournamentData } from "@/lib/demo-data";
import { Group, Participant, RoundRobinMatch } from "@/types/tournament";

describe("Round-Robin Standings & Table Tennis Tie-Breaks", () => {
  it("computes basic standings and 甲冠/甲亞/甲季 labels accurately", () => {
    const group: Group = {
      id: "g1",
      name: "甲",
      participantIds: ["p1", "p2", "p3"],
    };
    const matches: RoundRobinMatch[] = [
      { id: "m1", groupId: "g1", p1Id: "p1", p2Id: "p2", score1: 3, score2: 1, winnerId: "p1" },
      { id: "m2", groupId: "g1", p1Id: "p1", p2Id: "p3", score1: 3, score2: 0, winnerId: "p1" },
      { id: "m3", groupId: "g1", p1Id: "p2", p2Id: "p3", score1: 3, score2: 2, winnerId: "p2" },
    ];

    const standings = computeGroupStandings(group, matches);
    expect(standings.map((s) => s.participantId)).toEqual(["p1", "p2", "p3"]);
    expect(standings.map((s) => s.rankLabel)).toEqual(["甲冠", "甲亞", "甲季"]);
    expect(standings[0]).toMatchObject({ wins: 2, losses: 0, gamesWon: 6, gamesLost: 1, gameDiff: 5 });
  });

  it("breaks 2-way ties using head-to-head winner", () => {
    const group: Group = {
      id: "g1",
      name: "乙",
      participantIds: ["p1", "p2", "p3"],
    };
    // p1 & p2 both finish 1-1, p1 has better overall game diff (+2 vs +1),
    // BUT p2 beat p1 head-to-head so p2 MUST rank above p1!
    const matches: RoundRobinMatch[] = [
      { id: "m1", groupId: "g1", p1Id: "p1", p2Id: "p2", score1: 2, score2: 3, winnerId: "p2" },
      { id: "m2", groupId: "g1", p1Id: "p1", p2Id: "p3", score1: 3, score2: 0, winnerId: "p1" },
      { id: "m3", groupId: "g1", p1Id: "p2", p2Id: "p3", score1: 2, score2: 3, winnerId: "p3" },
    ];
    // Here p1, p2, p3 are ALL 1-1 (3-way tie). Let's test explicit 2-way tie with 4 players:
    const group4: Group = {
      id: "g2",
      name: "乙",
      participantIds: ["a", "b", "c", "d"],
    };
    const matches4: RoundRobinMatch[] = [
      // a beats c, d; loses to b (2 wins)
      { id: "1", groupId: "g2", p1Id: "a", p2Id: "b", score1: 2, score2: 3, winnerId: "b" },
      { id: "2", groupId: "g2", p1Id: "a", p2Id: "c", score1: 3, score2: 0, winnerId: "a" },
      { id: "3", groupId: "g2", p1Id: "a", p2Id: "d", score1: 3, score2: 0, winnerId: "a" },
      // b beats a, c; loses to d (2 wins, worse game diff than a!)
      { id: "4", groupId: "g2", p1Id: "b", p2Id: "c", score1: 3, score2: 2, winnerId: "b" },
      { id: "5", groupId: "g2", p1Id: "b", p2Id: "d", score1: 0, score2: 3, winnerId: "d" },
      { id: "6", groupId: "g2", p1Id: "c", p2Id: "d", score1: 3, score2: 1, winnerId: "c" },
    ];
    expect(matches.length).toBe(3);
    const standings = computeGroupStandings(group4, matches4);
    expect(standings[0].participantId).toBe("b");
    expect(standings[1].participantId).toBe("a");
  });

  it("breaks 3-way circular ties with identical game ratio using single-game small-point ratio", () => {
    const group: Group = {
      id: "g3",
      name: "丙",
      participantIds: ["a", "b", "c"],
    };
    // Circular 3-way tie: every match ends 3-1, so all 3 have 1W-1L and 4:4 game ratio (1.00).
    // Small points decide:
    // a vs b: a wins 3-1 (11-2, 11-2, 9-11, 11-2) => a +25 pts
    // b vs c: b wins 3-1 (11-9, 11-9, 9-11, 11-9) => b +4 pts
    // c vs a: c wins 3-1 (11-8, 11-8, 9-11, 11-8) => c +7 pts
    // Totals: a = 77:59 (1.31), c = 80:77 (1.04), b = 59:80 (0.74) => order MUST be a, c, b!
    const matches: RoundRobinMatch[] = [
      {
        id: "m1",
        groupId: "g3",
        p1Id: "a",
        p2Id: "b",
        score1: 3,
        score2: 1,
        winnerId: "a",
        gameScores: [
          { p1: 11, p2: 2 },
          { p1: 11, p2: 2 },
          { p1: 9, p2: 11 },
          { p1: 11, p2: 2 },
        ],
      },
      {
        id: "m2",
        groupId: "g3",
        p1Id: "b",
        p2Id: "c",
        score1: 3,
        score2: 1,
        winnerId: "b",
        gameScores: [
          { p1: 11, p2: 9 },
          { p1: 11, p2: 9 },
          { p1: 9, p2: 11 },
          { p1: 11, p2: 9 },
        ],
      },
      {
        id: "m3",
        groupId: "g3",
        p1Id: "c",
        p2Id: "a",
        score1: 3,
        score2: 1,
        winnerId: "c",
        gameScores: [
          { p1: 11, p2: 8 },
          { p1: 11, p2: 8 },
          { p1: 9, p2: 11 },
          { p1: 11, p2: 8 },
        ],
      },
    ];

    const standings = computeGroupStandings(group, matches);
    expect(standings.map((s) => s.participantId)).toEqual(["a", "c", "b"]);
    expect(standings[0].pointRatio).toBeGreaterThan(standings[1].pointRatio!);
    expect(standings[1].pointRatio).toBeGreaterThan(standings[2].pointRatio!);
  });

  it("honors organizer manualOrder override when valid", () => {
    const group: Group = {
      id: "g4",
      name: "丁",
      participantIds: ["p1", "p2", "p3"],
      manualOrder: ["p3", "p1", "p2"],
    };
    const standings = computeGroupStandings(group, []);
    expect(standings.map((s) => s.participantId)).toEqual(["p3", "p1", "p2"]);
    expect(standings.map((s) => s.rankLabel)).toEqual(["丁冠", "丁亞", "丁季"]);
  });

  it("tallies per-game small points cleanly", () => {
    const res = tallyGameScores([
      { p1: 11, p2: 8 },
      { p1: 9, p2: 11 },
      { p1: 11, p2: 6 },
      { p1: 11, p2: 4 },
    ]);
    expect(res).toEqual({ score1: 3, score2: 1, points1: 42, points2: 29 });
    expect(
      formatGameScoresSummary([
        { p1: 11, p2: 8 },
        { p1: 9, p2: 11 },
      ])
    ).toBe("11-8, 9-11");
  });
});

describe("Seeding, Single Elimination & Double Elimination Propagation", () => {
  it("produces classic 4-group balanced 8-slot cross-seeding layout", () => {
    const demo = createDemoTournamentData();
    const synced = syncRoundRobinMatches(demo.groups, demo.roundRobinMatches);
    const seeded = seedBracketFromGroups({
      bracketId: "main",
      title: "決賽",
      groups: demo.groups,
      roundRobinMatches: synced,
      rankStart: 1,
      rankCount: 2,
      hasThirdPlacePlayoff: false,
      includeGroupLabels: true,
    });
    const r0 = seeded.matches
      .filter((m) => m.round === 0)
      .sort((a, b) => a.position - b.position);
    const labels = r0.map((m) => `${m.slot1.label} vs ${m.slot2.label}`);
    expect(labels).toEqual([
      "丁冠 vs 丙亞",
      "乙冠 vs 甲亞",
      "甲冠 vs 丁亞",
      "丙冠 vs 乙亞",
    ]);
  });

  it("propagates winners, resets stale downstream winners, and computes podium rankings", () => {
    const demo = createDemoTournamentData();
    const rankings = computeBracketRankings(
      demo.brackets.main,
      demo.participants,
      "singles"
    );
    expect(rankings.champion).toBe("劉士銘");
    expect(rankings.runnerUp).toBe("賴竑亦");
    expect(rankings.thirdPlace).toEqual(["莊哲偉", "陳聖武"]);

    // Flip semifinal 1 winner from 劉士銘 to 陳聖武 -> Final winner must reset cleanly!
    const modified = structuredClone(demo.brackets.main);
    const semi1 = modified.matches.find((m) => m.round === 1 && m.position === 1)!;
    semi1.winnerSlot = 2;
    const propagated = propagateBracket(modified);
    const finalMatch = propagated.matches.find((m) => m.round === 2 && m.position === 0)!;
    expect(finalMatch.slot2.participantId).toBe(semi1.slot2.participantId);
    expect(finalMatch.winnerSlot).toBeNull();
  });

  it("drops losers into Losers Bracket and populates Grand Final in Double Elimination", () => {
    const participants: Participant[] = [
      { id: "p1", name: "甲" },
      { id: "p2", name: "乙" },
      { id: "p3", name: "丙" },
      { id: "p4", name: "丁" },
    ];
    let br = createEmptyBracket("de", "雙敗測試", 4, false, "double-elimination");
    // Assign 4 players to Round 0
    const r0p0 = br.matches.find((m) => m.round === 0 && m.position === 0)!;
    const r0p1 = br.matches.find((m) => m.round === 0 && m.position === 1)!;
    r0p0.slot1.participantId = "p1";
    r0p0.slot2.participantId = "p2";
    r0p0.winnerSlot = 1; // p1 wins, p2 drops to Losers R0
    r0p1.slot1.participantId = "p3";
    r0p1.slot2.participantId = "p4";
    r0p1.winnerSlot = 1; // p3 wins, p4 drops to Losers R0

    br = propagateBracket(br);
    // Winners Final: p1 vs p3
    const wFinal = br.matches.find((m) => m.round === 1 && m.position === 0)!;
    expect(wFinal.slot1.participantId).toBe("p1");
    expect(wFinal.slot2.participantId).toBe("p3");

    // Losers R0: p2 vs p4
    const lR0 = br.losersMatches!.find((m) => m.round === 0 && m.position === 0)!;
    expect(lR0.slot1.participantId).toBe("p2");
    expect(lR0.slot2.participantId).toBe("p4");

    // p1 wins Winners Final (p3 drops to Losers R1), p2 wins Losers R0
    wFinal.winnerSlot = 1;
    lR0.winnerSlot = 1;
    br = propagateBracket(br);

    // Losers Final (L-R1): p2 vs p3
    const lFinal = br.losersMatches!.find((m) => m.round === 1 && m.position === 0)!;
    expect(lFinal.slot1.participantId).toBe("p2");
    expect(lFinal.slot2.participantId).toBe("p3");

    // p2 wins Losers Final -> Grand Final is p1 (Winners Champ) vs p2 (Losers Champ)
    lFinal.winnerSlot = 1;
    br = propagateBracket(br);
    expect(br.grandFinalMatch?.slot1.participantId).toBe("p1");
    expect(br.grandFinalMatch?.slot2.participantId).toBe("p2");

    // p2 stages comeback in Grand Final -> champion is 乙
    br.grandFinalMatch!.winnerSlot = 2;
    const ranks = computeBracketRankings(br, participants, "singles");
    expect(ranks.champion).toBe("乙");
    expect(ranks.runnerUp).toBe("甲");
  });

  it("preserves locked participants during random and snake group distribution", () => {
    const participants: Participant[] = [
      { id: "p1", name: "A", rating: 2000, locked: true },
      { id: "p2", name: "B", rating: 1900 },
      { id: "p3", name: "C", rating: 1800 },
      { id: "p4", name: "D", rating: 1700 },
    ];
    const groups: Group[] = [
      { id: "g1", name: "甲", participantIds: [] },
      { id: "g2", name: "乙", participantIds: ["p1"] },
    ];
    const distributed = distributeParticipantsToGroups(participants, groups, "snake");
    expect(distributed[1].participantIds).toContain("p1");
    const allIds = distributed.flatMap((g) => g.participantIds).sort();
    expect(allIds).toEqual(["p1", "p2", "p3", "p4"]);
  });

  it("merges concurrent scores from two organizers without losing either edit", () => {
    const base = createBlankTournamentData({ title: "合併測試", groupCount: 2 });
    base.participants = [
      { id: "p1", name: "A" },
      { id: "p2", name: "B" },
      { id: "p3", name: "C" },
      { id: "p4", name: "D" },
    ];
    base.groups[0].participantIds = ["p1", "p2"];
    base.groups[1].participantIds = ["p3", "p4"];
    base.roundRobinMatches = syncRoundRobinMatches(base.groups, []);

    const server = structuredClone(base);
    server.roundRobinMatches[0].score1 = 3;
    server.roundRobinMatches[0].score2 = 1;
    server.roundRobinMatches[0].winnerId = "p1";

    const local = structuredClone(base);
    local.roundRobinMatches[1].score1 = 2;
    local.roundRobinMatches[1].score2 = 3;
    local.roundRobinMatches[1].winnerId = "p4";

    const merged = smartMergeTournamentData(base, local, server);
    expect(merged.roundRobinMatches[0].score1).toBe(3);
    expect(merged.roundRobinMatches[0].winnerId).toBe("p1");
    expect(merged.roundRobinMatches[1].score2).toBe(3);
    expect(merged.roundRobinMatches[1].winnerId).toBe("p4");
  });
});

describe("Tournament Completion Status & Detailed Standings (1st to Last + Match Records)", () => {
  it("marks demo tournament completed when 1st through 5th places are all decided", () => {
    const demo = createDemoTournamentData();
    const status = getTournamentCompletionStatus(demo);
    expect(status.completed).toBe(true);
    expect(status.champion).toBe("劉士銘");
    expect(status.runnerUp).toBe("賴竑亦");
    expect(status.thirdPlace).toEqual(["莊哲偉", "陳聖武"]);
    expect(status.fifthPlace).toHaveLength(4);
  });

  it("marks tournament incomplete when Final or any 5th-place QF match is undecided, or when blank", () => {
    const blank = createBlankTournamentData({ title: "空白未開打", groupCount: 4 });
    expect(getTournamentCompletionStatus(blank).completed).toBe(false);

    // Clear Final winner -> incomplete
    const noFinal = createDemoTournamentData();
    const finalMatch = noFinal.brackets.main.matches.find((m) => m.round === 2 && m.position === 0)!;
    finalMatch.winnerSlot = null;
    const noFinalStatus = getTournamentCompletionStatus(noFinal);
    expect(noFinalStatus.completed).toBe(false);
    expect(noFinalStatus.champion).toBeNull();

    // Clear one QF match winner (leaves 5th place undecided) -> incomplete
    const noQf = createDemoTournamentData();
    const qfMatch = noQf.brackets.main.matches.find((m) => m.round === 0 && m.position === 0)!;
    qfMatch.winnerSlot = null;
    const noQfStatus = getTournamentCompletionStatus(noQf);
    expect(noQfStatus.completed).toBe(false);
    expect(noQfStatus.fifthPlace.length).toBeLessThan(4);
  });

  it("ranks all 12 demo participants strictly from 1st to last with complete W/L match records", () => {
    const demo = createDemoTournamentData();
    const standings = computeTournamentDetailedStandings(demo);

    expect(standings).toHaveLength(12);
    expect(standings.map((r) => r.orderIndex)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);

    // 1st place: 劉士銘 (5W-0L across 2 group + 3 knockout matches)
    expect(standings[0]).toMatchObject({
      displayName: "劉士銘",
      finalRank: 1,
      rankTierLabel: "冠軍",
      wins: 5,
      losses: 0,
    });
    expect(standings[0].records).toHaveLength(5);
    expect(standings[0].records.every((r) => r.result === "win")).toBe(true);

    // 2nd place: 賴竑亦 (3W-2L across 2 group + 3 knockout matches)
    expect(standings[1]).toMatchObject({
      displayName: "賴竑亦",
      finalRank: 2,
      rankTierLabel: "亞軍",
      wins: 3,
      losses: 2,
    });
    expect(standings[1].records).toHaveLength(5);

    // Tied 3rd place (indices 2, 3): 陳聖武 & 莊哲偉
    expect(standings[2].finalRank).toBe(3);
    expect(standings[3].finalRank).toBe(3);
    expect([standings[2].displayName, standings[3].displayName].sort()).toEqual(
      ["莊哲偉", "陳聖武"].sort()
    );

    // Tied 5th place (indices 4..7): 黎昕祐, 王宥閎, 劉如紜, 張峻林
    for (let i = 4; i <= 7; i++) {
      expect(standings[i].finalRank).toBe(5);
      expect(standings[i].rankTierLabel).toBe("並列第 5 名");
      expect(standings[i].records.length).toBe(3); // 2 group + 1 QF
    }

    // Group-stage eliminated (indices 8..11): 4 players who went 0-2 in group stage
    for (let i = 8; i <= 11; i++) {
      expect(standings[i].finalRank).toBeGreaterThanOrEqual(9);
      expect(standings[i].wins).toBe(0);
      expect(standings[i].losses).toBe(2);
      expect(standings[i].records.length).toBe(2);
    }
  });
});
