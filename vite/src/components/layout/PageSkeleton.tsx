import { Card, CardContent, CardHeader } from '../ui/card';
import { Skeleton } from '../ui/skeleton';

type SkeletonKind = 'home' | 'post' | 'page' | 'archive' | 'search' | 'account' | 'editor';

interface Props {
    kind?: string;
}

function HeroSkeleton() {
    return (
        <div className="space-y-6 px-4 py-10 sm:px-8">
            <Skeleton className="mx-auto h-4 w-28 rounded-full" />
            <Skeleton className="mx-auto h-10 w-72 max-w-full" />
            <Skeleton className="mx-auto h-4 w-48 max-w-full" />
            <Skeleton className="mx-auto h-10 w-full max-w-xl" />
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
                </div>
            </CardContent>
        </Card>
    );
}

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
                            <Skeleton className="h-3 w-10" />
                        </div>
                    </div>
                </Card>
            ))}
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

function EditorSkeleton() {
    return (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <Card className="space-y-4 p-5">
                <Skeleton className="h-6 w-40" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-64 w-full" />
                <div className="flex justify-end gap-2">
                    <Skeleton className="h-9 w-20" />
                    <Skeleton className="h-9 w-24" />
                </div>
            </Card>
            <Card className="space-y-3 p-5">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-20 w-full" />
            </Card>
        </div>
    );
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
 * Full-page loading state shown on first paint and every route transition.
 * It mirrors the real shell geometry so the swap does not shift the layout.
 */
export default function PageSkeleton({ kind = 'page' }: Props) {
    const known: SkeletonKind[] = ['home', 'post', 'page', 'archive', 'search', 'account', 'editor'];
    const kindResolved = (known.includes(kind as SkeletonKind) ? kind : 'page') as SkeletonKind;
    const wide = kindResolved === 'home' || kindResolved === 'page' || kindResolved === 'search' || kindResolved === 'archive';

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
                    {kindResolved === 'home' ? <HeroSkeleton /> : null}
                    {kindResolved === 'home' || kindResolved === 'page' ? <CarouselSkeleton /> : null}
                    {kindResolved === 'editor' ? (
                        <EditorSkeleton />
                    ) : kindResolved === 'post' ? (
                        <ProseSkeleton />
                    ) : (
                        <CardsSkeleton rows={wide ? 4 : 3} />
                    )}
                </div>
                {kindResolved === 'editor' ? null : <SidebarSkeleton />}
            </div>

            <span className="sr-only">页面加载中…</span>
        </div>
    );
}
