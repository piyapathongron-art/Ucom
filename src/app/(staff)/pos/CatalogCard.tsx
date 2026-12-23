"use client";

import { Badge, Button, formatBaht } from "@/app/_components/ui";
import { CategoryIcon, ICON_TONE, iconForCategory } from "./CategoryIcon";
import type { CatalogRow } from "./types";

const LOW_STOCK = 3;

function StockBadge({ item }: { item: CatalogRow }) {
  if (item.kind !== "product") {
    return (
      <Badge tone={item.acquisition === "sf_credit" ? "warning" : "neutral"}>
        {item.acquisition === "sf_credit" ? "SF+" : "1 เครื่อง"}
      </Badge>
    );
  }
  const qty = item.qty ?? 0;
  const tone = qty <= 0 ? "danger" : qty <= LOW_STOCK ? "warning" : "neutral";
  return <Badge tone={tone}>{qty <= 0 ? "หมด" : `เหลือ ${qty}`}</Badge>;
}

function CardBody({ item }: { item: CatalogRow }) {
  const icon = item.kind === "device" ? "phone" : iconForCategory(item.category_name);
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${ICON_TONE[icon]}`}>
          <CategoryIcon name={icon} />
        </span>
        <StockBadge item={item} />
      </div>
      <div className="mt-3 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 text-ink">
        {item.name}
      </div>
      <div className="num truncate text-xs text-ink-faint">{item.code}</div>
      <div className="num mt-2 text-lg font-semibold text-ink">
        {formatBaht(item.price ?? 0)}
      </div>
    </>
  );
}

export function CatalogCard({
  item,
  onAdd,
  onFinance,
}: {
  item: CatalogRow;
  onAdd: (item: CatalogRow) => void;
  onFinance: (item: CatalogRow) => void;
}) {
  if (item.kind === "device" && item.acquisition === "sf_credit") {
    return (
      <div
        data-testid={`catalog-item-device-${item.id}`}
        className="ucom-surface flex flex-col rounded-card border border-warning/35 p-3"
      >
        <CardBody item={item} />
        <div className="mt-3 flex gap-2">
          <Button
            variant="secondary"
            size="sm"
            data-testid="sell-cash-device"
            onClick={() => onAdd(item)}
            className="flex-1 !px-2"
          >
            ขายสด
          </Button>
          <Button
            variant="primary"
            size="sm"
            data-testid="finance-device"
            onClick={() => onFinance(item)}
            className="flex-1 !px-2"
          >
            ผ่อน SF
          </Button>
        </div>
      </div>
    );
  }

  const isSoldOut = item.kind === "product" && (item.qty ?? 0) <= 0;
  return (
    <button
      type="button"
      data-testid={`catalog-item-${item.kind}-${item.id}`}
      onClick={() => onAdd(item)}
      disabled={isSoldOut}
      className="ucom-surface flex flex-col rounded-card border border-border-subtle p-3 text-left transition-colors hover:border-accent/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-border-subtle"
    >
      <CardBody item={item} />
    </button>
  );
}
