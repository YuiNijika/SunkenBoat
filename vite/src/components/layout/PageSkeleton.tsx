import { Card, CardContent, CardHeader } from '../ui/card';
import { Skeleton } from '../ui/skeleton';

export interface SkeletonBlock {
    type: string;
    variant?: string;
    width?: string;
    spaceTop?: string;
    spaceBottom?: string;
    minHeight?: string;
}

interface Props {
    blocks?: SkeletonBlock[];
    kind?: string;
    showSidebar?: boolean;
}

const SPACE: Record<string, string> = {
    none: '0px',
    sm: '10px',
    md: '20px',
    lg: '32px',
    xl: '48px',
};

/** One placeholder row shaped like the real post-list card. */
function CardsSkeleton({ rows = 3 }: { rows?: number }) {
    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-3 w-12" />
            </div>
            {Array.from({ length: rows }, (_, index) => (
                <Card key={index} className="flex gap-4 p-4">
                    <Skeleton className="hidden aspect-[10/7] w-32 shrink-0 sm:block" />
                    <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex gap-1.5">
                            <Skeleton className="h-4 w-14" />
                            <Skeleton className="h-4 w-10" />
                        </div>
                        <Skeleton className="h-5 w-3/4" />
                        <Skeleton className="h-3 w-full" />
                        <div className="flex gap-3 pt-1">
                            <Skeleton className="h-3 w-20" />
                            <Skeleton className="h-3 w-10" />
                        </div>
                    </div>
                </Card>
            ))}
        </div>
    );
}

function HeroSkeleton({ compact = false }: { compact?: boolean }) {
    return (
        <div className={compact ? 'space-y-3 px-4 py-6 sm:px-8' : 'space-y-6 px-4 py-10 sm:px-8'}>
            <Skeleton className="mx-auto h-4 w-28 rounded-full" />
            <Skeleton className="mx-auto h-10 w-72 max-w-full" />
            <Skeleton className="mx-auto h-4 w-48 max-w-full" />
            {compact ? null : <Skeleton className="mx-auto h-10 w-full max-w-xl" />}
            <div className="flex justify-center gap-2">
                <Skeleton className="h-9 w-28" />
                <Skeleton className="h-9 w-24" />
            </div>
        </div>
    );
}

function CarouselSkeleton() {
    return (
        <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between space-y-0 py-4">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-3 w-14" />
            </CardHeader>
            <CardContent className="pb-4">
                <Skeleton className="h-48 w-full sm:h-64" />
                <div className="mt-3 flex justify-center gap-1.5">
                    <Skeleton className="h-1.5 w-6" />
                    <Skeleton className="h-1.5 w-1.5" />
                    <Skeleton className="h-1.5 w-1.5" />
                </div>
            </CardContent>
        </Card>
    );
}

function GridSkeleton({ columns = 3 }: { columns?: number }) {
    return (
        <div className="space-y-4">
            <Skeleton className="h-4 w-24" />
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(180px,1fr))]">
                {Array.from({ length: Math.max(2, Math.min(columns, 6)) }, (_, index) => (
                    <Card key={index} className="space-y-3 p-4">
                        <Skeleton className="size-9 rounded-md" />
                        <Skeleton className="h-4 w-3/4" />
                        <Skeleton className="h-3 w-1/2" />
                    </Card>
                ))}
            </div>
        </div>
    );
}

function ProseSkeleton() {
    return (
        <div className="space-y-4">
            <Skeleton className="h-8 w-2/3" />
            <div className="flex gap-3">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-16" />
            </div>
            <Skeleton className="h-52 w-full" />
            {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className={`h-3 ${index % 2 === 0 ? 'w-full' : 'w-5/6'}`} />
            ))}
        </div>
    );
}

function HeaderSkeleton() {
    return (
        <div className="space-y-3">
            <Skeleton className="h-3 w-40" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-3 w-48" />
        </div>
    );
}

function CommentsSkeleton() {
    return (
        <Card className="space-y-4 p-5">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-24 w-full" />
            {Array.from({ length: 2 }, (_, index) => (
                <div key={index} className="flex gap-3">
                    <Skeleton className="size-9 shrink-0 rounded-full" />
                    <div className="flex-1 space-y-2">
                        <Skeleton className="h-3 w-32" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-4/5" />
                    </div>
                </div>
            ))}
        </Card>
    );
}

function SearchSkeleton() {
    return (
        <Card className="space-y-4 p-5">
            <Skeleton className="h-11 w-full" />
            <div className="grid gap-3 sm:grid-cols-2">
                {Array.from({ length: 4 }, (_, index) => (
                    <div key={index} className="flex items-center gap-3">
                        <Skeleton className="size-10 shrink-0 rounded-md" />
                        <Skeleton className="h-3 w-3/4" />
                    </div>
                ))}
            </div>
        </Card>
    );
}

function CTASkeleton() {
    return (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-3 w-64 max-w-full" />
            <Skeleton className="h-9 w-28" />
        </Card>
    );
}

function StatsSkeleton() {
    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, index) => (
                <Card key={index} className="space-y-2 p-4">
                    <Skeleton className="h-6 w-12" />
                    <Skeleton className="h-3 w-16" />
                </Card>
            ))}
        </div>
    );
}

