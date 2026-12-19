"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type UiStyle = "arena" | "washi";
export type ColorMode = "dark" | "light";

interface AppearanceContextValue {
  uiStyle: UiStyle;
  colorMode: ColorMode;
  setUiStyle: (next: UiStyle) => void;
  setColorMode: (next: ColorMode) => void;
  toggleColorMode: () => void;
}

const AppearanceContext = createContext<AppearanceContextValue>({
  uiStyle: "arena",
  colorMode: "dark",
  setUiStyle: () => {},
  setColorMode: () => {},
  toggleColorMode: () => {},
});

function applyToDom(style: UiStyle, mode: ColorMode) {
  const el = document.documentElement;
  el.setAttribute("data-ui-style", style);
  el.setAttribute("data-mode", mode);
  if (mode === "dark") {
    el.classList.add("dark");
  } else {
    el.classList.remove("dark");
  }
}

export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const [uiStyle, setUiStyleState] = useState<UiStyle>("arena");
  const [colorMode, setColorModeState] = useState<ColorMode>("dark");

  useEffect(() => {
    try {
      const savedStyle = localStorage.getItem("tt_ui_style") as UiStyle | null;
      const savedMode = localStorage.getItem("tt_ui_mode") as ColorMode | null;
      const style: UiStyle =
        savedStyle === "arena" || savedStyle === "washi" ? savedStyle : "arena";
      const mode: ColorMode =
        savedMode === "dark" || savedMode === "light"
          ? savedMode
          : style === "washi"
            ? "light"
            : "dark";
      setUiStyleState(style);
      setColorModeState(mode);
      applyToDom(style, mode);
    } catch {
      applyToDom("arena", "dark");
    }
  }, []);

  const setUiStyle = (next: UiStyle) => {
    setUiStyleState(next);
    // When switching style explicitly, pick that style's signature mode if user hasn't forced otherwise
    const recommendedMode: ColorMode = next === "washi" ? "light" : "dark";
    setColorModeState(recommendedMode);
    applyToDom(next, recommendedMode);
    try {
      localStorage.setItem("tt_ui_style", next);
      localStorage.setItem("tt_ui_mode", recommendedMode);
    } catch {}
  };

  const setColorMode = (next: ColorMode) => {
    setColorModeState(next);
    applyToDom(uiStyle, next);
    try {
      localStorage.setItem("tt_ui_mode", next);
    } catch {}
  };

  const toggleColorMode = () => {
    setColorMode(colorMode === "dark" ? "light" : "dark");
  };

  return (
    <AppearanceContext.Provider
      value={{ uiStyle, colorMode, setUiStyle, setColorMode, toggleColorMode }}
    >
      {children}
    </AppearanceContext.Provider>
  );
}

export function useAppearance() {
  return useContext(AppearanceContext);
}
