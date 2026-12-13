import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="text-[13px] muted">404</p>
      <h1 className="text-[20px] font-semibold">这个页面不存在</h1>
      <p className="text-[12.5px] muted">可能是任务被删了，或者链接少了一位</p>
      <Link href="/today" className="btn btn-primary mt-2">
        回到今日
      </Link>
    </div>
  );
}
