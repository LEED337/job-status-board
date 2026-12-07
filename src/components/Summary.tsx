import { useEffect, useId, useMemo, useState } from "react";
import {
  ArcElement,
  Chart as ChartJS,
  DoughnutController,
  Legend,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Doughnut } from "react-chartjs-2";
import {
  countByStatus,
  countNotHiredSplits,
  dayDistance,
  formatTime,
  interviewDate,
  type Scheduled,
} from "../lib/board.ts";
import { STATUS_META } from "../lib/status.ts";
import { STATUSES, type Application, type ApplicationStatus } from "../types.ts";
import { CalendarIcon, ChevronIcon } from "./Icons.tsx";
import { RoleTitle } from "./RoleTitle.tsx";

ChartJS.register(ArcElement, DoughnutController, Tooltip, Legend);

type SummaryProps = {
  applications: Application[];
  now: Date;
};

/** Hole is about 58% of the square, matching the previous center disc. */
const CUTOUT = "58%";
const CENTER_FILL = "#10101a";
const CENTER_RING = "#000000";
/** Inner ring stroke as a fraction of the hole radius. */
const CENTER_RING_SCALE = 0.32;
/** Outline on every status wedge, in CSS pixels. Chart.js insets it inside the arc. */
const WEDGE_BORDER = 2;
/** Hired is a fixed 1/16 of the circle, centered on 12 o'clock. */
const HIRED_TURN = -11.25;

type StatusSlice = {
  status: ApplicationStatus;
  count: number;
  weight: number;
};

function chartSlices(key: string): { slices: SliceModel; rotation: number } {
  const values = key.split(",").map(Number);
  const counts = STATUSES.map((status, index) => ({ status, count: values[index] ?? 0 }));
  const hired = counts.find((item) => item.status === "Hired")?.count ?? 0;
  const present = counts.filter((item) => item.count > 0);
  if (hired <= 0) {
    return {
      rotation: 0,
      slices: {
        items: present.map((item) => ({ ...item, weight: item.count })),
        spacer: false,
      },
    };
  }
  const others = counts.filter((item) => item.status !== "Hired" && item.count > 0);
  const otherTotal = others.reduce((sum, item) => sum + item.count, 0);
  const items: StatusSlice[] = [{ status: "Hired", count: hired, weight: 1 }];
  let used = 0;
  others.forEach((item, index) => {
    const weight = index === others.length - 1 ? 15 - used : (item.count / otherTotal) * 15;
    used += weight;
    items.push({ ...item, weight });
  });
  return {
    rotation: HIRED_TURN,
    slices: { items, spacer: otherTotal === 0 },
  };
}

type SliceModel = {
  items: StatusSlice[];
  /** Transparent remainder so a lone Hired wedge stays 1/16 of the circle. */
  spacer: boolean;
};

function finite(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

const centerDisc: Plugin<"doughnut"> = {
  id: "centerDisc",
  afterDatasetsDraw(chart) {
    const element = chart.getDatasetMeta(0).data[0];
    if (!(element instanceof ArcElement)) return;
    const { x, y, innerRadius } = element.getProps(["x", "y", "innerRadius"], true);
    if (!finite(x) || !finite(y) || !finite(innerRadius) || innerRadius <= 0) return;
    const ring = innerRadius * CENTER_RING_SCALE;
    const { ctx } = chart;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, innerRadius, 0, Math.PI * 2);
    ctx.fillStyle = CENTER_FILL;
    ctx.fill();
    ctx.lineWidth = ring;
    ctx.strokeStyle = CENTER_RING;
    ctx.stroke();
    ctx.restore();
  },
};

