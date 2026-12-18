import type { Metadata } from "next";
import GuestbookView from "./GuestbookView";

export const metadata: Metadata = { title: "留言" };
export const revalidate = 86400;

export default function GuestbookPage() {
  return <GuestbookView page={1} />;
}
