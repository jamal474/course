import { CourseApp } from "@/components/course-app";
import { buildTree } from "@/lib/scan";
import { readProgress } from "@/lib/progress-store";

export const dynamic = "force-dynamic";

export default async function Home() {
  const progress = await readProgress();
  const tree = await buildTree(progress);
  return <CourseApp initialTree={tree} />;
}
