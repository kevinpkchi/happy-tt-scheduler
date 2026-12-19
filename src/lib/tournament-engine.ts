import {
  BracketConfig,
  BracketMatch,
  BracketRankingSummary,
  BracketSize,
  BracketSlot,
  Group,
  GroupStandingRow,
  MatchMode,
  Participant,
  RoundRobinMatch,
  TournamentData,
} from "@/types/tournament";

export const CHINESE_GROUP_NAMES = [
  "甲",
  "乙",
  "丙",
  "丁",
  "戊",
  "己",
  "庚",
  "辛",
  "壬",
  "癸",
  "子",
  "丑",
  "寅",
  "卯",
  "辰",
  "巳",
];

export const ALPHA_GROUP_NAMES = [
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
  "J",
  "K",
  "L",
  "M",
  "N",
  "O",
  "P",
];

export function makeId(prefix = "id"): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getGroupDefaultName(
  index: number,
  style: "chinese" | "alpha" | "custom"
): string {
  if (style === "alpha") {
    return ALPHA_GROUP_NAMES[index] ?? `G${index + 1}`;
  }
  return CHINESE_GROUP_NAMES[index] ?? `第${index + 1}組`;
}

export function getRankLabel(groupName: string, rank: number): string {
  const clean = groupName.replace(/組$/, "");
  if (rank === 1) return `${clean}冠`;
  if (rank === 2) return `${clean}亞`;
  if (rank === 3) return `${clean}季`;
  return `${clean}${rank}`;
}

export function formatParticipantName(
  participant: Participant | undefined | null,
  mode: MatchMode = "singles"
): string {
  if (!participant) return "";
  if (mode === "doubles" && participant.partnerName?.trim()) {
    return `${participant.name.trim()} / ${participant.partnerName.trim()}`;
  }
  return participant.name.trim();
}

export function getSlotDisplayName(
  slot: BracketSlot,
  participantsMap: Map<string, Participant>,
  mode: MatchMode
): string {
  if (slot.isBye) return "輪空 (BYE)";
  if (slot.customName?.trim()) return slot.customName.trim();
  if (slot.participantId) {
    const p = participantsMap.get(slot.participantId);
    if (p) return formatParticipantName(p, mode);
  }
  return "";
}

export function getSlotDisplayLines(
  slot: BracketSlot,
  participantsMap: Map<string, Participant>,
  mode: MatchMode
): string[] {
  if (slot.isBye) return ["輪空"];
  if (slot.customName?.trim()) {
    const parts = slot.customName.split("/").map((s) => s.trim()).filter(Boolean);
    return parts.length > 1 ? parts.slice(0, 2) : [slot.customName.trim()];
  }
  if (slot.participantId) {
    const p = participantsMap.get(slot.participantId);
    if (p) {
      if (mode === "doubles" && p.partnerName?.trim()) {
        return [p.name.trim(), p.partnerName.trim()];
      }
      return [p.name.trim()];
    }
  }
  return [];
}

export function nextBracketSize(count: number): BracketSize {
  if (count <= 4) return 4;
  if (count <= 8) return 8;
  if (count <= 16) return 16;
  if (count <= 32) return 32;
  return 64;
}

export function createEmptySlot(): BracketSlot {
  return { participantId: null, label: "", customName: "", isBye: false };
}

export function createEmptyBracket(
  id: string,
  title: string,
  size: BracketSize,
  hasThirdPlacePlayoff = false
): BracketConfig {
  const totalRounds = Math.log2(size);
  const matches: BracketMatch[] = [];

  for (let round = 0; round < totalRounds; round++) {
    const matchCount = size / Math.pow(2, round + 1);
    for (let position = 0; position < matchCount; position++) {
      matches.push({
        id: `${id}_r${round}_p${position}`,
        round,
        position,
        slot1: createEmptySlot(),
        slot2: createEmptySlot(),
        score1: null,
        score2: null,
        winnerSlot: null,
      });
    }
  }

  const thirdPlaceMatch: BracketMatch = {
    id: `${id}_third_place`,
    round: totalRounds - 1,
    position: 1,
    slot1: createEmptySlot(),
    slot2: createEmptySlot(),
    score1: null,
    score2: null,
    winnerSlot: null,
    isThirdPlaceMatch: true,
  };

  return {
    id,
    title,
    size,
    matches,
    thirdPlaceMatch,
    hasThirdPlacePlayoff,
  };
}

