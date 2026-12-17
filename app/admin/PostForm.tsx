"use client";

import { useEffect, useRef, useState } from "react";
import { useActionState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  History,
  ImagePlus,
  Loader2,
  PanelRightClose,
  PanelRightOpen,
  Save,
  Send,
  Trash2,
  X,
} from "lucide-react";
import Editor, { type EditorHandle } from "@/app/components/Editor";
import {
  createPost,
  updatePost,
  type PostFormState,
} from "@/app/actions/posts";
import { uploadImageToStorage, type UploadResult } from "@/lib/browser/upload";
import { countWords, slugify } from "@/lib/format";
import {
  btnPrimaryCls,
  btnSecondaryCls,
  cleanActionMessage,
  compactInputCls,
  type AdminPost,
} from "./shared";
import { StatusBadge, useAdminToast } from "./ui";

const initialState: PostFormState = { message: "", success: false };

/** 草稿自动保存：输入停止 1 秒后写入 localStorage */
const DRAFT_DEBOUNCE_MS = 1000;

type DraftSnapshot = {
  title: string;
  slug: string;
  excerpt: string;
  coverImage: string;
  tags: string;
  content: string;
  savedAt: number;
};

/** 读取本地草稿；内容为空或结构损坏时顺手清理，避免反复提示 */
function readDraft(key: string): DraftSnapshot | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DraftSnapshot>;
    const hasContent =
      typeof parsed?.content === "string" &&
      Boolean(
        parsed.title?.trim() ||
          parsed.content.trim() ||
          parsed.tags?.trim() ||
          parsed.excerpt?.trim(),
      );
    if (!parsed || !hasContent) {
      localStorage.removeItem(key);
      return null;
    }
    return {
      title: String(parsed.title ?? ""),
      slug: String(parsed.slug ?? ""),
      excerpt: String(parsed.excerpt ?? ""),
      coverImage: String(parsed.coverImage ?? ""),
      tags: String(parsed.tags ?? ""),
      content: String(parsed.content ?? ""),
      savedAt: Number(parsed.savedAt) || 0,
    };
  } catch {
    return null;
  }
}

/**
 * 专注写作台（双栏布局：左侧沉浸编辑区 + 右侧可收起属性侧栏 + 顶部粘性动作条）。
 * 草稿自动保存与恢复提示契约保持不变。
 */
