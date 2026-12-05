import HomeContent from "./HomeContent";

// 首页必须是静态 ISR：这样其他页面点击「首页」时能命中预取/缓存，
// 而不是像以前那样因为读取 searchParams 而变成动态渲染。
// 1 小时过期：发文/评论/设置等写操作都会 revalidatePath("/")，新内容无需等轮询。
// 60 秒会导致爬虫每访问一次就触发一次完整重渲染，是 Fluid CPU 超额的根因。
export const revalidate = 3600;

export default function Home() {
  return <HomeContent page={1} />;
}
