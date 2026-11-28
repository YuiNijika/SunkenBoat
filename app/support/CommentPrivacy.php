<?php

declare(strict_types=1);

namespace SunkenBoat\Support;

use TTDF\Compat\Typecho;
use TTDF\Hooks\Hooks;
use TTDF\Http\Request;
use TTDF\Http\Response;
use TTDF\Support\Escaper;
use TTDF\Theme\Settings;
use Typecho\Db;
use Widget\User;

if (!defined('__TYPECHO_ROOT_DIR__')) {
    exit;
}

/**
 * Private article comments.
 *
 * Private rows use the dedicated `private` comment status so Typecho's
 * approved-comment queries, feeds and public widgets cannot expose them. The
 * companion table stores the three intended recipients: the article author,
 * the comment author and the comment being replied to.
 */
final class CommentPrivacy
{
    private const TABLE = 'table.sunken_comment_privacy';

    /**
     * @var array{
     *     private: bool,
     *     replyTo: int,
     *     parentAuthorId: int
     * }|null
     */
    private static ?array $pending = null;

    /**
     * @var array<int, array<string, mixed>>
     */
    private static array $privacyByCid = [];

    private static bool $installed = false;

    private static bool $settingsWrite = false;

    public static function register(): void
    {
        Hooks::addAction('rest.request', [self::class, 'settingsRequest']);
        Hooks::addFilter('rest.response', [self::class, 'settingsResponse'], 30);
        Hooks::addAction('rest.v2.comment.created', [self::class, 'commentCreated'], 5);
        Hooks::addFilter('rest.v2.comment.status', [self::class, 'commentStatus'], 30);
        Hooks::addFilter('rest.v2.response', [self::class, 'filterRestResponse'], 30);
    }

    public static function enabled(): bool
    {
        try {
            return (Settings::values()['Comments_Private_Enabled'] ?? false) === true;
        } catch (\Throwable) {
            return false;
        }
    }

    public static function available(): bool
    {
        if (self::$installed) {
            return true;
        }

        try {
            $db = Db::get();
            $db->fetchRow($db->select('coid')->from(self::TABLE)->limit(1));
        } catch (\Throwable) {
            return false;
        }

        return self::$installed = true;
    }

    public static function install(): bool
    {
        if (self::$installed) {
            return true;
        }

        try {
            $db = Db::get();
            $driver = DownloadStore::driver();
            $prefix = $db->getPrefix();
            $quote = static fn (string $name): string => $driver === 'mysql'
                ? '`' . str_replace('`', '', $name) . '`'
                : '"' . str_replace('"', '', $name) . '"';
            $table = $quote($prefix . 'sunken_comment_privacy');
            $suffix = $driver === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';

            $db->query('CREATE TABLE IF NOT EXISTS ' . $table . ' (
                coid INTEGER PRIMARY KEY,
                cid INTEGER NOT NULL DEFAULT 0,
                reply_to_coid INTEGER NOT NULL DEFAULT 0,
                comment_author_id INTEGER NOT NULL DEFAULT 0,
                article_author_id INTEGER NOT NULL DEFAULT 0,
                parent_author_id INTEGER NOT NULL DEFAULT 0,
                created INTEGER NOT NULL DEFAULT 0
            )' . $suffix, Db::WRITE, '');

            $index = $quote($prefix . 'sunken_comment_privacy_cid');
            if ($driver === 'mysql') {
                $existing = $db->fetchAll($db->query('SHOW INDEX FROM ' . $table, Db::WRITE));
                $exists = false;
                foreach ($existing as $row) {
                    if (is_array($row) && (string) ($row['Key_name'] ?? '') === $prefix . 'sunken_comment_privacy_cid') {
                        $exists = true;
                        break;
                    }
                }
                if (!$exists) {
                    $db->query('CREATE INDEX ' . $index . ' ON ' . $table . ' (cid)', Db::WRITE, '');
                }
            } else {
                $db->query('CREATE INDEX IF NOT EXISTS ' . $index . ' ON ' . $table . ' (cid)', Db::WRITE, '');
            }

            self::$privacyByCid = [];

            return self::$installed = true;
        } catch (\Throwable $exception) {
            error_log('SunkenBoat private comment installation failed: ' . $exception->getMessage());

            return false;
        }
    }

