"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useActionState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  saveSkill,
  deleteSkill,
  moveGroup,
  type SkillsState,
} from "@/app/actions/skills";
import {
  groupSkills,
  LEVEL_LABELS,
  parseSkills,
  SKILL_GROUPS,
  type SkillItem,
} from "@/lib/skills";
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

const initial: SkillsState = { message: "", success: false };

const emptySkill: SkillItem = {
  group: "其他",
  name: "",
  level: 3,
  description: "",
  featured: false,
  years: "",
  icon: "",
};

type Row = {
  key: string;
  originalGroup: string;
  originalName: string;
  data: SkillItem;
};

/** 本地按分组块重排（乐观更新用） */
function reorderRows(rows: Row[], group: string, direction: "up" | "down"): Row[] {
  const order: string[] = [];
  for (const row of rows) {
    if (!order.includes(row.data.group)) order.push(row.data.group);
  }
  const idx = order.indexOf(group);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= order.length) return rows;

  [order[idx], order[swapIdx]] = [order[swapIdx], order[idx]];

  const buckets = new Map<string, Row[]>();
  for (const row of rows) {
    const bucket = buckets.get(row.data.group) ?? [];
    bucket.push(row);
    buckets.set(row.data.group, bucket);
  }
  return order.flatMap((g) => buckets.get(g) ?? []);
}

/**
 * 技能管理：紧凑折叠条目 + 分组顺序调整 + 实时预览。
 */
