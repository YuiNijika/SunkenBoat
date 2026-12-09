import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, LoaderCircle, RefreshCw, Search, ShieldOff, Trash2 } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Checkbox } from '../ui/checkbox';
import { Input } from '../ui/input';
import { notifyError, notifySuccess } from '../../lib/notify';

interface CommentItem {
    coid: number;
    cid: number;
    author: string;
    authorId: number;
    avatar: string;
    excerpt: string;
    status: 'approved' | 'waiting' | 'spam' | 'private';
    private: boolean;
    created: string;
    parent: number;
    title: string;
    url: string;
}

interface CommentConfig {
    endpoint: string;
    nonce: string;
}

interface Counts {
    all: number;
    pending: number;
    approved: number;
    spam: number;
    private: number;
}

const FILTERS: Array<{ id: keyof Counts; label: string }> = [
    { id: 'all', label: '全部' },
    { id: 'pending', label: '待审' },
    { id: 'approved', label: '已通过' },
    { id: 'private', label: '私密' },
    { id: 'spam', label: '垃圾' },
];

const STATUS_LABELS: Record<CommentItem['status'], string> = {
    approved: '已通过',
    waiting: '待审',
    spam: '垃圾',
    private: '私密',
};

function formatTime(iso: string): string {
    if (!iso) {
        return '';
    }

    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return date.toLocaleString('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

async function callEndpoint(
    config: CommentConfig,
    body: Record<string, unknown>
): Promise<{ ok: boolean; message?: string; data?: Record<string, unknown> }> {
    const response = await fetch(config.endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-Typecho-Token': config.nonce,
        },
        body: JSON.stringify(body),
    });

    const payload = (await response.json().catch(() => null)) as
        | { message?: string; data?: Record<string, unknown> }
        | null;

    return {
        ok: response.ok,
        message: payload?.message,
        data: payload?.data ?? undefined,
    };
}

