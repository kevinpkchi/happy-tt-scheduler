import { NextResponse } from "next/server";
import { z } from "zod";
import { dbGetTournament, dbUpdateTournament } from "@/lib/db";
import { isTournamentEditableByRequest } from "@/lib/auth";
import { propagateBracket, tallyGameScores } from "@/lib/tournament-engine";
import {
  BracketConfig,
  BracketMatch,
  GameScoreSchema,
  MatchStatusSchema,
  RichNoteSchema,
} from "@/types/tournament";

const SingleMatchPatchSchema = z.object({
  kind: z.enum(["round-robin", "bracket"]),
  bracketKey: z.string().optional(), // "main" | "consolation" | extra bracket id
  bracketSection: z.enum(["winners", "losers", "third-place", "grand-final"]).optional(),
  matchId: z.string().min(1),
  score1: z.number().int().min(0).max(99).nullable().optional(),
  score2: z.number().int().min(0).max(99).nullable().optional(),
  winnerId: z.string().nullable().optional(),
  winnerSlot: z.union([z.literal(1), z.literal(2)]).nullable().optional(),
  gameScores: z.array(GameScoreSchema).max(11).optional(),
  court: z.string().max(24).optional(),
  matchStatus: MatchStatusSchema.optional(),
  note: RichNoteSchema.optional(),
});

/**
 * Atomic single-match patch endpoint.
 * Reads the latest cloud state, patches ONLY the targeted match, and writes back—
 * allowing multiple referees on phones to score different tables concurrently without overwriting each other.
 */
export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const tournament = await dbGetTournament(slug);
    if (!tournament) {
      return NextResponse.json({ error: "找不到此賽事" }, { status: 404 });
    }

    const canEdit = await isTournamentEditableByRequest(tournament);
    if (!canEdit) {
      return NextResponse.json(
        { error: "未取得編輯權限，請先輸入管理者密碼解鎖" },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = SingleMatchPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "場次更新格式不正確", details: parsed.error.issues[0]?.message },
        { status: 400 }
      );
    }

    const patch = parsed.data;
    const nextData = structuredClone(tournament.data);

    if (patch.kind === "round-robin") {
      const idx = nextData.roundRobinMatches.findIndex((m) => m.id === patch.matchId);
      if (idx === -1) {
        return NextResponse.json({ error: "找不到指定循環賽場次" }, { status: 404 });
      }
      const prev = nextData.roundRobinMatches[idx];
      let nextScore1 = patch.score1 !== undefined ? patch.score1 : prev.score1;
      let nextScore2 = patch.score2 !== undefined ? patch.score2 : prev.score2;
      let nextWinnerId = patch.winnerId !== undefined ? patch.winnerId : prev.winnerId;

      if (patch.gameScores !== undefined) {
        const tallied = tallyGameScores(patch.gameScores);
        if (tallied) {
          nextScore1 = tallied.score1;
          nextScore2 = tallied.score2;
          if (tallied.score1 !== tallied.score2) {
            nextWinnerId = tallied.score1 > tallied.score2 ? prev.p1Id : prev.p2Id;
          }
        }
      } else if (
        patch.winnerId === undefined &&
        nextScore1 !== null &&
        nextScore2 !== null &&
        nextScore1 !== nextScore2
      ) {
        nextWinnerId = nextScore1 > nextScore2 ? prev.p1Id : prev.p2Id;
      }

      const nextStatus =
        patch.matchStatus ??
        (nextWinnerId || (nextScore1 !== null && nextScore2 !== null)
          ? "completed"
          : prev.matchStatus);

      nextData.roundRobinMatches[idx] = {
        ...prev,
        score1: nextScore1,
        score2: nextScore2,
        winnerId: nextWinnerId,
        gameScores: patch.gameScores !== undefined ? patch.gameScores : prev.gameScores,
        court: patch.court !== undefined ? patch.court : prev.court,
        matchStatus: nextStatus,
        note: patch.note !== undefined ? patch.note : prev.note,
      };
    } else {
      const targetKey = patch.bracketKey || "main";
      const updateBracketMatch = (br: BracketConfig): BracketConfig => {
        const patchOne = (m: BracketMatch): BracketMatch => {
          let s1 = patch.score1 !== undefined ? patch.score1 : m.score1;
          let s2 = patch.score2 !== undefined ? patch.score2 : m.score2;
          let wSlot = patch.winnerSlot !== undefined ? patch.winnerSlot : m.winnerSlot;

          if (patch.gameScores !== undefined) {
            const tallied = tallyGameScores(patch.gameScores);
            if (tallied) {
              s1 = tallied.score1;
              s2 = tallied.score2;
              if (tallied.score1 !== tallied.score2) {
                wSlot = tallied.score1 > tallied.score2 ? 1 : 2;
              }
            }
          } else if (
            patch.winnerSlot === undefined &&
            s1 !== null &&
            s2 !== null &&
            s1 !== s2
          ) {
            wSlot = s1 > s2 ? 1 : 2;
          }

          const nextStatus =
            patch.matchStatus ??
            (wSlot !== null ? "completed" : m.matchStatus);

          return {
            ...m,
            score1: s1,
            score2: s2,
            winnerSlot: wSlot,
            gameScores: patch.gameScores !== undefined ? patch.gameScores : m.gameScores,
            court: patch.court !== undefined ? patch.court : m.court,
            matchStatus: nextStatus,
            note: patch.note !== undefined ? patch.note : m.note,
          };
        };

        if (patch.bracketSection === "third-place" && br.thirdPlaceMatch?.id === patch.matchId) {
          return propagateBracket({
            ...br,
            thirdPlaceMatch: patchOne(br.thirdPlaceMatch),
          });
        }
        if (patch.bracketSection === "grand-final" && br.grandFinalMatch?.id === patch.matchId) {
          return propagateBracket({
            ...br,
            grandFinalMatch: patchOne(br.grandFinalMatch),
          });
        }
        if (patch.bracketSection === "losers" && br.losersMatches) {
          return propagateBracket({
            ...br,
            losersMatches: br.losersMatches.map((m) =>
              m.id === patch.matchId ? patchOne(m) : m
            ),
          });
        }
        return propagateBracket({
          ...br,
          matches: br.matches.map((m) => (m.id === patch.matchId ? patchOne(m) : m)),
        });
      };

      if (targetKey === "main") {
        nextData.brackets.main = updateBracketMatch(nextData.brackets.main);
      } else if (targetKey === "consolation" && nextData.brackets.consolation) {
        nextData.brackets.consolation = updateBracketMatch(nextData.brackets.consolation);
      } else if (nextData.brackets.extra) {
        nextData.brackets.extra = nextData.brackets.extra.map((b) =>
          b.id === targetKey ? updateBracketMatch(b) : b
        );
      }
    }

    const updated = await dbUpdateTournament(slug, nextData);
    if (!updated) {
      return NextResponse.json({ error: "更新失敗" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      data: updated.data,
      updatedAt: updated.updatedAt,
    });
  } catch (err) {
    console.error("PATCH /api/tournaments/[slug]/match error:", err);
    return NextResponse.json({ error: "更新場次比分時發生錯誤" }, { status: 500 });
  }
}
