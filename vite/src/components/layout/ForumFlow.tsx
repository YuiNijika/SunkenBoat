import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { splitSegments } from '../../lib/segments';
import type { PageFlowItem } from './PageFlow';

interface Props {
    items: PageFlowItem[];
    left?: ReactNode[];
    right?: ReactNode[];
    topPadding: boolean;
}

interface FlowEntry {
    key: string;
    type: string;
    settingsIndex: number;
    style: PageFlowItem['style'];
    content: ReactNode;
}

type FlowRow =
    | { kind: 'wide'; item: PageFlowItem; index: number }
    | { kind: 'group'; entries: FlowEntry[] };

export default function ForumFlow({ items, left, right, topPadding }: Props) {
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
        });
    });
    flushGroup();

    const groupRows = rows.reduce<number[]>((acc, row, index) => {
        if (row.kind === 'group') {
            acc.push(index);
        }

        return acc;
    }, []);
    const hasRails = groupRows.length > 0;
    const leftSegments = hasRails && left && left.length > 0
        ? splitSegments(left, groupRows.length)
        : [];
    const rightSegments = hasRails && right && right.length > 0
        ? splitSegments(right, groupRows.length)
        : [];
    const showLeft = leftSegments.some((segment) => segment.length > 0);
    const showRight = rightSegments.some((segment) => segment.length > 0);

    const classes = [
        'forum-flow',
        showLeft ? 'has-left' : '',
        showRight ? 'has-right' : '',
        topPadding ? 'forum-flow-top' : '',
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
                            className={`forum-flow-row page-flow-wide page-flow-${row.item.width} forum-flow-wide`}
                            data-block={row.item.type}
                            data-block-index={row.item.settingsIndex}
                            data-block-slot="main"
                            data-forum-slot="main"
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

                const segmentIndex = groupRows.indexOf(rowIndex);
                const leftItems = leftSegments[segmentIndex] ?? [];
                const rightItems = rightSegments[segmentIndex] ?? [];

                return (
                    <Fragment key={`forum-group-${rowIndex}`}>
                        <div
                            className="forum-flow-row forum-flow-group"
                            data-block-slot="main"
                            data-forum-slot="main"
                            style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                        >
                            <div className="forum-flow-stack">
                                {row.entries.map((entry) => (
                                    <div
                                        key={entry.key}
                                        data-block={entry.type}
                                        data-block-index={entry.settingsIndex}
                                        style={entry.style}
                                    >
                                        {entry.content}
                                    </div>
                                ))}
                            </div>
                        </div>
                        {leftItems.length > 0 ? (
                            <aside
                                className="forum-flow-left"
                                data-block-slot="left"
                                data-forum-slot="left"
                                data-forum-rail-segment={segmentIndex + 1}
                                aria-label={`左侧栏第 ${segmentIndex + 1} 段`}
                                style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                            >
                                {leftItems}
                            </aside>
                        ) : null}
                        {rightItems.length > 0 ? (
                            <aside
                                className="forum-flow-right"
                                data-block-slot="right"
                                data-forum-slot="right"
                                data-forum-rail-segment={segmentIndex + 1}
                                aria-label={`右侧栏第 ${segmentIndex + 1} 段`}
                                style={{ '--flow-row': rowIndex + 1 } as CSSProperties}
                            >
                                {rightItems}
                            </aside>
                        ) : null}
                    </Fragment>
                );
            })}
        </div>
    );
}