function getSlotIdentity(slot: BracketSlot): string {
  if (slot.isBye) return "__BYE__";
  if (slot.participantId) return `p:${slot.participantId}`;
  if (slot.customName?.trim()) return `c:${slot.customName.trim()}`;
  return "";
}

function cloneSlot(slot: BracketSlot): BracketSlot {
  return {
    participantId: slot.participantId,
    label: slot.label ?? "",
    customName: slot.customName ?? "",
    isBye: Boolean(slot.isBye),
  };
}

/**
 * Propagates winners forward through rounds and updates 3rd-place match if enabled.
 * Also handles automatic BYE advancement in Round 0.
 */
export function propagateBracket(bracket: BracketConfig): BracketConfig {
  const totalRounds = Math.log2(bracket.size);
  const matches = bracket.matches.map((m) => ({
    ...m,
    slot1: cloneSlot(m.slot1),
    slot2: cloneSlot(m.slot2),
  }));

  const findMatch = (round: number, position: number) =>
    matches.find((m) => m.round === round && m.position === position);

  // Round 0 automatic BYE handling
  for (const m of matches.filter((x) => x.round === 0)) {
    const s1Empty = !getSlotIdentity(m.slot1) || m.slot1.isBye;
    const s2Empty = !getSlotIdentity(m.slot2) || m.slot2.isBye;
    if (m.slot1.isBye && !s2Empty) {
      m.winnerSlot = 2;
    } else if (m.slot2.isBye && !s1Empty) {
      m.winnerSlot = 1;
    } else if (m.winnerSlot === 1 && s1Empty) {
      m.winnerSlot = null;
    } else if (m.winnerSlot === 2 && s2Empty) {
      m.winnerSlot = null;
    }
  }

  // Forward propagate from round 0 to finalRound - 1
  for (let round = 0; round < totalRounds - 1; round++) {
    const roundMatches = matches.filter((m) => m.round === round);
    for (const m of roundMatches) {
      const nextMatch = findMatch(round + 1, Math.floor(m.position / 2));
      if (!nextMatch) continue;
      const targetKey = m.position % 2 === 0 ? "slot1" : "slot2";

      let winningSlot: BracketSlot = createEmptySlot();
      if (m.winnerSlot === 1) {
        winningSlot = cloneSlot(m.slot1);
      } else if (m.winnerSlot === 2) {
        winningSlot = cloneSlot(m.slot2);
      }

      const prevId = getSlotIdentity(nextMatch[targetKey]);
      const newId = getSlotIdentity(winningSlot);
      nextMatch[targetKey] = winningSlot;

      // If contestant changed and was previously chosen as winner, reset downstream winner
      if (prevId !== newId) {
        if (
          (targetKey === "slot1" && nextMatch.winnerSlot === 1) ||
          (targetKey === "slot2" && nextMatch.winnerSlot === 2)
        ) {
          nextMatch.winnerSlot = null;
          nextMatch.score1 = null;
          nextMatch.score2 = null;
        }
      }
    }

    // Validate winnerSlot on next round
    const nextRoundMatches = matches.filter((m) => m.round === round + 1);
    for (const nm of nextRoundMatches) {
      if (nm.winnerSlot === 1 && !getSlotIdentity(nm.slot1)) nm.winnerSlot = null;
      if (nm.winnerSlot === 2 && !getSlotIdentity(nm.slot2)) nm.winnerSlot = null;
    }
  }

  // Update third place match from semifinal losers
  let thirdPlaceMatch = bracket.thirdPlaceMatch
    ? {
        ...bracket.thirdPlaceMatch,
        slot1: cloneSlot(bracket.thirdPlaceMatch.slot1),
        slot2: cloneSlot(bracket.thirdPlaceMatch.slot2),
      }
    : {
        id: `${bracket.id}_third_place`,
        round: totalRounds - 1,
        position: 1,
        slot1: createEmptySlot(),
        slot2: createEmptySlot(),
        score1: null,
        score2: null,
        winnerSlot: null,
        isThirdPlaceMatch: true,
      };

  if (totalRounds >= 2) {
    const semi0 = findMatch(totalRounds - 2, 0);
    const semi1 = findMatch(totalRounds - 2, 1);

    const loser0 =
      semi0?.winnerSlot === 1
        ? cloneSlot(semi0.slot2)
        : semi0?.winnerSlot === 2
          ? cloneSlot(semi0.slot1)
          : createEmptySlot();
    const loser1 =
      semi1?.winnerSlot === 1
        ? cloneSlot(semi1.slot2)
        : semi1?.winnerSlot === 2
          ? cloneSlot(semi1.slot1)
          : createEmptySlot();

    const prev1 = getSlotIdentity(thirdPlaceMatch.slot1);
    const prev2 = getSlotIdentity(thirdPlaceMatch.slot2);
    thirdPlaceMatch.slot1 = loser0;
    thirdPlaceMatch.slot2 = loser1;

    if (
      (prev1 !== getSlotIdentity(loser0) && thirdPlaceMatch.winnerSlot === 1) ||
      (prev2 !== getSlotIdentity(loser1) && thirdPlaceMatch.winnerSlot === 2)
    ) {
      thirdPlaceMatch.winnerSlot = null;
      thirdPlaceMatch.score1 = null;
      thirdPlaceMatch.score2 = null;
    }
  }

  return {
    ...bracket,
    matches,
    thirdPlaceMatch,
  };
}

