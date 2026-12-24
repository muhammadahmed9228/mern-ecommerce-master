import { useRef, useState } from "react";
import { getPointerPercent, movePin } from "../../lookbooks/lookbook";
import ProductPicker from "./ProductPicker";

const MAX_PINS = 20; // Same limit as the backend
const NUDGE = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const getProblem = (product) => {
  if (product.isDeleted) return "Deleted, hidden from customers";
  return product.published ? null : "Draft, hidden from customers";
};

// pins: [{ key, xPercent, yPercent, product }], where product is null until chosen
export default function HotspotEditor({ imageUrl, pins, onChange }) {
  const imageRef = useRef(null);
  const [selectedKey, setSelectedKey] = useState(null);
  const [isPicking, setIsPicking] = useState(false);
  const isFull = pins.length >= MAX_PINS;

  const updatePin = (key, update) => onChange((current) => current.map((pin) => (pin.key === key ? update(pin) : pin)));

  const addPin = ({ xPercent, yPercent }) => {
    if (isFull) return;
    const pin = { key: crypto.randomUUID(), xPercent, yPercent, product: null };
    // A pin left without a product is replaced by the next one
    onChange((current) => [...current.filter((item) => item.product), pin]);
    setSelectedKey(pin.key);
    setIsPicking(true);
  };

  const removePin = (key) => onChange((current) => current.filter((pin) => pin.key !== key));

  const select = (key, picking = false) => {
    setSelectedKey(key);
    setIsPicking(picking);
  };

  const handleDrag = (event, key) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const { xPercent, yPercent } = getPointerPercent(event, imageRef.current.getBoundingClientRect());
    updatePin(key, (pin) => movePin(pin, xPercent, yPercent));
  };

  const handleKeyDown = (event, key) => {
    const step = NUDGE[event.key];
    if (!step) return;
    event.preventDefault();
    updatePin(key, (pin) => movePin(pin, pin.xPercent + step[0], pin.yPercent + step[1]));
  };

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        <div className="relative mx-auto w-fit select-none">
          <img
            ref={imageRef}
            src={imageUrl}
            alt="Lookbook"
            draggable={false}
            onClick={(event) => addPin(getPointerPercent(event, event.currentTarget.getBoundingClientRect()))}
            className={`block max-h-[70vh] max-w-full ${isFull ? "cursor-not-allowed" : "cursor-crosshair"}`}
          />
          {pins.map((pin, index) => (
            <button
              key={pin.key}
              type="button"
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                select(pin.key, !pin.product);
              }}
              onPointerMove={(event) => handleDrag(event, pin.key)}
              onFocus={() => setSelectedKey(pin.key)}
              onKeyDown={(event) => handleKeyDown(event, pin.key)}
              aria-label={`Pin ${index + 1}: ${pin.product?.name || "no product yet"}. Use the arrow keys to move it.`}
              style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
              className={`absolute flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none items-center justify-center rounded-full border-2 border-white text-xs font-semibold tabular-nums text-white shadow-md outline-offset-2 active:cursor-grabbing ${
                pin.product ? "bg-brand-dark" : "bg-red-800"
              } ${pin.key === selectedKey ? "outline-2 outline-brand-primary" : ""}`}
            >
              {index + 1}
            </button>
          ))}
        </div>
        <p className="mt-3 text-sm text-neutral-600">
          {isFull ? `This image has the maximum of ${MAX_PINS} pins.` : "Click the image to place a pin. Drag a pin to move it."}
        </p>
      </div>

      <div>
        <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
          <h4 className="text-lg font-semibold">Pins</h4>
          <button type="button" disabled={isFull} onClick={() => addPin({ xPercent: 50, yPercent: 50 })} className="cursor-pointer text-sm text-brand-dark underline underline-offset-4 hover:text-brand-primary disabled:opacity-50">
            Add to center
          </button>
        </div>
        {pins.length === 0 && <p className="py-4 text-sm text-neutral-600">No pins yet.</p>}
        <ol className="divide-y divide-neutral-200">
          {pins.map((pin, index) => {
            const isSelected = pin.key === selectedKey;
            const problem = pin.product && getProblem(pin.product);
            return (
              <li key={pin.key} className="py-3">
                <div className="flex items-center gap-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums text-white ${pin.product ? "bg-brand-dark" : "bg-red-800"}`}>{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-sm ${isSelected ? "font-semibold" : ""}`}>{pin.product?.name || "Choose a product"}</p>
                    {problem && <p className="text-xs text-red-800">{problem}</p>}
                  </div>
                  {pin.product && !(isSelected && isPicking) && (
                    <button type="button" onClick={() => select(pin.key, true)} aria-label={`Change product for pin ${index + 1}`} className="cursor-pointer text-sm text-brand-dark hover:text-brand-primary">Change</button>
                  )}
                  <button type="button" onClick={() => removePin(pin.key)} aria-label={`Remove pin ${index + 1}`} className="cursor-pointer text-sm text-red-700 hover:text-red-900">Remove</button>
                </div>
                {isSelected && isPicking && (
                  <div className="mt-3">
                    <ProductPicker
                      onSelect={(product) => {
                        updatePin(pin.key, (current) => ({ ...current, product }));
                        setIsPicking(false);
                      }}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
