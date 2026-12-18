import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  FolderGit2,
  GitFork,
  GraduationCap,
  Mail,
} from "lucide-react";
import { getPublishedPosts } from "@/lib/posts";
import { getSiteSettings } from "@/lib/site";
import { parseProjects, projectSlug, splitTech } from "@/lib/projects";
import { LEVEL_LABELS, parseSkills } from "@/lib/skills";
import { parseResume } from "@/lib/resume";
import MessageForm from "@/app/components/MessageForm";

export const metadata: Metadata = { title: "关于" };
// 数据层已有 60s 缓存（站点配置/统计/访客），页面用 ISR 即可，
// 不要 force-dynamic：否则每次访问都要服务端重新渲染，首包会慢到约 1s。
// 设置/私信等写操作会 revalidatePath("/about")，无需靠短周期轮询。
export const revalidate = 86400;

/** 从 GitHub 链接推导 @handle；失败回退站点名 */
function githubHandle(url: string): string {
  if (!url) return "jianglai520";
  try {
    const seg = new URL(url).pathname.split("/").filter(Boolean)[0];
    return seg || "jianglai520";
  } catch {
    return "jianglai520";
  }
}

/** 关于页展示上限：名片只做摘要，完整内容去对应页面 */
const ABOUT_PROJECT_LIMIT = 2;
const ABOUT_SKILL_LIMIT = 8;
const ABOUT_RESUME_LIMIT = 4;

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-4 flex items-center gap-2.5 text-lg font-semibold text-fg">
      <span className="h-4 w-1 rounded bg-gradient-to-b from-glow-400 to-brand-500" />
      {children}
    </h2>
  );
}