/** Trophy centered in the gold Hired wedge. Drawn after the arcs so it sits on the gold. */
const hiredTrophy: Plugin<"doughnut"> = {
  id: "hiredTrophy",
  afterDatasetsDraw(chart) {
    const labels = chart.data.labels ?? [];
    const index = labels.findIndex((label) => label === "Hired");
    if (index < 0) return;
    const element = chart.getDatasetMeta(0).data[index];
    if (!(element instanceof ArcElement)) return;
    const { x, y, startAngle, endAngle, innerRadius, outerRadius } = element.getProps(
      ["x", "y", "startAngle", "endAngle", "innerRadius", "outerRadius"],
      false,
    );
    const optionOffset = element.options.offset;
    const offset = finite(optionOffset) ? optionOffset : 0;
    if (!finite(x) || !finite(y) || !finite(startAngle) || !finite(endAngle)) return;
    if (!finite(innerRadius) || !finite(outerRadius) || outerRadius <= innerRadius) return;
    let sweep = endAngle - startAngle;
    if (sweep < 0) sweep += Math.PI * 2;
    if (sweep < 0.04) return;
    const mid = startAngle + sweep / 2;
    const centerX = x + Math.cos(mid) * offset;
    const centerY = y + Math.sin(mid) * offset;
    const safeInner = innerRadius * (1 + CENTER_RING_SCALE / 2 + 0.02);
    const safeOuter = outerRadius - WEDGE_BORDER - 2;
    const thickness = safeOuter - safeInner;
    if (thickness < 8) return;
    const midRadius = (safeInner + safeOuter) / 2;
    const arcLength = midRadius * sweep;
    const height = Math.min(thickness * 0.84, (arcLength * 0.74) / 0.82);
    if (height < 10) return;
    const trophyX = centerX + Math.cos(mid) * midRadius;
    const trophyY = centerY + Math.sin(mid) * midRadius;
    const { ctx } = chart;
    ctx.save();
    ctx.beginPath();
    ctx.arc(centerX, centerY, outerRadius - WEDGE_BORDER - 1, startAngle, endAngle);
    ctx.arc(centerX, centerY, safeInner, endAngle, startAngle, true);
    ctx.closePath();
    ctx.clip();
    drawTrophy(ctx, trophyX, trophyY, height);
    ctx.restore();
  },
};