/**
 * Computes final rankings (Champion, Runner-Up, 3rd/4th, 5th, 9th) from a bracket.
 */
export function computeBracketRankings(
  bracket: BracketConfig,
  participants: Participant[],
  mode: MatchMode
): BracketRankingSummary {
  const pMap = new Map(participants.map((p) => [p.id, p]));
  const totalRounds = Math.log2(bracket.size);
  const finalRound = totalRounds - 1;

  const finalMatch = bracket.matches.find((m) => m.round === finalRound && m.position === 0);
  let champion: string | null = null;
  let runnerUp: string | null = null;

  if (finalMatch?.winnerSlot) {
    const winSlot = finalMatch.winnerSlot === 1 ? finalMatch.slot1 : finalMatch.slot2;
    const loseSlot = finalMatch.winnerSlot === 1 ? finalMatch.slot2 : finalMatch.slot1;
    champion = getSlotDisplayName(winSlot, pMap, mode) || null;
    runnerUp = getSlotDisplayName(loseSlot, pMap, mode) || null;
  }

  const thirdPlace: string[] = [];
  let fourthPlace: string | null = null;

  if (bracket.hasThirdPlacePlayoff && bracket.thirdPlaceMatch?.winnerSlot) {
    const tpm = bracket.thirdPlaceMatch;
    const wSlot = tpm.winnerSlot === 1 ? tpm.slot1 : tpm.slot2;
    const lSlot = tpm.winnerSlot === 1 ? tpm.slot2 : tpm.slot1;
    const wName = getSlotDisplayName(wSlot, pMap, mode);
    const lName = getSlotDisplayName(lSlot, pMap, mode);
    if (wName) thirdPlace.push(wName);
    if (lName) fourthPlace = lName;
  } else if (finalRound >= 1) {
    const semis = bracket.matches
      .filter((m) => m.round === finalRound - 1)
      .sort((a, b) => a.position - b.position);
    for (const s of semis) {
      if (s.winnerSlot) {
        const loseSlot = s.winnerSlot === 1 ? s.slot2 : s.slot1;
        const name = getSlotDisplayName(loseSlot, pMap, mode);
        if (name && !loseSlot.isBye) thirdPlace.push(name);
      }
    }
  }

  const fifthPlace: string[] = [];
  if (finalRound >= 2) {
    const qfs = bracket.matches
      .filter((m) => m.round === finalRound - 2)
      .sort((a, b) => a.position - b.position);
    for (const qf of qfs) {
      if (qf.winnerSlot) {
        const loseSlot = qf.winnerSlot === 1 ? qf.slot2 : qf.slot1;
        const name = getSlotDisplayName(loseSlot, pMap, mode);
        if (name && !loseSlot.isBye) fifthPlace.push(name);
      }
    }
  }

  const ninthPlace: string[] = [];
  if (finalRound >= 3) {
    const r16s = bracket.matches
      .filter((m) => m.round === finalRound - 3)
      .sort((a, b) => a.position - b.position);
    for (const r16 of r16s) {
      if (r16.winnerSlot) {
        const loseSlot = r16.winnerSlot === 1 ? r16.slot2 : r16.slot1;
        const name = getSlotDisplayName(loseSlot, pMap, mode);
        if (name && !loseSlot.isBye) ninthPlace.push(name);
      }
    }
  }

  return {
    champion,
    runnerUp,
    thirdPlace,
    fourthPlace,
    fifthPlace,
    ninthPlace,
  };
}

