import { Moon, Sun, SunMoon } from "lucide-react";
import { applyTheme } from "./theme.js";
import { useLayout } from "../store.js";

const MODES = [
  { id: "automatic", label: "Automatic", Icon: SunMoon },
  { id: "light", label: "Light", Icon: Sun },
  { id: "dark", label: "Dark", Icon: Moon },
];

export function ThemeSwitcher() {
  const themeMode = useLayout((state) => state.themeMode);
  const setThemeMode = useLayout((state) => state.setThemeMode);

  function selectTheme(mode) {
    setThemeMode(mode);
    applyTheme(mode);
  }

  return (
    <div className="theme-switcher" role="group" aria-label="Color theme">
      {MODES.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className="theme-switcher-option"
          aria-pressed={themeMode === id}
          title={label + " theme"}
          onClick={() => selectTheme(id)}
        >
          <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
