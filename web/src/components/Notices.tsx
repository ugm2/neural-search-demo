import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, Info, X } from "lucide-react";
import type { Notice } from "../types";

const ICONS = { info: Info, success: CircleCheck, error: CircleAlert };

export function Notices({
  notices,
  dismiss,
}: {
  notices: Notice[];
  dismiss: (id: number) => void;
}) {
  return (
    <div className="notices" aria-live="polite">
      <AnimatePresence initial={false}>
        {notices.map((notice) => {
          const Icon = ICONS[notice.kind];
          return (
            <motion.div
              key={notice.id}
              layout
              className={`notice notice-${notice.kind}`}
              initial={{ opacity: 0, x: 40, scale: 0.96 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 40, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 420, damping: 32 }}
            >
              <Icon size={18} />
              <span>{notice.text}</span>
              <button
                className="icon-button"
                onClick={() => dismiss(notice.id)}
                aria-label="Dismiss"
              >
                <X size={14} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
