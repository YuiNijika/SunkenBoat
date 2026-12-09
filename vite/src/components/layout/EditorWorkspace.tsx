import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import ContentEditor from './ContentEditor';
import { loadSession } from '../../lib/session';
import type { ArticleField, UserApiEndpoints, UserProfile } from '../../types';

interface Props {
    api: UserApiEndpoints;
    cid: number;
    fields: ArticleField[];
}

interface GateProps {
    title: string;
    description: string;
    href: string;
    label: string;
    busy?: boolean;
}

function Gate({ title, description, href, label, busy = false }: GateProps) {
    return (
        <div className="mx-auto flex min-h-dvh max-w-lg items-center px-4 py-16">
            <Card className="w-full">
                <CardHeader className="items-center text-center">
                    {busy ? <LoaderCircle className="size-5 animate-spin text-muted-foreground" aria-hidden="true" /> : null}
                    <CardTitle>{title}</CardTitle>
                    <CardDescription>{description}</CardDescription>
                </CardHeader>
                <CardContent className="flex justify-center">
                    <Button asChild>
                        <a href={href}>{label}</a>
                    </Button>
                </CardContent>
            </Card>
        </div>
    );
}

export default function EditorWorkspace({ api, cid, fields }: Props) {
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [status, setStatus] = useState<'loading' | 'ready' | 'guest' | 'error'>('loading');
    const [error, setError] = useState('');

    useEffect(() => {
        let active = true;

        void loadSession(api).then((result) => {
            if (!active) {
                return;
            }

            if (result.status === 'guest') {
                setStatus('guest');
                return;
            }

            if (result.status === 'error') {
                setError(result.message || '读取登录状态失败');
                setStatus('error');
                return;
            }

            setProfile(result.profile);
            setStatus('ready');
        });

        return () => {
            active = false;
        };
    }, [api.authenticated, api.me, api.session]);

    if (status === 'loading') {
        return (
            <Gate
                title="正在准备编辑器"
                description="正在读取登录状态与文章设置。"
                href={api.pages.content}
                label="返回内容管理"
                busy
            />
        );
    }

    if (status === 'guest') {
        return (
            <Gate
                title="请先登录"
                description="登录后即可进入内容编辑器。"
                href={api.pages.profile}
                label="前往用户中心"
            />
        );
    }

    if (status === 'error' || !profile) {
        return (
            <Gate
                title="编辑器暂不可用"
                description={error || '请稍后重试。'}
                href={api.pages.content}
                label="返回内容管理"
            />
        );
    }

    if (!api.content.permitted) {
        return (
            <Gate
                title="当前账号没有发布权限"
                description="站点限制了前台文章发布权限，请联系管理员调整用户组或主题设置。"
                href={api.pages.content}
                label="返回内容管理"
            />
        );
    }

    if (!api.content.enabled) {
        return (
            <Gate
                title="内容发布暂不可用"
                description="站点尚未启用前台内容接口。"
                href={api.pages.content}
                label="返回内容管理"
            />
        );
    }

    return <ContentEditor api={api} profile={profile} cid={cid} fields={fields} />;
}
