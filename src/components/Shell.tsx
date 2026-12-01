import type { ReactNode } from "react";
import { cx } from "../lib/styles.ts";
import { ThemeToggle } from "./ThemeToggle.tsx";

type ShellProps = {
  title: string;
  subtitle?: string;
  embed?: boolean;
  actions?: ReactNode;
  /** Sits between the title and `actions` in the header. */
  center?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

export function Shell({ title, subtitle, embed = false, actions, center, footer, children }: ShellProps) {
  return (
    <div className={embed ? "min-h-screen bg-wash p-2" : "min-h-screen px-3 py-4 sm:px-5 sm:py-6"}>
      <div className="mx-auto flex w-full max-w-[1160px] flex-col gap-4">
        {!embed ? (
          <div className="flex w-full justify-center">
            <div
              className="flex w-full max-w-[1160px] items-center justify-center border-[3px] border-[#0a0a0a] bg-[#ace8c8] px-4 py-3 sm:px-8 sm:py-5"
              style={{ borderRadius: "22px 12px 8px 20px" }}
            >
              <div className="flex items-center gap-[0.4em] text-[clamp(1.35rem,7.2vw,6.75rem)]">
                <p
                  className="m-0 leading-none"
                  style={{
                    fontFamily: '"Press Start 2P", ui-monospace, monospace',
                    color: "#ffffff",
                    WebkitTextStroke: "0.12em #0a0a0a",
                    paintOrder: "stroke fill",
                  }}
                >
                  JobYeti
                </p>
                <img src="/jobyeti.png" alt="JobYeti mascot" className="h-[1.2em] w-auto shrink-0" />
              </div>
            </div>
          </div>
        ) : null}
        <div
          className={cx(
            "flex min-h-[calc(100vh-2rem)] flex-col overflow-hidden border-[3px] border-black bg-white",
            embed ? "rounded-[20px]" : "rounded-[24px] sm:rounded-[28px]",
          )}
        >
          <header
            className={cx(
              "border-b-[3px] border-black",
              embed ? "px-4 py-4" : "px-5 py-5 sm:px-7 sm:py-6",
              center
                ? "flex flex-col gap-3 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:items-center lg:gap-x-4"
                : "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between",
            )}
          >
            <div className="flex items-center gap-3.5">
              <Mark />
              <div>
                <h1
                  className={cx(
                    "font-semibold leading-none tracking-[-0.04em] text-ink",
                    embed ? "text-[1.35rem]" : "text-[1.7rem] sm:text-[1.85rem]",
                  )}
                >
                  {title}
                </h1>
                {subtitle ? <p className="mt-1.5 text-sm text-muted">{subtitle}</p> : null}
              </div>
            </div>
            {center ? <div className="flex min-w-0 justify-start lg:justify-center">{center}</div> : null}
            <div className={cx("flex flex-wrap items-center gap-2", Boolean(center) && "lg:justify-end")}>
              {actions}
              <ThemeToggle />
            </div>
          </header>
          <div className={cx("dot-bg flex-1", embed ? "px-3 py-3" : "px-4 py-4 sm:px-6 sm:py-6")}>
            {children}
          </div>
          {footer && !embed ? (
            <footer className="border-t-[3px] border-black px-5 py-3 text-xs text-muted sm:px-7">{footer}</footer>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Mark() {
  return (
    <div
      className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-fill shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]"
      aria-hidden="true"
    >
      <svg width="22" height="22" viewBox="0 0 22 22" fill="none">
        <circle cx="5" cy="11" r="2.05" fill="#8fd4b4" />
        <circle cx="11" cy="11" r="2.05" fill="#ffffff" />
        <circle cx="17" cy="11" r="2.05" fill="#e7c48a" />
      </svg>
    </div>
  );
}