/**
 * Ensures all pairwise round-robin matches exist for each group,
 * preserving existing scores and notes.
 */
export function syncRoundRobinMatches(
  groups: Group[],
  existingMatches: RoundRobinMatch[]
): RoundRobinMatch[] {
  const existingByPair = new Map<string, RoundRobinMatch>();
  for (const m of existingMatches) {
    const pairKey = `${m.groupId}:${[m.p1Id, m.p2Id].sort().join("|")}`;
    existingByPair.set(pairKey, m);
  }

  const nextMatches: RoundRobinMatch[] = [];
  for (const g of groups) {
    const ids = g.participantIds;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const p1Id = ids[i];
        const p2Id = ids[j];
        const pairKey = `${g.id}:${[p1Id, p2Id].sort().join("|")}`;
        const existing = existingByPair.get(pairKey);
        if (existing) {
          nextMatches.push(existing);
        } else {
          nextMatches.push({
            id: `rr_${g.id}_${p1Id}_${p2Id}`,
            groupId: g.id,
            p1Id,
            p2Id,
            score1: null,
            score2: null,
            winnerId: null,
          });
        }
      }
    }
  }
  return nextMatches;
}

/**
 * Computes round-robin standings for a single group using Table Tennis tie-break rules:
 * 1. Wins (desc)
 * 2. Head-to-head winner (for 2-way tie) or mini-league game ratio (for 3+ way tie)
 * 3. Overall game difference (desc)
 * 4. Overall games won (desc)
 * Respects `group.manualOrder` if explicitly set by the organizer.
 */
