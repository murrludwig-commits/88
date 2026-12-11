import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronRight } from 'lucide-react';
import { useUI, type MenuItem } from '../stores/ui';

export function MenuList({ items, onClose, className = '' }: { items: MenuItem[]; onClose: () => void; className?: string }) {
  const [sub, setSub] = useState<number | null>(null);
  return (
    <div className={`glass min-w-[200px] rounded-[10px] py-[5px] shadow-[0_12px_40px_rgba(0,0,0,.28)] ${className}`} role="menu">
      {items.map((it, i) =>
        it.separator ? (
          <div key={i} className="mx-[10px] my-[5px] h-px bg-[var(--border)]" />
        ) : (
          <div key={i} className="relative" onMouseEnter={() => setSub(it.submenu ? i : null)}>
            <button
              role="menuitem"
              className={`menu-item w-[calc(100%-10px)] ${it.disabled ? 'disabled' : ''} ${it.danger ? 'text-[#ff3b30]' : ''}`}
              disabled={it.disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (it.submenu) {
                  setSub(sub === i ? null : i);
                  return;
                }
                onClose();
                it.onClick?.();
              }}
            >
              <span className="w-3">{it.checked && <Check size={12} strokeWidth={3} />}</span>
              <span className="flex-1 text-left">{it.label}</span>
              {it.shortcut && <span className="ml-6 text-[12px] opacity-60">{it.shortcut}</span>}
              {it.submenu && <ChevronRight size={13} className="opacity-70" />}
            </button>
            {it.submenu && sub === i && (
              <div className="absolute left-full top-[-5px] z-10 pl-1 max-sm:left-4 max-sm:top-full max-sm:pl-0">
                <MenuList items={it.submenu} onClose={onClose} />
              </div>
            )}
          </div>
        ),
      )}
    </div>
  );
}

export function ContextMenuLayer() {
  const menu = useUI((s) => s.contextMenu);
  const close = () => useUI.getState().set({ contextMenu: null });
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    setPos({
      x: Math.min(menu.x, window.innerWidth - r.width - 6),
      y: Math.min(menu.y, window.innerHeight - r.height - 6),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menu]);

  return (
    <AnimatePresence>
      {menu && (
        <div
          className="fixed inset-0 z-[9000]"
          onPointerDown={(e) => e.target === e.currentTarget && close()}
          onContextMenu={(e) => {
            e.preventDefault();
            close();
          }}
        >
          <motion.div
            ref={ref}
            className="absolute"
            style={{ left: pos.x, top: pos.y }}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
            transition={{ duration: 0.12 }}
          >
            <MenuList items={menu.items} onClose={close} />
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

/** Long-press helper for touch devices to open context menus. */
export function useLongPress(cb: (x: number, y: number) => void, ms = 500) {
  const timer = useRef<number | undefined>(undefined);
  const start = useRef({ x: 0, y: 0 });
  return {
    onTouchStart: (e: React.TouchEvent) => {
      const t = e.touches[0];
      start.current = { x: t.clientX, y: t.clientY };
      timer.current = window.setTimeout(() => cb(t.clientX, t.clientY), ms);
    },
    onTouchMove: (e: React.TouchEvent) => {
      const t = e.touches[0];
      if (Math.abs(t.clientX - start.current.x) + Math.abs(t.clientY - start.current.y) > 10) clearTimeout(timer.current);
    },
    onTouchEnd: () => clearTimeout(timer.current),
  };
}
