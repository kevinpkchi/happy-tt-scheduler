import Link from "next/link";
import { dbGetTournament } from "@/lib/db";
import { isTournamentEditableByRequest } from "@/lib/auth";
import { TournamentWorkspace } from "@/components/TournamentWorkspace";

export const dynamic = "force-dynamic";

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

  const canEdit = await isTournamentEditableByRequest(tournament);

  return (
    <TournamentWorkspace
      slug={tournament.slug}
      initialData={tournament.data}
      initialCanEdit={canEdit}
      initialUpdatedAt={tournament.updatedAt}
    />
  );
}
