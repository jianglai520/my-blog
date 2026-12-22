import { z } from "zod";

/** 站点设置表单校验（后台保存用） */
export const settingsSchema = z.object({
  author_name: z.string().trim().min(1, "博主名不能为空").max(30),
  intro: z.string().trim().max(80, "简介最长 80 字").optional().or(z.literal("")),
  bio: z.string().trim().max(500, "个人介绍最长 500 字").optional().or(z.literal("")),
  now: z.string().trim().max(40, "正在做最长 40 字").optional().or(z.literal("")),
  github: z
    .string()
    .trim()
    .url("GitHub 需为合法 URL")
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || v.startsWith("https://"), "GitHub 链接需以 https:// 开头"),
  email: z.string().trim().email("邮箱格式不正确").optional().or(z.literal("")),
  school: z.string().trim().max(50, "学校最长 50 字").optional().or(z.literal("")),
  school_url: z
    .string()
    .trim()
    .url("学校官网需为合法 URL")
    .optional()
    .or(z.literal(""))
    .refine((v) => !v || v.startsWith("https://"), "学校官网链接需以 https:// 开头"),
  avatar_url: z
    .string()
    .trim()
    .url("头像需为合法 URL")
    .optional()
    .or(z.literal(""))
    .refine(
      (v) => !v || /^https?:\/\//i.test(v),
      "头像链接需以 http:// 或 https:// 开头",
    ),
  icp: z.string().trim().max(50, "备案号最长 50 字").optional().or(z.literal("")),
});

export type SettingsInput = z.infer<typeof settingsSchema>;
