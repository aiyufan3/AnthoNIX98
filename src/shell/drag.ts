interface Drag {
  start(event: PointerEvent): boolean;
  /** Distance from where the pointer went down. */
  move(dx: number, dy: number): void;
  /** `finished` is false when the system took the pointer away. */
  end?(finished: boolean): void;
}

/**
 * Follows one pointer from press to release. The pointer is captured, so a release outside the window still ends
 * it, and a cancelled touch ends it too.
 */
export function onDrag(handle: HTMLElement, drag: Drag, signal: AbortSignal): void {
  const pressedInner = (event: PointerEvent) => {
    const button = (event.target as Element).closest('button');
    return button !== null && button !== handle;
  };
  let from: { id: number; x: number; y: number } | undefined;

  handle.addEventListener(
    'pointerdown',
    (event) => {
      if (from || event.button !== 0 || pressedInner(event)) return;
      if (!drag.start(event)) return;
      from = { id: event.pointerId, x: event.clientX, y: event.clientY };
      handle.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  handle.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === from?.id) drag.move(event.clientX - from.x, event.clientY - from.y);
    },
    { signal },
  );
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    handle.addEventListener(
      end,
      (event) => {
        if (event.pointerId !== from?.id) return;
        from = undefined;
        drag.end?.(end === 'pointerup');
      },
      { signal },
    );
  }
}
