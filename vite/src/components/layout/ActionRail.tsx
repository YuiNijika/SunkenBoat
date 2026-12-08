import { useEffect, useState } from 'react';
import { ArrowUp, Moon, Search, Sun } from 'lucide-react';
import { useTheme } from '../../lib/theme';
import { openSearch } from '../../lib/search';

interface Props {
    colorMode: string;
    /** The page renders its own bottom reading toolbar below 1024px. */
    readingTools?: boolean;
}

type RailMode = 'floating' | 'compact' | 'hidden';

const RAIL_SPACE = 72;

/**
 * A floating rail only works when the page column leaves a gutter wide enough
 * for it. Below that it either covers cards or forces an asymmetric page, so it
 * falls back to the bottom bar instead.
 */
function measureRail(readingTools: boolean): RailMode {
    const width = window.innerWidth;
    const pageMax = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--page-max')
    ) || width;
    const content = Math.min(pageMax, width - 2 * 15);
    const gutter = (width - content) / 2;
    const narrow = width <= 1023;

    if (narrow) {
        return readingTools ? 'hidden' : 'compact';
    }

    /*
     * On desktop the header already exposes search and colour mode, so a page
     * that leaves no gutter simply loses the rail instead of gaining a
     * mobile-shaped bar at the bottom of a wide screen.
     */
    return gutter >= RAIL_SPACE ? 'floating' : 'hidden';
}

/**
 * Sticky shortcut column that mirrors the shortcuts visitors expect from long
 * reading pages: search, colour mode and back to top.
 */
export default function ActionRail({ colorMode, readingTools = false }: Props) {
    const { theme, toggle } = useTheme(colorMode);
    const [visible, setVisible] = useState(false);
    const [mode, setMode] = useState<RailMode>(() => measureRail(readingTools));

    useEffect(() => {
        const onScroll = () => setVisible(window.scrollY > 240);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });

        const onResize = () => setMode(measureRail(readingTools));
        window.addEventListener('resize', onResize);

        return () => {
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onResize);
        };
    }, [readingTools]);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'auto'
                : 'smooth',
        });
    };

    return (
        <>
            {mode === 'floating' ? (
            <nav
                className="fixed right-4 top-1/3 z-30 flex flex-col gap-2"
                aria-label="页面快捷操作"
            >
                <button
                    type="button"
                    className="rail-btn size-11"
                    aria-label="搜索"
                    title="搜索文章"
                    onClick={() => openSearch()}
                >
                    <Search className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </button>

                <button
                    type="button"
                    className="rail-btn size-11"
                    aria-label="切换深浅色"
                    aria-pressed={theme === 'dark'}
                    title={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
                    onClick={toggle}
                >
                    {theme === 'dark' ? (
                        <Sun className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                        <Moon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    )}
                </button>

                <button
                    type="button"
                    className={
                        'rail-btn transition-opacity duration-200 ' +
                        (visible ? 'opacity-100' : 'pointer-events-none opacity-0')
                    }
                    aria-label="回到顶部"
                    aria-hidden={!visible}
                    tabIndex={visible ? 0 : -1}
                    onClick={scrollToTop}
                >
                    <ArrowUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
                </button>
            </nav>
            ) : null}

            {mode === 'compact' ? (
            <nav
                className={
                    'action-rail-mobile' + (visible ? ' is-scrolled' : '')
                }
                aria-label="页面快捷操作"
            >
                <button type="button" aria-label="搜索文章" onClick={() => openSearch()}>
                    <Search className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span>搜索</span>
                </button>
                <button
                    type="button"
                    aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
                    aria-pressed={theme === 'dark'}
                    onClick={toggle}
                >
                    {theme === 'dark' ? (
                        <Sun className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    ) : (
                        <Moon className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    )}
                    <span>外观</span>
                </button>
                <button
                    type="button"
                    aria-label="回到页面顶部"
                    onClick={scrollToTop}
                >
                    <ArrowUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span>顶部</span>
                </button>
            </nav>
            ) : null}
        </>
    );
}