function ChipsSkeleton() {
    return (
        <div className="flex flex-wrap gap-2">
            {Array.from({ length: 8 }, (_, index) => (
                <Skeleton key={index} className="h-6 w-16 rounded-md" />
            ))}
        </div>
    );
}

function GenericSkeleton() {
    return (
        <Card className="space-y-3 p-5">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-3 w-full" />
            <Skeleton className="h-3 w-4/5" />
        </Card>
    );
}

function EditorSkeleton() {
    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <Card className="space-y-4 p-5">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-64 w-full" />
            </Card>
            <Card className="space-y-3 p-5">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-20 w-full" />
            </Card>
        </div>
    );
}

/** Pick the placeholder that mirrors the component the page actually uses. */
function blockPlaceholder(block: SkeletonBlock) {
    switch (block.type) {
        case 'hero':
            return <HeroSkeleton compact={block.variant?.includes('compact')} />;
        case 'carousel':
            return <CarouselSkeleton />;
        case 'post-list':
        case 'forum-topic-list':
        case 'recent-posts':
            return <CardsSkeleton />;
        case 'archive-header':
        case 'post-header':
        case 'page-header':
        case 'breadcrumbs':
        case 'notfound':
        case 'forum-home-header':
            return <HeaderSkeleton />;
        case 'prose':
        case 'forum-topic':
            return <ProseSkeleton />;
        case 'comments':
            return <CommentsSkeleton />;
        case 'search':
            return <SearchSkeleton />;
        case 'categories':
        case 'feature-grid':
        case 'forum-circle-grid':
        case 'gallery':
        case 'forum-hot-circles':
            return <GridSkeleton columns={block.type === 'categories' ? 4 : 3} />;
        case 'stats':
        case 'forum-stats':
            return <StatsSkeleton />;
        case 'tags':
        case 'link-list':
        case 'forum-hot-topics':
            return <ChipsSkeleton />;
        case 'cta':
        case 'subscribe':
        case 'forum-create':
        case 'forum-join-gate':
            return <CTASkeleton />;
        case 'divider':
            return <Skeleton className="h-px w-full" />;
        case 'spacer':
            return <div aria-hidden="true" style={{ minHeight: block.minHeight ?? '32px' }} />;
        default:
            return <GenericSkeleton />;
    }
}

function SidebarSkeleton() {
    return (
        <aside className="hidden space-y-4 lg:block" aria-hidden="true">
            {Array.from({ length: 3 }, (_, index) => (
                <Card key={index} className="space-y-3 p-4">
                    <Skeleton className="h-4 w-20" />
                    {Array.from({ length: 4 }, (_, row) => (
                        <div key={row} className="flex items-center gap-2">
                            <Skeleton className="size-6 shrink-0 rounded-md" />
                            <Skeleton className={`h-3 ${row % 2 === 0 ? 'w-4/5' : 'w-3/5'}`} />
                        </div>
                    ))}
                </Card>
            ))}
        </aside>
    );
}

/**
 * Loading state mirrors the blocks the server actually configured for this
 * page, so the placeholder has the same shape as the incoming content.
 */
export default function PageSkeleton({ blocks = [], kind = 'page', showSidebar = true }: Props) {
    const useBlocks = blocks.length > 0 && kind !== 'editor';
    const sidebar = showSidebar && kind !== 'editor' && kind !== '404';

    return (
        <div className="min-h-dvh bg-background" role="status" aria-label="页面加载中" aria-busy="true">
            <div className="sticky top-0 z-40 border-b bg-background/95 px-4 py-3">
                <div className="mx-auto flex max-w-[var(--container-page)] items-center gap-4">
                    <Skeleton className="size-8 shrink-0 rounded-md" />
                    <Skeleton className="hidden h-4 w-16 sm:block" />
                    <Skeleton className="hidden h-4 w-14 sm:block" />
                    <div className="ml-auto flex gap-2">
                        <Skeleton className="size-8 rounded-md" />
                        <Skeleton className="size-8 rounded-md" />
                    </div>
                </div>
            </div>

            <div className="mx-auto grid w-full max-w-[var(--container-page)] gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_var(--sidebar-width)]">
                <div className="min-w-0 space-y-6">
                    {kind === 'editor' ? (
                        <EditorSkeleton />
                    ) : useBlocks ? (
                        blocks.map((block, index) => (
                            <div
                                key={`${block.type}-${index}`}
                                data-skeleton-block={block.type}
                                style={{
                                    paddingTop: block.spaceTop && block.spaceTop !== 'default' ? SPACE[block.spaceTop] : undefined,
                                    paddingBottom: block.spaceBottom && block.spaceBottom !== 'default' ? SPACE[block.spaceBottom] : undefined,
                                }}
                            >
                                {blockPlaceholder(block)}
                            </div>
                        ))
                    ) : (
                        <CardsSkeleton rows={4} />
                    )}
                </div>
                {sidebar ? <SidebarSkeleton /> : null}
            </div>

            <span className="sr-only">页面加载中…</span>
        </div>
    );
}