    /**
     * Validate an authenticated v2 comment request and remember its private
     * intent until Typecho has assigned the comment id.
     *
     * @param array<string, mixed> $content
     * @param array<string, mixed> $input
     * @param array<string, mixed>|null $identity
     */
    public static function prepareApi(array $content, array $input, ?array $identity): void
    {
        $uid = is_array($identity) ? max(0, (int) ($identity['uid'] ?? 0)) : 0;
        /*
         * The framework keeps the public v2 create payload intentionally
         * narrow. The theme hook receives that sanitized projection, so read
         * the original JSON body for the theme-only `private` flag.
         */
        $requested = self::requested(
            array_key_exists('private', $input)
                ? $input['private']
                : (Request::json()['private'] ?? false)
        );
        $parent = max(0, (int) ($input['parent'] ?? 0));
        $parentPrivate = $parent > 0 && self::isPrivate($parent);

        if (!$requested && !$parentPrivate) {
            self::$pending = null;
            return;
        }

        if ($requested && !self::enabled()) {
            Response::error('私密评论功能未开启', 422, [
                'code' => 'comment_private_disabled',
            ]);
        }
        if ($uid <= 0) {
            Response::error('登录后才能发表私密评论', 401, [
                'code' => 'comment_private_login_required',
            ]);
        }
        if ($parent > 0 && !self::canView($parent, $uid)) {
            Response::error('无法回复这条私密评论', 403, [
                'code' => 'comment_private_parent_forbidden',
            ]);
        }
        if (!self::available()) {
            Response::error('私密评论数据表尚未初始化，请管理员保存一次主题设置', 503, [
                'code' => 'comment_private_not_installed',
            ]);
        }

        self::$pending = [
            'private' => true,
            'replyTo' => $parent,
            'parentAuthorId' => $parent > 0 ? self::authorId($parent) : 0,
        ];
    }

    /**
     * Apply the same policy to Typecho's native comment form. Replies to a
     * private comment inherit privacy automatically.
     *
     * @param array<string, mixed> $comment
     * @return array<string, mixed>
     */
    public static function prepareNative(array $comment): array
    {
        $requested = self::requested($_POST['private'] ?? false);
        $parent = isset($_POST['parent']) && is_scalar($_POST['parent'])
            ? max(0, (int) $_POST['parent'])
            : 0;
        $parentPrivate = $parent > 0 && self::isPrivate($parent);

        if (!$requested && !$parentPrivate) {
            self::$pending = null;
            return $comment;
        }

        $user = User::alloc();
        $uid = $user->hasLogin() ? max(0, (int) $user->uid) : 0;
        if ($requested && !self::enabled()) {
            throw new \Typecho\Exception('私密评论功能未开启', 422);
        }
        if ($uid <= 0) {
            throw new \Typecho\Exception('登录后才能发表私密评论', 401);
        }
        if ($parent > 0 && !self::canView($parent, $uid)) {
            throw new \Typecho\Exception('无法回复这条私密评论', 403);
        }
        if (!self::available()) {
            throw new \Typecho\Exception('私密评论数据表尚未初始化，请管理员保存一次主题设置', 503);
        }

        self::$pending = [
            'private' => true,
            'replyTo' => $parent,
            'parentAuthorId' => $parent > 0 ? self::authorId($parent) : 0,
        ];
        $comment['status'] = 'private';

        return $comment;
    }

    /**
     * Keep a private comment in a safe internal status until the metadata row
     * has been written by commentCreated().
     *
     * @param array<string, mixed> $content
     * @param array<string, mixed> $comment
     * @param array<string, mixed>|null $identity
     */
    public static function commentStatus(
        mixed $status,
        array $content,
        array $comment,
        mixed $identity
    ): mixed {
        unset($content, $comment, $identity);

        return self::$pending !== null ? 'waiting' : $status;
    }

