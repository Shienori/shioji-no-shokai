export type MainTabId = "home" | "contracts" | "fleet";

interface TabBarProps {
  activeTab: MainTabId;
  onChange: (tab: MainTabId) => void;
  /** 依頼タブに付ける小さな印（受けられる依頼の件数など）。 */
  contractsBadge?: number;
}

const TABS: { id: MainTabId; label: string; icon: string }[] = [
  { id: "home", label: "ホーム", icon: "⚓" },
  { id: "contracts", label: "依頼", icon: "📜" },
  { id: "fleet", label: "船団", icon: "⛴" },
];

/** 画面下に固定したタブ。 */
export function TabBar({ activeTab, onChange, contractsBadge }: TabBarProps) {
  return (
    <nav className="bottom-tabs" aria-label="画面の切り替え">
      {TABS.map((tab) => (
        <button key={tab.id} type="button" className={`bottom-tab${activeTab === tab.id ? " active" : ""}`} aria-current={activeTab === tab.id ? "page" : undefined} onClick={() => onChange(tab.id)}>
          <span className="bottom-tab-icon" aria-hidden="true">{tab.icon}</span>
          <span className="bottom-tab-label">{tab.label}</span>
          {tab.id === "contracts" && contractsBadge ? <span className="bottom-tab-badge" aria-label={`受けられる依頼${contractsBadge}件`}>{contractsBadge}</span> : null}
        </button>
      ))}
    </nav>
  );
}