export default async function AboutPage() {
  const [{ total }, settings] = await Promise.all([
    getPublishedPosts(1, 1),
    getSiteSettings(),
  ]);

  const hasAvatar = settings.avatar_url !== "";
  const projects = parseProjects(settings.projects);
  const skills = parseSkills(settings.skills);
  const resume = parseResume(settings.resume);
  const handle = githubHandle(settings.github);

  // 关于页只展示摘要：项目 / 技能 / 经历都有上限
  const shownProjects = projects.slice(0, ABOUT_PROJECT_LIMIT);
  const topSkills = [...skills]
    .sort(
      (a, b) =>
        Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
        b.level - a.level,
    )
    .slice(0, ABOUT_SKILL_LIMIT);
  const shownResume = resume.slice(0, ABOUT_RESUME_LIMIT);

  const links = [
    settings.github && {
      label: "GitHub",
      href: settings.github,
      icon: GitFork,
      external: true,
    },
    settings.email && { label: "邮箱", href: `mailto:${settings.email}`, icon: Mail },
    settings.school && settings.school_url
      ? {
          label: settings.school,
          href: settings.school_url,
          icon: GraduationCap,
          external: true,
        }
      : null,
  ].filter(Boolean) as {
    label: string;
    href: string;
    icon: typeof GitFork;
    external?: boolean;
  }[];

  const sections = [
    { href: "#about", label: "关于我" },
    ...(projects.length > 0 ? [{ href: "#projects", label: "项目" }] : []),
    ...(skills.length > 0 ? [{ href: "#skills", label: "技能" }] : []),
    ...(resume.length > 0 ? [{ href: "#resume", label: "经历" }] : []),
    { href: "#contact", label: "私信" },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
      <nav
        aria-label="面包屑"
        className="mb-4 flex items-center gap-2 text-xs text-fg-faint sm:mb-6 sm:text-sm"
      >
        <Link
          href="/"
          className="inline-flex items-center gap-1 transition-colors hover:text-brand-400"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          首页
        </Link>
        <span aria-hidden="true">/</span>
        <span className="text-fg-muted" aria-current="page">
          关于
        </span>
      </nav>

      <div className="grid gap-6 md:grid-cols-[300px_1fr] md:items-start">
        {/* ===== 左侧：开发者名片 + 页内目录 ===== */}
        <aside className="glass rounded-2xl p-5 md:sticky md:top-24 md:p-6">
          <div className="flex items-center gap-4 md:block">
            <div className="avatar-ring h-16 w-16 shrink-0 md:mb-4 md:h-20 md:w-20">
              {hasAvatar ? (
                <Image
                  src={settings.avatar_url}
                  alt={settings.author_name}
                  width={80}
                  height={80}
                  className="h-full w-full rounded-full object-cover"
                  priority
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center rounded-full bg-gradient-to-br from-brand-500 to-glow-500 font-display text-2xl font-bold text-white">
                  {settings.author_name.charAt(0)}
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="truncate font-display text-xl font-bold text-fg md:text-2xl">
                {settings.author_name}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-fg-faint">@{handle}</p>
            </div>
          </div>

          <p className="mt-3 text-sm leading-relaxed text-fg-muted">
            {settings.intro}
          </p>

          {links.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {links.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  target={link.external ? "_blank" : undefined}
                  rel={link.external ? "noreferrer noopener" : undefined}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-ink-600/70 bg-ink-800/40 px-2.5 py-1.5 text-xs text-fg-muted transition-colors hover:border-brand-400/50 hover:text-fg"
                >
                  <link.icon size={12} aria-hidden="true" />
                  {link.label}
                  {link.external && (
                    <ExternalLink size={10} aria-hidden="true" />
                  )}
                </a>
              ))}
            </div>
          )}

          <div className="mt-5 grid grid-cols-3 gap-2 border-t border-ink-700/50 pt-4 text-center">
            <div>
              <div className="font-display text-lg font-bold text-fg">{total}</div>
              <div className="text-[11px] text-fg-faint">文章</div>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-fg">{skills.length}</div>
              <div className="text-[11px] text-fg-faint">技能</div>
            </div>
            <div>
              <div className="font-display text-lg font-bold text-fg">
                {projects.length}
              </div>
              <div className="text-[11px] text-fg-faint">项目</div>
            </div>
          </div>

          <nav
            aria-label="页内导航"
            className="mt-5 border-t border-ink-700/50 pt-4"
          >
            <p className="mb-2 text-[11px] font-medium tracking-wide text-fg-faint">
              本页目录
            </p>
            <ul className="flex flex-wrap gap-x-4 gap-y-2 md:flex-col md:gap-1.5">
              {sections.map((section) => (
                <li key={section.href}>
                  <a
                    href={section.href}
                    className="inline-flex items-center gap-1.5 text-xs text-fg-muted transition-colors hover:text-brand-400"
                  >
                    <span
                      className="h-1 w-1 rounded-full bg-brand-400/70"
                      aria-hidden="true"
                    />
                    {section.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </aside>

        {/* ===== 右侧：内容 ===== */}
        <div className="space-y-6">
          {/* 关于我 */}
          <section id="about" className="glass scroll-mt-24 rounded-2xl p-6">
            <SectionTitle>关于我</SectionTitle>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-fg-muted">
              {settings.bio}
            </p>
          </section>

          {/* Pinned 项目 */}
          {projects.length > 0 && (
            <section id="projects" className="scroll-mt-24">
              <SectionTitle>Pinned 项目</SectionTitle>
              <div
                className={`grid gap-4 ${
                  shownProjects.length === 1 ? "" : "sm:grid-cols-2"
                }`}
              >
                {shownProjects.map((project, index) => (
                  <Link
                    key={`${project.name}-${index}`}
                    href={`/projects/${projectSlug(project, index)}`}
                    className="glass group flex flex-col overflow-hidden rounded-2xl transition-all duration-300 hover:-translate-y-0.5 hover:shadow-glow"
                  >
                    <div className="relative aspect-[2/1] shrink-0 overflow-hidden">
                      {project.cover ? (
                        <Image
                          src={project.cover}
                          alt={project.name}
                          fill
                          sizes="(max-width: 768px) 100vw, 22rem"
                          style={{
                            objectPosition: project.coverPosition || "50% 50%",
                          }}
                          className="object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-brand-500 via-brand-600 to-glow-500 px-4">
                          <FolderGit2
                            size={20}
                            className="text-white/50"
                            aria-hidden="true"
                          />
                          <span className="line-clamp-2 text-center font-display text-lg font-bold leading-snug text-white/95">
                            {project.name}
                          </span>
                        </div>
                      )}
                      <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/20 to-transparent" />
                    </div>

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-center gap-2">
                        <h3 className="truncate text-sm font-semibold text-fg transition-colors group-hover:text-brand-400">
                          {project.name}
                        </h3>
                        {project.year && (
                          <span className="ml-auto shrink-0 font-mono text-[11px] text-fg-faint">
                            {project.year}
                          </span>
                        )}
                      </div>
                      {project.description && (
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-fg-muted">
                          {project.description}
                        </p>
                      )}
                      {project.tech && (
                        <p className="mt-2 truncate text-[11px] text-fg-faint">
                          {splitTech(project.tech).slice(0, 5).join(" · ")}
                        </p>
                      )}
                      <span className="mt-auto inline-flex items-center gap-1 pt-3 text-xs text-fg-faint transition-colors group-hover:text-brand-400">
                        查看详情 <ArrowRight size={13} aria-hidden="true" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
              {projects.length > ABOUT_PROJECT_LIMIT && (
                <Link
                  href="/projects"
                  className="mt-4 inline-flex items-center gap-1 text-xs text-brand-300 transition-colors hover:text-brand-400"
                >
                  查看全部 {projects.length} 个项目 →
                </Link>
              )}
            </section>
          )}

          {/* 技能 */}
          {skills.length > 0 && (
            <section id="skills" className="glass scroll-mt-24 rounded-2xl p-6">
              <SectionTitle>技能</SectionTitle>
              <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                {topSkills.map((skill) => (
                  <div
                    key={`${skill.group}-${skill.name}`}
                    className="flex items-center gap-2.5"
                    title={`${LEVEL_LABELS[skill.level]} ${skill.level}/5`}
                  >
                    {skill.icon ? (
                      <span className="w-4 shrink-0 text-center text-xs" aria-hidden="true">
                        {skill.icon}
                      </span>
                    ) : (
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-400/80"
                        aria-hidden="true"
                      />
                    )}
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">
                      {skill.name}
                    </span>
                    <span
                      className="flex shrink-0 items-center gap-0.5"
                      aria-hidden="true"
                    >
                      {[1, 2, 3, 4, 5].map((level) => (
                        <span
                          key={level}
                          className={`h-1.5 w-2 rounded-full ${
                            level <= skill.level ? "bg-brand-500" : "bg-ink-600/80"
                          }`}
                        />
                      ))}
                    </span>
                    <span className="sr-only">
                      {LEVEL_LABELS[skill.level]} {skill.level}/5
                    </span>
                  </div>
                ))}
              </div>
              {skills.length > ABOUT_SKILL_LIMIT && (
                <Link
                  href="/skills"
                  className="mt-4 inline-flex items-center gap-1 text-xs text-brand-300 transition-colors hover:text-brand-400"
                >
                  查看全部 {skills.length} 项技能 →
                </Link>
              )}
            </section>
          )}

          {/* 经历 */}
          {resume.length > 0 && (
            <section id="resume" className="glass scroll-mt-24 rounded-2xl p-6">
              <SectionTitle>经历</SectionTitle>
              <ol className="relative space-y-4 border-l border-ink-700/60 pl-5">
                {shownResume.map((item, index) => (
                  <li
                    key={`${item.type}-${item.title}-${index}`}
                    className="relative"
                  >
                    <span
                      className="absolute -left-[1.5rem] top-1.5 h-2 w-2 rounded-full border-2 border-brand-500 bg-ink-900"
                      aria-hidden="true"
                    />
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-ink-600/70 bg-ink-800/40 px-1.5 py-0.5 text-[10px] text-fg-faint">
                            {item.type}
                          </span>
                          <span className="text-sm font-medium text-fg">
                            {item.title}
                          </span>
                        </div>
                        {item.org && (
                          <p className="mt-1 text-xs text-fg-muted">{item.org}</p>
                        )}
                        {item.desc && (
                          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-fg-faint">
                            {item.desc}
                          </p>
                        )}
                      </div>
                      {item.time && (
                        <span className="shrink-0 font-mono text-[11px] text-fg-faint">
                          {item.time}
                        </span>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
              {resume.length > ABOUT_RESUME_LIMIT && (
                <Link
                  href="/resume"
                  className="mt-4 inline-flex items-center gap-1 text-xs text-brand-300 transition-colors hover:text-brand-400"
                >
                  查看完整简历 →
                </Link>
              )}
            </section>
          )}

          {/* 私信 */}
          <section id="contact" className="glass scroll-mt-24 rounded-2xl p-6">
            <SectionTitle>给我发私信</SectionTitle>
            <p className="mb-5 text-sm text-fg-faint">
              想合作、交流或说点悄悄话？填下面的表单，内容仅站长可见，不会公开。
            </p>

            {/* 开发者风格的 contact 摘要（装饰） */}
            <div className="mb-5 overflow-hidden rounded-xl border border-ink-700/60 bg-[#0a1a17] px-4 py-3 font-mono text-[11px] leading-relaxed text-[#c8d6d2]">
              <div className="text-[#8aa39d]">{"// contact"}</div>
              <div>
                <span className="text-[#6ee7d0]">const</span>{" "}
                <span className="text-[#a7f3e0]">me</span> = {"{"}
              </div>
              <div>
                &nbsp;&nbsp;github:{" "}
                <span className="text-[#a7f3e0]">&quot;{handle}&quot;</span>,
              </div>
              {settings.school && (
                <div>
                  &nbsp;&nbsp;school:{" "}
                  <span className="text-[#a7f3e0]">&quot;{settings.school}&quot;</span>,
                </div>
              )}
              <div>
                &nbsp;&nbsp;openTo: [
                <span className="text-[#a7f3e0]">&quot;实习&quot;</span>,{" "}
                <span className="text-[#a7f3e0]">&quot;合作&quot;</span>],
              </div>
              <div>{"};"}</div>
              <div className="mt-1 text-[#94a8a3]">
                <span className="text-[#6ee7d0]">$</span> send-message{" "}
                <span className="text-[#6ee7d0]">--private</span>
              </div>
            </div>

            <MessageForm />
          </section>
        </div>
      </div>
    </div>
  );
}
