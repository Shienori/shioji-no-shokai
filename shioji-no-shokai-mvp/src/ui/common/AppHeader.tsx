import { formatGameTime } from "../../domain/time/time";
import { version } from "../../../package.json";

const APP_VERSION = `v${version}`;
const BUILD_NAME = import.meta.env.VITE_BUILD_NAME ?? "local";

export function AppHeader({ money, currentGameTime }: { money: number; currentGameTime: number }) {

  return (
    <header className="app-header">
      <div>
        <h1>潮路の商会</h1>
        <p className="time">{formatGameTime(currentGameTime)}</p>
        <p className="app-version">{APP_VERSION} / {BUILD_NAME}</p>
      </div>
      <div className="money">{money}G</div>
    </header>
  );
}
