import { QuitApp } from "@/components/QuitApp";
import { buildPublicStatus } from "@/lib/public-status";

export const dynamic = "force-dynamic";

export default async function FriendsPage() {
  const status = await buildPublicStatus();
  if (!status.authState.isFriendAuthorized && !status.authState.isOwner) {
    return (
      <QuitApp
        initialStatus={null}
        lockedMeta={{
          profileName: status.profile.name,
          resolutionYear: status.profile.resolutionYear,
          hasFriendsPasscode: status.authState.hasFriendsPasscode,
        }}
        initialMode="friends"
      />
    );
  }
  return <QuitApp initialStatus={status} initialMode="friends" />;
}
