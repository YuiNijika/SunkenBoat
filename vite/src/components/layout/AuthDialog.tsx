import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { LoaderCircle } from 'lucide-react';
import { Button } from '../ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '../ui/dialog';
import { Input } from '../ui/input';
import { notifyError, notifySuccess } from '../../lib/notify';
import CaptchaDialog from './CaptchaDialog';
import type { CaptchaValue } from './CaptchaField';
import {
    errorMessage,
    profileFrom,
    readPayload,
    requestEmailCode,
    requestSmsCode,
} from '../../lib/user';
import type { UserApiEndpoints, UserProfile } from '../../types';

type Mode = 'login' | 'register' | 'reset';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    api: UserApiEndpoints;
    checking: boolean;
    initialMode?: 'login' | 'register';
    onAuthenticated: (profile: UserProfile) => void;
}

export default function AuthDialog({
    open,
    onOpenChange,
    api,
    checking,
    initialMode = 'login',
    onAuthenticated,
}: Props) {
    const [mode, setMode] = useState<Mode>('login');
    const [name, setName] = useState('');
    const [mail, setMail] = useState('');
    const [code, setCode] = useState('');
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [remember, setRemember] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [sendingCode, setSendingCode] = useState(false);
    const [cooldown, setCooldown] = useState(0);
    const [phone, setPhone] = useState('');
    const [phoneCode, setPhoneCode] = useState('');
    const [sendingSms, setSendingSms] = useState(false);
    const [smsCooldown, setSmsCooldown] = useState(0);
    const [captcha, setCaptcha] = useState<CaptchaValue | null>(null);
    const [captchaOpen, setCaptchaOpen] = useState(false);

    useEffect(() => {
        if (!open) {
            return;
        }

        setMode(initialMode);
        setName('');
        setMail('');
        setCode('');
        setPhone('');
        setPhoneCode('');
        setPassword('');
        setConfirm('');
        setRemember(false);
        setCooldown(0);
        setSmsCooldown(0);
        setCaptcha(null);
        setCaptchaOpen(false);
    }, [initialMode, open]);

    useEffect(() => {
        if (cooldown <= 0) {
            return;
        }

        const timer = window.setTimeout(() => {
            setCooldown((seconds) => Math.max(0, seconds - 1));
        }, 1000);

        return () => window.clearTimeout(timer);
    }, [cooldown]);

    useEffect(() => {
        if (smsCooldown <= 0) {
            return;
        }

        const timer = window.setTimeout(() => {
            setSmsCooldown((seconds) => Math.max(0, seconds - 1));
        }, 1000);

        return () => window.clearTimeout(timer);
    }, [smsCooldown]);

    useEffect(() => {
        if (!api.registerEnabled && mode === 'register') {
            setMode('login');
        }
        if (!api.resetEnabled && mode === 'reset') {
            setMode('login');
        }
    }, [api.registerEnabled, api.resetEnabled, mode]);

    const switchMode = () => {
        setPassword('');
        setConfirm('');
        setCode('');
        setPhoneCode('');
        setCaptcha(null);
        setCaptchaOpen(false);
        setMode((current) => (current === 'login' ? 'register' : 'login'));
    };

    const startReset = () => {
        setPassword('');
        setConfirm('');
        setCode('');
        setPhoneCode('');
        setCaptcha(null);
        setCaptchaOpen(false);
        setMode('reset');
    };

    const backToLogin = () => {
        setPassword('');
        setConfirm('');
        setCode('');
        setCaptcha(null);
        setCaptchaOpen(false);
        setPhoneCode('');
        setMode('login');
    };

    const sendCode = async () => {
        if (sendingCode || cooldown > 0) {
            return;
        }

        if (mail.trim() === '') {
            notifyError('请先填写邮箱。');
            return;
        }

        setSendingCode(true);

        try {
            const result = await requestEmailCode(
                api.emailCode,
                mail,
                mode === 'reset' ? 'reset' : 'register'
            );
            setCooldown(result.cooldown);
            notifySuccess(
                `验证码已发送，${Math.max(1, Math.ceil(result.expiresIn / 60))} 分钟内有效。`
            );
        } catch (reason) {
            notifyError(
                reason instanceof Error ? reason.message : '验证码发送失败，请稍后再试'
            );
        } finally {
            setSendingCode(false);
        }
    };

    const sendSmsCode = async () => {
        if (sendingSms || smsCooldown > 0) {
            return;
        }
        if (phone.trim() === '') {
            notifyError('请先填写手机号。');
            return;
        }

        setSendingSms(true);

        try {
            const result = await requestSmsCode(api.smsCode, phone);
            setSmsCooldown(result.cooldown);
            notifySuccess(
                `短信验证码已发送，${Math.max(1, Math.ceil(result.expiresIn / 60))} 分钟内有效。`
            );
        } catch (reason) {
            notifyError(
                reason instanceof Error
                    ? reason.message
                    : '短信验证码发送失败，请稍后再试'
            );
        } finally {
            setSendingSms(false);
        }
    };

    const performSubmit = async (captchaValue: CaptchaValue | null) => {
        if (submitting || checking) {
            return;
        }

        setSubmitting(true);

        try {
            if (mode === 'register') {
                if (password !== confirm) {
                    throw new Error('两次输入的密码不一致');
                }
                if (api.registerVerify && code.trim() === '') {
                    throw new Error('请输入邮箱验证码');
                }
                if (api.smsVerify && phone.trim() === '') {
                    throw new Error('请输入手机号');
                }
                if (api.smsVerify && phoneCode.trim() === '') {
                    throw new Error('请输入短信验证码');
                }

                const response = await fetch(api.register, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        name: name.trim(),
                        mail: mail.trim(),
                        password,
                        ...(api.registerVerify ? { code: code.trim() } : {}),
                        ...(api.smsVerify
                            ? { phone: phone.trim(), phoneCode: phoneCode.trim() }
                            : {}),
                        ...(captchaValue ? { captcha: captchaValue } : {}),
                    }),
                });
                const payload = await readPayload(response);
                if (!response.ok) {
                    throw new Error(errorMessage(payload, '注册失败'));
                }

                const profile = profileFrom(payload);
                if (!profile) {
                    throw new Error('注册接口未返回用户信息');
                }

                onAuthenticated(profile);
                onOpenChange(false);
                notifySuccess('注册成功，已自动登录。');
                return;
            }

            if (mode === 'reset') {
                if (password !== confirm) {
                    throw new Error('两次输入的密码不一致');
                }

                const response = await fetch(api.resetPassword, {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        mail: mail.trim(),
                        code: code.trim(),
                        password,
                    }),
                });
                const payload = await readPayload(response);
                if (!response.ok) {
                    throw new Error(errorMessage(payload, '密码重置失败'));
                }

                setName(mail.trim());
                setPassword('');
                setConfirm('');
                setCode('');
                setMode('login');
                notifySuccess('密码已重置，请使用新密码登录。');
                return;
            }

            const response = await fetch(api.login, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    name: name.trim(),
                    password,
                    remember,
                    ...(captchaValue ? { captcha: captchaValue } : {}),
                }),
            });
            const payload = await readPayload(response);
            if (!response.ok) {
                throw new Error(errorMessage(payload, '用户名或密码无效'));
            }

            const profile = profileFrom(payload);
            if (!profile) {
                throw new Error('登录接口未返回用户信息');
            }

            onAuthenticated(profile);
            onOpenChange(false);
            notifySuccess('登录成功。');
        } catch (reason) {
            if (captchaValue) {
                setCaptcha(null);
            }
            notifyError(
                reason instanceof Error
                    ? reason.message
                    : mode === 'login'
                      ? '登录失败'
                      : mode === 'register'
                        ? '注册失败'
                        : '密码重置失败'
            );
        } finally {
            setSubmitting(false);
        }
    };

    const captchaScene = mode === 'register' ? 'register' : 'login';
    const captchaRequired =
        mode !== 'reset'
        && Boolean(api.captcha?.enabled && api.captcha.scenes.includes(captchaScene));

    const submit = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (submitting || checking) {
            return;
        }
        if (captchaRequired && !captcha) {
            setCaptchaOpen(true);
            return;
        }
        void performSubmit(captcha);
    };

    const title = mode === 'login' ? '登录' : mode === 'register' ? '注册' : '找回密码';
    const submittingLabel =
        mode === 'login' ? '登录中…' : mode === 'register' ? '注册中…' : '重置中…';
    const submitLabel =
        mode === 'login' ? '登录' : mode === 'register' ? '注册并登录' : '重置密码';

    return (
        <>
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="w-[calc(100%-2rem)] max-w-[390px] gap-0 rounded-[10px] border-line bg-surface p-0 shadow-pop sm:max-w-[390px]">
                <div className="p-6">
                    <DialogHeader className="mb-5 gap-1.5 text-left">
                        <DialogTitle className="text-[22px] leading-tight font-semibold tracking-[-0.02em] text-ink">
                            {title}
                        </DialogTitle>
                        <span aria-hidden="true" className="mt-1 block h-[2px] w-9 rounded-full bg-brand" />
                        <DialogDescription className="text-[12px] leading-5 text-ink-mute">
                            {mode === 'reset' ? (
                                <>
                                    输入注册邮箱收到的验证码。
                                    <Button variant="ghost" size="sm"
                                        type="button"
                                        className="ml-1 font-medium text-brand transition-colors hover:text-brand-strong hover:underline"
                                        onClick={backToLogin}
                                    >
                                        返回登录
                                    </Button>
                                </>
                            ) : api.registerEnabled ? (
                                <>
                                    {mode === 'login' ? '没有账号？' : '已有账号？'}
                                    <Button variant="ghost" size="sm"
                                        type="button"
                                        className="ml-1 font-medium text-brand transition-colors hover:text-brand-strong hover:underline"
                                        onClick={switchMode}
                                    >
                                        {mode === 'login' ? '立即注册' : '返回登录'}
                                    </Button>
                                </>
                            ) : (
                                '使用你的站点账号登录。'
                            )}
                        </DialogDescription>
                    </DialogHeader>

                    {checking ? (
                        <div className="grid gap-3" aria-busy="true" aria-label="正在读取登录状态">
                            <div className="h-10 animate-pulse rounded-[6px] bg-surface-2" />
                            <div className="h-10 animate-pulse rounded-[6px] bg-surface-2" />
                            <div className="h-10 animate-pulse rounded-[6px] bg-surface-2" />
                            <span className="text-center text-[12px] text-ink-faint">正在读取登录状态…</span>
                        </div>
                    ) : (
                        <form className="grid gap-4" onSubmit={(event) => void submit(event)}>
                            {mode !== 'reset' ? (
                                <label className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">
                                        {mode === 'login' ? '用户名或邮箱' : '用户名'}
                                    </span>
                                    <Input
                                        className="h-10"
                                        value={name}
                                        onChange={(event) => setName(event.target.value)}
                                        autoComplete="username"
                                        minLength={mode === 'register' ? 2 : undefined}
                                        maxLength={mode === 'register' ? 32 : undefined}
                                        required
                                    />
                                </label>
                            ) : null}

                            {mode !== 'login' ? (
                                <label className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">邮箱</span>
                                    <Input
                                        className="h-10"
                                        type="email"
                                        value={mail}
                                        onChange={(event) => setMail(event.target.value)}
                                        autoComplete="email"
                                        maxLength={64}
                                        required
                                    />
                                </label>
                            ) : null}

                            {mode === 'register' && api.smsVerify ? (
                                <label className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">手机号</span>
                                    <Input
                                        className="h-10"
                                        type="tel"
                                        value={phone}
                                        onChange={(event) => setPhone(event.target.value)}
                                        autoComplete="tel"
                                        maxLength={24}
                                        placeholder="+86 13800000000"
                                        required
                                    />
                                </label>
                            ) : null}

                            {mode === 'register' && api.smsVerify ? (
                                <div className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">短信验证码</span>
                                    <div className="flex gap-2">
                                        <Input
                                            className="h-10 min-w-0 flex-1"
                                            value={phoneCode}
                                            onChange={(event) => setPhoneCode(event.target.value)}
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            maxLength={6}
                                            autoComplete="one-time-code"
                                            required
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-10 shrink-0 px-3 text-[12px]"
                                            disabled={sendingSms || smsCooldown > 0 || phone.trim() === ''}
                                            onClick={() => void sendSmsCode()}
                                        >
                                            {smsCooldown > 0
                                                ? `${smsCooldown}s 后重发`
                                                : sendingSms
                                                  ? '发送中…'
                                                  : '发送短信'}
                                        </Button>
                                    </div>
                                </div>
                            ) : null}

                            {mode === 'register' && api.registerVerify ? (
                                <div className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">邮箱验证码</span>
                                    <div className="flex gap-2">
                                        <Input
                                            className="h-10 min-w-0 flex-1"
                                            value={code}
                                            onChange={(event) => setCode(event.target.value)}
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            maxLength={6}
                                            autoComplete="one-time-code"
                                            required
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-10 shrink-0 px-3 text-[12px]"
                                            disabled={sendingCode || cooldown > 0 || mail.trim() === ''}
                                            onClick={() => void sendCode()}
                                        >
                                            {cooldown > 0
                                                ? `${cooldown}s 后重发`
                                                : sendingCode
                                                  ? '发送中…'
                                                  : '发送验证码'}
                                        </Button>
                                    </div>
                                </div>
                            ) : null}

                            {mode === 'reset' ? (
                                <div className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">邮箱验证码</span>
                                    <div className="flex gap-2">
                                        <Input
                                            className="h-10 min-w-0 flex-1"
                                            value={code}
                                            onChange={(event) => setCode(event.target.value)}
                                            inputMode="numeric"
                                            pattern="[0-9]*"
                                            maxLength={6}
                                            autoComplete="one-time-code"
                                            required
                                        />
                                        <Button
                                            type="button"
                                            variant="outline"
                                            className="h-10 shrink-0 px-3 text-[12px]"
                                            disabled={sendingCode || cooldown > 0 || mail.trim() === ''}
                                            onClick={() => void sendCode()}
                                        >
                                            {cooldown > 0
                                                ? `${cooldown}s 后重发`
                                                : sendingCode
                                                  ? '发送中…'
                                                  : '发送验证码'}
                                        </Button>
                                    </div>
                                </div>
                            ) : null}

                            <label className="grid gap-1.5">
                                <span className="text-[12px] font-medium text-ink-soft">
                                    {mode === 'reset' ? '新密码' : '密码'}
                                </span>
                                <Input
                                    className="h-10"
                                    type="password"
                                    value={password}
                                    onChange={(event) => setPassword(event.target.value)}
                                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                                    minLength={mode === 'login' ? undefined : 6}
                                    maxLength={mode === 'login' ? undefined : 18}
                                    required
                                />
                            </label>

                            {mode !== 'login' ? (
                                <label className="grid gap-1.5">
                                    <span className="text-[12px] font-medium text-ink-soft">确认密码</span>
                                    <Input
                                        className="h-10"
                                        type="password"
                                        value={confirm}
                                        onChange={(event) => setConfirm(event.target.value)}
                                        autoComplete="new-password"
                                        minLength={6}
                                        maxLength={18}
                                        required
                                    />
                                </label>
                            ) : null}

                            {mode === 'login' ? (
                                <div className="flex items-center justify-between gap-3">
                                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-ink-mute">
                                        <Input
                                            type="checkbox"
                                            className="size-3.5 rounded-[2px] accent-brand"
                                            checked={remember}
                                            onChange={(event) => setRemember(event.target.checked)}
                                        />
                                        记住登录
                                    </label>
                                    {api.resetEnabled ? (
                                        <Button variant="ghost" size="sm"
                                            type="button"
                                            className="text-[12px] text-ink-mute transition-colors hover:text-brand"
                                            onClick={startReset}
                                        >
                                            忘记密码？
                                        </Button>
                                    ) : null}
                                </div>
                            ) : null}

                            <Button type="submit" className="h-10 w-full" disabled={submitting}>
                                {submitting ? (
                                    <>
                                        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                                        {submittingLabel}
                                    </>
                                ) : (
                                    submitLabel
                                )}
                            </Button>
                        </form>
                    )}

                    {!checking &&
                    mode === 'login' &&
                    api.oauth.enabled &&
                    api.oauth.providers.length > 0 ? (
                        <div className="mt-5 border-t border-line pt-5">
                            <p className="text-center text-[12px] text-ink-mute">或使用社交账号登录</p>
                            <div className="mt-3 grid gap-2 sm:grid-cols-2">
                                {api.oauth.providers.map((provider) => (
                                    <a
                                        key={provider.id}
                                        href={`${api.oauth.startBase}/${provider.id}/start`}
                                        className="inline-flex h-9 items-center justify-center gap-2 rounded-[6px] border border-line bg-surface px-3 text-[12px] font-medium text-ink-soft transition-colors hover:border-brand hover:text-brand"
                                    >
                                        {provider.label} 登录
                                    </a>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
        <CaptchaDialog
            open={captchaOpen}
            onOpenChange={setCaptchaOpen}
            config={api.captcha}
            scene={captchaScene}
            title={mode === 'register' ? '完成验证后注册' : '完成验证后登录'}
            description="按提示完成人机验证，验证通过后会自动继续。"
            onVerified={(value) => {
                setCaptcha(value);
                void performSubmit(value);
            }}
        />
        </>
    );
}
