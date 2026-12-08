<?php

declare(strict_types=1);

namespace SunkenBoat\Support;

use TTDF\Ajax\Endpoint;
use TTDF\Compat\Typecho;
use TTDF\Http\Response;
use Typecho\Db;

if (!defined('__TYPECHO_ROOT_DIR__')) {
    exit;
}

/**
 * Article comment moderation for the operations center.
 *
 * Private comments use a status Typecho's own admin list never queries, so they
 * are unreachable from the default moderation screens. This endpoint lists the
 * four statuses a site owner actually has to deal with and keeps the approved
 * counter on the article in sync.
 */
final class CommentOps
{
    private const STATUSES = ['approved', 'waiting', 'spam', 'private'];

    private const FILTERS = [
        'all' => self::STATUSES,
        'pending' => ['waiting'],
        'approved' => ['approved'],
        'spam' => ['spam'],
        'private' => ['private'],
    ];

    public static function register(): void
    {
        Endpoint::register('comment-moderation', [self::class, 'handle'], [
            'auth' => 'admin',
            'method' => 'POST',
        ]);
    }

    public static function endpoint(): string
    {
        return Endpoint::url('comment-moderation');
    }

    public static function nonce(): string
    {
        return Typecho::securityToken();
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    public static function handle(array $data): array
    {
        $op = trim((string) ($data['op'] ?? 'list'));

        if ($op === 'list') {
            return self::listing($data);
        }

        if ($op === 'status' || $op === 'delete') {
            return self::mutate($op, $data);
        }

        Response::error('不支持的评论操作', 422);
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private static function listing(array $data): array
    {
        $filter = trim((string) ($data['filter'] ?? 'all'));
        if (!isset(self::FILTERS[$filter])) {
            $filter = 'all';
        }

        $statuses = self::FILTERS[$filter];
        $page = max(1, (int) ($data['page'] ?? 1));
        $pageSize = max(5, min(50, (int) ($data['pageSize'] ?? 20)));
        $search = trim((string) ($data['search'] ?? ''));

        $db = Db::get();

        $where = static function ($query) use ($statuses, $search): void {
            $query->where('status IN ?', $statuses);
            if ($search !== '') {
                $query->where('author LIKE ? OR text LIKE ?', '%' . $search . '%', '%' . $search . '%');
            }
        };

        try {
            $countQuery = $db->select('COUNT(*) AS num')->from('table.comments');
            $where($countQuery);
            $total = (int) ($db->fetchObject($countQuery)->num ?? 0);

            $listQuery = $db->select(
                'coid',
                'cid',
                'author',
                'authorId',
                'ownerId',
                'mail',
                'text',
                'status',
                'parent',
                'created'
            )->from('table.comments');
            $where($listQuery);
            $listQuery->order('created', Db::SORT_DESC)
                ->offset(($page - 1) * $pageSize)
                ->limit($pageSize);
            $rows = $db->fetchAll($listQuery);
        } catch (\Throwable) {
            Response::error('评论数据读取失败，请确认数据库可用', 500);
        }

        $counts = self::counts($db);
        $titles = self::contentTitles(
            array_map(static fn (array $row): int => (int) ($row['cid'] ?? 0), $rows)
        );

        $items = [];
        foreach ($rows as $row) {
            $coid = (int) ($row['coid'] ?? 0);
            $cid = (int) ($row['cid'] ?? 0);
            $status = (string) ($row['status'] ?? 'approved');
            $authorId = (int) ($row['authorId'] ?? 0);
            $content = $titles[$cid] ?? ['title' => '', 'url' => ''];

            $items[] = [
                'coid' => $coid,
                'cid' => $cid,
                'author' => (string) ($row['author'] ?? ''),
                'authorId' => $authorId,
                'avatar' => Avatar::forUser($authorId, (string) ($row['mail'] ?? ''), 40),
                'excerpt' => self::excerpt((string) ($row['text'] ?? '')),
                'status' => in_array($status, self::STATUSES, true) ? $status : 'approved',
                'private' => $status === 'private',
                'created' => is_numeric($row['created'] ?? null) ? date('c', (int) $row['created']) : '',
                'parent' => (int) ($row['parent'] ?? 0),
                'title' => (string) ($content['title'] ?? ''),
                'url' => (string) ($content['url'] ?? ''),
            ];
        }

        return [
            'items' => $items,
            'filter' => $filter,
            'counts' => $counts,
            'page' => $page,
            'pageSize' => $pageSize,
            'total' => $total,
            'lastPage' => $total === 0 ? 0 : (int) ceil($total / $pageSize),
        ];
    }

    /**
     * @param array<string, mixed> $data
     * @return array<string, mixed>
     */
    private static function mutate(string $op, array $data): array
    {
        $ids = [];
        foreach ((array) ($data['ids'] ?? []) as $id) {
            $id = (int) $id;
            if ($id > 0) {
                $ids[$id] = $id;
            }
            if (count($ids) >= 100) {
                break;
            }
        }

        if ($ids === []) {
            Response::error('请选择要处理的评论', 422, ['ids' => '至少选择一条评论']);
        }

        $db = Db::get();
        $ids = array_values($ids);

        if ($op === 'delete') {
            try {
                $result = $db->query($db->delete('table.comments')->where('coid IN ?', $ids));
                if (CommentPrivacy::available()) {
                    $db->query($db->delete('table.sunken_comment_privacy')->where('coid IN ?', $ids));
                }
            } catch (\Throwable) {
                Response::error('评论删除失败', 500);
            }
            $affected = is_int($result) ? $result : count($ids);

            self::recount($db, $ids);

            return ['op' => 'delete', 'affected' => $affected, 'counts' => self::counts($db)];
        }

        $status = trim((string) ($data['status'] ?? ''));
        if (!in_array($status, ['approved', 'waiting', 'spam'], true)) {
            Response::error('只允许通过、待审或标记为垃圾', 422, ['status' => '状态不合法']);
        }

        try {
            // A private row promoted to approved becomes an ordinary comment, so
            // its participant metadata is dropped in the same step.
            if ($status === 'approved' && CommentPrivacy::available()) {
                $db->query($db->delete('table.sunken_comment_privacy')->where('coid IN ?', $ids));
            }

            $result = $db->query(
                $db->update('table.comments')->rows(['status' => $status])->where('coid IN ?', $ids)
            );
            $affected = is_int($result) ? $result : count($ids);
        } catch (\Throwable) {
            Response::error('评论状态更新失败', 500);
        }

        self::recount($db, $ids);

        return ['op' => 'status', 'status' => $status, 'affected' => $affected, 'counts' => self::counts($db)];
    }

    /**
     * Refresh `commentsNum` for the articles touched by a moderation action.
     *
     * @param list<int> $coids
     */
    private static function recount(Db $db, array $coids): void
    {
        try {
            $rows = $db->fetchAll(
                $db->select('cid')->from('table.comments')->where('coid IN ?', $coids)
            );
        } catch (\Throwable) {
            return;
        }

        $cids = [];
        foreach ($rows as $row) {
            $cid = (int) (is_array($row) ? ($row['cid'] ?? 0) : 0);
            if ($cid > 0) {
                $cids[$cid] = $cid;
            }
        }

        if ($cids === []) {
            return;
        }

        try {
            $counted = $db->fetchAll(
                $db->select('cid', 'COUNT(coid) AS num')
                    ->from('table.comments')
                    ->where('cid IN ?', array_values($cids))
                    ->where('status = ?', 'approved')
                    ->group('cid')
            );
        } catch (\Throwable) {
            return;
        }

        $numbers = array_fill_keys(array_values($cids), 0);
        foreach ($counted as $row) {
            if (is_array($row)) {
                $numbers[(int) ($row['cid'] ?? 0)] = (int) ($row['num'] ?? 0);
            }
        }

        foreach ($numbers as $cid => $num) {
            try {
                $db->query(
                    $db->update('table.contents')->rows(['commentsNum' => $num])->where('cid = ?', $cid)
                );
            } catch (\Throwable) {
                continue;
            }
        }
    }

    /**
     * @return array<string, int>
     */
    private static function counts(Db $db): array
    {
        $counts = array_fill_keys(array_keys(self::FILTERS), 0);

        try {
            $rows = $db->fetchAll(
                $db->select('status', 'COUNT(coid) AS num')->from('table.comments')->group('status')
            );
        } catch (\Throwable) {
            return $counts;
        }

        $byStatus = ['approved' => 0, 'waiting' => 0, 'spam' => 0, 'private' => 0];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $status = (string) ($row['status'] ?? '');
            if (isset($byStatus[$status])) {
                $byStatus[$status] = (int) ($row['num'] ?? 0);
            }
        }

        $counts['pending'] = $byStatus['waiting'];
        $counts['approved'] = $byStatus['approved'];
        $counts['spam'] = $byStatus['spam'];
        $counts['private'] = $byStatus['private'];
        $counts['all'] = array_sum($byStatus);

        return $counts;
    }

    /**
     * @param list<int> $cids
     * @return array<int, array{title: string, url: string}>
     */
    private static function contentTitles(array $cids): array
    {
        $cids = array_values(array_unique(array_filter($cids, static fn (int $cid): bool => $cid > 0)));
        if ($cids === []) {
            return [];
        }

        try {
            $rows = Db::get()->fetchAll(
                Db::get()->select('cid', 'title', 'slug', 'type')
                    ->from('table.contents')
                    ->where('cid IN ?', $cids)
            );
        } catch (\Throwable) {
            return [];
        }

        $titles = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $cid = (int) ($row['cid'] ?? 0);
            if ($cid <= 0) {
                continue;
            }
            // Private rows never leak a permalink the reader cannot open.
            $titles[$cid] = [
                'title' => (string) ($row['title'] ?? ''),
                'url' => self::contentUrl((int) ($row['cid'] ?? 0), (string) ($row['type'] ?? 'post'), (string) ($row['slug'] ?? '')),
            ];
        }

        return $titles;
    }

    private static function contentUrl(int $cid, string $type, string $slug): string
    {
        if ($cid <= 0) {
            return '';
        }

        try {
            $path = (string) \Typecho\Router::url($type === 'page' ? 'page' : 'post', [
                'cid' => $cid,
                'slug' => $slug,
            ]);
            $options = Typecho::options();
            $index = is_scalar($options?->index ?? null) ? (string) $options->index : '';

            return \Typecho\Common::url($path, $index);
        } catch (\Throwable) {
            return '';
        }
    }

    private static function excerpt(string $text): string
    {
        $text = strip_tags(CommentMarkup::html($text));
        $text = trim(preg_replace('/\s+/u', ' ', $text) ?? '');

        return mb_strlen($text, 'UTF-8') > 120
            ? mb_substr($text, 0, 120, 'UTF-8') . '…'
            : $text;
    }
}
