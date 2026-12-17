"use client";

import { useEffect, useRef, useState } from "react";
import {
  BOT_LEVELS,
  BOT_LEVEL_NAMES,
  DEFAULT_TARGET,
  boardOf,
  fmt,
  type BotLevel,
  type GameSettings,
} from "../lib/engine";

const TARGETS = [25_000, 50_000, DEFAULT_TARGET, 250_000];
/** Custom winning amounts: above the $1000 everyone may start with, and short of forever. */
export const MIN_TARGET = 2_000;
export const MAX_TARGET = 1_000_000_000;
const CUSTOM = "custom";

/** Digits only ("$75,000" → 75000); NaN when there are none. */
const parseAmount = (text: string) => {
  const digits = text.replace(/\D/g, "");
  return digits ? Number(digits) : NaN;
};
const validTarget = (amount: number) => amount >= MIN_TARGET && amount <= MAX_TARGET;

interface GameSettingsFieldsProps {
  settings: GameSettings;
  hasBots: boolean;
  disabled?: boolean;
  /** Online lobbies also offer simultaneous turns. */
  online?: boolean;
  onChange: (change: Partial<GameSettings>) => void;
}

export default function GameSettingsFields({ settings, hasBots, disabled, online, onChange }: GameSettingsFieldsProps) {
  const { target, botLevel, startWithCash, balancedCareers, simultaneous = false } = settings;
  // "Custom…" stays picked while its amount is being typed, even if that matches a preset.
  const [customPicked, setCustomPicked] = useState(false);
  const custom = customPicked || !TARGETS.includes(target);

  return (
    <>
      <div className={custom ? "setup-target setup-target-custom" : "setup-target"}>
        <label htmlFor="stock-target">Winning amount</label>
        {custom ? (
          // The typed amount takes the picker's place; ✕ goes back to the presets.
          <CustomTarget
            target={target}
            autoFocus={customPicked}
            disabled={disabled}
            onChange={(amount) => onChange({ target: amount })}
            onReset={() => {
              setCustomPicked(false);
              if (target !== DEFAULT_TARGET) onChange({ target: DEFAULT_TARGET });
            }}
          />
        ) : (
          <select
            id="stock-target"
            value={target}
            disabled={disabled}
            onChange={(event) => {
              const value = event.currentTarget.value;
              setCustomPicked(value === CUSTOM);
              if (value !== CUSTOM) onChange({ target: Number(value) });
            }}
          >
            {TARGETS.map((amount) => (
              <option key={amount} value={amount}>
                ${fmt(amount)}
                {amount === DEFAULT_TARGET ? " (standard)" : ""}
              </option>
            ))}
            <option value={CUSTOM}>Custom…</option>
          </select>
        )}
      </div>
      <label className="setup-target">
        <span>Board</span>
        <select
          value={boardOf(settings)}
          disabled={disabled}
          onChange={(event) => {
            const board = event.currentTarget.value;
            onChange({ bigBoard: board === "big", bullBear: board === "bullbear" });
          }}
        >
          <option value="classic">Classic</option>
          <option value="big">Big Board (avenues)</option>
          <option value="bullbear">Bull &amp; Bear (big swings)</option>
        </select>
      </label>
      <button
        type="button"
        className="stock-cash-switch"
        role="switch"
        aria-checked={startWithCash}
        disabled={disabled}
        onClick={() => onChange({ startWithCash: !startWithCash })}
      >
        <span>Everyone starts with $1000</span>
        <span className={startWithCash ? "switch switch-on" : "switch"} aria-hidden="true">
          <span />
        </span>
      </button>
      <button
        type="button"
        className="stock-cash-switch"
        role="switch"
        aria-checked={balancedCareers}
        disabled={disabled}
        title="Policeman pays $150 and Prospector $600, so every occupation pays the same per throw on average"
        onClick={() => onChange({ balancedCareers: !balancedCareers })}
      >
        <span>Balanced occupations</span>
        <span className={balancedCareers ? "switch switch-on" : "switch"} aria-hidden="true">
          <span />
        </span>
      </button>
      {online && (
        <button
          type="button"
          className="stock-cash-switch"
          role="switch"
          aria-checked={simultaneous}
          disabled={disabled}
          title="Everyone takes their turn at the same time, in private: 60 seconds to sell and roll, then 60 to buy and sell"
          onClick={() => onChange({ simultaneous: !simultaneous })}
        >
          <span>Simultaneous turns</span>
          <span className={simultaneous ? "switch switch-on" : "switch"} aria-hidden="true">
            <span />
          </span>
        </button>
      )}
      {hasBots && (
        <label className="setup-target">
          <span>Bots</span>
          <select
            value={botLevel}
            disabled={disabled}
            onChange={(event) => onChange({ botLevel: event.currentTarget.value as BotLevel })}
          >
            {BOT_LEVELS.map((level) => (
              <option key={level} value={level}>
                {BOT_LEVEL_NAMES[level]}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

/**
 * The "Custom…" amount box. It keeps what's typed and saves it (after a pause, on Enter or on
 * leaving the box) only when it's in range, so an online room isn't written every keystroke.
 * The box itself is never disabled while the room saves: that would drop the keyboard mid-typing.
 */
function CustomTarget({
  target,
  autoFocus,
  disabled,
  onChange,
  onReset,
}: {
  target: number;
  autoFocus: boolean;
  disabled?: boolean;
  onChange: (amount: number) => void;
  onReset: () => void;
}) {
  const [text, setText] = useState(() => fmt(target));
  const [shown, setShown] = useState(target);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Changed elsewhere (the host's other device): show the new amount.
  if (shown !== target) {
    setShown(target);
    if (parseAmount(text) !== target) setText(fmt(target));
  }
  const amount = parseAmount(text);
  const valid = validTarget(amount);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const save = (value: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (validTarget(value) && value !== target) onChange(value);
  };

  return (
    <>
      <span className={valid ? "setup-custom" : "setup-custom setup-custom-bad"}>
        <span aria-hidden="true">$</span>
        <input
          id="stock-target"
          inputMode="numeric"
          enterKeyHint="done"
          maxLength={13}
          aria-describedby={valid ? undefined : "stock-target-hint"}
          aria-invalid={!valid}
          autoFocus={autoFocus}
          value={text}
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const value = parseAmount(event.currentTarget.value);
            // Commas go in as you type; an empty box stays empty.
            setText(Number.isNaN(value) ? "" : fmt(value));
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(() => save(value), 700);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              save(amount);
              event.currentTarget.blur();
            }
          }}
          onBlur={() => {
            save(amount);
            if (!valid) setText(fmt(target));
          }}
        />
        <button
          type="button"
          className="setup-custom-reset"
          aria-label="Back to the usual amounts"
          title="Back to the usual amounts"
          disabled={disabled}
          // Keep the keyboard's blur from saving a half-typed amount first.
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            if (timer.current) clearTimeout(timer.current);
            timer.current = null;
            onReset();
          }}
        >
          ✕
        </button>
      </span>
      {!valid && (
        <span className="setup-custom-hint" id="stock-target-hint">
          From ${fmt(MIN_TARGET)} to ${fmt(MAX_TARGET)}
        </span>
      )}
    </>
  );
}
