import type { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Badge } from '../../ui/badge';
import { Button } from '../../ui/button';
import { Separator } from '../../ui/separator';

interface TopbarProps {
    backHref: string;
    documentLabel: string;
    statusLabel: string;
    statusActive?: boolean;
    dirty?: boolean;
    actions: ReactNode;
    note: ReactNode;
    shortcut: ReactNode;
}

/** Shared shadcn header for both the forum-post and article editors. */
export function EditorTopbar({
    backHref,
    documentLabel,
    statusLabel,
    statusActive = false,
    dirty = false,
    actions,
    note,
    shortcut,
}: TopbarProps) {
    return (
        <header className="sticky top-0 z-40 border-b bg-background/95">
            <div className="mx-auto flex w-full max-w-[var(--container-page)] flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                <Button variant="ghost" size="sm" asChild>
                    <a href={backHref}>
                        <ArrowLeft aria-hidden="true" />
                        <span>内容管理</span>
                    </a>
                </Button>

                <Separator orientation="vertical" className="hidden h-4 sm:block" />

                <h1 className="truncate text-sm font-medium text-foreground">{documentLabel}</h1>

                <Badge variant={statusActive ? 'default' : 'secondary'} className="shrink-0">
                    {statusLabel}
                </Badge>

                {dirty ? (
                    <span className="shrink-0 text-xs text-muted-foreground">未保存</span>
                ) : null}

                <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>

                <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>{note}</span>
                    <span className="flex flex-wrap items-center gap-1 [&>kbd]:rounded [&>kbd]:border [&>kbd]:bg-muted [&>kbd]:px-1.5 [&>kbd]:py-0.5 [&>kbd]:font-mono [&>kbd]:text-[10px] [&>kbd]:text-foreground">
                        {shortcut}
                    </span>
                </div>
            </div>
        </header>
    );
}

export function EditorMobileBar({ children }: { children: ReactNode }) {
    return (
        <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t bg-background/95 px-4 py-3 lg:hidden">
            {children}
        </div>
    );
}