export function computeGroupStandings(
  group: Group,
  allMatches: RoundRobinMatch[]
): GroupStandingRow[] {
  const groupMatches = allMatches.filter((m) => m.groupId === group.id);
  const statsMap = new Map<
    string,
    {
      played: number;
      wins: number;
      losses: number;
      gamesWon: number;
      gamesLost: number;
    }
  >();

  for (const pid of group.participantIds) {
    statsMap.set(pid, { played: 0, wins: 0, losses: 0, gamesWon: 0, gamesLost: 0 });
  }

  for (const m of groupMatches) {
    const s1 = statsMap.get(m.p1Id);
    const s2 = statsMap.get(m.p2Id);
    if (!s1 || !s2) continue;
    if (m.winnerId || (m.score1 !== null && m.score2 !== null && m.score1 !== m.score2)) {
      const wId =
        m.winnerId ?? (m.score1! > m.score2! ? m.p1Id : m.p2Id);
      s1.played += 1;
      s2.played += 1;
      if (wId === m.p1Id) {
        s1.wins += 1;
        s2.losses += 1;
      } else {
        s2.wins += 1;
        s1.losses += 1;
      }
      if (m.score1 !== null && m.score2 !== null) {
        s1.gamesWon += m.score1;
        s1.gamesLost += m.score2;
        s2.gamesWon += m.score2;
        s2.gamesLost += m.score1;
      }
    }
  }

  const headToHeadWinner = (a: string, b: string): string | null => {
    const match = groupMatches.find(
      (m) => (m.p1Id === a && m.p2Id === b) || (m.p1Id === b && m.p2Id === a)
    );
    if (!match) return null;
    if (match.winnerId) return match.winnerId;
    if (match.score1 !== null && match.score2 !== null && match.score1 !== match.score2) {
      return match.score1 > match.score2 ? match.p1Id : match.p2Id;
    }
    return null;
  };

  let orderedIds = [...group.participantIds];

  // If organizer manually ordered tie-breaks and it matches current participants, honor it
  if (
    group.manualOrder &&
    group.manualOrder.length === group.participantIds.length &&
    group.participantIds.every((id) => group.manualOrder!.includes(id))
  ) {
    orderedIds = [...group.manualOrder];
  } else {
    // Group by win count first to evaluate 2-way or 3-way tie-breaks accurately
    const byWins = new Map<number, string[]>();
    for (const id of orderedIds) {
      const w = statsMap.get(id)!.wins;
      const arr = byWins.get(w) ?? [];
      arr.push(id);
      byWins.set(w, arr);
    }

    const winCounts = [...byWins.keys()].sort((a, b) => b - a);
    orderedIds = [];

    for (const w of winCounts) {
      const tied = byWins.get(w)!;
      if (tied.length === 1) {
        orderedIds.push(tied[0]);
      } else if (tied.length === 2) {
        const [a, b] = tied;
        const h2h = headToHeadWinner(a, b);
        if (h2h === a) {
          orderedIds.push(a, b);
        } else if (h2h === b) {
          orderedIds.push(b, a);
        } else {
          const sa = statsMap.get(a)!;
          const sb = statsMap.get(b)!;
          const diff = (sb.gamesWon - sb.gamesLost) - (sa.gamesWon - sa.gamesLost);
          if (diff !== 0) {
            orderedIds.push(diff < 0 ? a : b, diff < 0 ? b : a);
          } else {
            orderedIds.push(a, b);
          }
        }
      } else {
        // 3+ way tie: mini-league ratio among tied players
        const tiedSet = new Set(tied);
        const mini = new Map<string, { won: number; lost: number }>();
        for (const id of tied) mini.set(id, { won: 0, lost: 0 });
        for (const m of groupMatches) {
          if (tiedSet.has(m.p1Id) && tiedSet.has(m.p2Id) && m.score1 !== null && m.score2 !== null) {
            mini.get(m.p1Id)!.won += m.score1;
            mini.get(m.p1Id)!.lost += m.score2;
            mini.get(m.p2Id)!.won += m.score2;
            mini.get(m.p2Id)!.lost += m.score1;
          }
        }
        tied.sort((a, b) => {
          const ma = mini.get(a)!;
          const mb = mini.get(b)!;
          const ra = ma.lost === 0 ? (ma.won > 0 ? 999 : 0) : ma.won / ma.lost;
          const rb = mb.lost === 0 ? (mb.won > 0 ? 999 : 0) : mb.won / mb.lost;
          if (rb !== ra) return rb - ra;
          const sa = statsMap.get(a)!;
          const sb = statsMap.get(b)!;
          const diffA = sa.gamesWon - sa.gamesLost;
          const diffB = sb.gamesWon - sb.gamesLost;
          if (diffB !== diffA) return diffB - diffA;
          return sb.gamesWon - sa.gamesWon;
        });
        orderedIds.push(...tied);
      }
    }
  }

  return orderedIds.map((pid, idx) => {
    const s = statsMap.get(pid)!;
    const rank = idx + 1;
    return {
      participantId: pid,
      rank,
      rankLabel: getRankLabel(group.name, rank),
      played: s.played,
      wins: s.wins,
      losses: s.losses,
      gamesWon: s.gamesWon,
      gamesLost: s.gamesLost,
      gameDiff: s.gamesWon - s.gamesLost,
    };
  });
}

/**
 * Generates standard tournament seed positions for a bracket of size N.
 * Ensures top seeds are separated maximally across halves and quarters.
 */
function getStandardSeedOrder(size: number): number[] {
  let seeds = [1, 2];
  while (seeds.length < size) {
    const nextSize = seeds.length * 2;
    const next: number[] = [];
    for (const s of seeds) {
      next.push(s, nextSize + 1 - s);
    }
    seeds = next;
  }
  return seeds;
}

/**
 * Seeds a knockout bracket from group standings with smart cross-seeding
 * so players from the same group are placed in opposite halves and won't meet until the Final.
 * For 4 groups × top 2 (8 players), produces the classic balanced layout:
 * 丁冠 vs 丙亞 | 乙冠 vs 甲亞 | 甲冠 vs 丁亞 | 丙冠 vs 乙亞
 */