    /**
     * @param array<string, mixed> $created
     * @param array<string, mixed> $content
     * @param array<string, mixed>|null $identity
     */
    public static function commentCreated(array $created, array $content, mixed $identity): void
    {
        $pending = self::$pending;
        self::$pending = null;
        if ($pending === null) {
            return;
        }

        $coid = (int) ($created['coid'] ?? 0);
        $cid = (int) ($created['cid'] ?? ($content['cid'] ?? 0));
        $commentAuthorId = (int) ($created['authorId'] ?? ($identity['uid'] ?? 0));
        $articleAuthorId = (int) ($created['ownerId'] ?? ($content['authorId'] ?? 0));

        if (!self::record(
            $coid,
            $cid,
            (int) $pending['replyTo'],
            $commentAuthorId,
            $articleAuthorId,
            (int) $pending['parentAuthorId']
        )) {
            Response::error('私密评论保存失败，请稍后重试', 500, [
                'code' => 'comment_private_save_failed',
            ]);
        }
    }

    public static function finishNative(object $feedback): void
    {
        $pending = self::$pending;
        self::$pending = null;
        if ($pending === null) {
            return;
        }

        $coid = (int) ($feedback->coid ?? 0);
        $cid = (int) ($feedback->cid ?? 0);
        $commentAuthorId = (int) ($feedback->authorId ?? 0);
        $articleAuthorId = (int) ($feedback->ownerId ?? 0);
        if (!self::record(
            $coid,
            $cid,
            (int) $pending['replyTo'],
            $commentAuthorId,
            $articleAuthorId,
            (int) $pending['parentAuthorId']
        )) {
            throw new \Typecho\Exception('私密评论保存失败，请稍后重试', 500);
        }
    }

    /**
     * Replace the public v2 comment list with an exact, filtered projection of
     * approved comments plus private comments visible to the current viewer.
     */
    public static function filterRestResponse(mixed $payload, int $status, string $scope): mixed
    {
        if (
            !is_array($payload)
            || $status >= 400
            || $scope !== 'v2.public'
        ) {
            return $payload;
        }

        $method = strtoupper(Request::method());
        $path = self::requestPath();
        if ($method === 'GET' && $path === 'comments') {
            $cid = Request::queryInt('cid', 0);
            if ($cid <= 0) {
                return $payload;
            }

            $page = max(1, Request::queryInt('page', 1));
            $pageSize = max(1, min(50, Request::queryInt('pageSize', 10)));
            $descending = Request::queryString('order', 'asc') === 'desc';
            $result = self::commentPage($cid, self::viewerUid(), $page, $pageSize, $descending);
            $payload['data'] = $result['items'];
            $payload['meta'] = array_replace(
                is_array($payload['meta'] ?? null) ? $payload['meta'] : [],
                [
                    'page' => $page,
                    'pageSize' => $pageSize,
                    'total' => $result['total'],
                    'lastPage' => $result['total'] === 0
                        ? 0
                        : (int) ceil($result['total'] / $pageSize),
                ]
            );

            return $payload;
        }

        if ($method === 'POST' && $path === 'comments' && is_array($payload['data'] ?? null)) {
            $coid = (int) ($payload['data']['coid'] ?? 0);
            if ($coid > 0 && self::isPrivate($coid)) {
                $payload['data']['private'] = true;
                $payload['data']['status'] = 'private';
            }
        }

        return $payload;
    }

    public static function canView(int $coid, int $viewerUid): bool
    {
        if ($coid <= 0) {
            return false;
        }

        $comment = self::commentRecord($coid);
        if ($comment === null) {
            return false;
        }
        if ((string) ($comment['status'] ?? '') !== 'private') {
            return true;
        }

        $row = self::privateRow($coid);
        if ($row === null) {
            // A private-status row without participant metadata fails closed.
            return false;
        }
        if ($viewerUid <= 0) {
            return false;
        }

        return in_array($viewerUid, [
            (int) ($row['comment_author_id'] ?? 0),
            (int) ($row['article_author_id'] ?? 0),
            (int) ($row['parent_author_id'] ?? 0),
        ], true);
    }

