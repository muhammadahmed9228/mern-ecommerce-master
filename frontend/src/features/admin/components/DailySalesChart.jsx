import { useEffect, useRef, useState } from "react";
import { storeConfig } from "../../../config/storeConfig";
import { formatPrice } from "../../../utils/formatPrice";
import { formatLongDay, formatOrders, formatShortDay, getLabelIndexes, getTicks } from "../salesChart";

const HEIGHT = 280;
const MARGIN = { top: 12, right: 16, bottom: 28, left: 72 };
const LABEL_WIDTH = 76;
const TOOLTIP_WIDTH = 168;

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

export default function DailySalesChart({ days }) {
  const wrapperRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState(null);
  const activeIndex = selected === null ? null : Math.min(selected, days.length - 1);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(wrapperRef.current);
    return () => observer.disconnect();
  }, []);

  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const ticks = getTicks(Math.max(...days.map(({ revenue }) => revenue)));
  const getX = (index) => MARGIN.left + (index / (days.length - 1)) * plotWidth;
  const getY = (value) => MARGIN.top + plotHeight * (1 - value / ticks.at(-1));

  const line = days.map(({ revenue }, index) => `${index ? "L" : "M"}${getX(index).toFixed(1)},${getY(revenue).toFixed(1)}`).join("");
  const area = `${line}L${getX(days.length - 1)},${getY(0)}L${getX(0)},${getY(0)}Z`;
  const active = activeIndex === null ? null : days[activeIndex];

  const handlePointer = (event) => {
    const x = event.clientX - wrapperRef.current.getBoundingClientRect().left - MARGIN.left;
    setSelected(Math.max(0, Math.min(days.length - 1, Math.round((x / plotWidth) * (days.length - 1)))));
  };

  const handleKeyDown = (event) => {
    const last = days.length - 1;
    const next = { ArrowLeft: Math.max(0, (activeIndex ?? last) - 1), ArrowRight: Math.min(last, (activeIndex ?? -1) + 1), Home: 0, End: last, Escape: null }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setSelected(next);
  };

  return (
    <div
      ref={wrapperRef}
      tabIndex={0}
      role="group"
      aria-label="Revenue per day. Use the left and right arrow keys to read each day."
      onPointerMove={handlePointer}
      onPointerDown={handlePointer}
      onPointerLeave={() => setSelected(null)}
      onFocus={(event) => event.target.matches(":focus-visible") && setSelected(days.length - 1)}
      onBlur={() => setSelected(null)}
      onKeyDown={handleKeyDown}
      className="relative touch-pan-y outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand-primary"
      style={{ height: HEIGHT }}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true" className="block">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={getY(tick)} y2={getY(tick)} className={tick === 0 ? "stroke-neutral-400" : "stroke-neutral-200"} />
              <text x={MARGIN.left - 12} y={getY(tick)} dy="0.32em" textAnchor="end" className="fill-neutral-600 text-xs tabular-nums">
                {storeConfig.market.currencySymbol} {compact.format(tick)}
              </text>
            </g>
          ))}
          {getLabelIndexes(days.length, Math.floor(plotWidth / LABEL_WIDTH)).map((index) => (
            <text key={index} x={getX(index)} y={HEIGHT - 6} textAnchor={index === days.length - 1 ? "end" : "middle"} dx={index === days.length - 1 ? MARGIN.right : 0} className="fill-neutral-600 text-xs">
              {formatShortDay(days[index].date)}
            </text>
          ))}
          <path d={area} className="fill-brand-primary/10" />
          <path d={line} fill="none" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" className="stroke-brand-primary" />
          {active && (
            <>
              <line x1={getX(activeIndex)} x2={getX(activeIndex)} y1={MARGIN.top} y2={getY(0)} className="stroke-neutral-500" />
              <circle cx={getX(activeIndex)} cy={getY(active.revenue)} r="5" strokeWidth="2" className="fill-brand-primary stroke-white" />
            </>
          )}
        </svg>
      )}
      <div aria-live="polite">
        {active && (
          <div
            className="pointer-events-none absolute top-2 border border-brand-secondary bg-white px-3 py-2 text-sm shadow-md"
            style={{ width: TOOLTIP_WIDTH, left: getX(activeIndex) + (getX(activeIndex) + TOOLTIP_WIDTH + 14 > width ? -TOOLTIP_WIDTH - 14 : 14) }}
          >
            <p className="font-semibold tabular-nums text-brand-dark">{formatPrice(active.revenue)}</p>
            <p className="tabular-nums text-neutral-700">{formatOrders(active.orders)}</p>
            <p className="mt-1 text-xs text-neutral-600">{formatLongDay(active.date)}</p>
          </div>
        )}
      </div>
    </div>
  );
}
