"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FolderKanban,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { saveProject, deleteProject, type ProjectState } from "@/app/actions/projects";
import { parseProjects, splitTech, type ProjectItem } from "@/lib/projects";
import { uploadImageToStorage } from "@/lib/browser/upload";
import {
  btnDangerCls,
  btnPrimaryCls,
  cleanActionMessage,
  compactInputCls,
} from "./shared";
import {
  ConfirmDialog,
  EmptyState,
  StatusBadge,
  useAdminToast,
} from "./ui";

const initial: ProjectState = { message: "", success: false };

const emptyProject: ProjectItem = {
  name: "",
  year: "",
  description: "",
  tech: "",
  link: "",
  github: "",
  cover: "",
  coverPosition: "",
};

/** 解析 object-position 字符串（如 "50% 30%"）为数字；非法/缺省返回 50% 50% */
function parsePos(s?: string): { x: number; y: number } {
  const m = (s ?? "").match(/(-?\d+(?:\.\d+)?)%\s+(-?\d+(?:\.\d+)?)%/);
  return m ? { x: Number(m[1]), y: Number(m[2]) } : { x: 50, y: 50 };
}

type Row = {
  key: string;
  originalName: string; // 空 = 新增
  data: ProjectItem;
};

/**
 * 项目管理：摘要折叠卡片（点击展开编辑，新增项目默认展开），每个项目独立保存/删除。
 */