    public static function isPrivate(int $coid): bool
    {
        $comment = self::commentRecord($coid);

        return is_array($comment) && (string) ($comment['status'] ?? '') === 'private';
    }

    public static function visibleCount(int $cid, int $viewerUid): int
    {
        if ($cid <= 0) {
            return 0;
        }

        try {
            $db = Db::get();
            $approved = $db->fetchObject(
                $db->select('COUNT(coid) AS num')
                    ->from('table.comments')
                    ->where('cid = ?', $cid)
                    ->where('status = ?', 'approved')
            );
            $count = (int) ($approved->num ?? 0);
        } catch (\Throwable) {
            return 0;
        }

        if (!self::available()) {
            return $count;
        }

        foreach (self::privacyRows($cid) as $row) {
            if (self::canView((int) ($row['coid'] ?? 0), $viewerUid)) {
                $count++;
            }
        }

        return $count;
    }

    /**
     * Private status rows never enter Typecho's approved list, so append the
     * visible private cards to the server-rendered legacy comment list.
     */
    public static function legacyItems(
        int $cid,
        int $viewerUid,
        string $permalink,
        string $respondId
    ): string {
        if ($cid <= 0 || $viewerUid <= 0 || !self::available()) {
            return '';
        }

        $rows = self::privateCommentRows($cid, $viewerUid);
        if ($rows === []) {
            return '';
        }

        $authors = self::authorsFor(array_map(
            static fn (array $row): int => (int) ($row['reply_to_coid'] ?? 0),
            $rows
        ));
        $items = [];
        foreach ($rows as $row) {
            $coid = (int) ($row['coid'] ?? 0);
            $authorId = (int) ($row['authorId'] ?? 0);
            $ownerId = (int) ($row['ownerId'] ?? 0);
            $replyTo = (int) ($row['reply_to_coid'] ?? 0);
            $author = trim((string) ($row['author'] ?? '匿名'));
            $author = $author !== '' ? $author : '匿名';
            $authorUrl = trim((string) ($row['url'] ?? ''));
            $avatar = Avatar::forUser(
                $authorId,
                (string) ($row['mail'] ?? ''),
                40
            );
            $replyUrl = $permalink . (str_contains($permalink, '?') ? '&' : '?')
                . 'replyTo=' . $coid . '#' . rawurlencode($respondId);
            $replyAuthor = trim((string) ($authors[$replyTo] ?? ''));
            $created = (int) ($row['created'] ?? 0);
            $text = CommentMarkup::html((string) ($row['text'] ?? ''));

            ob_start();
            ?>
            <li id="comment-<?php echo $coid; ?>" class="comment-item comment-private-item">
                <div class="comment-item-shell">
                    <div class="comment-avatar">
                        <img
                            class="avatar comment-avatar-img"
                            src="<?php echo Escaper::url($avatar); ?>"
                            alt=""
                            width="40"
                            height="40"
                            loading="lazy"
                            decoding="async"
                            referrerpolicy="no-referrer"
                        >
                    </div>
                    <div class="comment-item-main">
                        <div class="comment-item-head">
                            <div class="comment-item-author-row">
                                <?php if ($authorUrl !== ''): ?>
                                    <a
                                        class="comment-author"
                                        href="<?php echo Escaper::url($authorUrl); ?>"
                                        rel="nofollow ugc noreferrer"
                                    ><?php echo Escaper::html($author); ?></a>
                                <?php else: ?>
                                    <span class="comment-author"><?php echo Escaper::html($author); ?></span>
                                <?php endif; ?>
                                <?php if ($authorId > 0): ?>
                                    <span class="comment-badge<?php echo $authorId === $ownerId ? ' comment-badge-owner' : ''; ?>">
                                        <?php echo $authorId === $ownerId ? '博主' : '用户'; ?>
                                    </span>
                                <?php endif; ?>
                                <span class="comment-private-badge" title="仅文章作者、评论者与被回复者可见">
                                    私密
                                </span>
                            </div>
                            <a class="comment-item-time" href="<?php echo Escaper::html($permalink); ?>#comment-<?php echo $coid; ?>">
                                <time datetime="<?php echo date('c', $created); ?>"><?php echo Escaper::html(self::relativeTime($created)); ?></time>
                            </a>
                        </div>
                        <?php if ($replyAuthor !== ''): ?>
                            <p class="comment-private-reply-to">回复 @<?php echo Escaper::html($replyAuthor); ?></p>
                        <?php endif; ?>
                        <div class="comment-content"><?php echo $text; ?></div>
                        <div class="comment-actions">
                            <a class="comment-action" href="<?php echo Escaper::url($replyUrl); ?>">回复</a>
                        </div>
                    </div>
                </div>
            </li>
            <?php
            $items[] = trim((string) ob_get_clean());
        }

        $notice = '<li class="comment-private-notice" role="presentation">'
            . '私密评论仅对文章作者、评论者及被回复者可见</li>';

        return $notice . implode('', $items);
    }

