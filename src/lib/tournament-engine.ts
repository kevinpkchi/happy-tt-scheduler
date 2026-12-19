import {
  BracketConfig,
  BracketFormat,
  BracketMatch,
  BracketRankingSummary,
  BracketSize,
  BracketSlot,
  GameScore,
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

export function tallyGameScores(
  gameScores?: GameScore[]
): { score1: number; score2: number; points1: number; points2: number } | null {
  if (!gameScores || gameScores.length === 0) return null;
  let score1 = 0;
  let score2 = 0;
  let points1 = 0;
  let points2 = 0;
  let validCount = 0;
  for (const g of gameScores) {
    if (g.p1 === 0 && g.p2 === 0) continue;
    validCount += 1;
    points1 += g.p1;
    points2 += g.p2;
    if (g.p1 > g.p2) score1 += 1;
    else if (g.p2 > g.p1) score2 += 1;
  }
  if (validCount === 0) return null;
  return { score1, score2, points1, points2 };
}

export function formatGameScoresSummary(gameScores?: GameScore[]): string {
  if (!gameScores || gameScores.length === 0) return "";
  return gameScores
    .filter((g) => g.p1 > 0 || g.p2 > 0)
    .map((g) => `${g.p1}-${g.p2}`)
    .join(", ");
}

export function createLosersMatchesTemplate(
  id: string,
  size: BracketSize
): { losersMatches: BracketMatch[]; grandFinalMatch: BracketMatch } {
  const winnersRounds = Math.log2(size);
  const losersRounds = Math.max(1, (winnersRounds - 1) * 2);
  const losersMatches: BracketMatch[] = [];

  for (let lr = 0; lr < losersRounds; lr++) {
    // Pair of rounds halves match count: lr 0,1 -> size/4; lr 2,3 -> size/8; ...
    const matchCount = Math.max(1, size / Math.pow(2, Math.floor(lr / 2) + 2));
    for (let pos = 0; pos < matchCount; pos++) {
      losersMatches.push({
        id: `${id}_lr${lr}_p${pos}`,
        round: lr,
        position: pos,
        slot1: createEmptySlot(),
        slot2: createEmptySlot(),
        score1: null,
        score2: null,
        winnerSlot: null,
        bracketSide: "losers",
      });
    }
  }

  const grandFinalMatch: BracketMatch = {
    id: `${id}_grand_final`,
    round: 0,
    position: 0,
    slot1: createEmptySlot(),
    slot2: createEmptySlot(),
    score1: null,
    score2: null,
    winnerSlot: null,
    bracketSide: "grand-final",
  };

  return { losersMatches, grandFinalMatch };
}

export function createEmptyBracket(
  id: string,
  title: string,
  size: BracketSize,
  hasThirdPlacePlayoff = false,
  format: BracketFormat = "single-elimination",
  rankStart?: number,
  rankCount?: number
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
        bracketSide: "winners",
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

  const deFields =
    format === "double-elimination"
      ? createLosersMatchesTemplate(id, size)
      : { losersMatches: undefined, grandFinalMatch: null };

  return {
    id,
    title,
    size,
    format,
    rankStart,
    rankCount,
    matches,
    thirdPlaceMatch,
    hasThirdPlacePlayoff,
    losersMatches: deFields.losersMatches,
    grandFinalMatch: deFields.grandFinalMatch,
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

  // Double-elimination propagation (Losers Bracket + Grand Final)
  let losersMatches = bracket.losersMatches;
  let grandFinalMatch = bracket.grandFinalMatch;

  if (bracket.format === "double-elimination") {
    const template = createLosersMatchesTemplate(bracket.id, bracket.size);
    const existingLoserById = new Map(
      (bracket.losersMatches ?? []).map((m) => [m.id, m])
    );
    const lMatches: BracketMatch[] = template.losersMatches.map((tpl) => {
      const prev = existingLoserById.get(tpl.id);
      return prev
        ? {
            ...prev,
            slot1: cloneSlot(prev.slot1),
            slot2: cloneSlot(prev.slot2),
            bracketSide: "losers",
          }
        : tpl;
    });

    const findL = (lr: number, pos: number) =>
      lMatches.find((m) => m.round === lr && m.position === pos);

    const getLoserSlot = (m: BracketMatch | undefined): BracketSlot => {
      if (!m?.winnerSlot) return createEmptySlot();
      const lost = m.winnerSlot === 1 ? m.slot2 : m.slot1;
      if (lost.isBye || !getSlotIdentity(lost)) return createEmptySlot();
      return cloneSlot(lost);
    };

    const getWinnerSlot = (m: BracketMatch | undefined): BracketSlot => {
      if (!m?.winnerSlot) return createEmptySlot();
      const won = m.winnerSlot === 1 ? m.slot1 : m.slot2;
      if (won.isBye || !getSlotIdentity(won)) return createEmptySlot();
      return cloneSlot(won);
    };

    const applySlotSafe = (
      target: BracketMatch,
      key: "slot1" | "slot2",
      nextSlot: BracketSlot
    ) => {
      const prevId = getSlotIdentity(target[key]);
      const newId = getSlotIdentity(nextSlot);
      target[key] = nextSlot;
      if (prevId !== newId) {
        if (
          (key === "slot1" && target.winnerSlot === 1) ||
          (key === "slot2" && target.winnerSlot === 2)
        ) {
          target.winnerSlot = null;
          target.score1 = null;
          target.score2 = null;
        }
      }
    };

    const losersRounds = Math.max(1, (totalRounds - 1) * 2);

    // L-Round 0 receives losers of Winners Round 0 (paired sequentially)
    const wR0 = matches
      .filter((m) => m.round === 0)
      .sort((a, b) => a.position - b.position);
    const lR0Count = Math.max(1, bracket.size / 4);
    for (let pos = 0; pos < lR0Count; pos++) {
      const lm = findL(0, pos);
      if (!lm) continue;
      applySlotSafe(lm, "slot1", getLoserSlot(wR0[pos * 2]));
      applySlotSafe(lm, "slot2", getLoserSlot(wR0[pos * 2 + 1]));
    }

    // Subsequent Losers Rounds
    for (let lr = 1; lr < losersRounds; lr++) {
      const currMatches = lMatches
        .filter((m) => m.round === lr)
        .sort((a, b) => a.position - b.position);

      if (lr % 2 === 1) {
        // Odd losers round: winners of previous losers round meet losers dropping from Winners Round (lr+1)/2
        const dropWinnersRound = (lr + 1) / 2;
        const wDrop = matches
          .filter((m) => m.round === dropWinnersRound)
          .sort((a, b) => a.position - b.position);
        // Reverse drop order to avoid immediate rematches
        const reversedDrop = [...wDrop].reverse();

        currMatches.forEach((lm, idx) => {
          const prevL = findL(lr - 1, idx);
          applySlotSafe(lm, "slot1", getWinnerSlot(prevL));
          applySlotSafe(lm, "slot2", getLoserSlot(reversedDrop[idx]));
        });
      } else {
        // Even losers round (>0): pair winners from previous losers round
        currMatches.forEach((lm, idx) => {
          const prevL1 = findL(lr - 1, idx * 2);
          const prevL2 = findL(lr - 1, idx * 2 + 1);
          applySlotSafe(lm, "slot1", getWinnerSlot(prevL1));
          applySlotSafe(lm, "slot2", getWinnerSlot(prevL2));
        });
      }
    }

    // Validate winnerSlot on all losers matches
    for (const lm of lMatches) {
      if (lm.winnerSlot === 1 && !getSlotIdentity(lm.slot1)) lm.winnerSlot = null;
      if (lm.winnerSlot === 2 && !getSlotIdentity(lm.slot2)) lm.winnerSlot = null;
    }

    // Grand Final: Winners Bracket Champion vs Losers Bracket Champion
    const gfBase: BracketMatch = bracket.grandFinalMatch
      ? {
          ...bracket.grandFinalMatch,
          slot1: cloneSlot(bracket.grandFinalMatch.slot1),
          slot2: cloneSlot(bracket.grandFinalMatch.slot2),
          bracketSide: "grand-final",
        }
      : template.grandFinalMatch;

    const wFinal = findMatch(totalRounds - 1, 0);
    const lFinal = findL(losersRounds - 1, 0);
    applySlotSafe(gfBase, "slot1", getWinnerSlot(wFinal));
    applySlotSafe(gfBase, "slot2", getWinnerSlot(lFinal));

    losersMatches = lMatches;
    grandFinalMatch = gfBase;
  }

  return {
    ...bracket,
    matches,
    thirdPlaceMatch,
    losersMatches,
    grandFinalMatch,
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

  const finalMatch =
    bracket.format === "double-elimination" && bracket.grandFinalMatch
      ? bracket.grandFinalMatch
      : bracket.matches.find((m) => m.round === finalRound && m.position === 0);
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
      pointsWon: number;
      pointsLost: number;
    }
  >();

  for (const pid of group.participantIds) {
    statsMap.set(pid, {
      played: 0,
      wins: 0,
      losses: 0,
      gamesWon: 0,
      gamesLost: 0,
      pointsWon: 0,
      pointsLost: 0,
    });
  }

  for (const m of groupMatches) {
    const s1 = statsMap.get(m.p1Id);
    const s2 = statsMap.get(m.p2Id);
    if (!s1 || !s2) continue;
    const tallied = tallyGameScores(m.gameScores);
    if (tallied) {
      s1.pointsWon += tallied.points1;
      s1.pointsLost += tallied.points2;
      s2.pointsWon += tallied.points2;
      s2.pointsLost += tallied.points1;
    }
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
            const pDiff = (sb.pointsWon - sb.pointsLost) - (sa.pointsWon - sa.pointsLost);
            orderedIds.push(pDiff <= 0 ? a : b, pDiff <= 0 ? b : a);
          }
        }
      } else {
        // 3+ way tie: ITTF order -> mini-league game ratio -> mini-league point ratio -> overall game diff -> overall point diff
        const tiedSet = new Set(tied);
        const mini = new Map<
          string,
          { gWon: number; gLost: number; pWon: number; pLost: number }
        >();
        for (const id of tied) mini.set(id, { gWon: 0, gLost: 0, pWon: 0, pLost: 0 });
        for (const m of groupMatches) {
          if (tiedSet.has(m.p1Id) && tiedSet.has(m.p2Id)) {
            if (m.score1 !== null && m.score2 !== null) {
              mini.get(m.p1Id)!.gWon += m.score1;
              mini.get(m.p1Id)!.gLost += m.score2;
              mini.get(m.p2Id)!.gWon += m.score2;
              mini.get(m.p2Id)!.gLost += m.score1;
            }
            const t = tallyGameScores(m.gameScores);
            if (t) {
              mini.get(m.p1Id)!.pWon += t.points1;
              mini.get(m.p1Id)!.pLost += t.points2;
              mini.get(m.p2Id)!.pWon += t.points2;
              mini.get(m.p2Id)!.pLost += t.points1;
            }
          }
        }
        tied.sort((a, b) => {
          const ma = mini.get(a)!;
          const mb = mini.get(b)!;
          const gRatioA = ma.gLost === 0 ? (ma.gWon > 0 ? 999 : 0) : ma.gWon / ma.gLost;
          const gRatioB = mb.gLost === 0 ? (mb.gWon > 0 ? 999 : 0) : mb.gWon / mb.gLost;
          if (Math.abs(gRatioB - gRatioA) > 1e-6) return gRatioB - gRatioA;

          const pRatioA = ma.pLost === 0 ? (ma.pWon > 0 ? 999 : 0) : ma.pWon / ma.pLost;
          const pRatioB = mb.pLost === 0 ? (mb.pWon > 0 ? 999 : 0) : mb.pWon / mb.pLost;
          if (Math.abs(pRatioB - pRatioA) > 1e-6) return pRatioB - pRatioA;

          const sa = statsMap.get(a)!;
          const sb = statsMap.get(b)!;
          const diffA = sa.gamesWon - sa.gamesLost;
          const diffB = sb.gamesWon - sb.gamesLost;
          if (diffB !== diffA) return diffB - diffA;

          const pDiffA = sa.pointsWon - sa.pointsLost;
          const pDiffB = sb.pointsWon - sb.pointsLost;
          if (pDiffB !== pDiffA) return pDiffB - pDiffA;

          return sb.gamesWon - sa.gamesWon;
        });
        orderedIds.push(...tied);
      }
    }
  }

  return orderedIds.map((pid, idx) => {
    const s = statsMap.get(pid)!;
    const rank = idx + 1;
    const pointRatio =
      s.pointsWon + s.pointsLost > 0
        ? s.pointsLost === 0
          ? 99.99
          : Number((s.pointsWon / s.pointsLost).toFixed(2))
        : null;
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
      pointsWon: s.pointsWon,
      pointsLost: s.pointsLost,
      pointDiff: s.pointsWon - s.pointsLost,
      pointRatio,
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
  eventDate?: string;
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
      courtCount: 6,
      eventDate: opts.eventDate?.trim() || undefined,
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
      extra: [],
    },
  };
}