function drawTrophy(ctx: CanvasRenderingContext2D, x: number, y: number, height: number) {
  const unit = height / 26;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "#1a1200";
  ctx.strokeStyle = "#1a1200";
  ctx.lineWidth = Math.max(1.25, height * 0.065);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-7 * unit, -12 * unit);
  ctx.lineTo(7 * unit, -12 * unit);
  ctx.lineTo(4.6 * unit, 1.4 * unit);
  ctx.quadraticCurveTo(0, 4.4 * unit, -4.6 * unit, 1.4 * unit);
  ctx.closePath();
  ctx.fill();

  ctx.fillRect(-8 * unit, -13.4 * unit, 16 * unit, 2.1 * unit);

  ctx.beginPath();
  ctx.arc(-7.4 * unit, -6.2 * unit, 3.1 * unit, Math.PI * 0.45, Math.PI * 1.55);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(7.4 * unit, -6.2 * unit, 3.1 * unit, Math.PI * 1.45, Math.PI * 0.55);
  ctx.stroke();

  ctx.fillRect(-1.5 * unit, 2.6 * unit, 3 * unit, 4.4 * unit);

  ctx.beginPath();
  ctx.moveTo(-6.4 * unit, 7.2 * unit);
  ctx.lineTo(6.4 * unit, 7.2 * unit);
  ctx.lineTo(5 * unit, 11.2 * unit);
  ctx.lineTo(-5 * unit, 11.2 * unit);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const DOUGHNUT_PLUGINS = [centerDisc, hiredTrophy];

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = () => setReduced(media.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

function chartLabel(counts: Record<ApplicationStatus, number>, total: number): string {
  const noun = total === 1 ? "application" : "applications";
  const parts = STATUSES.map((status) => `${counts[status]} ${status}`);
  return `${total} ${noun}: ${parts.join(", ")}.`;
}

function countsKey(counts: Record<ApplicationStatus, number>): string {
  return STATUSES.map((status) => counts[status]).join(",");
}

function StatusDoughnut({
  counts,
  total,
  reduced,
  label,
}: {
  counts: Record<ApplicationStatus, number>;
  total: number;
  reduced: boolean;
  label: string;
}) {
  const key = countsKey(counts);
  const { data, options } = useMemo(() => {
    const { slices, rotation } = chartSlices(key);
    const empty = slices.items.length === 0;
    const labels = empty ? ["No applications"] : slices.items.map((slice) => slice.status);
    const weights = empty ? [1] : slices.items.map((slice) => slice.weight);
    const colors = empty ? ["#d0d0d0"] : slices.items.map((slice) => STATUS_META[slice.status].soft);
    const borders = empty ? ["#d0d0d0"] : slices.items.map(() => "#111111");
    const borderWidths = empty ? [0] : slices.items.map(() => WEDGE_BORDER);
    const hoverOffsets = empty ? [0] : slices.items.map(() => 6);
    if (slices.spacer) {
      labels.push("");
      weights.push(15);
      colors.push("rgba(0,0,0,0)");
      borders.push("rgba(0,0,0,0)");
      borderWidths.push(0);
      hoverOffsets.push(0);
    }
    const chartData: ChartData<"doughnut", number[], string> = {
      labels,
      datasets: [
        {
          data: weights,
          backgroundColor: colors,
          hoverBackgroundColor: colors,
          borderColor: borders,
          hoverBorderColor: borders,
          borderWidth: borderWidths,
          hoverBorderWidth: borderWidths,
          borderAlign: "inner",
          hoverOffset: hoverOffsets,
        },
      ],
    };
    const chartOptions: ChartOptions<"doughnut"> = {
      responsive: true,
      maintainAspectRatio: false,
      cutout: CUTOUT,
      rotation,
      radius: "94%",
      animation: reduced
        ? false
        : { animateRotate: true, animateScale: false, duration: 700, easing: "easeOutCubic" },
      font: {
        family: '"Plus Jakarta Sans", "Segoe UI", ui-sans-serif, system-ui, sans-serif',
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          enabled: !empty,
          backgroundColor: CENTER_FILL,
          borderColor: CENTER_RING,
          borderWidth: 2,
          padding: 10,
          cornerRadius: 12,
          titleFont: { weight: 600, size: 13 },
          bodyFont: { weight: 500, size: 12 },
          displayColors: true,
          boxPadding: 4,
          filter(item) {
            return item.dataIndex < slices.items.length;
          },
          callbacks: {
            label(context) {
              const count = slices.items[context.dataIndex]?.count;
              if (count === undefined) return "";
              const noun = count === 1 ? "application" : "applications";
              return `${count} ${noun}`;
            },
          },
        },
      },
    };
    return { data: chartData, options: chartOptions };
  }, [key, reduced]);

  return (
    <div className="@container relative mx-auto aspect-square w-full max-w-[300px] sm:max-w-[340px]">
      <div className="absolute inset-0">
        <Doughnut
          data={data}
          options={options}
          plugins={DOUGHNUT_PLUGINS}
          aria-label={label}
          fallbackContent={<span>{label}</span>}
        />
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center" aria-hidden="true">
        <div className="w-[46%] text-center">
          <p
            className="num font-semibold leading-none tracking-[-0.05em] text-white"
            style={{ fontSize: "clamp(1.55rem, 12cqi, 2.35rem)", color: "#ffffff" }}
          >
            {total}
          </p>
          <p
            className="mt-1 font-medium leading-tight"
            style={{ fontSize: "clamp(0.62rem, 3.6cqi, 0.8rem)", color: "rgba(255,255,255,0.78)" }}
          >
            {total === 1 ? "application" : "applications"}
          </p>
        </div>
      </div>
    </div>
  );
}

const INTERVIEW_PREVIEW = 4;
const DENVER_TZ = "America/Denver";

