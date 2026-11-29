import type { Metadata } from "next";
import { getI18n } from "@/lib/i18n/server";
import { LessonPlayer } from "@/components/lesson/lesson-player";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.common.nodeTypes.lesson };
}

export default async function LessonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <LessonPlayer nodeId={id} />;
}