export default function ProjectManager({ initialData }: { initialData: string }) {
  const [rows, setRows] = useState<Row[]>(() =>
    parseProjects(initialData).map((p, i) => ({
      key: `existing-${i}-${p.name}`,
      originalName: p.name,
      data: p,
    })),
  );

  function addRow() {
    setRows((rs) => [
      ...rs,
      { key: `new-${Date.now()}`, originalName: "", data: { ...emptyProject } },
    ]);
  }

  function removeRow(key: string) {
    setRows((rs) => rs.filter((r) => r.key !== key));
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">
            项目列表
            <span className="ml-2 font-mono text-xs font-normal text-fg-faint">
              （共 {rows.length} 项 · 展示于 /projects）
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-fg-faint">
            点击条目展开编辑；每个项目独立保存，封面支持 16:9 裁剪调节。
          </p>
        </div>

        <button
          type="button"
          onClick={addRow}
          className={btnPrimaryCls}
        >
          <Plus size={15} />
          添加项目
        </button>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FolderKanban size={20} />}
          title="还没有项目"
          description="点击右上角「添加项目」创建第一个作品展示卡片"
          action={
            <button type="button" onClick={addRow} className={btnPrimaryCls}>
              <Plus size={15} />
              添加项目
            </button>
          }
        />
      ) : (
        <div className="space-y-3">
          {rows.map((row, idx) => (
            <ProjectRow
              key={row.key}
              row={row}
              index={idx}
              onDeleted={() => removeRow(row.key)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/** 单个项目卡片：默认折叠摘要，新增或点击时展开编辑 */
function ProjectRow({
  row,
  index,
  onDeleted,
}: {
  row: Row;
  index: number;
  onDeleted: () => void;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [data, setData] = useState<ProjectItem>(row.data);
  const [originalName, setOriginalName] = useState(row.originalName);
  const [expanded, setExpanded] = useState(!row.originalName);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [state, saveAction, pending] = useActionState<ProjectState, FormData>(
    saveProject,
    initial,
  );
  const [delPending, startDelete] = useTransition();

  const coverRef = useRef<HTMLInputElement>(null);
  const [coverPending, setCoverPending] = useState(false);
  const [coverMsg, setCoverMsg] = useState<{ text: string; ok: boolean } | null>(null);

  const lastHandled = useRef<ProjectState | null>(null);
  useEffect(() => {
    if (!state.message || state === lastHandled.current) return;
    lastHandled.current = state;
    if (state.success) {
      queueMicrotask(() => setOriginalName(data.name));
      toast.push(cleanActionMessage(state.message), "success");
      router.refresh();
    } else {
      toast.push(cleanActionMessage(state.message), "error");
    }
  }, [state, data.name, toast, router]);

  function handleConfirmDelete() {
    startDelete(async () => {
      try {
        const fd = new FormData();
        fd.set("name", originalName);
        const res = await deleteProject(initial, fd);
        if (res.success) {
          setConfirmOpen(false);
          toast.push(cleanActionMessage(res.message), "success");
          onDeleted();
          router.refresh();
        } else {
          toast.push(cleanActionMessage(res.message), "error");
        }
      } catch {
        toast.push("删除失败，请稍后重试", "error");
      }
    });
  }

  function update<K extends keyof ProjectItem>(field: K, value: string) {
    setData((d) => ({ ...d, [field]: value }));
  }

  async function handleCoverFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCoverPending(true);
    setCoverMsg(null);
    try {
      const date = new Date().toISOString().slice(0, 10);
      const res = await uploadImageToStorage(file, `projects/${date}`);
      if (res.success && res.url) {
        update("cover", res.url);
        toast.push("项目封面上传成功", "success");
      } else if (res.message) {
        toast.push(cleanActionMessage(res.message), "error");
      }
      setCoverMsg({ text: res.message, ok: res.success });
    } catch (err) {
      console.error("项目封面上传异常:", err);
      const text = `上传失败：${err instanceof Error ? err.message : "未知错误"}`;
      setCoverMsg({ text, ok: false });
      toast.push(text, "error");
    } finally {
      setCoverPending(false);
      e.target.value = "";
    }
  }

  const pos = parsePos(data.coverPosition);
  const techList = splitTech(data.tech).slice(0, 4);

  return (
    <div className="admin-card overflow-hidden rounded-xl transition-colors">
      {/* 紧凑摘要头部 */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <div className="h-10 w-16 shrink-0 overflow-hidden rounded-lg border border-ink-600/70 bg-ink-900/60">
            {data.cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={data.cover}
                alt={data.name || "项目封面"}
                style={{ objectPosition: data.coverPosition || "50% 50%" }}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-fg-faint">
                <FolderKanban size={15} />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-fg">
                {data.name || `未命名项目 #${index + 1}`}
              </span>
              {data.year && (
                <span className="font-mono text-[11px] text-fg-faint">
                  {data.year}
                </span>
              )}
              {!originalName && <StatusBadge tone="warn">未保存</StatusBadge>}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {techList.map((t) => (
                <span
                  key={t}
                  className="rounded border border-ink-600/70 bg-ink-900/50 px-1.5 py-0.5 text-[10px] text-fg-muted"
                >
                  {t}
                </span>
              ))}
              {!techList.length && data.description && (
                <span className="line-clamp-1 text-xs text-fg-faint">
                  {data.description}
                </span>
              )}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {data.link && (
            <a
              href={data.link}
              target="_blank"
              rel="noreferrer"
              aria-label="访问项目"
              className="rounded-lg border border-ink-600/80 p-1.5 text-fg-faint transition-colors hover:text-fg"
            >
              <ExternalLink size={13} />
            </a>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 rounded-lg border border-ink-600/80 px-2.5 py-1.5 text-xs font-medium text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg"
          >
            {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {expanded ? "收起" : "编辑"}
          </button>

          {originalName ? (
            <button
              type="button"
              disabled={delPending}
              onClick={() => setConfirmOpen(true)}
              className={btnDangerCls}
            >
              <Trash2 size={13} />
              删除
            </button>
          ) : (
            <button
              type="button"
              onClick={onDeleted}
              className="inline-flex items-center gap-1 rounded-lg border border-ink-600/80 px-2.5 py-1.5 text-xs text-fg-muted hover:text-fg"
            >
              移除
            </button>
          )}
        </div>
      </div>

      {/* 展开编辑表单 */}
      {expanded && (
        <form
          action={saveAction}
          className="space-y-4 border-t border-ink-700/60 bg-ink-900/35 p-4"
        >
          <input type="hidden" name="originalName" value={originalName} />
          <input type="hidden" name="project" value={JSON.stringify(data)} />

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={data.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="项目名称（如：我的博客）"
              className={compactInputCls}
            />
            <input
              value={data.year}
              onChange={(e) => update("year", e.target.value)}
              placeholder="年份（如 2026）"
              className={compactInputCls}
            />
            <input
              value={data.tech}
              onChange={(e) => update("tech", e.target.value)}
              placeholder="技术栈（逗号分隔，如 Next.js, TypeScript）"
              className={`${compactInputCls} sm:col-span-2`}
            />
            <input
              value={data.link}
              onChange={(e) => update("link", e.target.value)}
              placeholder="项目链接（可选，如 https://jianglai520.com）"
              className={compactInputCls}
            />
            <input
              value={data.github}
              onChange={(e) => update("github", e.target.value)}
              placeholder="GitHub 仓库（可选）"
              className={compactInputCls}
            />

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-fg-muted">
                封面图（可选，URL 或本地上传）
              </label>
              <div className="flex gap-2">
                <input
                  value={data.cover}
                  onChange={(e) => update("cover", e.target.value)}
                  placeholder="粘贴图片 URL，或点右侧「上传」"
                  className={compactInputCls}
                />
                <input
                  ref={coverRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={handleCoverFile}
                />
                <button
                  type="button"
                  disabled={coverPending}
                  onClick={() => coverRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-ink-600/80 px-3.5 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-brand-500/50 hover:text-fg disabled:opacity-45"
                >
                  {coverPending ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <ImagePlus size={14} />
                  )}
                  {coverPending ? "上传中…" : "上传"}
                </button>
              </div>

              {coverMsg && (
                <p
                  className={`mt-1 text-xs ${
                    coverMsg.ok ? "admin-text-ok" : "admin-text-danger"
                  }`}
                >
                  {cleanActionMessage(coverMsg.text)}
                </p>
              )}

              {data.cover && (
                <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
                  <div className="aspect-[16/9] w-full max-w-xs overflow-hidden rounded-lg border border-ink-600">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={data.cover}
                      alt={`${data.name || "项目"} 封面预览`}
                      style={{ objectPosition: data.coverPosition || "50% 50%" }}
                      className="h-full w-full object-cover"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  </div>
                  <div className="flex-1 space-y-2.5">
                    <label className="block text-xs text-fg-muted">
                      水平位置 <span className="font-mono">{pos.x}%</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={pos.x}
                        onChange={(e) =>
                          update("coverPosition", `${e.target.value}% ${pos.y}%`)
                        }
                        className="mt-1 w-full accent-brand-500"
                      />
                    </label>
                    <label className="block text-xs text-fg-muted">
                      垂直位置 <span className="font-mono">{pos.y}%</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={pos.y}
                        onChange={(e) =>
                          update("coverPosition", `${pos.x}% ${e.target.value}%`)
                        }
                        className="mt-1 w-full accent-brand-500"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>

            <textarea
              value={data.description}
              onChange={(e) => update("description", e.target.value)}
              placeholder="项目简介"
              rows={2}
              className={`${compactInputCls} resize-y sm:col-span-2`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={pending || coverPending}
              className={btnPrimaryCls}
            >
              {pending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              {pending ? "保存中…" : "保存此项目"}
            </button>
            {state.message && (
              <span
                className={`text-xs ${
                  state.success ? "admin-text-ok" : "admin-text-danger"
                }`}
              >
                {cleanActionMessage(state.message)}
              </span>
            )}
          </div>
        </form>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={`删除项目「${originalName}」？`}
        description="删除后将从 /projects 页面移除，无法恢复。"
        pending={delPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
