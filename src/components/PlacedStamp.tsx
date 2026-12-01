import { useRef } from "react";
import type { KeyboardEvent, PointerEvent, ReactElement, RefObject } from "react";
import { clampStampWidth, clampUnit } from "@/lib/stamp";
import type { Stamp } from "@/lib/stamp";
import { cn } from "@/lib/utils";

interface DragState {
  kind: "move" | "resize";
  startX: number;
  startY: number;
  startDistance: number;
  origin: Stamp;
}

interface PlacedStampProps {
  stamp: Stamp;
  label: string;
  imageUrl: string;
  /** Image width / height. */
  aspect: number;
  selected: boolean;
  pageRef: RefObject<HTMLDivElement | null>;
  onSelect: () => void;
  onChange: (patch: Partial<Stamp>) => void;
  onRemove: () => void;
}

const KEY_STEP = 0.005;

function keyboardMove(key: string): [number, number] | null {
  switch (key) {
    case "ArrowLeft": {
      return [-KEY_STEP, 0];
    }
    case "ArrowRight": {
      return [KEY_STEP, 0];
    }
    case "ArrowUp": {
      return [0, -KEY_STEP];
    }
    case "ArrowDown": {
      return [0, KEY_STEP];
    }
    default: {
      return null;
    }
  }
}

export function PlacedStamp({
  stamp,
  label,
  imageUrl,
  aspect,
  selected,
  pageRef,
  onSelect,
  onChange,
  onRemove,
}: PlacedStampProps): ReactElement {
  const drag = useRef<DragState | null>(null);

  function startMove(event: PointerEvent<HTMLDivElement>): void {
    onSelect();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      kind: "move",
      startX: event.clientX,
      startY: event.clientY,
      startDistance: 0,
      origin: stamp,
    };
  }

  function startResize(event: PointerEvent<HTMLSpanElement>): void {
    event.stopPropagation();
    const pageElement = pageRef.current;
    if (pageElement === null) {
      return;
    }
    onSelect();
    event.currentTarget.setPointerCapture(event.pointerId);
    const rect = pageElement.getBoundingClientRect();
    const centerX = rect.left + stamp.centerX * rect.width;
    const centerY = rect.top + stamp.centerY * rect.height;
    drag.current = {
      kind: "resize",
      startX: event.clientX,
      startY: event.clientY,
      startDistance: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
      origin: stamp,
    };
  }

  function handleMove(event: PointerEvent<HTMLElement>): void {
    const state = drag.current;
    const pageElement = pageRef.current;
    if (state === null || pageElement === null) {
      return;
    }
    const rect = pageElement.getBoundingClientRect();
    if (state.kind === "move") {
      onChange({
        centerX: clampUnit(state.origin.centerX + (event.clientX - state.startX) / rect.width),
        centerY: clampUnit(state.origin.centerY + (event.clientY - state.startY) / rect.height),
      });
      return;
    }
    const centerX = rect.left + state.origin.centerX * rect.width;
    const centerY = rect.top + state.origin.centerY * rect.height;
    const distance = Math.hypot(event.clientX - centerX, event.clientY - centerY);
    onChange({ width: clampStampWidth((state.origin.width * distance) / state.startDistance) });
  }

  function endDrag(): void {
    drag.current = null;
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const move = keyboardMove(event.key);
    if (move !== null) {
      event.preventDefault();
      onChange({
        centerX: clampUnit(stamp.centerX + move[0]),
        centerY: clampUnit(stamp.centerY + move[1]),
      });
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onRemove();
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={selected}
      className={cn(
        "absolute cursor-grab touch-none select-none outline-hidden active:cursor-grabbing",
        selected
          ? "ring-2 ring-primary ring-offset-2 ring-offset-transparent"
          : "hover:ring-1 hover:ring-primary/50 focus-visible:ring-2 focus-visible:ring-primary",
      )}
      style={{
        left: `${String(stamp.centerX * 100)}%`,
        top: `${String(stamp.centerY * 100)}%`,
        width: `${String(stamp.width * 100)}%`,
        aspectRatio: String(aspect),
        transform: `translate(-50%, -50%) rotate(${String(stamp.rotation)}deg)`,
      }}
      onPointerDown={startMove}
      onPointerMove={handleMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onFocus={onSelect}
      onKeyDown={handleKeyDown}
    >
      <img
        src={imageUrl}
        alt=""
        draggable={false}
        className="pointer-events-none h-full w-full"
        style={{ opacity: stamp.opacity }}
      />
      {selected ? (
        <span
          aria-hidden="true"
          className="absolute -right-2.5 -bottom-2.5 h-5 w-5 cursor-nwse-resize touch-none rounded-full border-2 border-background bg-primary shadow-sm"
          onPointerDown={startResize}
          onPointerMove={handleMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      ) : null}
    </div>
  );
}
