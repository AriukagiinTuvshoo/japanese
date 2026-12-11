import { useState } from "react";
import { useStore } from "../lib/store";
import { Card, PageHeader, Tabs } from "../components/ui";
import { BackupPanel, Profile, Settings } from "../components/AccountModal";
import { ui } from "../lib/i18n";

type Tab = "profile" | "settings" | "backup";

export default function Account() {
  const { doc } = useStore();
  const language = doc.profile.language ?? "mn";
  const t = ui[language];
  const [tab, setTab] = useState<Tab>("profile");

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        jp="人 · プロフィール"
        title={t.accountPageTitle}
        sub={t.localOnlyPageSub}
      />
      <Card className="p-0">
        <div className="border-b border-sumi-900/10 px-5 py-3">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { id: "profile", label: t.profileTab, icon: "人" },
              { id: "settings", label: t.studySettingsTab, icon: "設" },
              { id: "backup", label: t.backupTab, icon: "雲" },
            ]}
          />
        </div>
        <div className="px-5 py-6 sm:px-7">
          {tab === "profile" && <Profile onOpenBackup={() => setTab("backup")} />}
          {tab === "settings" && <Settings />}
          {tab === "backup" && <BackupPanel />}
        </div>
      </Card>
    </div>
  );
}
