import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { splitSegments } from '../../lib/segments';
import type { SidebarBlock } from './SiteSidebar';

export interface PageFlowItem {
    key: string;
    type: string;
    settingsIndex: number;
    wide: boolean;
    width: 'content' | 'half' | 'full';
    style: CSSProperties;
    content: ReactNode;
}

interface Props {
    items: PageFlowItem[];
    extra?: ReactNode;
    sidebar?: PageFlowSidebar;
    sidebarPosition: 'left' | 'right';
    sidebarSticky: boolean;
    topPadding: boolean;
}

export interface PageFlowSidebar {
    blocks: SidebarBlock[];
    render: (blocks: SidebarBlock[], offset: number) => ReactNode;
}

interface FlowEntry {
    key: string;
    type: string;
    settingsIndex: number;
    style: CSSProperties;
    content: ReactNode;
    animate: boolean;
}

type FlowRow =
    | { kind: 'wide'; item: PageFlowItem; index: number }
    | { kind: 'group'; entries: FlowEntry[] };

export default function PageFlow({
    items,
    extra,
    sidebar,
    sidebarPosition,
    sidebarSticky,
    topPadding,
}: Props) {
    const rows: FlowRow[] = [];
    let group: FlowEntry[] = [];
    const flushGroup = () => {
        if (group.length === 0) {
            return;
        }

        rows.push({ kind: 'group', entries: group });
        group = [];
    };

    items.forEach((item, index) => {
        if (item.wide) {
            flushGroup();
            rows.push({ kind: 'wide', item, index });
            return;
        }

        group.push({
            key: item.key,
            type: item.type,
            settingsIndex: item.settingsIndex,
            style: item.style,
            content: item.content,
            animate: true,
        });
    });

    if (extra) {
        group.push({
            key: 'page-extra',
            type: 'page-extra',
            settingsIndex: -1,
            style: {},
            content: extra,
            animate: false,
        });
    }

    flushGroup();

    const groupRows = rows.reduce<number[]>((acc, row, index) => {
        if (row.kind === 'group') {
            acc.push(index);
        }

        return acc;
    }, []);
    const sidebarConfig =
        sidebar && sidebar.blocks.length > 0 ? sidebar : undefined;
    const hasSidebar = Boolean(sidebarConfig) && groupRows.length > 0;
    // Segments keep the original settings offset so the customizer can bind a
    // rendered widget back to the right row of the sidebar field.
    const segments: Array<{ blocks: SidebarBlock[]; offset: number }> = [];
    let cursor = 0;
    (sidebarConfig && hasSidebar
        ? splitSegments(sidebarConfig.blocks, groupRows.length)
        : []
    ).forEach((blocks) => {
        segments.push({ blocks, offset: cursor });
        cursor += blocks.length;
    });
    const sidebarByRow = new Map<number, { blocks: SidebarBlock[]; offset: number }>();
    groupRows.forEach((rowIndex, index) => {
        const segment = segments[index];
        if (segment && segment.blocks.length > 0) {
            sidebarByRow.set(rowIndex, segment);
        }
    });

    const classes = [
        'page-flow',
        hasSidebar ? 'has-sidebar' : '',
        sidebarPosition === 'left' ? 'sidebar-left' : '',
        topPadding ? 'page-flow-top' : '',
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div className={classes}>
            {rows.map((row, rowIndex) => {
                if (row.kind === 'wide') {
                    return (
                        <div
                            key={`${row.item.key}-${row.index}`}
                            className={`page-flow-row page-flow-wide page-flow-${row.item.width}`}
                            data-block={row.item.type}
                            data-block-index={row.item.settingsIndex}
                            style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                        >
                            <div className="page-flow-bleed" style={row.item.style}>
                                <div
                                    className={
                                        row.item.width === 'full'
                                            ? 'page-wide-full'
                                            : 'page-wide-half'
                                    }
                                >
                                    {row.item.content}
                                </div>
                            </div>
                        </div>
                    );
                }

                const segmentModules = sidebarByRow.get(rowIndex);
                const segmentIndex = groupRows.indexOf(rowIndex);

                return (
                    <Fragment key={`group-${rowIndex}`}>
                        <div
                            className="page-flow-row page-flow-group"
                            style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                        >
                            <div className="page-flow-stack">
                                {row.entries.map((entry) =>
                                    entry.animate ? (
                                        <div
                                            key={entry.key}
                                            data-block={entry.type}
                                            data-block-index={entry.settingsIndex}
                                            style={entry.style}
                                        >
                                            {entry.content}
                                        </div>
                                    ) : (
                                        <div key={entry.key} style={entry.style}>
                                            {entry.content}
                                        </div>
                                    )
                                )}
                            </div>
                        </div>
                        {segmentModules ? (
                            <aside
                                className="page-flow-sidebar"
                                data-sidebar-segment={segmentIndex + 1}
                                aria-label={`侧栏第 ${segmentIndex + 1} 段`}
                                style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                            >
                                <div className={sidebarSticky ? 'sidebar-sticky' : ''}>
                                    {sidebarConfig?.render(segmentModules.blocks, segmentModules.offset)}
                                </div>
                            </aside>
                        ) : null}
                    </Fragment>
                );
            })}
        </div>
    );
}
