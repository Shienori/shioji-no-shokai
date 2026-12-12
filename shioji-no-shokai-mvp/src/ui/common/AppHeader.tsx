import { formatDateTime } from "../../domain/time/time";
import { formatGold } from "../presenters/money";

export function AppHeader({ money, currentGameTime }: { money: number; currentGameTime: number }) {
  return (
    <header className="app-header">
      <div>
        <h1>潮路の商会</h1>
        <p className="time">{formatDateTime(currentGameTime)}</p>
      </div>
      <div className="money" aria-label="所持金">{formatGold(money)}</div>
    </header>
  );
}
