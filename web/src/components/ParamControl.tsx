import { motion } from "motion/react";
import type { CSSProperties } from "react";
import { modelLabel, PARAM_LABELS } from "../labels";
import type { ParamSpec, ParamValue } from "../types";

interface Props {
  spec: ParamSpec;
  value: ParamValue;
  max?: number;
  onChange: (value: ParamValue) => void;
}

export function ParamControl({ spec, value, max, onChange }: Props) {
  const { label, hint } = PARAM_LABELS[spec.name] ?? {
    label: spec.name.replace(/_/g, " "),
    hint: "",
  };

  if (spec.type === "bool") {
    return (
      <button
        className="param param-toggle"
        role="switch"
        aria-checked={value === true}
        onClick={() => onChange(!value)}
      >
        <span className="param-head">
          <span className="param-label">{label}</span>
          <span className="param-hint">{hint}</span>
        </span>
        <span className={`switch ${value ? "switch-on" : ""}`}>
          <motion.span
            className="switch-knob"
            layout
            transition={{ type: "spring", stiffness: 600, damping: 34 }}
          />
        </span>
      </button>
    );
  }

  if (spec.choices) {
    return (
      <div className="param">
        <span className="param-head">
          <span className="param-label">{label}</span>
          <span className="param-hint">{hint}</span>
        </span>
        <div className="segmented" role="radiogroup" aria-label={label}>
          {spec.choices.map((choice) => (
            <button
              key={choice}
              role="radio"
              aria-checked={value === choice}
              className={`segment ${value === choice ? "segment-on" : ""}`}
              onClick={() => onChange(choice)}
              title={choice}
            >
              {value === choice && (
                <motion.span
                  layoutId={`seg-${spec.name}`}
                  className="segment-pill"
                  transition={{ type: "spring", stiffness: 500, damping: 38 }}
                />
              )}
              <span className="segment-text">{modelLabel(choice)}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (spec.type === "int" || spec.type === "float") {
    const min = spec.min ?? 1;
    const top = max ?? spec.max ?? 100;
    const step = spec.name === "split_word_length" ? 10 : 1;
    const number = Number(value);
    const fill = ((number - min) / (top - min)) * 100;
    return (
      <label className="param">
        <span className="param-head">
          <span className="param-label">{label}</span>
          <motion.span
            key={number}
            className="param-value"
            initial={{ opacity: 0.4, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
          >
            {number}
          </motion.span>
        </span>
        <input
          type="range"
          className="slider"
          min={min}
          max={top}
          step={step}
          value={number}
          style={{ "--fill": `${fill}%` } as CSSProperties}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="param-hint">{hint}</span>
      </label>
    );
  }

  return null;
}
