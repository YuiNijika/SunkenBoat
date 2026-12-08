import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ListTree, Minus, Plus, RotateCcw, TextCursorInput, X } from 'lucide-react';
import type { TocItem } from '../content/Toc';

const SCALES = [0.9, 1, 1.1, 1.2, 1.3];
const STORAGE_KEY = 'ttdf:prose-scale';

function readStoredScale(): number {
    try {
        const raw = Number(window.localStorage.getItem(STORAGE_KEY));
        return SCALES.includes(raw) ? raw : 1;
    } catch {
        return 1;
    }
}

function applyScale(scale: number): void {
    document.documentElement.style.setProperty('--prose-scale', String(scale));
    try {
        window.localStorage.setItem(STORAGE_KEY, String(scale));
    } catch {
        // Scaling still applies for the current page without storage.
    }
}

interface Props {
    toc: TocItem[];
    tocTitle?: string;
}

/**
 * Mobile-only reading tools: the sidebar that carries the table of contents is
 * hidden on small screens, so the article page gets its own drawer, a reading
 * scale and a back-to-top control.
 */
export default function MobileArticleTools({ toc, tocTitle }: Props) {
    const [open, setOpen] = useState(false);
    const [scale, setScale] = useState(1);
    const closeRef = useRef<HTMLButtonElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        const stored = readStoredScale();
        applyScale(stored);
        setScale(stored);

        // Reserve room for the fixed toolbar while it owns the bottom edge.
        document.body.dataset.mobileReading = 'on';

        return () => {
            delete document.body.dataset.mobileReading;
        };
    }, []);

    useEffect(() => {
        if (!open) {
            return;
        }

        closeRef.current?.focus();

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                triggerRef.current?.focus();
            }
        };

        window.addEventListener('keydown', onKeyDown);
        document.body.style.overflow = 'hidden';

        return () => {
            window.removeEventListener('keydown', onKeyDown);
            document.body.style.removeProperty('overflow');
        };
    }, [open]);

    const updateScale = (next: number) => {
        setScale(next);
        applyScale(next);
    };

    const step = (direction: 1 | -1) => {
        const index = SCALES.indexOf(scale);
        const next = SCALES[Math.min(SCALES.length - 1, Math.max(0, index + direction))];
        if (next !== undefined) {
            updateScale(next);
        }
    };

    const goTo = (id: string) => {
        const target = document.getElementById(id);
        if (target) {
            const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
            window.history.replaceState(null, '', `#${id}`);
        }
        setOpen(false);
    };

    const backToTop = () => {
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    };

    return (
        <>
            <div className="mobile-reading-tools" role="toolbar" aria-label="阅读工具">
                {toc.length > 0 ? (
                    <button
                        ref={triggerRef}
                        type="button"
                        className="mobile-reading-tool"
                        onClick={() => setOpen(true)}
                        aria-haspopup="dialog"
                        aria-expanded={open}
                    >
                        <ListTree aria-hidden="true" />
                        <span>目录</span>
                    </button>
                ) : null}

                <div className="mobile-reading-scale" role="group" aria-label="正文字号">
                    <TextCursorInput aria-hidden="true" className="mobile-reading-scale-icon" />
                    <button
                        type="button"
                        className="mobile-reading-tool mobile-reading-tool-icon"
                        onClick={() => step(-1)}
                        disabled={scale <= SCALES[0]}
                        aria-label="减小正文字号"
                    >
                        <Minus aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="mobile-reading-tool mobile-reading-tool-icon"
                        onClick={() => updateScale(1)}
                        aria-label="恢复默认字号"
                        title="恢复默认"
                    >
                        <RotateCcw aria-hidden="true" />
                    </button>
                    <button
                        type="button"
                        className="mobile-reading-tool mobile-reading-tool-icon"
                        onClick={() => step(1)}
                        disabled={scale >= SCALES[SCALES.length - 1]}
                        aria-label="增大正文字号"
                    >
                        <Plus aria-hidden="true" />
                    </button>
                </div>

                <button
                    type="button"
                    className="mobile-reading-tool"
                    onClick={backToTop}
                    aria-label="回到顶部"
                >
                    <ChevronDown aria-hidden="true" className="mobile-reading-top-icon" />
                    <span>顶部</span>
                </button>
            </div>

            {open ? (
                <div className="mobile-toc-layer" role="presentation" onClick={() => setOpen(false)}>
                    <div
                        className="mobile-toc-sheet"
                        role="dialog"
                        aria-modal="true"
                        aria-label={tocTitle || '文章目录'}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="mobile-toc-head">
                            <h2>{tocTitle || '文章目录'}</h2>
                            <button
                                ref={closeRef}
                                type="button"
                                className="mobile-toc-close"
                                onClick={() => setOpen(false)}
                                aria-label="关闭目录"
                            >
                                <X aria-hidden="true" />
                            </button>
                        </div>
                        <ul className="mobile-toc-list">
                            {toc.map((item) => (
                                <li key={item.id} data-level={item.level}>
                                    <button type="button" onClick={() => goTo(item.id)}>
                                        {item.label}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            ) : null}
        </>
    );
}
