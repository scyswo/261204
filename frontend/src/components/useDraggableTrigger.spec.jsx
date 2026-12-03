import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, create } from "react-test-renderer";
import { useRef } from "react";
import useDraggableTrigger from "./useDraggableTrigger.js";

let renderer;
let resize;
const target = {
  getBoundingClientRect: () => ({ left: 800, top: 600, width: 56, height: 56 }),
  setPointerCapture: vi.fn(), hasPointerCapture: () => true, releasePointerCapture: vi.fn(),
};
function Harness() {
  const ref = useRef(target);
  return <button {...useDraggableTrigger(ref).triggerProps} />;
}
const props = () => renderer.root.findByType("button").props;
const pointer = (x, y) => ({ pointerId: 1, button: 0, clientX: x, clientY: y, currentTarget: target });
const fire = (name, event) => act(async () => props()[name](event));
beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { innerWidth: 1000, innerHeight: 800,
    addEventListener: (name, handler) => { if (name === "resize") resize = handler; }, removeEventListener: vi.fn(),
  });
  await act(async () => { renderer = create(<Harness />); });
});
afterEach(async () => { await act(async () => renderer.unmount()); vi.unstubAllGlobals(); });

it("拖曳改變位置，放開後阻止誤觸開啟，鍵盤仍可啟動", async () => {
  await fire("onPointerDown", pointer(820, 620));
  await fire("onPointerMove", pointer(220, 120));
  expect(props().style).toMatchObject({ left: 200, top: 100, cursor: "grabbing" });
  await fire("onPointerUp", pointer(220, 120));
  expect(props().style.cursor).toBe("grab");
  const click = { detail: 1, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  await fire("onClickCapture", click);
  expect(click.stopPropagation).toHaveBeenCalled();
  const keyboard = { detail: 0, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  await fire("onClickCapture", keyboard);
  expect(keyboard.stopPropagation).not.toHaveBeenCalled();
});

it("輕微位移仍視為點擊，忽略其他指標", async () => {
  await fire("onPointerDown", pointer(820, 620));
  await fire("onPointerMove", { ...pointer(100, 100), pointerId: 2 });
  await fire("onPointerMove", pointer(822, 621));
  await fire("onPointerUp", pointer(822, 621));
  expect(props().style.left).toBeUndefined();
  const click = { detail: 1, preventDefault: vi.fn(), stopPropagation: vi.fn() };
  await fire("onClickCapture", click);
  expect(click.stopPropagation).not.toHaveBeenCalled();
});

it("拖曳與縮小視窗都不會讓圖示超出邊界，取消後停止移動", async () => {
  await fire("onPointerDown", pointer(820, 620));
  await fire("onPointerMove", pointer(-500, -500));
  expect(props().style).toMatchObject({ left: 0, top: 0 });
  await fire("onPointerMove", pointer(2000, 2000));
  expect(props().style).toMatchObject({ left: 944, top: 744 });
  await fire("onPointerCancel", pointer(2000, 2000));
  await fire("onPointerMove", pointer(100, 100));
  expect(props().style).toMatchObject({ left: 944, top: 744, cursor: "grab" });
  window.innerWidth = 400;
  window.innerHeight = 300;
  await act(async () => resize());
  expect(props().style).toMatchObject({ left: 344, top: 244 });
});

function FloatingHarness({ floating = true }) {
  const ref = useRef(target);
  const panel = useRef({ getBoundingClientRect: () => ({ width: 344, height: 480 }) });
  const { triggerProps, headerProps, panelStyle } = useDraggableTrigger(ref, panel, floating);
  return <><button {...triggerProps} /><section style={panelStyle}><header {...headerProps} /></section></>;
}

it("拖曳圖示或標題列都同步移動視窗，整組維持在邊界內", async () => {
  await act(async () => renderer.update(<FloatingHarness />));
  const panelStyle = () => renderer.root.findByType("section").props.style;
  expect(panelStyle()).toMatchObject({ left: 512, top: 108 });
  await fire("onPointerDown", pointer(820, 620));
  await fire("onPointerMove", pointer(720, 570));
  expect(props().style).toMatchObject({ left: 700, top: 550 });
  expect(panelStyle()).toMatchObject({ left: 412, top: 58 });
  await fire("onPointerUp", pointer(720, 570));
  const headerTarget = { ...target };
  const headerEvent = { ...pointer(600, 200), currentTarget: headerTarget, target: { closest: () => null } };
  await act(async () => renderer.root.findByType("header").props.onPointerDown(headerEvent));
  await act(async () => renderer.root.findByType("header").props.onPointerMove({ ...headerEvent, clientX: -1000, clientY: -1000 }));
  expect(panelStyle()).toMatchObject({ left: 0, top: 0 });
  expect(props().style).toMatchObject({ left: 288, top: 492 });
});

it("標題列按鈕不啟動拖曳，放大時不覆寫視窗位置", async () => {
  await act(async () => renderer.update(<FloatingHarness />));
  const event = { ...pointer(600, 200), currentTarget: { ...target }, target: { closest: () => ({}) } };
  await act(async () => renderer.root.findByType("header").props.onPointerDown(event));
  expect(target.setPointerCapture).not.toHaveBeenCalled();
  await act(async () => renderer.update(<FloatingHarness floating={false} />));
  expect(renderer.root.findByType("section").props.style).toBeUndefined();
  expect(renderer.root.findByType("header").props.onPointerDown).toBeUndefined();
});
