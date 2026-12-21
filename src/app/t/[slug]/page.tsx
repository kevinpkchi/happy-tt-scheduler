import type { Metadata } from "next";
import Link from "next/link";
import { dbGetSystemSettings, dbGetTournament } from "@/lib/db";
import { getAuthContext, isTournamentEditableByRequest } from "@/lib/auth";
import { computeBracketRankings } from "@/lib/tournament-engine";
import { isBracketConfigured } from "@/lib/og-bracket";
import { TournamentWorkspace } from "@/components/TournamentWorkspace";
import { resolveTickerMessages } from "@/types/tournament";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tournament = await dbGetTournament(slug);

  if (!tournament) {
    return {
      title: "找不到此賽事 | 快樂小周末賽程助手",
      description: "此賽事連結不存在或已被移除。",
    };
  }

  const { data } = tournament;
  const version = new Date(tournament.updatedAt).getTime() || Date.now();
  const ogImageUrl = `/api/tournaments/${encodeURIComponent(tournament.slug)}/og?v=${version}`;
  const modeLabel = data.settings.mode === "doubles" ? "雙打" : "單打";

  const summaryParts: string[] = [];
  if (isBracketConfigured(data.brackets.main)) {
    const rankings = computeBracketRankings(
      data.brackets.main,
      data.participants,
      data.settings.mode
    );
    if (rankings.champion) summaryParts.push(`冠軍：${rankings.champion}`);
    if (rankings.runnerUp) summaryParts.push(`亞軍：${rankings.runnerUp}`);
    if (rankings.thirdPlace.length > 0) {
      summaryParts.push(`季軍：${rankings.thirdPlace.join(" / ")}`);
    }
    summaryParts.push(`${data.brackets.main.size} 強單淘汰（${modeLabel}）`);
  } else if (data.participants.length > 0) {
    summaryParts.push(
      `共 ${data.participants.length} 位選手・${data.groups.length} 組分組循環賽（${modeLabel}）`
    );
  } else {
    summaryParts.push(`${modeLabel}賽程籌備中`);
  }

  if (data.display.subtitle) {
    summaryParts.push(data.display.subtitle);
  }

  const description = `${summaryParts.join(" · ")}｜點擊查看完整分組與即時賽況`;
  const pageTitle = `${data.title} | 快樂小周末賽程助手`;

  return {
    title: pageTitle,
    description,
    openGraph: {
      type: "website",
      siteName: "快樂小周末賽程助手 | Friday Night Ping Pong Club Scheduler",
      url: `/t/${tournament.slug}`,
      title: data.title,
      description,
      images: [
        {
          url: ogImageUrl,
          width: 1200,
          height: 630,
          alt: `${data.title} 賽程圖`,
          type: "image/png",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: data.title,
      description,
      images: [ogImageUrl],
    },
  };
}

export default async function TournamentPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tournament = await dbGetTournament(slug);

  if (!tournament) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface text-on-surface p-6">
        <div className="max-w-md w-full rounded-lg bg-surface-container-lowest border border-outline-variant p-8 text-center space-y-4 paper-shadow">
          <div className="font-mono text-4xl font-bold text-secondary">404</div>
          <h1 className="font-serif text-xl font-bold text-on-surface">
            找不到此賽事網址
          </h1>
          <p className="text-sm text-on-surface-variant">
            賽事代號{" "}
            <code className="px-1.5 py-0.5 rounded bg-surface-container-low border border-outline-variant text-primary font-mono text-xs">
              {slug}
            </code>{" "}
            不存在或已被移除，請確認連結是否正確。
          </p>
          <div className="pt-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded bg-primary text-on-primary font-semibold text-sm hover:bg-primary-container transition-colors"
            >
              回到首頁建立新賽事
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const [canEditCookie, sysSettings, auth] = await Promise.all([
    isTournamentEditableByRequest(tournament),
    dbGetSystemSettings(),
    getAuthContext(),
  ]);

  const canEdit = auth.isAdvanced && canEditCookie;
  const tickerMessages = resolveTickerMessages(sysSettings);

  return (
    <TournamentWorkspace
      slug={tournament.slug}
      initialData={tournament.data}
      initialCanEdit={canEdit}
      isAdvancedUser={auth.isAdvanced}
      isSignedIn={Boolean(auth.user)}
      initialUpdatedAt={tournament.updatedAt}
      livePollIntervalSeconds={sysSettings.livePollIntervalSeconds}
      enableAutoRefreshDefault={sysSettings.enableAutoRefreshDefault}
      tickerMessages={tickerMessages}
      tickerIntervalSeconds={sysSettings.tickerIntervalSeconds}
    />
  );
}