export default function PostForm({
  initial,
  onSaved,
  onCancel,
}: {
  initial: AdminPost | null;
  onSaved: () => void;
  onCancel?: () => void;
}) {
  const toast = useAdminToast();
  const draftKey = initial ? `draft:edit:${initial.id}` : "draft:new";

  const [title, setTitle] = useState(initial?.title ?? "");
  const [slug, setSlug] = useState(initial?.slug ?? "");
  const [excerpt, setExcerpt] = useState(initial?.excerpt ?? "");
  const [coverImage, setCoverImage] = useState(initial?.cover_image ?? "");
  const [tags, setTags] = useState(
    initial?.post_tags?.map((pt) => pt.tag.name).join(", ") ?? "",
  );
  const [showMeta, setShowMeta] = useState(true);

  // 正文不走 React state：编辑期间零重渲染/零序列化，提交时从 Editor ref 读取
  const editorRef = useRef<EditorHandle>(null);
  const contentRef = useRef(initial?.content ?? "");
  const [editorValue, setEditorValue] = useState(initial?.content ?? "");
  const [editorKey, setEditorKey] = useState(0);
  const [wordCount, setWordCount] = useState(() =>
    countWords(initial?.content ?? ""),
  );

  // 封面图本地上传
  const coverRef = useRef<HTMLInputElement>(null);
  const [coverPending, setCoverPending] = useState(false);
  const [coverMessage, setCoverMessage] = useState<UploadResult>({
    url: null,
    message: "",
    success: false,
  });

  // ===== 草稿自动保存状态 =====
  const [pendingDraft, setPendingDraft] = useState<DraftSnapshot | null>(null);
  const [draftNotice, setDraftNotice] = useState("");
  const draftReady = useRef(false);
  const savedRef = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fieldsRef = useRef({ title, slug, excerpt, coverImage, tags });

  useEffect(() => {
    fieldsRef.current = { title, slug, excerpt, coverImage, tags };
  }, [title, slug, excerpt, coverImage, tags]);

  useEffect(() => {
    const found = readDraft(draftKey);
    if (found) {
      queueMicrotask(() => setPendingDraft(found));
      return;
    }
    draftReady.current = true;
  }, [draftKey]);

  function flushDraft() {
    if (!draftReady.current || savedRef.current) return;
    const snapshot: DraftSnapshot = {
      ...fieldsRef.current,
      content: contentRef.current,
      savedAt: Date.now(),
    };
    if (
      !snapshot.title.trim() &&
      !snapshot.content.trim() &&
      !snapshot.tags.trim() &&
      !snapshot.excerpt.trim()
    ) {
      return;
    }
    try {
      localStorage.setItem(draftKey, JSON.stringify(snapshot));
      setDraftNotice(
        `已自动保存 · ${new Date(snapshot.savedAt).toLocaleTimeString("zh-CN", { hour12: false })}`,
      );
    } catch {
      setDraftNotice("草稿自动保存失败（本地存储不可用或已满）");
    }
  }

  function scheduleDraftSave() {
    if (!draftReady.current || savedRef.current) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      saveTimer.current = null;
      flushDraft();
      setWordCount(countWords(contentRef.current));
    }, DRAFT_DEBOUNCE_MS);
  }

  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
        flushDraft();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function restoreDraft() {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title);
    setSlug(pendingDraft.slug);
    setExcerpt(pendingDraft.excerpt);
    setCoverImage(pendingDraft.coverImage);
    setTags(pendingDraft.tags);
    fieldsRef.current = {
      title: pendingDraft.title,
      slug: pendingDraft.slug,
      excerpt: pendingDraft.excerpt,
      coverImage: pendingDraft.coverImage,
      tags: pendingDraft.tags,
    };
    contentRef.current = pendingDraft.content;
    setEditorValue(pendingDraft.content);
    setWordCount(countWords(pendingDraft.content));
    setEditorKey((k) => k + 1);
    draftReady.current = true;
    setPendingDraft(null);
    setDraftNotice("已恢复本地草稿");
    toast.push("已恢复本地草稿", "info");
  }

  function discardDraft() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // 忽略
    }
    draftReady.current = true;
    setPendingDraft(null);
    setDraftNotice("已丢弃本地草稿");
  }

  function clearSavedDraft() {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // 忽略
    }
    setDraftNotice("本地草稿已清除");
  }

  const action = initial ? updatePost : createPost;
  const [state, formAction, pending] = useActionState<PostFormState, FormData>(
    action,
    initialState,
  );
  const [actionType, setActionType] = useState<"publish" | "draft">("publish");

  const onSavedRef = useRef(onSaved);
  const toastRef = useRef(toast);
  useEffect(() => {
    onSavedRef.current = onSaved;
    toastRef.current = toast;
  });

  useEffect(() => {
    if (!state.message) return;
    if (state.success) {
      savedRef.current = true;
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // 忽略
      }
      toastRef.current.push(cleanActionMessage(state.message), "success");
      const t = setTimeout(() => {
        setDraftNotice("");
        onSavedRef.current();
      }, 650);
      return () => clearTimeout(t);
    } else {
      toastRef.current.push(cleanActionMessage(state.message), "error");
    }
  }, [state, draftKey]);

  async function handleCoverFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const date = new Date().toISOString().slice(0, 10);
    setCoverPending(true);
    setCoverMessage({ url: null, message: "", success: false });
    try {
      const res = await uploadImageToStorage(file, `posts/${date}`);
      if (res.success && res.url) {
        setCoverImage(res.url);
        scheduleDraftSave();
        toast.push("封面图上传成功", "success");
      } else if (res.message) {
        toast.push(cleanActionMessage(res.message), "error");
      }
      setCoverMessage(res);
    } catch (err) {
      console.error("封面上传异常:", err);
      const message = `上传失败：${err instanceof Error ? err.message : "未知错误"}`;
      setCoverMessage({ url: null, message, success: false });
      toast.push(message, "error");
    } finally {
      setCoverPending(false);
      e.target.value = "";
    }
  }

  function handleTitleChange(value: string) {
    setTitle(value);
    if (!slug) {
      const candidate = slugify(value);
      setSlug(/^[a-z0-9-]+$/i.test(candidate) ? candidate : "");
    }
    scheduleDraftSave();
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    const form = e.currentTarget;
    const slugInput = form.elements.namedItem("slug");
    if (
      slugInput instanceof HTMLInputElement &&
      slugInput.value &&
      !/^[a-z0-9-]+$/i.test(slugInput.value)
    ) {
      slugInput.value = "";
    }
    const md = editorRef.current?.getMarkdown();
    if (md != null) {
      contentRef.current = md;
      const input = form.elements.namedItem("content");
      if (input instanceof HTMLInputElement) input.value = md;
    }
  }

  const parsedTags = tags
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const estMinutes = Math.max(1, Math.round(wordCount / 300));
  const previewPath = slug
    ? `/posts/${slug}`
    : initial
      ? `/posts/${initial.id}`
      : "/posts/<自动 ID>";

  return (
    <form action={formAction} onSubmit={handleSubmit} id="post-form" className="space-y-5">
      {initial && <input type="hidden" name="postId" value={initial.id} />}
      <input type="hidden" name="content" defaultValue="" />

      {/* 粘性顶部动作条 */}
      <div className="admin-panel sticky top-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600/80 px-3 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
            >
              <ArrowLeft size={14} />
              返回列表
            </button>
          )}
          <span className="text-sm font-semibold text-fg">
            {initial ? `编辑文章 #${initial.id}` : "写新文章"}
          </span>
          {initial && (
            <StatusBadge tone={initial.status === "draft" ? "warn" : "ok"}>
              {initial.status === "draft" ? "草稿" : "已发布"}
            </StatusBadge>
          )}
          <span className="hidden font-mono text-xs tabular-nums text-fg-faint md:inline">
            {wordCount} 字 · 约 {estMinutes} 分钟
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {draftNotice && (
            <span className="hidden items-center gap-1.5 text-xs text-fg-faint xl:inline-flex">
              <CheckCircle2 size={13} className="admin-text-ok" />
              {draftNotice}
              <button
                type="button"
                onClick={clearSavedDraft}
                className="underline hover:text-fg"
              >
                清除
              </button>
            </span>
          )}

          {initial && (
            <a
              href={previewPath}
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1 rounded-lg border border-ink-600/80 px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg sm:inline-flex"
            >
              <Eye size={13} />
              查看
            </a>
          )}

          <button
            type="button"
            onClick={() => setShowMeta((v) => !v)}
            aria-expanded={showMeta}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600/80 px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
          >
            {showMeta ? <PanelRightClose size={14} /> : <PanelRightOpen size={14} />}
            <span className="hidden sm:inline">文章属性</span>
          </button>

          <button
            type="submit"
            name="status"
            value="draft"
            disabled={pending}
            onClick={() => setActionType("draft")}
            className={`${btnSecondaryCls} px-3.5 py-1.5 text-xs sm:text-sm`}
          >
            {pending && actionType === "draft" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Save size={14} />
            )}
            {pending && actionType === "draft" ? "保存中…" : "保存草稿"}
          </button>

          <button
            type="submit"
            name="status"
            value="published"
            disabled={pending}
            onClick={() => setActionType("publish")}
            className={`${btnPrimaryCls} px-4 py-1.5 text-xs sm:text-sm`}
          >
            {pending && actionType === "publish" ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <Send size={14} />
            )}
            {pending && actionType === "publish"
              ? "发布中…"
              : initial
                ? "更新并发布"
                : "发布文章"}
          </button>
        </div>
      </div>

      {/* 本地草稿恢复提示 */}
      {pendingDraft && (
        <div className="admin-badge-warn flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center">
          <div>
            <p className="flex items-center gap-2 text-sm font-medium">
              <History size={15} />
              检测到未保存的本地草稿
            </p>
            <p className="mt-0.5 text-xs opacity-85">
              {pendingDraft.savedAt
                ? new Date(pendingDraft.savedAt).toLocaleString("zh-CN", { hour12: false })
                : "保存时间未知"}
              {" · "}标题：{pendingDraft.title || "（无标题）"}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={restoreDraft}
              className="rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-ink-950 transition-colors hover:bg-amber-400"
            >
              恢复草稿
            </button>
            <button
              type="button"
              onClick={discardDraft}
              className="rounded-lg border border-current/30 px-3.5 py-1.5 text-xs font-medium transition-opacity hover:opacity-80"
            >
              丢弃
            </button>
          </div>
        </div>
      )}

      {state.message && (
        <p
          role="status"
          className={`text-sm ${state.success ? "admin-text-ok" : "admin-text-danger"}`}
        >
          {cleanActionMessage(state.message)}
        </p>
      )}

      {/* 双栏写作画布：左侧专注正文 + 右侧属性侧栏（折叠时保留 DOM 以确保表单提交完整） */}
      <div
        className={`grid gap-6 ${
          showMeta ? "lg:grid-cols-[minmax(0,1fr)_320px]" : "grid-cols-1"
        }`}
      >
        <div className="admin-panel min-w-0 space-y-4 rounded-2xl p-5 sm:p-6">
          <div>
            <label htmlFor="post-title" className="sr-only">
              文章标题
            </label>
            <input
              id="post-title"
              name="title"
              type="text"
              value={title}
              onChange={(e) => handleTitleChange(e.target.value)}
              placeholder="输入文章标题…"
              className="w-full border-b border-ink-700/70 bg-transparent pb-3 text-xl font-bold text-fg placeholder:text-fg-faint focus:border-brand-400 focus:outline-none sm:text-2xl"
            />
          </div>

          <Editor
            key={editorKey}
            ref={editorRef}
            value={editorValue}
            onChange={(md) => {
              contentRef.current = md;
              scheduleDraftSave();
            }}
          />

          {draftNotice && (
            <div className="flex items-center justify-between text-xs text-fg-faint xl:hidden">
              <span>{draftNotice}</span>
              <button
                type="button"
                onClick={clearSavedDraft}
                className="inline-flex items-center gap-1 underline hover:text-fg"
              >
                <Trash2 size={12} /> 清除草稿
              </button>
            </div>
          )}
        </div>

        {/* 右侧文章属性侧栏 */}
        <aside
          className={`admin-panel h-fit space-y-5 rounded-2xl p-5 lg:sticky lg:top-24 ${
            showMeta ? "block" : "hidden"
          }`}
        >
          <div className="flex items-center justify-between border-b border-ink-700/60 pb-3">
            <h3 className="text-sm font-semibold text-fg">文章属性与发布设置</h3>
            <span className="font-mono text-[11px] tabular-nums text-fg-faint">
              {estMinutes} min
            </span>
          </div>

          <div>
            <label htmlFor="post-slug" className="mb-1.5 block text-xs font-medium text-fg-muted">
              语义化链接（slug，可选）
            </label>
            <input
              id="post-slug"
              name="slug"
              type="text"
              value={slug}
              onChange={(e) => {
                setSlug(e.target.value);
                scheduleDraftSave();
              }}
              placeholder="my-first-post"
              className={`${compactInputCls} font-mono text-xs`}
            />
            <p className="mt-1 truncate font-mono text-[11px] text-fg-faint">
              链接：{previewPath}
            </p>
          </div>

          <div>
            <label htmlFor="post-tags" className="mb-1.5 block text-xs font-medium text-fg-muted">
              标签（逗号分隔）
            </label>
            <input
              id="post-tags"
              name="tags"
              type="text"
              value={tags}
              onChange={(e) => {
                setTags(e.target.value);
                scheduleDraftSave();
              }}
              placeholder="Next.js, 前端, 随笔"
              className={compactInputCls}
            />
            {parsedTags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {parsedTags.map((tag) => (
                  <span
                    key={tag}
                    className="admin-badge-accent rounded-full px-2 py-0.5 text-[11px]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="post-excerpt" className="mb-1.5 block text-xs font-medium text-fg-muted">
              文章摘要（可选）
            </label>
            <textarea
              id="post-excerpt"
              name="excerpt"
              rows={3}
              value={excerpt}
              onChange={(e) => {
                setExcerpt(e.target.value);
                scheduleDraftSave();
              }}
              placeholder="列表卡片与分享卡片显示的摘要（留空则自动截取正文前段）"
              className={`${compactInputCls} resize-y leading-relaxed`}
            />
          </div>

          <div>
            <label htmlFor="post-cover" className="mb-1.5 block text-xs font-medium text-fg-muted">
              封面图（可选）
            </label>
            <div className="flex gap-2">
              <input
                id="post-cover"
                name="coverImage"
                type="text"
                value={coverImage}
                onChange={(e) => {
                  setCoverImage(e.target.value);
                  scheduleDraftSave();
                }}
                placeholder="粘贴图片 URL 或上传"
                className={compactInputCls}
              />
              <input
                ref={coverRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleCoverFileChange}
              />
              <button
                type="button"
                disabled={coverPending}
                onClick={() => coverRef.current?.click()}
                title="本地上传封面"
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-600/80 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg disabled:opacity-45"
              >
                {coverPending ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <ImagePlus size={14} />
                )}
                上传
              </button>
            </div>

            {coverMessage.message && (
              <p
                className={`mt-1.5 text-xs ${
                  coverMessage.success ? "admin-text-ok" : "admin-text-danger"
                }`}
              >
                {cleanActionMessage(coverMessage.message)}
              </p>
            )}

            {coverImage && (
              <div className="relative mt-3 overflow-hidden rounded-xl border border-ink-600/70 bg-ink-800/50">
                <div className="aspect-[16/9] w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={coverImage}
                    alt="文章封面预览"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCoverImage("");
                    scheduleDraftSave();
                  }}
                  aria-label="清除封面图"
                  className="absolute right-2 top-2 rounded-full bg-black/60 p-1 text-white transition-colors hover:bg-black/80"
                >
                  <X size={13} />
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </form>
  );
}
