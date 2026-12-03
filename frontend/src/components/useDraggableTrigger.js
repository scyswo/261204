import { useLayoutEffect, useRef, useState } from "react";

function clampPosition(position, width, height) {
  return {
    x: Math.max(0, Math.min(position.x, window.innerWidth - width)),
    y: Math.max(0, Math.min(position.y, window.innerHeight - height)),
  };

}

export default function useDraggableTrigger(trigger, panel, floating = false) {
  const [panelSize, setPanelSize] = useState(null);
  const [position, setPosition] = useState(null);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef(null);
  const suppressClick = useRef(false);

  function constrain(position, width, height, size = panelSize) {
    const next = clampPosition(position, width, height);
    if (floating && size) {
      next.x = Math.max(Math.max(0, size.width - width), next.x);
      next.y = Math.max(Math.min(size.height + 12, window.innerHeight - height), next.y);
    }
    return next;
  }

  useLayoutEffect(() => {
    function resize() {
      const rect = trigger.current?.getBoundingClientRect?.();
      if (!rect || !rect.width || !rect.height) return;
      const panelRect = floating ? panel?.current?.getBoundingClientRect?.() : null;
      const size = panelRect ? { width: panelRect.width, height: panelRect.height } : null;
      setPanelSize(size);
      setPosition(current => {
        if (!current && !floating) return current;
        return constrain(current || { x: rect.left, y: rect.top }, rect.width, rect.height, size);
      });
    }
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [trigger, panel, floating]);

  function finish(event) {
    if (gesture.current?.pointerId !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  const triggerProps = {
    style: {
      ...(position ? { left: position.x, top: position.y, right: "auto", bottom: "auto" } : {}),
      cursor: dragging ? "grabbing" : "grab",
      touchAction: "none",
      userSelect: "none",
    },
    onPointerDown(event) {
      if (event.button !== 0 || event.isPrimary === false) return;
      if (event.currentTarget !== trigger.current && event.target?.closest("button")) return;
      const rect = trigger.current.getBoundingClientRect();
      suppressClick.current = false;
      gesture.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, rect };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event) {
      const current = gesture.current;
      if (!current || current.pointerId !== event.pointerId) return;
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      if (!suppressClick.current && Math.hypot(dx, dy) < 5) return;
      suppressClick.current = true;
      setDragging(true);
      setPosition(constrain({ x: current.rect.left + dx, y: current.rect.top + dy }, current.rect.width, current.rect.height));
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture(event) {
      if (gesture.current?.pointerId !== event.pointerId) return;
      gesture.current = null;
      setDragging(false);
    },
    onClickCapture(event) {
      // 鍵盤啟動仍可開啟；拖曳後瀏覽器產生的 click 則忽略。
      if (suppressClick.current && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
      }
      suppressClick.current = false;
    },
  };
  return {
    triggerProps,
    panelStyle: floating && position && panelSize ? {
      left: Math.max(0, position.x + (trigger.current?.offsetWidth || 56) - panelSize.width),
      top: Math.max(0, position.y - 12 - panelSize.height),
      right: "auto", bottom: "auto",
    } : undefined,
    headerProps: floating ? {
      ...triggerProps,
      style: { cursor: dragging ? "grabbing" : "grab", touchAction: "none", userSelect: "none" },
    } : {},
  };
}
