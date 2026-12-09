import { useEffect, useState } from 'react';
import { ArrowUp, Home, Moon, Search, Sun } from 'lucide-react';
import { useTheme } from '../../lib/theme';
import { openSearch } from '../../lib/search';
import { Button } from '../ui/button';

interface Props {
    colorMode: string;
    /** The page renders its own bottom reading toolbar below 1024px. */
    readingTools?: boolean;
    /** Master switch for the compact bottom bar. */
    enabled?: boolean;
    /** Settings-backed button order; unknown names are ignored. */
    items?: string[];
    homeUrl?: string;
}

type RailMode = 'floating' | 'compact' | 'hidden';

const RAIL_SPACE = 72;

const DEFAULT_ITEMS = ['home', 'search', 'theme', 'top'];

const LABELS: Record<string, string> = {
    home: '首页',
    search: '搜索',
    theme: '外观',
    top: '顶部',
};

/**
 * A floating rail only works when the page column leaves a gutter wide enough
 * for it. Below that it either covers cards or forces an asymmetric page, so it
 * falls back to the bottom bar instead.
 */
function measureRail(readingTools: boolean, enabled: boolean): RailMode {
    const width = window.innerWidth;
    const pageMax = parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--page-max')
    ) || width;
    const content = Math.min(pageMax, width - 2 * 15);
    const gutter = (width - content) / 2;
    const narrow = width <= 1023;

    if (narrow) {
        // The reading toolbar already owns the bottom edge on articles.
        return enabled && !readingTools ? 'compact' : 'hidden';
    }

    /*
     * On desktop the header already exposes search and colour mode, so a page
     * that leaves no gutter simply loses the rail instead of gaining a
     * mobile-shaped bar at the bottom of a wide screen.
     */
    return gutter >= RAIL_SPACE ? 'floating' : 'hidden';
}

/**
 * Sticky shortcut column plus the settings-driven bottom bar: search, colour
 * mode and back to top by default, with the order controlled by the theme
 * settings.
 */
export default function ActionRail({
    colorMode,
    readingTools = false,
    enabled = true,
    items,
    homeUrl = '/',
}: Props) {
    const { theme, toggle } = useTheme(colorMode);
    const [visible, setVisible] = useState(false);
    const [mode, setMode] = useState<RailMode>(() => measureRail(readingTools, enabled));

    useEffect(() => {
        const onScroll = () => setVisible(window.scrollY > 240);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });

        const onResize = () => setMode(measureRail(readingTools, enabled));
        window.addEventListener('resize', onResize);

        return () => {
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onResize);
        };
    }, [readingTools, enabled]);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
                ? 'auto'
                : 'smooth',
        });
    };

    const goHome = () => {
        window.location.href = homeUrl || '/';
    };

    const barItems = (Array.isArray(items) && items.length > 0 ? items : DEFAULT_ITEMS)
        .filter((item) => Object.prototype.hasOwnProperty.call(LABELS, item));

    const barButton = (item: string) => {
        const label = LABELS[item];

        if (item === 'home') {
            return (
                <Button variant="ghost" size="sm" key={item} type="button" aria-label="返回首页" onClick={goHome}>
                    <Home className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span>{label}</span>
                </Button>
            );
        }

        if (item === 'search') {
            return (
                <Button variant="ghost" size="sm" key={item} type="button" aria-label="搜索文章" onClick={() => openSearch()}>
                    <Search className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    <span>{label}</span>
                </Button>
            );
        }

        if (item === 'theme') {
            return (
                <Button variant="ghost" size="sm"
                    key={item}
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
                    <span>{label}</span>
                </Button>
            );
        }

        return (
            <Button variant="ghost" size="sm" key={item} type="button" aria-label="回到页面顶部" onClick={scrollToTop}>
                <ArrowUp className="size-4" strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
            </Button>
        );
    };

    return (
        <>
            {mode === 'floating' ? (
                <nav
                    className="fixed right-4 top-1/3 z-30 flex flex-col gap-2"
                    aria-label="页面快捷操作"
                >
                    <Button variant="ghost" size="sm"
                        type="button"
                        className="rail-btn size-11"
                        aria-label="搜索"
                        title="搜索文章"
                        onClick={() => openSearch()}
                    >
                        <Search className="size-4" strokeWidth={1.8} aria-hidden="true" />
                    </Button>

                    <Button variant="ghost" size="sm"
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
                    </Button>

                    <Button variant="ghost" size="sm"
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
                    </Button>
                </nav>
            ) : null}

            {mode === 'compact' && barItems.length > 0 ? (
                <nav
                    className={'action-rail-mobile' + (visible ? ' is-scrolled' : '')}
                    aria-label="页面快捷操作"
                >
                    {barItems.map((item) => barButton(item))}
                </nav>
            ) : null}
        </>
    );
}
