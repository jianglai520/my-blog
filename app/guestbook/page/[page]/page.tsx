import type { Metadata } from "next";
import { notFound } from "next/navigation";
import GuestbookView from "../../GuestbookView";

export const revalidate = 86400;

type Props = {
  params: Promise<{ page: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { page } = await params;
  return { title: `留言 · 第 ${page} 页` };
}

export default async function GuestbookPageN({ params }: Props) {
  const { page } = await params;
  const n = Number(page);
  if (!Number.isInteger(n) || n < 2) notFound();
  return <GuestbookView page={n} />;
}