export default function SkillManager({ initialData }: { initialData: string }) {
  const router = useRouter();
  const toast = useAdminToast();
  const [rows, setRows] = useState<Row[]>(() =>
    parseSkills(initialData).map((skill, i) => ({
      key: `existing-${i}-${skill.group}-${skill.name}`,
      originalGroup: skill.group,
      originalName: skill.name,
      data: skill,
    })),
  );
  const [showPreview, setShowPreview] = useState(false);
  const [groupError, setGroupError] = useState("");
  const [movingGroup, setMovingGroup] = useState<string | null>(null);

  const groups = groupSkills(rows.map((r) => r.data));
  const hasUnsaved = rows.some((r) => !r.originalName);

  function addRow() {
    setRows((rs) => [
      ...rs,
      {
        key: `new-${Date.now()}`,
        originalGroup: "",
        originalName: "",
        data: { ...emptySkill },
      },
    ]);
  }

  function removeRow(key: string) {
    setRows((rs) => rs.filter((r) => r.key !== key));
  }

  function syncRowData(key: string, nextData: SkillItem) {
    setRows((rs) =>
      rs.map((r) => (r.key === key ? { ...r, data: nextData } : r)),
    );
  }

  async function handleMoveGroup(group: string, direction: "up" | "down") {
    const before = rows;
    const after = reorderRows(rows, group, direction);
    if (after === before) return;

    setRows(after);
    setMovingGroup(group);
    setGroupError("");

    try {
      const fd = new FormData();
      fd.set("group", group);
      fd.set("direction", direction);
      const res = await moveGroup(initial, fd);
      if (!res.success) {
        setRows(before);
        setGroupError(res.message);
        toast.push(cleanActionMessage(res.message), "error");
      } else {
        toast.push(`已调整「${group}」分组顺序`, "success");
        router.refresh();
      }
    } catch {
      setRows(before);
      setGroupError("移动失败，请稍后重试");
      toast.push("移动失败，请稍后重试", "error");
    } finally {
      setMovingGroup(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* 头部工具条 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-fg">
            技能列表
            <span className="ml-2 font-mono text-xs font-normal text-fg-faint">
              （共 {rows.length} 项 · 展示于 /skills）
            </span>
          </h2>
          <p className="mt-0.5 text-xs text-fg-faint">
            点击技能行展开编辑；勾选「核心」会出现在前台顶部大卡片。
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600/80 px-3 py-2 text-xs font-medium text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg"
          >
            {showPreview ? <EyeOff size={14} /> : <Eye size={14} />}
            {showPreview ? "关闭预览" : "实时预览"}
          </button>

          <button type="button" onClick={addRow} className={btnPrimaryCls}>
            <Plus size={15} />
            添加技能
          </button>
        </div>
      </div>

      {hasUnsaved && (
        <p className="admin-text-warn text-xs">
          有未保存的新增技能，请先保存后再调整分组顺序。
        </p>
      )}

      {/* 分组顺序 */}
      {groups.length > 1 && (
        <div className="admin-card rounded-xl p-3.5">
          <p className="mb-2 text-xs text-fg-faint">
            分组展示顺序（点击箭头即时保存）
          </p>
          <div className="flex flex-wrap gap-2">
            {groups.map((g, i) => (
              <span
                key={g.group}
                className="inline-flex items-center gap-1 rounded-full border border-ink-600/80 bg-ink-900/55 px-2.5 py-1 text-xs text-fg-muted"
              >
                {g.group}
                <button
                  type="button"
                  aria-label={`上移分组 ${g.group}`}
                  disabled={i === 0 || movingGroup !== null || hasUnsaved}
                  onClick={() => handleMoveGroup(g.group, "up")}
                  className="rounded p-0.5 text-fg-faint transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-30"
                >
                  {movingGroup === g.group ? (
                    <Loader2 size={12} className="animate-spin" />
                  ) : (
                    <ChevronUp size={12} />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`下移分组 ${g.group}`}
                  disabled={i === groups.length - 1 || movingGroup !== null || hasUnsaved}
                  onClick={() => handleMoveGroup(g.group, "down")}
                  className="rounded p-0.5 text-fg-faint transition-colors hover:text-fg disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronDown size={12} />
                </button>
              </span>
            ))}
          </div>
          {groupError && (
            <p className="admin-text-danger mt-2 text-xs">{groupError}</p>
          )}
        </div>
      )}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={20} />}
          title="还没有技能"
          description="点击右上角「添加技能」开始构建你的技术栈图谱"
          action={
            <button type="button" onClick={addRow} className={btnPrimaryCls}>
              <Plus size={15} />
              添加技能
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {rows.map((row, idx) => (
            <SkillRowEditor
              key={row.key}
              row={row}
              index={idx}
              onDataChange={(next) => syncRowData(row.key, next)}
              onDeleted={() => removeRow(row.key)}
            />
          ))}
        </div>
      )}

      <datalist id="skill-groups-list">
        {SKILL_GROUPS.map((g) => (
          <option key={g} value={g} />
        ))}
      </datalist>

      {showPreview && <SkillPreview skills={rows.map((r) => r.data)} />}
    </div>
  );
}

/** 单个技能折叠编辑卡 */
function SkillRowEditor({
  row,
  index,
  onDataChange,
  onDeleted,
}: {
  row: Row;
  index: number;
  onDataChange: (next: SkillItem) => void;
  onDeleted: () => void;
}) {
  const router = useRouter();
  const toast = useAdminToast();
  const [data, setData] = useState<SkillItem>(row.data);
  const [originalGroup, setOriginalGroup] = useState(row.originalGroup);
  const [originalName, setOriginalName] = useState(row.originalName);
  const [expanded, setExpanded] = useState(!row.originalName);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [state, saveAction, pending] = useActionState<SkillsState, FormData>(
    saveSkill,
    initial,
  );
  const [delPending, startDelete] = useTransition();

  const lastHandled = useRef<SkillsState | null>(null);
  useEffect(() => {
    if (!state.message || state === lastHandled.current) return;
    lastHandled.current = state;
    if (state.success) {
      queueMicrotask(() => {
        setOriginalGroup(data.group);
        setOriginalName(data.name);
      });
      toast.push(cleanActionMessage(state.message), "success");
      router.refresh();
    } else {
      toast.push(cleanActionMessage(state.message), "error");
    }
  }, [state, data.group, data.name, toast, router]);

  function update<K extends keyof SkillItem>(field: K, value: SkillItem[K]) {
    setData((prev) => {
      const next = { ...prev, [field]: value };
      onDataChange(next);
      return next;
    });
  }

  function handleConfirmDelete() {
    startDelete(async () => {
      try {
        const fd = new FormData();
        fd.set("originalGroup", originalGroup);
        fd.set("originalName", originalName);
        const res = await deleteSkill(initial, fd);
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

  return (
    <div className="admin-card overflow-hidden rounded-xl">
      {/* 紧凑摘要头部 */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-ink-600/70 bg-ink-900/55 text-sm">
            {data.icon || "✦"}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-semibold text-fg">
                {data.name || `未命名技能 #${index + 1}`}
              </span>
              <StatusBadge tone="muted">{data.group || "其他"}</StatusBadge>
              {data.featured && <StatusBadge tone="accent">核心</StatusBadge>}
              {!originalName && <StatusBadge tone="warn">未保存</StatusBadge>}
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-faint">
              <span className="font-mono">
                {"★".repeat(data.level)}
                {"☆".repeat(5 - data.level)} {LEVEL_LABELS[data.level]}
              </span>
              {data.years && <span>· {data.years}</span>}
              {data.description && (
                <span className="truncate">· {data.description}</span>
              )}
            </p>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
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
          className="space-y-3 border-t border-ink-700/60 bg-ink-900/35 p-4"
        >
          <input type="hidden" name="originalGroup" value={originalGroup} />
          <input type="hidden" name="originalName" value={originalName} />
          <input type="hidden" name="skill" value={JSON.stringify(data)} />

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              value={data.group}
              list="skill-groups-list"
              onChange={(e) => update("group", e.target.value)}
              placeholder="分组（前端 / 后端 / …）"
              className={compactInputCls}
            />
            <input
              value={data.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="技能名（如 Next.js）"
              className={compactInputCls}
            />
            <input
              value={data.years ?? ""}
              onChange={(e) => update("years", e.target.value)}
              placeholder="经验（可选，如 3 年）"
              className={compactInputCls}
            />
            <input
              value={data.icon ?? ""}
              onChange={(e) => update("icon", e.target.value)}
              placeholder="图标 emoji（可选，如 ⚛️）"
              className={compactInputCls}
            />
            <input
              value={data.description ?? ""}
              onChange={(e) => update("description", e.target.value)}
              placeholder="一句话说明（可选）"
              className={`${compactInputCls} sm:col-span-2`}
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-1" aria-label={`熟练度 ${data.level}/5`}>
              <span className="mr-1 text-xs text-fg-muted">熟练度</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-label={`熟练度 ${n}`}
                  onClick={() => update("level", n)}
                  className={`text-lg leading-none transition-transform hover:scale-125 ${
                    n <= data.level
                      ? "text-amber-400"
                      : "text-ink-600 hover:text-ink-500"
                  }`}
                >
                  ★
                </button>
              ))}
              <span className="ml-1.5 font-mono text-xs text-fg-faint">
                {LEVEL_LABELS[data.level]} {data.level}/5
              </span>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-fg-muted">
              <input
                type="checkbox"
                checked={Boolean(data.featured)}
                onChange={(e) => update("featured", e.target.checked)}
                className="h-4 w-4 accent-brand-500"
              />
              核心技能（前台顶部展示）
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={pending} className={btnPrimaryCls}>
              {pending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              {pending ? "保存中…" : "保存此技能"}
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
        title={`删除技能「${originalName}」？`}
        description="删除后将从 /skills 页面移除。"
        pending={delPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}

/** 实时预览（基于当前未保存的编辑状态） */
function SkillPreview({ skills }: { skills: SkillItem[] }) {
  const groups = groupSkills(skills);

  if (groups.length === 0) {
    return (
      <p className="admin-card rounded-xl p-4 text-center text-sm text-fg-faint">
        暂无技能可预览
      </p>
    );
  }

  return (
    <div className="space-y-4 border-t border-ink-700/60 pt-4">
      <p className="text-xs font-medium text-fg-faint">
        实时预览（包含未保存的修改）
      </p>
      <div className="grid gap-4 md:grid-cols-2">
        {groups.map((group) => (
          <div key={group.group} className="admin-card rounded-xl p-4">
            <div className="mb-3 flex items-center justify-between">
              <h4 className="text-sm font-semibold text-fg">{group.group}</h4>
              <span className="font-mono text-xs text-fg-faint">
                {group.items.length} 项
              </span>
            </div>
            <div className="space-y-2.5">
              {group.items.map((skill, idx) => (
                <div key={`${skill.group}-${skill.name}-${idx}`}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                    <span className="min-w-0 truncate text-fg-muted">
                      {skill.icon ? `${skill.icon} ` : ""}
                      {skill.name || "（未命名）"}
                      {skill.featured && (
                        <StatusBadge tone="accent" className="ml-1.5">
                          核心
                        </StatusBadge>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-fg-faint">
                      {LEVEL_LABELS[skill.level]} {skill.level}/5
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-ink-700/70">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-glow-400"
                      style={{ width: `${(skill.level / 5) * 100}%` }}
                    />
                  </div>
                  {skill.description && (
                    <p className="mt-1 line-clamp-1 text-[11px] text-fg-faint">
                      {skill.description}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