const denverDayKey = new Intl.DateTimeFormat("en-CA", {
  timeZone: DENVER_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const denverDayHeading = new Intl.DateTimeFormat("en-US", {
  timeZone: DENVER_TZ,
  weekday: "short",
  month: "short",
  day: "numeric",
});

type UpcomingDay = {
  key: string;
  heading: string;
  relative: "Today" | "Tomorrow" | null;
  items: Scheduled[];
};

/** Upcoming interviews grouped by America/Denver calendar day. Same cutoff as the previous card: any status, at or after `now`. */
function upcomingDays(applications: Application[], now: Date): UpcomingDay[] {
  const nowTime = now.getTime();
  const scheduled: Array<Scheduled & { time: number }> = [];
  for (const application of applications) {
    for (const interview of application.interviews) {
      const time = interviewDate(interview.at).getTime();
      if (Number.isNaN(time) || time < nowTime) continue;
      scheduled.push({ application, interview, time });
    }
  }
  scheduled.sort(
    (a, b) =>
      a.time - b.time ||
      a.application.company.localeCompare(b.application.company) ||
      a.interview.id.localeCompare(b.interview.id),
  );

  const days: UpcomingDay[] = [];
  for (const item of scheduled) {
    const when = interviewDate(item.interview.at);
    const key = denverDayKey.format(when);
    const current = days[days.length - 1];
    if (!current || current.key !== key) {
      const distance = dayDistance(item.interview.at, now);
      days.push({
        key,
        heading: denverDayHeading.format(when),
        relative: distance === 0 ? "Today" : distance === 1 ? "Tomorrow" : null,
        items: [],
      });
    }
    days[days.length - 1].items.push(item);
  }
  return days;
}

function formatInterviewTime(at: string): string {
  const time = formatTime(at);
  return time ? `${time} MT` : "";
}

function dayAnnouncement(day: UpcomingDay): string {
  return day.relative ? `${day.heading}, ${day.relative}` : day.heading;
}

function DayArrow({
  direction,
  label,
  disabled,
  onStep,
}: {
  direction: "previous" | "next";
  label: string;
  disabled: boolean;
  onStep: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) onStep();
      }}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-[2px] transition-colors ${
        disabled
          ? "cursor-not-allowed border-transparent bg-transparent text-muted opacity-35"
          : "border-rule-strong bg-[var(--mint-chip)] text-ink hover:bg-tint"
      }`}
    >
      <ChevronIcon className={direction === "previous" ? "h-4 w-4 rotate-180" : "h-4 w-4"} />
    </button>
  );
}

function NextInterviewCard({ applications, now }: SummaryProps) {
  const days = upcomingDays(applications, now);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const listId = useId();
  const found = selectedKey === null ? -1 : days.findIndex((day) => day.key === selectedKey);
  const selectedIndex = found === -1 ? 0 : found;
  const day = days[selectedIndex];
  const expanded = Boolean(day && expandedKey === day.key);
  const visible = day ? (expanded ? day.items : day.items.slice(0, INTERVIEW_PREVIEW)) : [];
  const previous = selectedIndex > 0 ? days[selectedIndex - 1] : undefined;
  const next = day && selectedIndex < days.length - 1 ? days[selectedIndex + 1] : undefined;

  const step = (index: number) => {
    const target = days[index];
    if (!target) return;
    setSelectedKey(target.key);
    setExpandedKey(null);
  };

  return (
    <div className="flex h-full flex-col rounded-[22px] border-[3px] border-black bg-mint p-5 text-ink sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">Next interview</p>
        <CalendarIcon className="h-4 w-4 text-live" />
      </div>
      {day ? (
        <div className="mt-5 flex flex-1 flex-col">
          <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
            <DayArrow
              direction="previous"
              label={
                previous
                  ? `Previous day with interviews, ${dayAnnouncement(previous)}`
                  : "Previous day with interviews"
              }
              disabled={!previous}
              onStep={() => step(selectedIndex - 1)}
            />
            <div className="min-w-0 text-center" aria-live="polite">
              <p className="text-[1.35rem] font-semibold leading-none tracking-[-0.04em] text-balance text-ink min-[420px]:text-[1.55rem]">
                {day.heading}
              </p>
              {day.relative ? <p className="mt-2 text-sm font-semibold text-live">{day.relative}</p> : null}
              <p className="num mt-1.5 text-xs text-muted">
                Day {selectedIndex + 1} of {days.length}
              </p>
            </div>
            <DayArrow
              direction="next"
              label={next ? `Next day with interviews, ${dayAnnouncement(next)}` : "Next day with interviews"}
              disabled={!next}
              onStep={() => step(selectedIndex + 1)}
            />
          </div>
          <ul id={listId} aria-label={`Interviews on ${dayAnnouncement(day)}`} className="mt-5 divide-y divide-rule border-t border-rule">
            {visible.map((item) => (
              <li key={`${item.application.id}-${item.interview.id}`} className="py-3">
                <p className="num text-sm font-semibold text-ink">{formatInterviewTime(item.interview.at)}</p>
                <p className="mt-1 font-medium leading-snug text-ink">{item.application.company}</p>
                <p className="mt-0.5 text-sm leading-snug text-pretty text-muted">
                  <RoleTitle role={item.application.role} jobUrl={item.application.jobUrl} />
                </p>
                <p className="mt-2 inline-block max-w-full rounded-2xl border-[2px] border-rule-strong bg-[var(--mint-chip)] px-2.5 py-1 text-left text-xs font-medium leading-snug break-words text-ink">
                  {item.interview.kind}
                </p>
              </li>
            ))}
          </ul>
          {day.items.length > INTERVIEW_PREVIEW ? (
            <button
              type="button"
              className="mt-4 flex min-h-11 w-full items-center justify-center rounded-full border-[2px] border-rule-strong bg-[var(--mint-chip)] px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-tint"
              aria-expanded={expanded}
              aria-controls={listId}
              onClick={() => setExpandedKey(expanded ? null : day.key)}
            >
              {expanded ? "Show less" : `Show all (${day.items.length})`}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="mt-6">
          <p className="text-[1.7rem] font-semibold leading-[1.1] tracking-[-0.04em] text-ink">Nothing on the calendar</p>
          <p className="mt-3 max-w-[16rem] text-sm leading-5 text-muted">
            The next scheduled conversation will show here.
          </p>
        </div>
      )}
    </div>
  );
}

export function Summary({ applications, now }: SummaryProps) {
  const counts = countByStatus(applications, now);
  const notHiredSplit = countNotHiredSplits(applications, now);
  const total = applications.length;
  const reduced = usePrefersReducedMotion();
  const label = chartLabel(counts, total);

  return (
    <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)]" aria-label="Summary">
      <div className="flex h-full flex-col rounded-[22px] border-[3px] border-black bg-white p-4 sm:p-6">
        <div className="flex flex-1 items-center justify-center py-1">
          <StatusDoughnut counts={counts} total={total} reduced={reduced} label={label} />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-x-1 gap-y-4 border-t border-rule pt-4 sm:mt-5 sm:grid-cols-5 sm:gap-x-3 sm:pt-5">
          {STATUSES.map((status) => {
            const meta = STATUS_META[status];
            return (
              <div key={status} className="min-w-0 text-center">
                <span className="num block text-[1.35rem] font-semibold leading-none tracking-[-0.045em] text-ink min-[380px]:text-[1.7rem] sm:text-[2.05rem]">
                  {counts[status]}
                </span>
                <span className="mt-2 flex items-center justify-center gap-1 sm:mt-2.5 sm:gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: meta.text }} />
                  <span className="text-[11px] font-medium leading-none tracking-[-0.03em] text-ink min-[380px]:text-[12px] sm:text-[13px] sm:leading-4 sm:tracking-normal">
                    {status}
                  </span>
                </span>
                <span className="mt-1 block text-balance text-[10px] leading-snug text-muted min-[380px]:text-[11px] sm:text-xs">
                  {meta.caption}
                  {status === "Not hired" && counts[status] > 0 ? (
                    <>
                      <span className="mt-0.5 block">
                        <span className="num">{notHiredSplit.afterInterviewing}</span> after interviewing
                      </span>
                      <span className="block">
                        <span className="num">{notHiredSplit.noInterview}</span> no interview
                      </span>
                    </>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      <NextInterviewCard applications={applications} now={now} />
    </section>
  );
}