    /**
     * @return array{page: int, pageSize: int, total: int, lastPage: int}
     */
    private static function commentPage(
        int $cid,
        int $viewerUid,
        int $page,
        int $pageSize,
        bool $descending
    ): array {
        try {
            $db = Db::get();
            $rows = $db->fetchAll(
                $db->select(
                    'coid',
                    'cid',
                    'author',
                    'authorId',
                    'ownerId',
                    'mail',
                    'url',
                    'text',
                    'status',
                    'parent',
                    'created'
                )
                    ->from('table.comments')
                    ->where('cid = ?', $cid)
                    ->where('status IN ?', ['approved', 'private'])
                    ->order('created', $descending ? Db::SORT_DESC : Db::SORT_ASC)
            );
        } catch (\Throwable) {
            return ['page' => $page, 'pageSize' => $pageSize, 'total' => 0, 'lastPage' => 0];
        }

        $visible = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $private = (string) ($row['status'] ?? '') === 'private';
            if ($private && !self::canView((int) ($row['coid'] ?? 0), $viewerUid)) {
                continue;
            }
            $visible[] = $row;
        }

        $total = count($visible);
        $items = array_slice($visible, ($page - 1) * $pageSize, $pageSize);
        $items = array_map(static function (array $row): array {
            $authorId = (int) ($row['authorId'] ?? 0);
            $text = (string) ($row['text'] ?? '');
            $html = CommentMarkup::html($text);

            return [
                'coid' => (int) ($row['coid'] ?? 0),
                'cid' => (int) ($row['cid'] ?? 0),
                'author' => (string) ($row['author'] ?? ''),
                'authorId' => $authorId,
                'ownerId' => (int) ($row['ownerId'] ?? 0),
                'avatar' => Avatar::forUser(
                    $authorId,
                    (string) ($row['mail'] ?? ''),
                    90
                ),
                'url' => self::safeUrl((string) ($row['url'] ?? '')),
                'text' => $text,
                'html' => $html,
                'parent' => (int) ($row['parent'] ?? 0),
                'created' => date('c', (int) ($row['created'] ?? 0)),
                'status' => (string) ($row['status'] ?? 'approved'),
                'private' => (string) ($row['status'] ?? '') === 'private',
            ];
        }, $items);