export default function OpsComments({ config }: { config?: CommentConfig | null }) {
    const [filter, setFilter] = useState<keyof Counts>('all');
    const [query, setQuery] = useState('');
    const [debounced, setDebounced] = useState('');
    const [page, setPage] = useState(1);
    const [items, setItems] = useState<CommentItem[]>([]);
    const [counts, setCounts] = useState<Counts>({
        all: 0,
        pending: 0,
        approved: 0,
        spam: 0,
        private: 0,
    });
    const [total, setTotal] = useState(0);
    const [lastPage, setLastPage] = useState(0);
    const [loading, setLoading] = useState(false);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [selected, setSelected] = useState<number[]>([]);
    const [refreshKey, setRefreshKey] = useState(0);

    useEffect(() => {
        const timer = window.setTimeout(() => setDebounced(query.trim()), 280);
        return () => window.clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        setPage(1);
        setSelected([]);
    }, [filter, debounced]);

    const load = useCallback(async () => {
        if (!config?.endpoint) {
            return;
        }

        setLoading(true);
        setError('');

        try {
            const result = await callEndpoint(config, {
                op: 'list',
                filter,
                page,
                pageSize: 20,
                search: debounced,
            });

            if (!result.ok || !result.data) {
                setError(result.message || '评论加载失败');
                return;
            }

            const data = result.data as {
                items?: CommentItem[];
                counts?: Counts;
                total?: number;
                lastPage?: number;
            };

            setItems(Array.isArray(data.items) ? data.items : []);
            setTotal(typeof data.total === 'number' ? data.total : 0);
            setLastPage(typeof data.lastPage === 'number' ? data.lastPage : 0);
            if (data.counts) {
                setCounts(data.counts);
            }
            setSelected((current) =>
                current.filter((coid) =>
                    (Array.isArray(data.items) ? data.items : []).some(
                        (item) => item.coid === coid
                    )
                )
            );
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : '评论加载失败');
        } finally {
            setLoading(false);
        }
    }, [config, debounced, filter, page]);

    useEffect(() => {
        void load();
    }, [load, refreshKey]);

    const mutate = async (op: 'status' | 'delete', ids: number[], status?: string) => {
        if (!config?.endpoint || ids.length === 0) {
            return;
        }

        if (op === 'delete') {
            const ok = window.confirm(
                `确定删除 ${ids.length} 条评论？此操作不可撤销，私密评论的参与记录会一起清除。`
            );
            if (!ok) {
                return;
            }
        }

        setBusy(op === 'delete' ? 'delete' : status ?? 'status');

        try {
            const result = await callEndpoint(config, { op, ids, status });
            if (!result.ok) {
                notifyError(result.message || '操作失败');
                return;
            }

            const data = result.data as { counts?: Counts; affected?: number } | undefined;
            if (data?.counts) {
                setCounts(data.counts);
            }

            notifySuccess(
                op === 'delete'
                    ? `已删除 ${data?.affected ?? ids.length} 条评论`
                    : `已更新 ${data?.affected ?? ids.length} 条评论`
            );
            setSelected([]);
            setRefreshKey((value) => value + 1);
        } catch (reason) {
            notifyError(reason instanceof Error ? reason.message : '操作失败');
        } finally {
            setBusy('');
        }
    };

    const visibleIds = useMemo(() => items.map((item) => item.coid), [items]);
    const allSelected = visibleIds.length > 0 && visibleIds.every((coid) => selected.includes(coid));

    if (!config?.endpoint) {
        return (
            <section className="ops-panel">
                <p className="ops-empty">评论治理仅在管理员登录后可用。</p>
            </section>
        );
    }

    return (
        <section className="ops-panel">
            <div className="ops-panel-head">
                <div>
                    <h3>评论治理</h3>
                    <p>集中处理待审、垃圾与私密评论。私密评论不会出现在 Typecho 后台列表，在这里才能看到。</p>
                </div>
                <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    disabled={loading}
                    onClick={() => setRefreshKey((value) => value + 1)}
                >
                    <RefreshCw className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                    刷新
                </Button>
            </div>

            <div className="ops-toolbar">
                <div className="ops-filter-chips" role="tablist" aria-label="评论状态筛选">
                    {FILTERS.map((entry) => (
                        <Button variant="ghost" size="sm"
                            key={entry.id}
                            type="button"
                            role="tab"
                            aria-selected={filter === entry.id}
                            className={filter === entry.id ? 'is-active' : ''}
                            onClick={() => setFilter(entry.id)}
                        >
                            {entry.label}
                            <small>{counts[entry.id]}</small>
                        </Button>
                    ))}
                </div>
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div className="relative min-w-0 flex-1 sm:max-w-72">
                        <Search
                            className="pointer-events-none absolute inset-y-0 start-2.5 my-auto size-3.5 text-ink-faint"
                            aria-hidden="true"
                        />
                        <Input
                            className="h-9 w-full ps-8"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            placeholder="搜索作者或内容"
                            aria-label="搜索评论"
                        />
                    </div>
                    <span className="shrink-0 text-[10.5px] text-ink-faint">
                        {items.length} / {total}
                    </span>
                </div>
            </div>

            {error ? (
                <p className="text-sm text-danger" role="alert">
                    {error}
                </p>
            ) : null}

            {items.length > 0 ? (
                <div className="ops-bulk">
                    <div className="ops-bulk-actions">
                        <label className="inline-flex h-8 items-center gap-2 pr-2 text-[12px] text-ink-mute">
                            <Checkbox
                                checked={allSelected}
                                onCheckedChange={(checked) =>
                                    setSelected(checked === true ? visibleIds : [])
                                }
                                aria-label="选择当前筛选结果中的全部评论"
                            />
                            全选
                        </label>
                        <span className="text-[10.5px] text-ink-faint">已选 {selected.length} 项</span>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={selected.length === 0 || busy !== ''}
                            onClick={() => void mutate('status', selected, 'approved')}
                        >
                            {busy === 'approved' ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                                <Check aria-hidden="true" />
                            )}
                            通过
                        </Button>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={selected.length === 0 || busy !== ''}
                            onClick={() => void mutate('status', selected, 'spam')}
                        >
                            {busy === 'spam' ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                                <ShieldOff aria-hidden="true" />
                            )}
                            垃圾
                        </Button>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={selected.length === 0 || busy !== ''}
                            onClick={() => void mutate('delete', selected)}
                        >
                            {busy === 'delete' ? (
                                <LoaderCircle className="animate-spin" aria-hidden="true" />
                            ) : (
                                <Trash2 aria-hidden="true" />
                            )}
                            删除
                        </Button>
                    </div>
                </div>
            ) : null}

            {loading && items.length === 0 ? (
                <p className="ops-empty">正在加载评论…</p>
            ) : items.length === 0 ? (
                <p className="ops-empty">当前筛选下没有评论。</p>
            ) : (
                <ul className="ops-topic-list">
                    {items.map((item) => (
                        <li key={item.coid} className="ops-topic-row">
                            <Checkbox
                                className="mt-1"
                                checked={selected.includes(item.coid)}
                                onCheckedChange={(checked) =>
                                    setSelected((current) =>
                                        checked === true
                                            ? [...current, item.coid]
                                            : current.filter((coid) => coid !== item.coid)
                                    )
                                }
                                aria-label={`选择评论 ${item.coid}`}
                            />
                            <div className="ops-topic-main">
                                <div className="ops-topic-title">
                                    <strong>{item.author || '匿名'}</strong>
                                    <Badge
                                        variant={item.status === 'spam' ? 'secondary' : 'outline'}
                                        className="shrink-0"
                                    >
                                        {STATUS_LABELS[item.status]}
                                    </Badge>
                                    {item.parent > 0 ? (
                                        <span className="text-[10.5px] text-ink-faint">回复评论</span>
                                    ) : null}
                                </div>
                                <p className="ops-topic-excerpt">{item.excerpt || '（空内容）'}</p>
                                <div className="ops-topic-meta">
                                    {item.url ? (
                                        <a
                                            className="inline-flex items-center gap-1 hover:text-ink"
                                            href={item.url}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            <ExternalLink className="size-3" aria-hidden="true" />
                                            {item.title || '打开文章'}
                                        </a>
                                    ) : (
                                        <span>文章已删除</span>
                                    )}
                                    <span>{formatTime(item.created)}</span>
                                </div>
                            </div>
                            <div className="ops-topic-actions">
                                {item.status !== 'approved' ? (
                                    <Button
                                        type="button"
                                        size="xs"
                                        variant="ghost"
                                        disabled={busy !== ''}
                                        onClick={() => void mutate('status', [item.coid], 'approved')}
                                        aria-label="通过这条评论"
                                        title={item.private ? '通过后将对所有人可见' : '通过'}
                                    >
                                        <Check aria-hidden="true" />
                                    </Button>
                                ) : null}
                                {item.status !== 'spam' ? (
                                    <Button
                                        type="button"
                                        size="xs"
                                        variant="ghost"
                                        disabled={busy !== ''}
                                        onClick={() => void mutate('status', [item.coid], 'spam')}
                                        aria-label="标记为垃圾"
                                    >
                                        <ShieldOff aria-hidden="true" />
                                    </Button>
                                ) : null}
                                <Button
                                    type="button"
                                    size="xs"
                                    variant="ghost"
                                    disabled={busy !== ''}
                                    onClick={() => void mutate('delete', [item.coid])}
                                    aria-label="删除这条评论"
                                >
                                    <Trash2 aria-hidden="true" />
                                </Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            {lastPage > 1 ? (
                <div className="ops-pagination">
                    <span>
                        第 {page} / {lastPage} 页
                    </span>
                    <div>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={page <= 1 || loading}
                            onClick={() => setPage((value) => Math.max(1, value - 1))}
                        >
                            上一页
                        </Button>
                        <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            disabled={page >= lastPage || loading}
                            onClick={() => setPage((value) => Math.min(lastPage, value + 1))}
                        >
                            下一页
                        </Button>
                    </div>
                </div>
            ) : null}
        </section>
    );
}