export function seedBracketFromGroups(params: {
  bracketId: string;
  title: string;
  groups: Group[];
  roundRobinMatches: RoundRobinMatch[];
  rankStart: number; // 1 for main bracket, advancePerGroup + 1 for consolation
  rankCount: number; // e.g. 2 (取前兩名)
  hasThirdPlacePlayoff: boolean;
  includeGroupLabels: boolean;
}): BracketConfig {
  const {
    bracketId,
    title,
    groups,
    roundRobinMatches,
    rankStart,
    rankCount,
    hasThirdPlacePlayoff,
    includeGroupLabels,
  } = params;

  const standingsByGroup = groups.map((g) => ({
    group: g,
    rows: computeGroupStandings(g, roundRobinMatches),
  }));

  const getQualifierSlot = (groupIdx: number, rankOffset: number): BracketSlot | null => {
    const gEntry = standingsByGroup[groupIdx];
    if (!gEntry) return null;
    const row = gEntry.rows[rankStart - 1 + rankOffset];
    if (!row) return null;
    return {
      participantId: row.participantId,
      label: includeGroupLabels ? row.rankLabel : "",
      customName: "",
      isBye: false,
    };
  };

  // Special case: 4 groups taking 2 per group -> classic 8-slot cross-seeding matching reference image!
  if (groups.length === 4 && rankCount === 2) {
    const bracket = createEmptyBracket(bracketId, title, 8, hasThirdPlacePlayoff);
    const pairings: Array<[[number, number], [number, number]]> = [
      [[3, 0], [2, 1]], // 丁冠 vs 丙亞
      [[1, 0], [0, 1]], // 乙冠 vs 甲亞
      [[0, 0], [3, 1]], // 甲冠 vs 丁亞
      [[2, 0], [1, 1]], // 丙冠 vs 乙亞
    ];
    const r0 = bracket.matches
      .filter((m) => m.round === 0)
      .sort((a, b) => a.position - b.position);

    pairings.forEach(([a, b], idx) => {
      const s1 = getQualifierSlot(a[0], a[1]);
      const s2 = getQualifierSlot(b[0], b[1]);
      r0[idx].slot1 = s1 ?? { participantId: null, label: "", customName: "", isBye: true };
      r0[idx].slot2 = s2 ?? { participantId: null, label: "", customName: "", isBye: true };
    });
    return propagateBracket(bracket);
  }

  // General case for any number of groups & advance count
  const qualifiers: BracketSlot[] = [];
  // Order qualifiers by rank tier so 1st places are top seeds, 2nd places are shifted to opposite half
  for (let r = 0; r < rankCount; r++) {
    const gCount = groups.length;
    const shift = r % 2 === 1 ? Math.max(1, Math.floor(gCount / 2)) : 0;
    for (let i = 0; i < gCount; i++) {
      const gIdx = (i + shift) % gCount;
      const slot = getQualifierSlot(gIdx, r);
      if (slot) qualifiers.push(slot);
    }
  }

  const size = nextBracketSize(Math.max(4, qualifiers.length));
  const bracket = createEmptyBracket(bracketId, title, size, hasThirdPlacePlayoff);
  const seedOrder = getStandardSeedOrder(size);
  const r0 = bracket.matches
    .filter((m) => m.round === 0)
    .sort((a, b) => a.position - b.position);

  for (let mIdx = 0; mIdx < r0.length; mIdx++) {
    const seed1 = seedOrder[mIdx * 2] - 1;
    const seed2 = seedOrder[mIdx * 2 + 1] - 1;
    r0[mIdx].slot1 = qualifiers[seed1] ?? {
      participantId: null,
      label: "",
      customName: "",
      isBye: true,
    };
    r0[mIdx].slot2 = qualifiers[seed2] ?? {
      participantId: null,
      label: "",
      customName: "",
      isBye: true,
    };
  }

  return propagateBracket(bracket);
}

/**
 * Seeds a knockout bracket directly from participants (when group stage is disabled).
 */