        return [
            'page' => $page,
            'pageSize' => $pageSize,
            'total' => $total,
            'lastPage' => $total === 0 ? 0 : (int) ceil($total / $pageSize),
            'items' => $items,
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private static function privateCommentRows(int $cid, int $viewerUid): array
    {
        if ($cid <= 0 || $viewerUid <= 0) {
            return [];
        }

        try {
            $db = Db::get();
            $rows = $db->fetchAll(
                $db->select(
                    'coid',
                    'cid',
                    'author',
                    'authorId',
                    'ownerId',
                    'mail',
                    'url',
                    'text',
                    'parent',
                    'created'
                )
                    ->from('table.comments')
                    ->where('cid = ?', $cid)
                    ->where('status = ?', 'private')
                    ->order('created', Db::SORT_ASC)
            );
        } catch (\Throwable) {
            return [];
        }

        $privacy = self::privacyRows($cid);
        $result = [];
        foreach ($rows as $row) {
            if (!is_array($row)) {
                continue;
            }
            $coid = (int) ($row['coid'] ?? 0);
            $meta = $privacy[$coid] ?? null;
            if (!is_array($meta) || !self::canView($coid, $viewerUid)) {
                continue;
            }
            $row['reply_to_coid'] = (int) ($meta['reply_to_coid'] ?? 0);
            $result[] = $row;
        }

        return $result;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private static function privacyRows(int $cid): array
    {
        if (array_key_exists($cid, self::$privacyByCid)) {
            return self::$privacyByCid[$cid];
        }
        if (!self::available()) {
            return self::$privacyByCid[$cid] = [];
        }

        try {
            $db = Db::get();
            $rows = $db->fetchAll(
                $db->select('*')
                    ->from(self::TABLE)
                    ->where('cid = ?', $cid)
            );
        } catch (\Throwable) {
            return self::$privacyByCid[$cid] = [];
        }

        $result = [];
        foreach ($rows as $row) {
            if (is_array($row)) {
                $result[(int) ($row['coid'] ?? 0)] = $row;
            }
        }

        return self::$privacyByCid[$cid] = $result;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function privateRow(int $coid): ?array
    {
        if ($coid <= 0 || !self::available()) {
            return null;
        }

        try {
            $db = Db::get();
            $row = $db->fetchRow(
                $db->select('*')->from(self::TABLE)->where('coid = ?', $coid)->limit(1)
            );
        } catch (\Throwable) {
            return null;
        }

        return is_array($row) ? $row : null;
    }

    private static function authorId(int $coid): int
    {
        if ($coid <= 0) {
            return 0;
        }

        try {
            $db = Db::get();
            $row = $db->fetchRow(
                $db->select('authorId')->from('table.comments')->where('coid = ?', $coid)->limit(1)
            );
        } catch (\Throwable) {
            return 0;
        }

        return is_array($row) ? (int) ($row['authorId'] ?? 0) : 0;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function commentRecord(int $coid): ?array
    {
        if ($coid <= 0) {
            return null;
        }

        try {
            $db = Db::get();
            $row = $db->fetchRow(
                $db->select('coid', 'cid', 'status')
                    ->from('table.comments')
                    ->where('coid = ?', $coid)
                    ->limit(1)
            );
        } catch (\Throwable) {
            return null;
        }

        return is_array($row) ? $row : null;
    }

    private static function record(
        int $coid,
        int $cid,
        int $replyTo,
        int $commentAuthorId,
        int $articleAuthorId,
        int $parentAuthorId
    ): bool {
        if ($coid <= 0 || $cid <= 0 || !self::available()) {
            return false;
        }

        $db = Db::get();
        try {
            $db->query(
                $db->update('table.comments')
                    ->rows(['status' => 'private'])
                    ->where('coid = ?', $coid)
            );

            $row = [
                'coid' => $coid,
                'cid' => $cid,
                'reply_to_coid' => max(0, $replyTo),
                'comment_author_id' => max(0, $commentAuthorId),
                'article_author_id' => max(0, $articleAuthorId),
                'parent_author_id' => max(0, $parentAuthorId),
                'created' => time(),
            ];
            $existing = $db->fetchRow(
                $db->select('coid')->from(self::TABLE)->where('coid = ?', $coid)->limit(1)
            );
            if (is_array($existing)) {
                $db->query($db->update(self::TABLE)->rows($row)->where('coid = ?', $coid));
            } else {
                $db->query($db->insert(self::TABLE)->rows($row));
            }
        } catch (\Throwable $exception) {
            try {
                $db->query($db->delete('table.comments')->where('coid = ?', $coid));
            } catch (\Throwable) {
                // The comment remains in the non-public private status.
            }
            error_log('SunkenBoat private comment save failed: ' . $exception->getMessage());

            return false;
        }

        unset(self::$privacyByCid[$cid]);

        return true;
    }

    /**
     * @param list<int> $coids
     * @return array<int, string>
     */
    private static function authorsFor(array $coids): array
    {
        $coids = array_values(array_unique(array_filter($coids, static fn (int $coid): bool => $coid > 0)));
        if ($coids === []) {
            return [];
        }

        try {
            $db = Db::get();
            $rows = $db->fetchAll(
                $db->select('coid', 'author')
                    ->from('table.comments')
                    ->where('coid IN ?', $coids)
            );
        } catch (\Throwable) {
            return [];
        }

        $authors = [];
        foreach ($rows as $row) {
            if (is_array($row)) {
                $authors[(int) ($row['coid'] ?? 0)] = (string) ($row['author'] ?? '');
            }
        }

        return $authors;
    }

    private static function viewerUid(): int
    {
        try {
            $identity = \TTDF\Http\Rest\V2\Auth::identity();
            if (is_array($identity) && (int) ($identity['uid'] ?? 0) > 0) {
                return (int) $identity['uid'];
            }
        } catch (\Throwable) {
            // Fall back to Typecho's cookie-backed user widget below.
        }

        try {
            $user = User::alloc();

            return $user->hasLogin() ? max(0, (int) $user->uid) : 0;
        } catch (\Throwable) {
            return 0;
        }
    }

    private static function requested(mixed $value): bool
    {
        if (is_bool($value)) {
            return $value;
        }
        if (is_int($value) || is_float($value)) {
            return (int) $value === 1;
        }
        if (!is_string($value)) {
            return false;
        }

        return in_array(strtolower(trim($value)), ['1', 'true', 'on', 'yes'], true);
    }

    private static function requestPath(): string
    {
        $uri = (string) ($_SERVER['REQUEST_URI'] ?? '');
        $path = (string) parse_url($uri, PHP_URL_PATH);
        $prefix = trim(\TTDF\Http\Rest\Prefixes::v2(), '/');
        $position = strpos($path, '/' . $prefix . '/');
        if ($position === false) {
            return '';
        }

        return trim(substr($path, $position + strlen($prefix) + 2), '/');
    }

    private static function safeUrl(string $url): string
    {
        $url = trim($url);
        if ($url === '' || str_starts_with($url, '//')) {
            return '';
        }
        $scheme = strtolower((string) parse_url($url, PHP_URL_SCHEME));

        return $scheme === '' || in_array($scheme, ['http', 'https', 'mailto'], true)
            ? $url
            : '';
    }

    private static function relativeTime(int $timestamp): string
    {
        $now = time();
        $diff = max(0, $now - $timestamp);
        if ($diff < 60) {
            return '刚刚';
        }
        if ($diff < 3600) {
            return (string) floor($diff / 60) . ' 分钟前';
        }
        if (date('Y-m-d', $timestamp) === date('Y-m-d', $now)) {
            return (string) floor($diff / 3600) . ' 小时前';
        }
        if (date('Y-m-d', $timestamp) === date('Y-m-d', strtotime('-1 day', $now))) {
            return '昨天';
        }
        if (date('Y', $timestamp) === date('Y', $now)) {
            return date('m-d', $timestamp);
        }

        return date('Y-m-d', $timestamp);
    }

    public static function settingsRequest(string $method, string $path, string $scope): void
    {
        unset($scope);
        self::$settingsWrite = in_array(strtoupper($method), ['POST', 'PUT', 'PATCH'], true)
            && ($path === 'admin/options' || str_starts_with($path, 'admin/options/'));
    }

    public static function settingsResponse(mixed $payload, int $status, string $scope): array
    {
        unset($scope);
        if (self::$settingsWrite && $status < 400) {
            self::install();
        }
        self::$settingsWrite = false;

        return is_array($payload) ? $payload : [];
    }
}