/**
 * Smart 3-way merge when two organizers save simultaneously:
 * preserves server updates for matches that did not change locally while applying local edits.
 */
export function smartMergeTournamentData(
  base: TournamentData | null,
  local: TournamentData,
  server: TournamentData
): TournamentData {
  if (!base) {
    // Without a baseline, preserve server structure & merge any scored matches from local
    const mergedRR = server.roundRobinMatches.map((sm) => {
      const lm = local.roundRobinMatches.find((x) => x.id === sm.id);
      if (!lm) return sm;
      const localHasScore = lm.score1 !== null || lm.score2 !== null || Boolean(lm.winnerId);
      const serverHasScore = sm.score1 !== null || sm.score2 !== null || Boolean(sm.winnerId);
      if (localHasScore && !serverHasScore) return lm;
      return sm;
    });
    return { ...server, roundRobinMatches: mergedRR };
  }

  const baseRRMap = new Map(base.roundRobinMatches.map((m) => [m.id, JSON.stringify(m)]));
  const localRRMap = new Map(local.roundRobinMatches.map((m) => [m.id, m]));
  const mergedRR = server.roundRobinMatches.map((sm) => {
    const lm = localRRMap.get(sm.id);
    if (!lm) return sm;
    const bStr = baseRRMap.get(sm.id);
    const lStr = JSON.stringify(lm);
    const sStr = JSON.stringify(sm);
    if (lStr !== bStr && sStr === bStr) return lm;
    if (lStr !== bStr && sStr !== bStr) return lm; // prefer current user's edit on same match
    return sm;
  });

  const mergeBracket = (
    bBr: BracketConfig | null | undefined,
    lBr: BracketConfig | null | undefined,
    sBr: BracketConfig | null | undefined
  ): BracketConfig | null | undefined => {
    if (!sBr) return lBr;
    if (!lBr || !bBr || lBr.size !== sBr.size) return lBr ?? sBr;
    const baseMap = new Map(bBr.matches.map((m) => [m.id, JSON.stringify(m)]));
    const localMap = new Map(lBr.matches.map((m) => [m.id, m]));
    const mergedMatches = sBr.matches.map((sm) => {
      const lm = localMap.get(sm.id);
      if (!lm) return sm;
      const bStr = baseMap.get(sm.id);
      if (JSON.stringify(lm) !== bStr) return lm;
      return sm;
    });
    return propagateBracket({ ...sBr, matches: mergedMatches });
  };

  return {
    ...server,
    title: local.title !== base.title ? local.title : server.title,
    display:
      JSON.stringify(local.display) !== JSON.stringify(base.display)
        ? local.display
        : server.display,
    settings:
      JSON.stringify(local.settings) !== JSON.stringify(base.settings)
        ? local.settings
        : server.settings,
    participants:
      JSON.stringify(local.participants) !== JSON.stringify(base.participants)
        ? local.participants
        : server.participants,
    groups:
      JSON.stringify(local.groups) !== JSON.stringify(base.groups)
        ? local.groups
        : server.groups,
    roundRobinMatches: mergedRR,
    brackets: {
      main: mergeBracket(base.brackets.main, local.brackets.main, server.brackets.main)!,
      consolation: mergeBracket(
        base.brackets.consolation,
        local.brackets.consolation,
        server.brackets.consolation
      ),
      extra:
        JSON.stringify(local.brackets.extra ?? []) !== JSON.stringify(base.brackets.extra ?? [])
          ? local.brackets.extra
          : server.brackets.extra,
    },
  };
}