export function seedBracketDirect(params: {
  bracketId: string;
  title: string;
  participants: Participant[];
  hasThirdPlacePlayoff: boolean;
  randomize?: boolean;
}): BracketConfig {
  const { bracketId, title, participants, hasThirdPlacePlayoff, randomize } = params;
  const list = [...participants];
  if (randomize) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  } else {
    list.sort((a, b) => {
      if (a.seed && b.seed) return a.seed - b.seed;
      if (a.seed) return -1;
      if (b.seed) return 1;
      return (b.rating ?? 0) - (a.rating ?? 0);
    });
  }

  const size = nextBracketSize(Math.max(4, list.length));
  const bracket = createEmptyBracket(bracketId, title, size, hasThirdPlacePlayoff);
  const seedOrder = getStandardSeedOrder(size);
  const r0 = bracket.matches
    .filter((m) => m.round === 0)
    .sort((a, b) => a.position - b.position);

  for (let mIdx = 0; mIdx < r0.length; mIdx++) {
    const p1 = list[seedOrder[mIdx * 2] - 1];
    const p2 = list[seedOrder[mIdx * 2 + 1] - 1];
    r0[mIdx].slot1 = p1
      ? {
          participantId: p1.id,
          label: p1.seed ? `種子${p1.seed}` : "",
          customName: "",
          isBye: false,
        }
      : { participantId: null, label: "", customName: "", isBye: true };
    r0[mIdx].slot2 = p2
      ? {
          participantId: p2.id,
          label: p2.seed ? `種子${p2.seed}` : "",
          customName: "",
          isBye: false,
        }
      : { participantId: null, label: "", customName: "", isBye: true };
  }

  return propagateBracket(bracket);
}

/**
 * Randomly distributes unlocked participants across groups evenly while preserving locked participants.
 */
export function distributeParticipantsToGroups(
  participants: Participant[],
  groups: Group[],
  strategy: "random" | "snake"
): Group[] {
  if (groups.length === 0) return groups;

  const lockedIds = new Set(participants.filter((p) => p.locked).map((p) => p.id));
  const nextGroups: Group[] = groups.map((g) => ({
    ...g,
    participantIds: g.participantIds.filter((id) => lockedIds.has(id)),
    manualOrder: undefined,
  }));

  const assignedLocked = new Set(nextGroups.flatMap((g) => g.participantIds));
  const pool = participants.filter((p) => !assignedLocked.has(p.id));

  if (strategy === "random") {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (const p of pool) {
      // Pick group with smallest size
      let target = nextGroups[0];
      for (const g of nextGroups) {
        if (g.participantIds.length < target.participantIds.length) {
          target = g;
        }
      }
      target.participantIds.push(p.id);
    }
  } else {
    // Snake draft by seed asc, then rating desc
    pool.sort((a, b) => {
      if (a.seed && b.seed) return a.seed - b.seed;
      if (a.seed) return -1;
      if (b.seed) return 1;
      return (b.rating ?? 0) - (a.rating ?? 0);
    });
    const gCount = nextGroups.length;
    pool.forEach((p, idx) => {
      const round = Math.floor(idx / gCount);
      const offset = idx % gCount;
      const gIdx = round % 2 === 0 ? offset : gCount - 1 - offset;
      nextGroups[gIdx].participantIds.push(p.id);
    });
  }

  return nextGroups;
}

/**
 * Creates a clean blank TournamentData template.
 */
export function createBlankTournamentData(opts: {
  title: string;
  mode?: MatchMode;
  enableGroupStage?: boolean;
  groupCount?: number;
  groupNamingStyle?: "chinese" | "alpha" | "custom";
  subtitle?: string;
}): TournamentData {
  const mode = opts.mode ?? "singles";
  const enableGroupStage = opts.enableGroupStage ?? true;
  const groupCount = opts.groupCount ?? 4;
  const groupNamingStyle = opts.groupNamingStyle ?? "chinese";

  const groups: Group[] = Array.from({ length: groupCount }, (_, i) => ({
    id: `grp_${i + 1}`,
    name: getGroupDefaultName(i, groupNamingStyle),
    participantIds: [],
  }));

  return {
    schemaVersion: 1,
    title: opts.title.trim() || "桌球菁英賽",
    settings: {
      mode,
      enableGroupStage,
      enableConsolationBracket: false,
      advancePerGroup: 2,
      bestOf: 5,
      groupNamingStyle,
    },
    display: {
      theme: "arena-crimson",
      layout: "bottom-up",
      subtitle: opts.subtitle?.trim() || "",
      watermark: opts.title.trim() || "桌球菁英賽",
      showRankingsBox: true,
      showGroupLabels: true,
      showScores: true,
    },
    participants: [],
    groups,
    roundRobinMatches: [],
    brackets: {
      main: createEmptyBracket("main", "決賽單淘汰賽程", 8, false),
      consolation: null,
    },
  };
}
