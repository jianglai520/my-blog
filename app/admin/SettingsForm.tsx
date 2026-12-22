"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Settings,
  Trash2,
  User,
} from "lucide-react";
import { updateSiteSettings, type SettingsState } from "@/app/actions/settings";
import { uploadImageToStorage } from "@/lib/browser/upload";
import type { SiteSettings } from "@/lib/site";
import {
  parseResume,
  serializeResume,
  RESUME_TYPES,
  type ResumeItem,
} from "@/lib/resume";
import {
  btnDangerCls,
  btnPrimaryCls,
  btnSecondarySmCls,
  cleanActionMessage,
  compactInputCls,
  inputCls,
} from "./shared";
import { FormSection, StatusBadge, useAdminToast } from "./ui";

const initialSettingsState: SettingsState = { message: "", success: false };

/**
 * 站点设置表单：分块卡片（基本资料/头像 · 社交与站点 · 在线简历经历）+ Toast 反馈。
 */
export default function SettingsForm({ settings }: { settings: SiteSettings }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [authorName, setAuthorName] = useState(settings.author_name);
  const [intro, setIntro] = useState(settings.intro);
  const [bio, setBio] = useState(settings.bio);
  const [now, setNow] = useState(settings.now);
  const [github, setGithub] = useState(settings.github);
  const [email, setEmail] = useState(settings.email);
  const [school, setSchool] = useState(settings.school);
  const [schoolUrl, setSchoolUrl] = useState(settings.school_url);
  const [avatarUrl, setAvatarUrl] = useState(settings.avatar_url);
  const [icp, setIcp] = useState(settings.icp);
  const [resumeRows, setResumeRows] = useState<ResumeItem[]>(() =>
    parseResume(settings.resume),
  );
  const [expandedResumeIdx, setExpandedResumeIdx] = useState<number | null>(null);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const [state, formAction, pending] = useActionState<SettingsState, FormData>(
    updateSiteSettings,
    initialSettingsState,
  );

  const lastHandled = useRef<SettingsState | null>(null);
  useEffect(() => {
    if (!state.message || state === lastHandled.current) return;
    lastHandled.current = state;
    if (state.success) {
      toast.push(cleanActionMessage(state.message), "success");
      router.refresh();
    } else {
      toast.push(cleanActionMessage(state.message), "error");
    }
  }, [state, router, toast]);

  function updateResume(idx: number, field: keyof ResumeItem, value: string) {
    setResumeRows((rows) =>
      rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)),
    );
  }

  function removeResume(idx: number) {
    setResumeRows((rows) => rows.filter((_, i) => i !== idx));
    setExpandedResumeIdx((curr) =>
      curr === idx ? null : curr != null && curr > idx ? curr - 1 : curr,
    );
  }

  function addResume() {
    setResumeRows((rows) => {
      const next = [
        ...rows,
        { type: "经历" as const, title: "", org: "", time: "", desc: "" },
      ];
      setExpandedResumeIdx(next.length - 1);
      return next;
    });
  }

  async function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    setAvatarUploading(true);
    try {
      const result = await uploadImageToStorage(file, "avatars");
      if (result.success && result.url) {
        setAvatarUrl(result.url);
        toast.push("头像已上传，请点击「保存设置」生效", "success");
      } else {
        toast.push(cleanActionMessage(result.message), "error");
      }
    } catch (err) {
      console.error("头像上传异常:", err);
      toast.push(
        `上传失败：${err instanceof Error ? err.message : "未知错误"}（请检查登录状态与网络后重试）`,
        "error",
      );
    } finally {
      setAvatarUploading(false);
    }
  }

  return (
    <form action={formAction} className="space-y-6">
      {/* 头部标题卡 */}
      <div className="admin-panel flex flex-col justify-between gap-4 rounded-2xl p-6 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <span className="admin-badge-accent flex h-10 w-10 items-center justify-center rounded-xl">
            <Settings size={18} />
          </span>
          <div>
            <h2 className="text-base font-semibold text-fg">站点设置</h2>
            <p className="text-xs text-fg-faint">
              展示在首页、关于页、在线简历与页脚；保存后立即刷新生效。
            </p>
          </div>
        </div>
        <button type="submit" disabled={pending} className={btnPrimaryCls}>
          {pending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {pending ? "保存中..." : "保存设置"}
        </button>
      </div>

      {/* 区块一：基本资料与头像 */}
      <FormSection title="基本资料与头像">

        <div className="flex flex-col gap-4 rounded-xl border border-ink-700/60 bg-ink-800/35 p-4 sm:flex-row sm:items-center">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-ink-600 bg-ink-900 text-fg-faint">
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={avatarUrl}
                alt="博主头像预览"
                className="h-full w-full object-cover"
              />
            ) : (
              <User size={24} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <label htmlFor="set-avatar" className="mb-2 block text-xs font-medium text-fg-muted">
              头像图片（可上传或填 URL）
            </label>
            <div className="flex gap-2">
              <input
                id="set-avatar"
                name="avatar_url"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://.../avatar.png"
                className={compactInputCls}
              />
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAvatarFile}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarUploading}
                className={`${btnSecondarySmCls} shrink-0`}
              >
                {avatarUploading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ImagePlus size={14} />
                )}
                {avatarUploading ? "上传中…" : "上传"}
              </button>
            </div>
            <p className="mt-1 text-xs text-fg-faint">
              支持 PNG / JPG / WebP，≤5MB；上传后点击「保存设置」生效。
            </p>
          </div>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="set-author" className="mb-2 block text-xs font-medium text-fg-muted">
              博主名字
            </label>
            <input
              id="set-author"
              name="author_name"
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="set-intro" className="mb-2 block text-xs font-medium text-fg-muted">
              一句话简介
            </label>
            <input
              id="set-intro"
              name="intro"
              type="text"
              value={intro}
              onChange={(e) => setIntro(e.target.value)}
              placeholder="全栈学习者 & 生活记录者"
              className={inputCls}
            />
          </div>
        </div>

        <div>
          <label htmlFor="set-now" className="mb-2 block text-xs font-medium text-fg-muted">
            正在做（首页状态胶囊）
          </label>
          <input
            id="set-now"
            name="now"
            type="text"
            value={now}
            onChange={(e) => setNow(e.target.value)}
            maxLength={40}
            placeholder="例如：Sweep-React-Agent"
            className={inputCls}
          />
          <p className="mt-1 text-xs text-fg-faint">
            首页显示为「正在做 …」；留空时自动回退到第一个项目名称。
          </p>
        </div>

        <div>
          <label htmlFor="set-bio" className="mb-2 block text-xs font-medium text-fg-muted">
            个人介绍（关于页）
          </label>
          <textarea
            id="set-bio"
            name="bio"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            rows={4}
            placeholder="写一段自我介绍..."
            className={`${inputCls} resize-y`}
          />
        </div>
      </FormSection>

      {/* 区块二：社交、学校与备案 */}
      <FormSection title="社交与站点信息">

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <label htmlFor="set-github" className="mb-2 block text-xs font-medium text-fg-muted">
              GitHub 链接
            </label>
            <input
              id="set-github"
              name="github"
              type="url"
              value={github}
              onChange={(e) => setGithub(e.target.value)}
              placeholder="https://github.com/你的用户名"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="set-email" className="mb-2 block text-xs font-medium text-fg-muted">
              邮箱
            </label>
            <input
              id="set-email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="set-school" className="mb-2 block text-xs font-medium text-fg-muted">
              学校
            </label>
            <input
              id="set-school"
              name="school"
              type="text"
              value={school}
              onChange={(e) => setSchool(e.target.value)}
              placeholder="所在学校（显示在关于页）"
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="set-school-url" className="mb-2 block text-xs font-medium text-fg-muted">
              学校官网链接（可选，点击学校名可跳转）
            </label>
            <input
              id="set-school-url"
              name="school_url"
              type="url"
              value={schoolUrl}
              onChange={(e) => setSchoolUrl(e.target.value)}
              placeholder="https://www.example.edu.cn"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-icp" className="mb-2 block text-xs font-medium text-fg-muted">
              备案号（可选）
            </label>
            <input
              id="set-icp"
              name="icp"
              type="text"
              value={icp}
              onChange={(e) => setIcp(e.target.value)}
              placeholder="京ICP备xxxxxxxx号"
              className={inputCls}
            />
          </div>
        </div>
      </FormSection>

      {/* 区块三：在线简历经历 */}
      <input type="hidden" name="resume" value={serializeResume(resumeRows)} />
      <FormSection
        title={
          <>
            简历经历
            <span className="ml-2 font-mono text-xs font-normal text-fg-faint">
              （{resumeRows.length} 条 · /resume 展示）
            </span>
          </>
        }
        description="点击条目展开编辑；修改后请点击「保存设置」统一落库。"
        actions={
          <button
            type="button"
            onClick={addResume}
            className="inline-flex items-center gap-2 rounded-lg border border-brand-400/35 px-3 py-1.5 text-xs font-medium text-fg transition-colors hover:bg-brand-500/10"
          >
            <Plus size={14} /> 添加经历
          </button>
        }
      >

        {resumeRows.length === 0 ? (
          <p className="admin-card rounded-xl py-6 text-center text-sm text-fg-faint">
            还没有经历，点击右上角「添加经历」开始。
          </p>
        ) : (
          <div className="space-y-3">
            {resumeRows.map((item, idx) => {
              const isOpen = expandedResumeIdx === idx || !item.title.trim();
              return (
                <div key={idx} className="admin-card overflow-hidden rounded-xl">
                  <div className="flex items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedResumeIdx(isOpen ? null : idx)
                      }
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <StatusBadge tone="accent">{item.type}</StatusBadge>
                      <span className="truncate text-sm font-medium text-fg">
                        {item.title || `经历 #${idx + 1}`}
                      </span>
                      {item.org && (
                        <span className="hidden truncate text-xs text-fg-muted sm:inline">
                          · {item.org}
                        </span>
                      )}
                      {item.time && (
                        <span className="hidden shrink-0 font-mono text-xs text-fg-faint md:inline">
                          {item.time}
                        </span>
                      )}
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedResumeIdx(isOpen ? null : idx)}
                        className="inline-flex items-center gap-1 rounded-lg border border-ink-600 px-2.5 py-1 text-xs text-fg-muted hover:text-fg"
                      >
                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        {isOpen ? "收起" : "编辑"}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeResume(idx)}
                        aria-label={`删除经历 ${item.title || idx + 1}`}
                        className={btnDangerCls}
                      >
                        <Trash2 size={14} />
                        删除
                      </button>
                    </div>
                  </div>

                  {isOpen && (
                    <div className="grid gap-3 border-t border-ink-700/60 bg-ink-900/35 p-4 sm:grid-cols-2">
                      <select
                        value={item.type}
                        onChange={(e) => updateResume(idx, "type", e.target.value)}
                        aria-label="类型"
                        className={compactInputCls}
                      >
                        {RESUME_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                      <input
                        value={item.time}
                        onChange={(e) => updateResume(idx, "time", e.target.value)}
                        placeholder="时间（如 2024.09 - 2028.06）"
                        className={compactInputCls}
                      />
                      <input
                        value={item.title}
                        onChange={(e) => updateResume(idx, "title", e.target.value)}
                        placeholder="标题（如：兰州大学 计算机专业）"
                        className={compactInputCls}
                      />
                      <input
                        value={item.org}
                        onChange={(e) => updateResume(idx, "org", e.target.value)}
                        placeholder="机构/公司（可选）"
                        className={compactInputCls}
                      />
                      <textarea
                        value={item.desc}
                        onChange={(e) => updateResume(idx, "desc", e.target.value)}
                        placeholder="描述（一句话，可选）"
                        rows={2}
                        className={`${compactInputCls} resize-y sm:col-span-2`}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </FormSection>

      {/* 底部提交状态提示 */}
      {state.message && (
        <div className="flex items-center justify-end gap-3">
          <span
            className={`text-sm ${
              state.success ? "admin-text-ok" : "admin-text-danger"
            }`}
          >
            {cleanActionMessage(state.message)}
          </span>
        </div>
      )}
    </form>
  );
}
